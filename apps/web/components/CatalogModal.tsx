"use client";

// Il modale del catalogo.
//
// Il catalogo è un'attività occasionale, distinta dal lavorare su un caso: sta
// in un modale che si apre sopra il layout a tre pannelli e si chiude lasciando
// il caso aperto e la bozza dov'erano. Dentro ci sono l'albero delle cartelle
// con i casi e tutte le operazioni: creare, caricare, spostare, rinominare,
// archiviare, eliminare.
//
// Le cartelle sono organizzazione fisica su disco: l'albero qui è l'albero
// delle sottocartelle vere dentro `cases/`, letto da `/api/catalogo` a ogni
// apertura. Ogni azione chiama una rotta, e dopo un esito positivo l'albero si
// rilegge dal disco: il modale non tiene una copia ottimistica che potrebbe
// raccontare qualcosa che sul disco non è avvenuto.
//
// La rimozione è una scelta dell'utente, mai un default: archiviare
// (recuperabile, il caso va in `superati/`) o eliminare definitivamente. La
// conferma dell'eliminazione dice i numeri — revisioni e obiezioni comprese — e
// chiede la parola «elimina»: quando ci sono obiezioni, il testo dice che sono
// dati di ricerca e che non si recuperano.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CatalogEntry } from "../lib/catalog";

interface Catalogo {
  dir: string | null;
  data: string | null;
  casi: CatalogEntry[];
  cartelle: string[];
}

interface Props {
  /** il caso aperto nel tool, per evidenziarlo nell'albero */
  casoId: string | null;
  onChiudi: () => void;
  /** dopo un'operazione che cambia il catalogo: la pagina si riallinea */
  onCambiato: () => void;
  /** aprire un caso nel tool */
  onApri: (id: string) => void;
  /** aprire un caso appena creato o caricato, entrando in modifica */
  onApriInModifica: (id: string) => void;
  /**
   * il caso aperto nel tool ha cambiato id (è stato spostato): l'indirizzo lo
   * segue, senza chiudere il modale che sta raccontando l'esito
   */
  onSostituisciCaso: (id: string) => void;
}

type Pannello = "nuovo" | "carica" | "cartella" | null;

interface EsitoErrore {
  motivo?: string;
  messaggio?: string;
  error?: string;
  riga?: number;
  hint?: string;
  proposta?: string;
}

function messaggioDi(e: EsitoErrore): string {
  const base = e.messaggio ?? e.error ?? "operazione non riuscita";
  return e.riga ? `${base} (riga ${e.riga}${e.hint ? ` · ${e.hint}` : ""})` : base;
}

const NOMI_DIMENSIONE_ERRORE = "il file non parsa";

/**
 * «la sua revisione» / «le sue 3 revisioni» / «nessuna revisione»: il conteggio
 * si legge, non si decifra. Lo zero ha una forma sua, perché «0 revisioni» in
 * mezzo a una frase italiana suona come un errore di stampa.
 */
function quante(n: number, uno: string, molti: string, nessuna?: string): string {
  if (n === 0) return nessuna ?? `nessuna ${uno}`;
  if (n === 1) return uno;
  return molti.replace("{n}", String(n));
}

