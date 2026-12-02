"use client";

// Il pannello centrale: il codice.
//
// Il ragionamento si legge e si scrive nella sua forma testuale, riga per riga,
// con l'evidenziazione del linguaggio.
//
// In lettura, le righe che appartengono a un elemento sono cliccabili: un clic
// seleziona quell'elemento e il pannello destro si dispone attorno a lui. Quando
// la selezione arriva da fuori (outline, reperto, riferimento), l'editor porta
// l'elemento in vista.
//
// In modifica, il testo vive in un textarea trasparente sopra la colorazione,
// come nella versione precedente: si scrive in memoria e si verifica con lo
// stesso parser della lettura.
//
// La bozza si può salvare sul file del caso. Il salvataggio passa dal server,
// che rifiuta il testo che non parsa e il file cambiato altrove; qui restano il
// pulsante, la conferma (quale file, quante righe cambiano) e lo stato
// («modifiche non salvate», «salvato», «rifiutato e perché»).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Ragionamento, Report } from "@ragio/core";
import {
  NATURA_LABEL,
  DIMENSIONE_CARATTERE,
  DIMENSIONI,
  DIMENSIONE_LABEL,
  analyzePhilosophy,
  highlight,
  parse,
  print,
} from "@ragio/core";
import { conteggioDiff, diffRighe } from "../lib/diff";
import type { Icone } from "../lib/icone";
import { iconePredefinite } from "../lib/icone";
import { GRUPPI_FILOSOFICI } from "../lib/gruppi-filosofia";
import IconaDimensione from "./IconaDimensione";
import RevisioniPanel from "./RevisioniPanel";
import PhilosophyGrid from "./PhilosophyGrid";

type StatoSalvataggio =
  | { tipo: "pulito" }
  | { tipo: "sporco" }
  | { tipo: "salvato"; revisione: string | null; righe: number }
  | { tipo: "nessuna-modifica" }
  | { tipo: "rifiutato"; motivo: string; messaggio: string; dettaglio?: string; giaSpiegato?: boolean }
  | { tipo: "errore"; messaggio: string };

interface Props {
  source: string;
  /** impronta del testo su disco che il client ha letto: base del salvataggio */
  impronta?: string | null;
  intervalli: Map<string, { da: number; a: number }>;
  selezione: string | null;
  onSeleziona: (id: string) => void;
  caso?: Ragionamento;
  casoId?: string | null;
  file?: string | null;
  report?: Report;
  avvisi?: string[];
  solaLettura?: boolean;
  /** cambia a ogni clic sull'outline o su un reperto: serve a ripetere il salto
      anche quando si riclicca l'elemento già selezionato */
  saltoNonce?: number;
  /** dopo un salvataggio o un ripristino: la vista si riallinea al disco */
  onSalvato?: () => void;
  /** il caso è appena stato creato o caricato: si apre già in modifica */
  modificaIniziale?: boolean;
  /** le icone scelte: la legenda del pannello centrale le riflette */
  icone?: Icone;
}

const CARATTERE_CLASSE: Record<string, string> = {
  descrittiva: "descr",
  modale: "modale",
  normativa: "norma",
  prescrittiva: "prescr",
};

type Esito =
  | { tipo: "ok"; elementi: number; testo: string; avvisi: string[] }
  | { tipo: "ko"; messaggio: string; riga: number; hint?: string }
  | null;

export default function CodePanel({
  source,
  impronta = null,
  intervalli,
  selezione,
  onSeleziona,
  caso,
  casoId = null,
  file,
  report,
  avvisi = [],
  solaLettura,
  saltoNonce = 0,
  onSalvato,
  modificaIniziale = false,
  icone,
}: Props) {
  const [modo, setModo] = useState<"lettura" | "modifica">(modificaIniziale ? "modifica" : "lettura");
  const [vista, setVista] = useState<"testo" | "griglia">("testo");
  const [bozza, setBozza] = useState(source);
  const [esito, setEsito] = useState<Esito>(null);
  const [stato, setStato] = useState<StatoSalvataggio>({ tipo: "pulito" });
  const [conferma, setConferma] = useState<{ righe: number; aggiunte: number; rimosse: number } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [storicoAperto, setStoricoAperto] = useState(false);

  // Il testo che l'editor considera «il file»: parte dalla prop, e dopo un
  // salvataggio o un ripristino è quello che il server ha appena scritto. Non
  // segue la prop a ogni ridisegno, altrimenti un `router.refresh()` del
  // catalogo butterebbe fuori dalla modalità modifica.
  const [base, setBase] = useState(source);
  const [baseImpronta, setBaseImpronta] = useState<string | null>(impronta);

  // se cambia il caso aperto, la bozza torna al testo del file
  useEffect(() => {
    setBase(source);
    setBaseImpronta(impronta);
    setBozza(source);
    setEsito(null);
    setModo(modificaIniziale ? "modifica" : "lettura");
    setVista("testo");
    setStato({ tipo: "pulito" });
    setConferma(null);
    setStoricoAperto(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casoId]);

  // l'editor si apre in modifica quando il caso è stato appena creato o
  // caricato dal modale del catalogo: è il passo che Giuseppe ha chiesto
  // («dopo la creazione il caso si apre nel tool e si entra in modifica»)
  useEffect(() => {
    if (modificaIniziale) setModo("modifica");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modificaIniziale]);

  const testo = modo === "modifica" ? bozza : base;
  const righe = useMemo(() => testo.split("\n"), [testo]);
  const sporco = bozza !== base;

  // il server manda un testo nuovo (ricarica, salvataggio da un'altra finestra)
  // mentre qui non c'è lavoro in sospeso: si adotta quello, senza perdere nulla
  useEffect(() => {
    if (source === base) {
      if (impronta && impronta !== baseImpronta) setBaseImpronta(impronta);
      return;
    }
    if (bozza === base) {
      setBase(source);
      setBozza(source);
      setBaseImpronta(impronta);
      setEsito(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, impronta]);

  // riga -> elemento (solo in lettura: in modifica il testo non è più quello del caso)
  const rigaElemento = useMemo(() => {
    const m = new Map<number, string>();
    if (modo === "modifica") return m;
    for (const [id, r] of intervalli) {
      for (let n = r.da; n <= Math.min(r.a, righe.length); n++) m.set(n, id);
    }
    return m;
  }, [intervalli, righe.length, modo]);

  // overlay dell'editor in modifica
  const preRef = useRef<HTMLPreElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const guscioRef = useRef<HTMLDivElement>(null);
  const numeriRef = useRef<HTMLDivElement>(null);
  const contenitore = useRef<HTMLDivElement>(null);
  const righeBozza = useMemo(() => bozza.split("\n"), [bozza]);
  const [altezzeRigheEditor, setAltezzeRigheEditor] = useState<number[]>([]);
  const righeColorate = useMemo(() => {
    const righe: { cls: string; text: string }[][] = [[]];
    for (const token of highlight(bozza)) {
      const segmenti = token.text.split("\n");
      segmenti.forEach((text, index) => {
        if (text) righe[righe.length - 1].push({ cls: token.cls, text });
        if (index < segmenti.length - 1) righe.push([]);
      });
    }
    return righe;
  }, [bozza]);
  const [saltoAvviso, setSaltoAvviso] = useState<string | null>(null);

  // la bozza serve al salto, ma una lettura dentro la callback non deve far
  // rieseguire l'effetto a ogni battuta: altrimenti scrivere riporterebbe il
  // cursore sull'elemento selezionato a ogni carattere
  const bozzaRef = useRef(bozza);
  bozzaRef.current = bozza;

  const sincronizza = useCallback(() => {
    const g = guscioRef.current;
    const a = areaRef.current;
    if (!g || !a) return;
    g.style.setProperty("--editor-sx", `${a.scrollLeft}px`);
    g.style.setProperty("--editor-sy", `${a.scrollTop}px`);
  }, []);

  const misuraRigheEditor = useCallback(() => {
    const righe = preRef.current?.querySelectorAll<HTMLElement>("[data-editor-riga]");
    if (!righe) return;
    const altezze = Array.from(righe, (riga) => riga.getBoundingClientRect().height);
    setAltezzeRigheEditor((precedenti) =>
      altezze.length === precedenti.length &&
      altezze.every((altezza, indice) => Math.abs(altezza - precedenti[indice]) < 0.5)
        ? precedenti
        : altezze
    );
  }, []);

  useLayoutEffect(() => {
    if (modo !== "modifica") return;
    misuraRigheEditor();
    const guscio = guscioRef.current;
    if (!guscio) return;
    const osservatore = new ResizeObserver(misuraRigheEditor);
    osservatore.observe(guscio);
    return () => osservatore.disconnect();
  }, [bozza, modo, misuraRigheEditor]);

  // riga di un elemento nel testo attualmente in scrittura.
  // La bozza può non parsare (o non contenere più l'elemento): per questo non
  // uso l'albero del caso ma cerco la dichiarazione «elemento <id> ::» nel
  // testo, che è la stessa forma che l'editor mostra.
  const rigaNellaBozza = useCallback((id: string): { riga: number; da: number; a: number } | null => {
    const t = bozzaRef.current;
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|\\n)([ \\t]*elemento[ \\t]+(${esc}))(?=[ \\t]*::)`, "g");
    for (let m = re.exec(t); m; m = re.exec(t)) {
      const inizioRiga = m.index + m[1].length;
      const da = inizioRiga + m[2].length - id.length;
      let riga = 1;
      for (let i = 0; i < da; i++) if (t.charCodeAt(i) === 10) riga++;
      return { riga, da, a: da + id.length };
    }
    return null;
  }, []);

  // Scrolla il solo textarea fino alla riga e ci mette il cursore. Il livello
  // colorato e la colonna dei numeri seguono perché condividono --editor-sy.
  const portaInVista = useCallback(
    (riga: number) => {
      const a = areaRef.current;
      if (!a) return;
      const cs = window.getComputedStyle(a);
      const alt = parseFloat(cs.lineHeight) || 13 * 1.65;
      const padT = parseFloat(cs.paddingTop) || 0;
      const primaRiga = altezzeRigheEditor
        .slice(0, riga - 1)
        .reduce((totale, altezza) => totale + altezza, 0);
      // qualche riga di contesto sopra, invece della riga incollata al bordo
      const margine = Math.min(4 * alt, Math.max(0, a.clientHeight - 3 * alt));
      const bersaglio = Math.max(0, padT + (primaRiga || (riga - 1) * alt) - margine);
      const applica = () => {
        if (Math.abs(a.scrollTop - bersaglio) > 0.5) a.scrollTop = bersaglio;
        if (a.scrollLeft !== 0) a.scrollLeft = 0;
        sincronizza();
      };
      applica();
      requestAnimationFrame(applica);
    },
    [altezzeRigheEditor, sincronizza]
  );

  // l'elemento selezionato si porta in vista: in lettura scorrendo la vista, in
  // modifica spostando il textarea (che è l'unico strato che scorre) e il cursore.
  useEffect(() => {
    if (!selezione) return;
    if (modo === "lettura" && vista === "griglia") return;
    if (modo === "modifica") {
      const r = rigaNellaBozza(selezione);
      const a = areaRef.current;
      if (!r) {
        setSaltoAvviso(`«${selezione}» non è più nel testo in bozza: nessun salto`);
        return;
      }
      setSaltoAvviso(null);
      if (!a) return;
      a.focus({ preventScroll: true });
      // il cursore sull'id: si vede dove si è arrivati e si scrive subito lì
      a.setSelectionRange(r.da, r.a);
      portaInVista(r.riga);
      return;
    }
    setSaltoAvviso(null);
    const r = intervalli.get(selezione);
    if (!r) return;
    const el = contenitore.current?.querySelector<HTMLElement>(`[data-riga="${r.da}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [selezione, saltoNonce, intervalli, modo, vista, rigaNellaBozza, portaInVista]);

  // il textarea può scorrere da solo (battuta in fondo, frecce, incolla): oltre
  // all'evento `scroll`, ricopio la posizione dopo ogni ridisegno e un giro di
  // animazione dopo, per catturare lo scroll che arriva a ridisegno avvenuto.
  useEffect(() => {
    sincronizza();
    const id = requestAnimationFrame(sincronizza);
    return () => cancelAnimationFrame(id);
  }, [bozza, modo]);

  const verifica = () => {
    const r = parse(bozza);
    if (!r.ok) {
      setEsito({ tipo: "ko", messaggio: r.errore.message, riga: r.errore.line, hint: r.errore.hint });
      return;
    }
    setEsito({
      tipo: "ok",
      elementi: r.ragionamento.elementi.length,
      testo: print(r.ragionamento),
      avvisi: r.avvisi.map((warning) => warning.message),
    });
  };

  // ---- salvataggio ------------------------------------------------------
  // due passi: il pulsante non scrive, chiede la conferma mostrando quale file
  // si tocca e quante righe cambiano; solo «sì, salva» chiama il server.

  const chiediConferma = () => {
    if (!casoId) return;
    const p = parse(bozza);
    if (!p.ok) {
      setStato({
        tipo: "rifiutato",
        motivo: "non-parsabile",
        messaggio: p.errore.message,
        dettaglio: `riga ${p.errore.line}${p.errore.hint ? ` · ${p.errore.hint}` : ""}`,
      });
      setConferma(null);
      return;
    }
    const c = conteggioDiff(diffRighe(base, bozza));
    setConferma({ righe: base === "" ? 0 : base.split("\n").length, aggiunte: c.aggiunte, rimosse: c.rimosse });
    setStato({ tipo: "sporco" });
  };

  const salva = async () => {
    if (!casoId || !baseImpronta) return;
    setSalvando(true);
    setStato({ tipo: "sporco" });
    try {
      const res = await fetch("/api/casi/salva", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: casoId, contenuto: bozza, improntaAttesa: baseImpronta }),
      });
      const dati = await res.json();
      setConferma(null);
      if (!res.ok || !dati.ok) {
        const conflitto = dati.motivo === "conflitto";
        setStato({
          tipo: "rifiutato",
          motivo: String(dati.motivo ?? "errore"),
          messaggio: String(dati.messaggio ?? dati.error ?? "salvataggio rifiutato"),
          dettaglio: dati.riga ? `riga ${dati.riga}${dati.hint ? ` · ${dati.hint}` : ""}` : undefined,
          giaSpiegato: conflitto,
        });
        return;
      }
      if (dati.stato === "nessuna-modifica") {
        setStato({ tipo: "nessuna-modifica" });
        setBase(bozza);
        return;
      }
      setBase(bozza);
      setBaseImpronta(dati.impronta);
      setStato({ tipo: "salvato", revisione: dati.revisione?.id ?? null, righe: dati.righe });
      onSalvato?.();
    } catch (e) {
      setStato({ tipo: "errore", messaggio: e instanceof Error ? e.message : "errore di rete" });
    } finally {
      setSalvando(false);
    }
  };

  // chiamata dal pannello delle revisioni dopo un ripristino riuscito
  const applicaRipristino = useCallback((testo: string, nuovaImpronta: string) => {
    setBase(testo);
    setBaseImpronta(nuovaImpronta);
    setBozza(testo);
    setEsito(null);
    setStato({ tipo: "salvato", revisione: null, righe: testo === "" ? 0 : testo.split("\n").length });
    onSalvato?.();
  }, [onSalvato]);

  const byId = new Map((caso?.elementi ?? []).map((e) => [e.id, e]));
  const analisiFilosofica = caso?.profilo === "filosofia" ? analyzePhilosophy(caso) : [];
  const rilieviStrutturali = analisiFilosofica.filter((finding) => finding.category === "strutturale").length;
  const promemoriaFilosofici = analisiFilosofica.filter((finding) => finding.category === "promemoria").length;
  const obiezioniTeoriche = caso?.profilo === "filosofia"
    ? caso.elementi.filter((element) => element.natura === "obiezione").length
    : 0;
  const stantii = new Set(
    (report?.stantii ?? []).map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""))
  );

  return (
    <div className="codice">
      <header className="codice-testa">
        <div className="codice-fascia">
          <span className="file-nome">{file ?? "nessun file"}</span>
          {caso?.titolo && <span className="codice-titolo">{caso.titolo}</span>}
          {!solaLettura && (
            <div className="schede" style={{ marginLeft: "auto" }}>
              <button
                className={`selettore-vista${modo === "lettura" ? " primary" : ""}`}
                aria-pressed={modo === "lettura"}
                aria-label="modalità lettura"
                title="modalità lettura"
                onClick={() => setModo("lettura")}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M2.5 4.5c2.6-.9 5.1-.6 7.5.8v11c-2.4-1.4-4.9-1.7-7.5-.8z" />
                  <path d="M17.5 4.5c-2.6-.9-5.1-.6-7.5.8v11c2.4-1.4 4.9-1.7 7.5-.8z" />
                </svg>
              </button>
              <button
                className={`selettore-vista${modo === "modifica" ? " primary" : ""}`}
                aria-pressed={modo === "modifica"}
                aria-label="modalità modifica"
                title="modalità modifica"
                onClick={() => {
                  setModo("modifica");
                  setVista("testo");
                }}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m3 14.5-.8 3.3 3.3-.8L16.8 5.7a1.8 1.8 0 0 0-2.5-2.5z" />
                  <path d="m12.8 4.7 2.5 2.5" />
                </svg>
              </button>
            </div>
          )}
          {caso?.profilo === "filosofia" && modo === "lettura" && (
            <div className="schede" style={{ marginLeft: solaLettura ? "auto" : undefined }}>
              <button
                className={`selettore-vista${vista === "testo" ? " primary" : ""}`}
                aria-pressed={vista === "testo"}
                aria-label="vista testo"
                title="vista testo"
                onClick={() => setVista("testo")}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 4.5h14M3 8h14M3 11.5h9M3 15h12" />
                </svg>
              </button>
              <button
                className={`selettore-vista${vista === "griglia" ? " primary" : ""}`}
                aria-pressed={vista === "griglia"}
                aria-label="vista griglia"
                title="vista griglia"
                onClick={() => setVista("griglia")}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <rect x="2.5" y="2.5" width="6" height="6" />
                  <rect x="11.5" y="2.5" width="6" height="6" />
                  <rect x="2.5" y="11.5" width="6" height="6" />
                  <rect x="11.5" y="11.5" width="6" height="6" />
                </svg>
              </button>
            </div>
          )}
        </div>
        <div className="codice-meta">
          {caso && <span>{caso.elementi.length} elementi</span>}
          {caso?.profilo === "filosofia" && (
            <>
              <span>{caso.relazioniFilosofiche?.length ?? 0} relazioni</span>
              <span>{rilieviStrutturali} rilievi strutturali</span>
              <span>{promemoriaFilosofici} promemoria</span>
              <span>{obiezioniTeoriche} obiezioni nella teoria</span>
            </>
          )}
          {caso?.profilo !== "filosofia" && caso && <span>{caso.interessati.length} portatori di interesse</span>}
          {caso?.profilo !== "filosofia" && report && <span>{report.stantii.length} stantii</span>}
          {caso?.profilo !== "filosofia" && report && (
            <span>
              {report.lacune.length + report.fallacie.length + report.difetti.length + report.sospetti.length}{" "}
              reperti
            </span>
          )}
          {solaLettura && <span className="ko">sola lettura: il file non parsa</span>}
        </div>
        {caso?.decisore && <p className="codice-decisore">decide: {caso.decisore.nome}</p>}
        {caso?.caso && (
          <p className="codice-caso">
            {caso.profilo === "filosofia" ? "ambito: " : ""}
            {caso.caso}
          </p>
        )}
        {avvisi.length > 0 && (
          <ul className="avvisi">
            {avvisi.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        )}
        <div
          className="codice-legenda"
          aria-label={caso?.profilo === "filosofia" ? "raggruppamento orientativo degli elementi filosofici" : "il carattere epistemico delle cinque dimensioni"}
        >
          {caso?.profilo === "filosofia"
            ? GRUPPI_FILOSOFICI.map((gruppo) => (
                <span key={gruppo.id} className="legenda-voce">
                  <IconaDimensione
                    dimensione={gruppo.dimensioneIcona}
                    icona={(icone ?? iconePredefinite())[gruppo.dimensioneIcona]}
                    decorativa
                  />
                  <span className="legenda-nome">{gruppo.nome}</span>
                </span>
              ))
            : DIMENSIONI.map((d) => (
                <span key={d} className="legenda-voce">
                  <IconaDimensione dimensione={d} icona={(icone ?? iconePredefinite())[d]} decorativa />
                  <span className="legenda-nome">{DIMENSIONE_LABEL[d]}</span>
                  <span className={`carattere ${CARATTERE_CLASSE[DIMENSIONE_CARATTERE[d]] ?? ""}`}>
                    {DIMENSIONE_CARATTERE[d]}
                  </span>
                </span>
              ))}
        </div>
      </header>

      {storicoAperto && casoId ? (
        <RevisioniPanel
          casoId={casoId}
          improntaFile={baseImpronta}
          source={base}
          file={file ?? null}
          onChiudi={() => setStoricoAperto(false)}
          onRipristinata={applicaRipristino}
        />
      ) : modo === "modifica" ? (
        <>
          <div className="codice-scorri editor-scorri">
            <div className="editor-guscio" ref={guscioRef}>
              <div className="editor-numeri" aria-hidden="true" ref={numeriRef}>
                <div>
                  {righeBozza.map((_, i) => (
                    <span
                      key={i}
                      style={
                        altezzeRigheEditor[i]
                          ? { height: `${altezzeRigheEditor[i]}px` }
                          : undefined
                      }
                      className={
                        esito?.tipo === "ko" && esito.riga === i + 1 ? "numero-riga-ko" : undefined
                      }
                    >
                      {i + 1}
                    </span>
                  ))}
                </div>
              </div>
              <pre ref={preRef} aria-hidden="true">
                {righeColorate.map((riga, i) => (
                  <div className="editor-riga-colorata" data-editor-riga key={i}>
                    {riga.map((token, indice) => (
                      <span key={indice} className={`tok-${token.cls}`}>
                        {token.text}
                      </span>
                    ))}
                  </div>
                ))}
              </pre>
              <textarea
                ref={areaRef}
                value={bozza}
                onChange={(e) => {
                  setBozza(e.target.value);
                  setConferma(null);
                  if (stato.tipo !== "sporco") setStato({ tipo: "sporco" });
                }}
                onScroll={sincronizza}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                wrap="soft"
                aria-label="testo del ragionamento nel linguaggio ragio"
              />
            </div>
          </div>
          <div className="editor-barra">
            <button onClick={verifica}>verifica</button>
            {esito?.tipo === "ok" && (
              <button onClick={() => setBozza(esito.testo)}>porta alla forma canonica</button>
            )}
            <button
              onClick={() => {
                setBozza(base);
                setEsito(null);
                setConferma(null);
                setStato({ tipo: "pulito" });
              }}
            >
              ripristina il file
            </button>
            <span className="editor-barra-sep" aria-hidden="true" />
            <button
              className={sporco ? "primary" : ""}
              onClick={chiediConferma}
              disabled={!casoId || !baseImpronta || salvando || !sporco}
              title={sporco ? "scrive la bozza nel file del caso" : "nessuna modifica da salvare"}
            >
              salva
            </button>
            <button
              className={storicoAperto ? "primary" : ""}
              onClick={() => setStoricoAperto(true)}
              disabled={!casoId}
              title="le versioni conservate di questo caso"
            >
              revisioni
            </button>
            {saltoAvviso && (
              <span className="editor-avviso-salto" role="status">
                {saltoAvviso}
              </span>
            )}
            <span className={`meta stato-salvataggio ${stato.tipo}`} role="status">
              {stato.tipo === "pulito" && "nessuna modifica non salvata"}
              {stato.tipo === "sporco" && (sporco ? "modifiche non salvate" : "nessuna modifica non salvata")}
              {stato.tipo === "salvato" &&
                `salvato nel file${stato.revisione ? ` · versione precedente conservata come ${stato.revisione}` : ""}`}
              {stato.tipo === "nessuna-modifica" && "il file era già identico alla bozza"}
              {stato.tipo === "errore" && `salvataggio non riuscito: ${stato.messaggio}`}
              {stato.tipo === "rifiutato" && `salvataggio rifiutato: ${stato.motivo}`}
            </span>
          </div>
          {conferma && (
            <div className="conferma barra-conferma" role="alertdialog" aria-label="conferma del salvataggio">
              <p>
                Sovrascrivere <code>{file ?? casoId}</code> con la bozza? La versione su disco (
                {conferma.righe} righe) sarà prima conservata nello storico.
              </p>
              <p className="meta">
                {conferma.aggiunte === 0 && conferma.rimosse === 0
                  ? "nessuna riga cambia: il salvataggio sarebbe identico al file"
                  : `${conferma.aggiunte} ${conferma.aggiunte === 1 ? "riga aggiunta" : "righe aggiunte"}, ${conferma.rimosse} ${conferma.rimosse === 1 ? "riga rimossa" : "righe rimosse"}`}
              </p>
              <div className="conferma-azioni">
                <button className="primary" onClick={salva} disabled={salvando}>
                  {salvando ? "salvo…" : "sì, salva"}
                </button>
                <button onClick={() => setConferma(null)} disabled={salvando}>
                  annulla
                </button>
              </div>
            </div>
          )}
          {stato.tipo === "rifiutato" && (
            <p className="editor-esito ko barra-esito" role="alert">
              salvataggio rifiutato: {stato.messaggio}
              {stato.dettaglio ? ` (${stato.dettaglio})` : ""}
              {stato.giaSpiegato ? "" : ` Nessuna scrittura è avvenuta${
                stato.motivo === "non-parsabile"
                  ? ": un caso che non parsa non entra nel catalogo."
                  : "."
              }`}
            </p>
          )}
          {stato.tipo === "salvato" && (
            <p className="editor-esito ok barra-esito" role="status">
              bozza scritta in <code>{file ?? casoId}</code>: {stato.righe} righe.
              {stato.revisione
                ? ` La versione precedente è nello storico come ${stato.revisione}.`
                : ""}
            </p>
          )}
          {esito?.tipo === "ok" && (
            <p className="editor-esito ok barra-esito">
              il testo si legge: {esito.elementi} elementi
              {caso?.profilo === "filosofia" ? " nel profilo filosofico." : " in cinque dimensioni."} La forma canonica è
              stabile (testo → albero → testo non cambia nulla).
              {esito.avvisi.map((warning, index) => <span key={index}> {warning}</span>)}
            </p>
          )}
          {esito?.tipo === "ko" && (
            <p className="editor-esito ko barra-esito">
              {esito.messaggio}
              {esito.hint ? ` ${esito.hint}` : ""}
            </p>
          )}
        </>
      ) : (
        caso?.profilo === "filosofia" && vista === "griglia" ? (
          <PhilosophyGrid
            caso={caso}
            selezione={selezione}
            onSeleziona={onSeleziona}
            icone={icone ?? iconePredefinite()}
          />
        ) : <div className="codice-scorri" ref={contenitore}>
          <pre className="codice-testo">
            {righe.map((testoRiga, i) => {
              const n = i + 1;
              const elId = rigaElemento.get(n);
              const e = elId ? byId.get(elId) : undefined;
              const attiva = elId && elId === selezione;
              const tokens = highlight(testoRiga);
              const classi = [
                "riga",
                elId ? "riga-elemento" : "",
                attiva ? "riga-attiva" : "",
                elId && stantii.has(elId) ? "riga-stantia" : "",
                e ? `riga-${e.dimensione}` : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div
                  key={n}
                  className={classi}
                  data-riga={n}
                  onClick={elId ? () => onSeleziona(elId) : undefined}
                  role={elId ? "button" : undefined}
                  tabIndex={elId ? 0 : undefined}
                  onKeyDown={
                    elId
                      ? (ev) => {
                          if (ev.key === "Enter" || ev.key === " ") {
                            ev.preventDefault();
                            onSeleziona(elId);
                          }
                        }
                      : undefined
                  }
                  title={e ? `${e.id} · ${NATURA_LABEL[e.natura]}` : undefined}
                >
                  <span className="riga-num" aria-hidden="true">
                    {n}
                  </span>
                  <span className="riga-contenuto">
                    {tokens.length === 0 ? (
                      "\u00a0"
                    ) : (
                      tokens.map((t, k) => (
                        <span key={k} className={`tok-${t.cls}`}>
                          {t.text}
                        </span>
                      ))
                    )}
                  </span>
                </div>
              );
            })}
          </pre>
        </div>
      )}
    </div>
  );
}