export default function CatalogModal({
  casoId,
  onChiudi,
  onCambiato,
  onApri,
  onApriInModifica,
  onSostituisciCaso,
}: Props) {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [erroreLettura, setErroreLettura] = useState<string | null>(null);
  const [espansi, setEspansi] = useState<Set<string>>(new Set());
  const [selezionato, setSelezionato] = useState<string | null>(null);
  const [cartellaSelezionata, setCartellaSelezionata] = useState<string | null>(null);
  const [pannello, setPannello] = useState<Pannello>(null);
  const [occupato, setOccupato] = useState(false);
  const [avviso, setAvviso] = useState<{ tipo: "ok" | "ko"; testo: string } | null>(null);

  const dialogo = useRef<HTMLDivElement>(null);

  const leggi = useCallback(async () => {
    try {
      const res = await fetch("/api/catalogo", { cache: "no-store" });
      const dati = await res.json();
      if (!dati.ok) {
        setErroreLettura(dati.error ?? "catalogo non leggibile");
        return;
      }
      setErroreLettura(null);
      setCatalogo({ dir: dati.dir ?? null, data: dati.data ?? null, casi: dati.casi ?? [], cartelle: dati.cartelle ?? [] });
    } catch (e) {
      setErroreLettura(e instanceof Error ? e.message : "catalogo non leggibile");
    }
  }, []);

  useEffect(() => {
    void leggi();
  }, [leggi]);

  // Esc chiude il modale, come ogni dialogo; il caso aperto resta dov'è
  useEffect(() => {
    const suTasto = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !occupato) onChiudi();
    };
    window.addEventListener("keydown", suTasto);
    return () => window.removeEventListener("keydown", suTasto);
  }, [onChiudi, occupato]);

  const perCartella = useMemo(() => {
    const m = new Map<string, CatalogEntry[]>();
    for (const c of catalogo?.casi ?? []) {
      const lista = m.get(c.cartella) ?? [];
      lista.push(c);
      m.set(c.cartella, lista);
    }
    return m;
  }, [catalogo]);

  const conteggiCartelle = useMemo(() => {
    const conteggi = new Map<string, number>();
    for (const cartella of catalogo?.cartelle ?? []) {
      conteggi.set(
        cartella,
        (catalogo?.casi ?? []).filter(
          (caso) => caso.cartella === cartella || caso.cartella.startsWith(`${cartella}/`)
        ).length
      );
    }
    return conteggi;
  }, [catalogo]);

  const sottoCartelle = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of catalogo?.cartelle ?? []) {
      const i = c.lastIndexOf("/");
      const padre = i === -1 ? "" : c.slice(0, i);
      const lista = m.get(padre) ?? [];
      lista.push(c);
      m.set(padre, lista);
    }
    return m;
  }, [catalogo]);

  const casoScelto = (catalogo?.casi ?? []).find((c) => c.id === selezionato) ?? null;

  async function chiama(percorso: string, corpo: unknown, metodo = "POST"): Promise<{ ok: boolean; dati: EsitoErrore }> {
    setOccupato(true);
    try {
      const res = await fetch(percorso, {
        method: metodo,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const dati = (await res.json()) as EsitoErrore;
      return { ok: res.ok && Boolean((dati as { ok?: boolean }).ok), dati };
    } catch (e) {
      return { ok: false, dati: { messaggio: e instanceof Error ? e.message : "errore di rete" } };
    } finally {
      setOccupato(false);
    }
  }

  async function dopoOperazione(esito: { ok: boolean; dati: EsitoErrore }, testoOk: string): Promise<boolean> {
    if (!esito.ok) {
      setAvviso({ tipo: "ko", testo: messaggioDi(esito.dati) });
      return false;
    }
    setAvviso({ tipo: "ok", testo: testoOk });
    await leggi();
    onCambiato();
    return true;
  }

  // ---- le operazioni ------------------------------------------------------

  async function creaCaso(richiesta: { nome: string; cartella: string; nuovaCartella?: string; contenuto?: string }) {
    const esito = await chiama("/api/catalogo/crea", richiesta);
    if (!esito.ok && esito.dati.motivo === "nome-esistente" && esito.dati.proposta) {
      setAvviso({
        tipo: "ko",
        testo: `${messaggioDi(esito.dati)} Il primo identificatore libero è «${esito.dati.proposta}»: correggi il nome e riprova.`,
      });
      return;
    }
    const fatto = await dopoOperazione(esito, `Creato «${richiesta.nome}»: si apre in modifica.`);
    if (fatto) {
      const id = (esito.dati as { id?: string }).id ?? "";
      if (id) onApriInModifica(id);
    }
  }

  async function carica(files: { nome: string; contenuto: string }[], cartella: string) {
    const esito = await chiama("/api/catalogo/carica", { files, cartella });
    const dati = esito.dati as unknown as {
      caricati?: Array<{ id: string; file: string; da: string }>;
      scartati?: Array<{ da: string; messaggio: string; riga?: number; proposta?: string }>;
    };
    // la rotta risponde con l'elenco di ciò che è entrato e di ciò che è stato
    // scartato: è la sua forma che conta, non il solo codice HTTP. Un 409 senza
    // questi elenchi è un errore vero.
    if (!dati.caricati || !dati.scartati) {
      setAvviso({ tipo: "ko", testo: messaggioDi(esito.dati) });
      await leggi();
      return;
    }
    const parti: string[] = [];
    if (dati.caricati.length) {
      parti.push(
        dati.caricati.length === 1
          ? `Caricato «${dati.caricati[0].file}».`
          : `Caricati ${dati.caricati.length} file: ${dati.caricati.map((c) => c.file).join(", ")}.`
      );
    }
    for (const s of dati.scartati) {
      parti.push(
        `«${s.da}» scartato: ${s.messaggio}${s.riga ? ` (riga ${s.riga})` : ""}${
          s.proposta ? ` — nome libero proposto: «${s.proposta}»` : ""
        }.`
      );
    }
    if (dati.caricati.length === 0 && dati.scartati.length === 0) parti.push("Nessun file da caricare.");
    setAvviso({ tipo: dati.caricati.length ? "ok" : "ko", testo: parti.join(" ") });
    await leggi();
    if (dati.caricati.length) onCambiato();
  }

  async function sposta(id: string, cartella: string) {
    const esito = await chiama("/api/catalogo/sposta", { id, cartella });
    const fatto = await dopoOperazione(
      esito,
      `«${id}» spostato in ${cartella === "" ? "radice del catalogo" : `«${cartella}»`}, con il suo storico e le sue obiezioni.`
    );
    if (fatto) {
      const nuovo = (esito.dati as { id?: string }).id ?? id;
      setSelezionato(nuovo);
      if (id === casoId) onSostituisciCaso(nuovo);
    }
  }

  async function rinominaCaso(id: string, nome: string) {
    const esito = await chiama("/api/catalogo/rinomina", { tipo: "caso", id, nome });
    const fatto = await dopoOperazione(esito, `Rinominato: «${id}» ora è «${nome}».`);
    if (fatto) {
      const nuovo = (esito.dati as { id?: string }).id ?? id;
      setSelezionato(nuovo);
      if (id === casoId) onSostituisciCaso(nuovo);
    }
  }

  async function rinominaCartella(cartella: string, nome: string) {
    const esito = await chiama("/api/catalogo/rinomina", { tipo: "cartella", cartella, nome });
    const fatto = await dopoOperazione(esito, `Cartella rinominata in «${nome}».`);
    if (fatto) {
      const nuova = (esito.dati as { cartella?: string }).cartella;
      if (nuova) {
        setCartellaSelezionata(nuova);
        setEspansi((precedenti) => {
          const aggiornate = new Set(precedenti);
          aggiornate.delete(cartella);
          aggiornate.add(nuova);
          return aggiornate;
        });
      }
    }
  }

  async function eliminaCartella(cartella: string) {
    if (!window.confirm(`Eliminare la cartella vuota «${cartella}»? I file e le sottocartelle non verranno rimossi.`)) return;
    const esito = await chiama("/api/catalogo/cartelle", { cartella }, "DELETE");
    const fatto = await dopoOperazione(esito, `Cartella «${cartella}» eliminata.`);
    if (fatto) {
      setCartellaSelezionata(null);
      setEspansi((precedenti) => {
        const aggiornate = new Set(precedenti);
        aggiornate.delete(cartella);
        return aggiornate;
      });
    }
  }

  async function archivia(id: string) {
    const esito = await chiama("/api/catalogo/archivia", { id });
    const fatto = await dopoOperazione(
      esito,
      `«${id}» archiviato in ${(esito.dati as { dove?: string }).dove ?? "cases/superati/"}: esce dal catalogo e resta recuperabile.`
    );
    if (fatto) setSelezionato(null);
  }

  async function elimina(id: string, conferma: string, atteso: { revisioni: number; obiezioni: number }) {
    const esito = await chiama("/api/catalogo/elimina", { id, conferma, atteso });
    const fatto = await dopoOperazione(esito, `«${id}» eliminato: file, storico e obiezioni sono spariti.`);
    if (fatto) setSelezionato(null);
  }

  // ---- l'albero -----------------------------------------------------------

  function ramo(cartella: string, profondita: number): React.ReactNode {
    const figli = sottoCartelle.get(cartella) ?? [];
    const casiQui = perCartella.get(cartella) ?? [];
    const righeCasi = casiQui.map((c) => (
      <li key={c.id} className="albero-caso-riga">
        <button
          className={`albero-caso ${c.id === selezionato ? "scelto" : ""} ${c.id === casoId ? "aperto" : ""} ${
            c.errore ? "in-errore" : ""
          }`}
          style={{ paddingLeft: `${12 + profondita * 16}px` }}
          onClick={() => {
            // scegliere un caso chiude il pannello di lavoro eventualmente
            // aperto: il dettaglio del caso è quello che si voleva vedere
            setPannello(null);
            setSelezionato(c.id);
            setCartellaSelezionata(null);
          }}
          aria-current={c.id === casoId ? "true" : undefined}
        >
          <span className="albero-caso-nome">{c.titolo ?? c.nome}</span>
          <span className="albero-caso-file">{c.file}</span>
          {c.errore ? (
            <span className="albero-caso-stato ko">
              {NOMI_DIMENSIONE_ERRORE}
              {c.errore.line ? ` · riga ${c.errore.line}` : ""}: {c.errore.message}
            </span>
          ) : (
            <span className="albero-caso-stato">
              {c.profilo === "filosofia"
                ? `filosofia · ${c.elementi} elementi · ${c.relazioni ?? 0} relazioni · ${c.rilieviStrutturali ?? 0} rilievi · ${c.obiezioniTeoriche ?? 0} obiezioni teoriche`
                : `${c.elementi} elementi · ${c.reperti} reperti · ${c.stantii} stantii`}
              {(c.revisioni ?? 0) > 0 ? ` · ${c.revisioni} revisioni` : ""}
            </span>
          )}
        </button>
      </li>
    ));

    return (
      <ul className="albero-livello" key={cartella || "__radice"}>
        {figli.map((f) => {
          const aperta = espansi.has(f);
          const nome = f.slice(f.lastIndexOf("/") + 1);
          return (
            <li key={f}>
              <div className="albero-cartella" style={{ paddingLeft: `${4 + profondita * 16}px` }}>
                <button
                  className={`albero-cartella-nome ${cartellaSelezionata === f ? "scelta" : ""}`}
                  aria-expanded={aperta}
                  aria-current={cartellaSelezionata === f ? "true" : undefined}
                  onClick={() => {
                    setSelezionato(null);
                    setPannello(null);
                    setCartellaSelezionata(f);
                    setEspansi((prev) => {
                      const n = new Set(prev);
                      if (n.has(f)) n.delete(f);
                      else n.add(f);
                      return n;
                    });
                  }}
                >
                  <span className="albero-segno" aria-hidden="true">
                    {aperta ? "−" : "+"}
                  </span>
                  {nome}
                  <span className="albero-cartella-conteggio" aria-label={`${conteggiCartelle.get(f) ?? 0} casi`}>
                    {conteggiCartelle.get(f) ?? 0}
                  </span>
                </button>
                <span className="meta">{f}</span>
              </div>
              {aperta && ramo(f, profondita + 1)}
            </li>
          );
        })}
        {righeCasi}
      </ul>
    );
  }

  const totale = catalogo?.casi.length ?? 0;

  return (
    <div
      className="modale-velo"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !occupato) onChiudi();
      }}
    >
      <div className="modale" role="dialog" aria-modal="true" aria-label="catalogo dei casi" ref={dialogo}>
        <header className="modale-testa">
          <div>
            <p className="occhiello">catalogo dei casi</p>
            <h2>
              {totale} {totale === 1 ? "documento" : "documenti"} in {catalogo?.cartelle.length ?? 0}{" "}
              {(catalogo?.cartelle.length ?? 0) === 1 ? "cartella" : "cartelle"}
            </h2>
          </div>
          <div className="modale-azioni-testa">
            <button onClick={() => setPannello(pannello === "nuovo" ? null : "nuovo")} className={pannello === "nuovo" ? "primary" : ""}>
              nuovo documento
            </button>
            <button onClick={() => setPannello(pannello === "carica" ? null : "carica")} className={pannello === "carica" ? "primary" : ""}>
              importa documenti
            </button>
            <button
              onClick={() => setPannello(pannello === "cartella" ? null : "cartella")}
              className={pannello === "cartella" ? "primary" : ""}
            >
              nuova cartella
            </button>
            <button onClick={onChiudi} aria-label="chiudi il catalogo">
              chiudi
            </button>
          </div>
        </header>

        {avviso && (
          <p className={`modale-avviso ${avviso.tipo}`} role="status">
            {avviso.testo}
            <button className="modale-avviso-chiudi" onClick={() => setAvviso(null)} aria-label="chiudi l'avviso">
              ×
            </button>
          </p>
        )}

        <div className="modale-corpo">
          <div className="modale-albero">
            {erroreLettura && <p className="editor-esito ko">{erroreLettura}</p>}
            {!catalogo && !erroreLettura && <p className="meta">leggo il catalogo…</p>}
            {catalogo && ramo("", 0)}
            {catalogo && totale === 0 && catalogo.cartelle.length === 0 && (
              <p className="vuoto">
                Il catalogo è vuoto. «nuovo documento» crea una decisione o una teoria filosofica; «importa documenti» ne carica di esistenti.
              </p>
            )}
            <p className="modale-piede meta">
              {catalogo?.dir ? `letto da ${catalogo.dir}` : "cartella dei casi non trovata"} · le cartelle sono sottocartelle vere su
              disco, e <code>superati/</code> sta fuori dal catalogo.
            </p>
          </div>

          <div className="modale-dettaglio">
            {pannello === "nuovo" && <PannelloNuovo cartelle={catalogo?.cartelle ?? []} occupato={occupato} onCrea={creaCaso} />}
            {pannello === "carica" && <PannelloCarica cartelle={catalogo?.cartelle ?? []} occupato={occupato} onCarica={carica} />}
            {pannello === "cartella" && (
              <PannelloCartella
                cartelle={catalogo?.cartelle ?? []}
                occupato={occupato}
                onCrea={async (nome, dentro) => {
                  const esito = await chiama("/api/catalogo/cartelle", { nome, dentro });
                  await dopoOperazione(esito, `Cartella «${nome}» creata.`);
                }}
              />
            )}
            {!pannello && cartellaSelezionata && catalogo?.cartelle.includes(cartellaSelezionata) && (
              <DettaglioCartella
                cartella={cartellaSelezionata}
                casi={catalogo.casi.filter(
                  (caso) =>
                    caso.cartella === cartellaSelezionata ||
                    caso.cartella.startsWith(`${cartellaSelezionata}/`)
                ).length}
                sottocartelle={(catalogo.cartelle ?? []).filter((cartella) =>
                  cartella.startsWith(`${cartellaSelezionata}/`)
                ).length}
                occupato={occupato}
                onRinomina={rinominaCartella}
                onElimina={eliminaCartella}
              />
            )}
            {!pannello && casoScelto && (
              <DettaglioCaso
                caso={casoScelto}
                cartelle={catalogo?.cartelle ?? []}
                occupato={occupato}
                aperto={casoScelto.id === casoId}
                onApri={onApri}
                onSposta={sposta}
                onRinomina={rinominaCaso}
                onRinominaCartella={rinominaCartella}
                onArchivia={archivia}
                onElimina={elimina}
              />
            )}
            {!pannello && !casoScelto && !cartellaSelezionata && (
              <div className="modale-vuoto">
                <p className="occhiello">nessun caso scelto</p>
                <p>
                  Scegli un caso nell&apos;albero per aprirlo, spostarlo, rinominarlo, archiviarlo o eliminarlo. Oppure crea un caso
                  nuovo, o caricane uno da un file <code>.ragio</code> o da un testo incollato.
                </p>
                <p className="meta">
                  Il caso aperto nel tool e la bozza non si toccano: questo modale si apre sopra e si chiude lasciandoli come sono.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// gestire una cartella
// ---------------------------------------------------------------------------

function DettaglioCartella({
  cartella,
  casi,
  sottocartelle,
  occupato,
  onRinomina,
  onElimina,
}: {
  cartella: string;
  casi: number;
  sottocartelle: number;
  occupato: boolean;
  onRinomina: (cartella: string, nome: string) => void;
  onElimina: (cartella: string) => void;
}) {
  const ultimo = cartella.slice(cartella.lastIndexOf("/") + 1);
  const [nome, setNome] = useState(ultimo);

  useEffect(() => setNome(ultimo), [ultimo, cartella]);

  const vuota = casi === 0 && sottocartelle === 0;

  return (
    <div className="dettaglio">
      <div className="dettaglio-testa">
        <p className="occhiello">cartella selezionata</p>
        <h3>{ultimo}</h3>
        <p className="dettaglio-file">
          <code>{cartella}</code>
        </p>
      </div>
      <dl className="dettaglio-numeri">
        <div>
          <dt>documenti contenuti</dt>
          <dd>{casi}</dd>
        </div>
        <div>
          <dt>sottocartelle</dt>
          <dd>{sottocartelle}</dd>
        </div>
      </dl>
      <section className="dettaglio-sezione">
        <h4>rinominare</h4>
        <div className="dettaglio-riga">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            aria-label="nuovo nome della cartella"
          />
          <button
            disabled={occupato || nome.trim() === "" || nome.trim() === ultimo}
            onClick={() => onRinomina(cartella, nome.trim())}
          >
            rinomina
          </button>
        </div>
        <p className="meta">
          La rinomina aggiorna il percorso della cartella e gli identificatori di tutti i documenti contenuti.
        </p>
      </section>
      <section className="dettaglio-sezione dettaglio-rimozione">
        <h4>eliminare</h4>
        <p className="meta">
          Si possono eliminare solo cartelle vuote. Documenti e sottocartelle devono prima essere spostati o rimossi.
        </p>
        <button
          className="pericolo"
          disabled={occupato || !vuota}
          onClick={() => onElimina(cartella)}
          title={!vuota ? "la cartella contiene documenti o sottocartelle" : undefined}
        >
          elimina cartella vuota
        </button>
      </section>
    </div>
  );
}

// creare un caso nuovo
// ---------------------------------------------------------------------------

function PannelloNuovo({
  cartelle,
  occupato,
  onCrea,
}: {
  cartelle: string[];
  occupato: boolean;
  onCrea: (r: { nome: string; cartella: string; nuovaCartella?: string; contenuto?: string }) => void;
}) {
  const [nome, setNome] = useState("");
  const [cartella, setCartella] = useState("");
  const [nuova, setNuova] = useState("");
  const [profilo, setProfilo] = useState<"decisione" | "filosofia">("decisione");

  const id = useMemo(() => {
    const n = nome
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/[-_.]{2,}/g, "-")
      .replace(/^[-_.]+|[-_.]+$/g, "");
    return cartella === "" ? n : `${cartella}/${n}`;
  }, [nome, cartella]);

  return (
    <form
      className="modale-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (nome.trim() === "") return;
        const contenuto =
          profilo === "filosofia"
            ? `filosofia ${JSON.stringify(nome.trim())}\nambito "Da precisare"\n\n`
            : undefined;
        onCrea({ nome, cartella, nuovaCartella: nuova.trim() || undefined, contenuto });
      }}
    >
      <h3>nuovo documento</h3>
      <p className="meta">
        Scegli il profilo semantico. Il file entra nello stesso catalogo e si apre nello stesso IDE.
      </p>

      <label>
        profilo
        <select value={profilo} onChange={(e) => setProfilo(e.target.value as "decisione" | "filosofia")}>
          <option value="decisione">decisione (cinque dimensioni)</option>
          <option value="filosofia">filosofia (tesi e argomenti)</option>
        </select>
      </label>

      <label>
        {profilo === "filosofia" ? "titolo della teoria" : "nome del caso"}
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={profilo === "filosofia" ? "utilitarismo degli atti" : "alzare-il-lago-del-vajont"} autoFocus />
      </label>
      <p className="modale-anteprima">
        file: <code>cases/{id || "…"}.ragio</code>
      </p>

      <label>
        cartella di destinazione
        <select value={cartella} onChange={(e) => setCartella(e.target.value)}>
          <option value="">radice del catalogo</option>
          {cartelle.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <label>
        oppure crea una cartella nuova (facoltativo)
        <input
          value={nuova}
          onChange={(e) => setNuova(e.target.value)}
          placeholder="storici — anche annidata: storici/anni-60"
        />
      </label>

      <div className="modale-form-azioni">
        <button className="primary" type="submit" disabled={occupato || nome.trim() === ""}>
          crea e apri in modifica
        </button>
      </div>
      <p className="meta">
        Un nome non può contenere «/», «..» né cominciare con un punto: la cartella si sceglie qui sopra, e un nome già in uso è
        rifiutato invece di sovrascrivere.
      </p>
    </form>
  );
}

// ---------------------------------------------------------------------------
// caricare un caso: da file e da testo
// ---------------------------------------------------------------------------

function PannelloCarica({
  cartelle,
  occupato,
  onCarica,
}: {
  cartelle: string[];
  occupato: boolean;
  onCarica: (files: { nome: string; contenuto: string }[], cartella: string) => void;
}) {
  const [cartella, setCartella] = useState("");
  const [files, setFiles] = useState<{ nome: string; contenuto: string }[]>([]);
  const [nomeTesto, setNomeTesto] = useState("");
  const [testo, setTesto] = useState("");
  const [erroreFile, setErroreFile] = useState<string | null>(null);

  async function scegli(lista: FileList | null) {
    if (!lista) return;
    const letti: { nome: string; contenuto: string }[] = [];
    const scartatiPerNome: string[] = [];
    for (const f of Array.from(lista)) {
      if (!f.name.toLowerCase().endsWith(".ragio")) {
        scartatiPerNome.push(f.name);
        continue;
      }
      letti.push({ nome: f.name, contenuto: await f.text() });
    }
    setErroreFile(
      scartatiPerNome.length
        ? `Ignorati ${scartatiPerNome.length === 1 ? "il file" : "i file"} ${scartatiPerNome.join(", ")}: serve l'estensione .ragio.`
        : null
    );
    setFiles(letti);
  }

  return (
    <div className="modale-form">
      <h3>importa documenti</h3>
      <p className="meta">
        Due vie, la stessa verifica: il contenuto passa dal parser <em>prima</em> di essere scritto. Un testo che non parsa è rifiutato
        con riga e messaggio, e nulla viene scritto.
      </p>

      <label>
        cartella di destinazione
        <select value={cartella} onChange={(e) => setCartella(e.target.value)}>
          <option value="">radice del catalogo</option>
          {cartelle.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="modale-campo" data-campo="file">
        <legend>da file</legend>
        <input
          type="file"
          accept=".ragio,text/plain"
          multiple
          disabled={occupato}
          onChange={(e) => void scegli(e.target.files)}
          aria-label="scegli uno o più file ragio dal disco"
        />
        {erroreFile && <p className="editor-esito ko">{erroreFile}</p>}
        {files.length > 0 && (
          <>
            <ul className="modale-elenco">
              {files.map((f) => (
                <li key={f.nome}>
                  <code>{f.nome}</code> <span className="meta">{f.contenuto.split("\n").length} righe</span>
                </li>
              ))}
            </ul>
            <button className="primary" disabled={occupato} onClick={() => onCarica(files, cartella)}>
              carica {files.length === 1 ? "il file" : `i ${files.length} file`}
            </button>
          </>
        )}
      </fieldset>

      <fieldset className="modale-campo" data-campo="testo">
        <legend>da testo incollato</legend>
        <label>
          nome del caso
          <input
            value={nomeTesto}
            onChange={(e) => setNomeTesto(e.target.value)}
            placeholder="il-nome-del-caso"
            disabled={occupato}
          />
        </label>
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder={'ragionamento "titolo"\n\ncaso "…"\n\nelemento r1 :: entita\n  dice "…"'}
          rows={12}
          spellCheck={false}
          disabled={occupato}
          aria-label="testo del caso da incollare"
        />
        <button
          className="primary"
          disabled={occupato || testo.trim() === "" || nomeTesto.trim() === ""}
          onClick={() => onCarica([{ nome: nomeTesto, contenuto: testo }], cartella)}
        >
          verifica e carica il testo
        </button>
      </fieldset>

      <p className="meta">
        Se un nome è già in uso il file non viene sovrascritto: il caricamento si ferma, propone un nome libero e aspetta che tu scelga.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// creare una cartella
// ---------------------------------------------------------------------------

function PannelloCartella({
  cartelle,
  occupato,
  onCrea,
}: {
  cartelle: string[];
  occupato: boolean;
  onCrea: (nome: string, dentro: string) => void;
}) {
  const [nome, setNome] = useState("");
  const [dentro, setDentro] = useState("");
  return (
    <form
      className="modale-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (nome.trim() === "") return;
        onCrea(nome, dentro);
        setNome("");
      }}
    >
      <h3>nuova cartella</h3>
      <p className="meta">
        Una cartella è una sottocartella vera di <code>cases/</code>: l&apos;albero qui sopra è quello su disco. Può essere annidata —
        «storici/anni-60» crea due livelli — e il nome non può essere «superati», che è l&apos;archivio.
      </p>
      <label>
        nome della cartella
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="storici" autoFocus />
      </label>
      <label>
        dentro
        <select value={dentro} onChange={(e) => setDentro(e.target.value)}>
          <option value="">radice del catalogo</option>
          {cartelle.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <div className="modale-form-azioni">
        <button className="primary" type="submit" disabled={occupato || nome.trim() === ""}>
          crea la cartella
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// il caso scelto: aprire, spostare, rinominare, archiviare, eliminare
// ---------------------------------------------------------------------------

function DettaglioCaso({
  caso,
  cartelle,
  occupato,
  aperto,
  onApri,
  onSposta,
  onRinomina,
  onRinominaCartella,
  onArchivia,
  onElimina,
}: {
  caso: CatalogEntry;
  cartelle: string[];
  occupato: boolean;
  aperto: boolean;
  onApri: (id: string) => void;
  onSposta: (id: string, cartella: string) => void;
  onRinomina: (id: string, nome: string) => void;
  onRinominaCartella: (cartella: string, nome: string) => void;
  onArchivia: (id: string) => void;
  onElimina: (id: string, conferma: string, atteso: { revisioni: number; obiezioni: number }) => void;
}) {
  const [destinazione, setDestinazione] = useState(caso.cartella);
  const [nome, setNome] = useState(caso.nome);
  const [confermaArchivio, setConfermaArchivio] = useState(false);
  const [confermaElimina, setConfermaElimina] = useState(false);
  const [parola, setParola] = useState("");
  const [persa, setPersa] = useState<
    | null
    | { caricamento: true }
    | { caricamento: false; errore: string }
    | {
        caricamento: false;
        file: string;
        righe: number;
        elementi: number;
        revisioni: number;
        obiezioni: number;
        autori: string[];
        storicaDal: string | null;
        storicaAl: string | null;
      }
  >(null);

  useEffect(() => {
    setDestinazione(caso.cartella);
    setNome(caso.nome);
    setConfermaArchivio(false);
    setConfermaElimina(false);
    setParola("");
    setPersa(null);
  }, [caso.id, caso.cartella, caso.nome]);

  // i numeri dell'eliminazione si leggono dal disco quando si chiede la conferma
  useEffect(() => {
    if (!confermaElimina) return;
    let vivo = true;
    setPersa({ caricamento: true });
    (async () => {
      try {
        const res = await fetch(`/api/catalogo/elimina?id=${encodeURIComponent(caso.id)}`, { cache: "no-store" });
        const dati = await res.json();
        if (!vivo) return;
        if (!dati.ok) {
          setPersa({ caricamento: false, errore: dati.messaggio ?? dati.error ?? "numeri non leggibili" });
          return;
        }
        setPersa({
          caricamento: false,
          file: dati.file,
          righe: dati.righe,
          elementi: dati.elementi,
          revisioni: dati.revisioni,
          obiezioni: dati.obiezioni,
          autori: dati.autori ?? [],
          storicaDal: dati.storicaDal,
          storicaAl: dati.storicaAl,
        });
      } catch (e) {
        if (vivo) setPersa({ caricamento: false, errore: e instanceof Error ? e.message : "errore di rete" });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [confermaElimina, caso.id]);

  const data = (iso: string | null) => (iso ? new Date(iso).toLocaleString("it-IT", { timeZone: "UTC" }) + " UTC" : "—");

  return (
    <div className="dettaglio">
      <div className="dettaglio-testa">
        <p className="occhiello">caso scelto</p>
        <h3>{caso.titolo ?? caso.nome}</h3>
        <p className="dettaglio-file">
          <code>{caso.file}</code> {aperto && <span className="dettaglio-aperto">· aperto nel tool</span>}
        </p>
      </div>

      {caso.errore ? (
        <p className="editor-esito ko">
          Il file non parsa{caso.errore.line ? ` (riga ${caso.errore.line})` : ""}: {caso.errore.message}
          {caso.errore.hint ? ` ${caso.errore.hint}` : ""}
        </p>
      ) : (
        <dl className="dettaglio-numeri">
          <div>
            <dt>elementi</dt>
            <dd>{caso.elementi}</dd>
          </div>
          {caso.profilo === "filosofia" ? (
            <>
              <div>
                <dt>relazioni</dt>
                <dd>{caso.relazioni ?? 0}</dd>
              </div>
              <div>
                <dt>rilievi strutturali</dt>
                <dd>{caso.rilieviStrutturali ?? 0}</dd>
              </div>
              <div>
                <dt>promemoria</dt>
                <dd>{caso.promemoria ?? 0}</dd>
              </div>
              <div>
                <dt>obiezioni nella teoria</dt>
                <dd>{caso.obiezioniTeoriche ?? 0}</dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt>reperti</dt>
                <dd>{caso.reperti}</dd>
              </div>
              <div>
                <dt>stantii</dt>
                <dd>{caso.stantii}</dd>
              </div>
            </>
          )}
          <div>
            <dt>revisioni</dt>
            <dd>{caso.revisioni}</dd>
          </div>
          <div>
            <dt>obiezioni degli utenti</dt>
            <dd>{caso.obiezioni}</dd>
          </div>
        </dl>
      )}

      <div className="dettaglio-azioni">
        <button className="primary" onClick={() => onApri(caso.id)}>
          {aperto ? "torna al caso" : "apri nel tool"}
        </button>
      </div>

      <section className="dettaglio-sezione">
        <h4>spostare</h4>
        <div className="dettaglio-riga">
          <select value={destinazione} onChange={(e) => setDestinazione(e.target.value)} aria-label="cartella di destinazione">
            <option value="">radice del catalogo</option>
            {cartelle.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            disabled={occupato || destinazione === caso.cartella}
            onClick={() => onSposta(caso.id, destinazione)}
            title={destinazione === caso.cartella ? "il caso è già in questa cartella" : undefined}
          >
            sposta
          </button>
        </div>
        <p className="meta">
          Lo spostamento porta con sé il file, {quante(caso.revisioni ?? 0, "revisione", "revisioni")} dello storico e{" "}
          {quante(caso.obiezioni ?? 0, "obiezione", "obiezioni")} raccolte. L&apos;identificatore cambia con la cartella: da{" "}
          <code>{caso.id}</code> a <code>{destinazione === "" ? caso.nome : `${destinazione}/${caso.nome}`}</code>.
        </p>
      </section>

      <section className="dettaglio-sezione">
        <h4>rinominare</h4>
        <div className="dettaglio-riga">
          <input value={nome} onChange={(e) => setNome(e.target.value)} aria-label="nuovo nome del caso" />
          <button disabled={occupato || nome.trim() === "" || nome === caso.nome} onClick={() => onRinomina(caso.id, nome)}>
            rinomina
          </button>
        </div>
        {caso.cartella !== "" && (
          <div className="dettaglio-riga">
            <span className="meta">
              oppure la cartella <code>{caso.cartella}</code>:
            </span>
            <button
              disabled={occupato}
              onClick={() => {
                const ultimo = caso.cartella.slice(caso.cartella.lastIndexOf("/") + 1);
                const nuovo = window.prompt(`Nuovo nome della cartella «${caso.cartella}»`, ultimo);
                if (nuovo && nuovo.trim() && nuovo !== ultimo) onRinominaCartella(caso.cartella, nuovo.trim());
              }}
            >
              rinomina la cartella
            </button>
          </div>
        )}
      </section>

      <section className="dettaglio-sezione dettaglio-rimozione">
        <h4>togliere dal catalogo</h4>
        <p className="meta">Due strade diverse, e la scelta è tua: l&apos;archivio conserva, l&apos;eliminazione no.</p>

        <div className="dettaglio-riga">
          <button onClick={() => setConfermaArchivio((v) => !v)} className={confermaArchivio ? "primary" : ""}>
            archivia
          </button>
          <button onClick={() => setConfermaElimina((v) => !v)} className={`pericolo ${confermaElimina ? "attivo" : ""}`}>
            elimina definitivamente
          </button>
        </div>

        {confermaArchivio && (
          <div className="conferma" role="alertdialog" aria-label="conferma dell'archiviazione">
            <p>
              Archiviare <code>{caso.file}</code>? Il caso esce dal catalogo e va in <code>cases/superati/</code>, con{" "}
              {quante(caso.revisioni ?? 0, "la sua revisione", "le sue {n} revisioni")} e{" "}
              {quante(caso.obiezioni ?? 0, "la sua obiezione", "le sue {n} obiezioni")}. Non è una cancellazione: resta sul disco e
              si può recuperare.
            </p>
            <div className="conferma-azioni">
              <button className="primary" disabled={occupato} onClick={() => onArchivia(caso.id)}>
                sì, archivia
              </button>
              <button disabled={occupato} onClick={() => setConfermaArchivio(false)}>
                annulla
              </button>
            </div>
          </div>
        )}

        {confermaElimina && (
          <div className="conferma pericolo" role="alertdialog" aria-label="conferma dell'eliminazione">
            {!persa || persa.caricamento ? (
              <p className="meta">leggo dal disco che cosa sparisce…</p>
            ) : "errore" in persa ? (
              <p className="editor-esito ko">{persa.errore}</p>
            ) : (
              <>
                <p>Eliminare definitivamente <code>{persa.file}</code>? Spariscono, senza possibilità di recupero:</p>
                <ul className="conferma-numeri">
                  <li>
                    il file del caso, <strong>{persa.righe} righe</strong> e {persa.elementi} elementi;
                  </li>
                  <li>
                    {persa.revisioni === 0 ? (
                      <>nessuna revisione nello storico;</>
                    ) : (
                      <>
                        <strong>
                          {persa.revisioni} {persa.revisioni === 1 ? "revisione" : "revisioni"}
                        </strong>{" "}
                        nello storico, dall&apos;ultima del {data(persa.storicaAl)} alla prima del {data(persa.storicaDal)};
                      </>
                    )}
                  </li>
                  <li>
                    {persa.obiezioni === 0 ? (
                      <>nessuna obiezione raccolta su questo caso.</>
                    ) : (
                      <>
                        <strong>
                          {persa.obiezioni} {persa.obiezioni === 1 ? "obiezione" : "obiezioni"}
                        </strong>{" "}
                        {persa.obiezioni === 1 ? "raccolta" : "raccolte"} su questo caso
                        {persa.autori.length ? ` (${persa.autori.join(", ")})` : ""}.
                      </>
                    )}
                  </li>
                </ul>
                {persa.obiezioni > 0 ? (
                  <p className="conferma-ricerca">
                    Le obiezioni non sono un allegato del caso: sono i dati di ricerca che hai raccolto su questo ragionamento. Se
                    elimini, {persa.obiezioni === 1 ? "quel rilievo scritto da una persona" : "quei rilievi scritti da persone"} non{" "}
                    {persa.obiezioni === 1 ? "si può ricostruire" : "si possono ricostruire"}. Per conservarli, archivia il caso invece
                    di eliminarlo: esce dal catalogo e le obiezioni restano sul disco.
                  </p>
                ) : (
                  <p className="meta">
                    Su questo caso non ci sono obiezioni raccolte: quello che sparisce è il testo e le sue revisioni.
                  </p>
                )}
                {persa.revisioni > 0 && persa.obiezioni > 0 && (
                  <p className="conferma-ricerca">
                    Scrivendo «elimina» confermi di perdere sia le revisioni sia {persa.obiezioni === 1 ? "l'obiezione" : "le obiezioni"}.
                  </p>
                )}
                <label className="conferma-parola">
                  <span>
                    scrivi <code>elimina</code> per confermare
                  </span>
                  <input value={parola} onChange={(e) => setParola(e.target.value)} autoFocus aria-label="parola di conferma" />
                </label>
                <div className="conferma-azioni">
                  <button
                    className="pericolo"
                    disabled={occupato || parola.trim().toLowerCase() !== "elimina"}
                    onClick={() => onElimina(caso.id, parola, { revisioni: persa.revisioni, obiezioni: persa.obiezioni })}
                  >
                    elimina definitivamente
                  </button>
                  <button disabled={occupato} onClick={() => setConfermaElimina(false)}>
                    annulla
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
