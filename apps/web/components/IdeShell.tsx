"use client";

// Il guscio a tre pannelli, in stile IDE.
//
//   sinistra  l'outline del caso aperto, e il pulsante che apre il catalogo
//   centro    il codice nel linguaggio ragio, con evidenziazione sintattica
//   destra    la struttura contestuale all'elemento selezionato
//
// Lo stato che conta è la selezione: un clic nell'editor, nell'outline o in un
// reperto del pannello destro cambia l'elemento, e il pannello destro si
// ridispone attorno a lui. La selezione vive anche nell'indirizzo (`?sel=`),
// così una vista si può citare.
//
// Il catalogo dei casi vive in un modale (`CatalogModal`): si apre sopra questo
// guscio e si chiude senza toccare né il caso aperto né la bozza dell'editor.
// La bozza si perde solo se cambia il caso, non se si guarda il catalogo.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Ragionamento, Report, Elemento, Dimensione } from "@ragio/core";
import { analyzePhilosophy, DIMENSIONI } from "@ragio/core";
import type { CatalogEntry } from "../lib/catalog";
import type { Objection } from "../lib/store";
import { iconePredefinite, type Icone, type Scarto } from "../lib/icone";
import CatalogPanel from "./CatalogPanel";
import CatalogModal from "./CatalogModal";
import CodePanel from "./CodePanel";
import StructurePanel from "./StructurePanel";

export type Selezione =
  | { tipo: "elemento"; id: string }
  | { tipo: "interessato"; id: string }
  | null;

interface Props {
  catalog: CatalogEntry[];
  casoId: string | null;
  file: string | null;
  source: string | null;
  /** impronta del testo su disco: è ciò che il salvataggio confronta */
  impronta: string | null;
  ragionamento: Ragionamento | null;
  errore: { line: number; message: string; hint?: string } | null;
  report: Report | null;
  objections: Objection[];
  storeError: string | null;
  titoli: Record<string, string>;
  avvisi: string[];
  selezioneIniziale: string | null;
  /** se il caso si deve aprire subito in modifica (creato o caricato dal modale) */
  modificaIniziale: boolean;
  /** le icone scelte per le dimensioni, lette dal server */
  iconeIniziali: Icone;
  /** i valori del file delle impostazioni che sono stati scartati */
  scartiIcone: Scarto[];
}

/** L'intervallo di righe di ciascun elemento, per mappare il testo sulla struttura. */
export function intervalliRighe(rag: Ragionamento): Map<string, { da: number; a: number }> {
  const m = new Map<string, { da: number; a: number }>();
  const ordinati = [...rag.elementi].sort((a, b) => a.line - b.line);
  for (let i = 0; i < ordinati.length; i++) {
    const e = ordinati[i];
    const fine = i + 1 < ordinati.length ? ordinati[i + 1].line - 1 : Number.MAX_SAFE_INTEGER;
    m.set(e.id, { da: e.line, a: fine });
  }
  return m;
}

export default function IdeShell({
  catalog,
  casoId,
  file,
  source,
  impronta,
  ragionamento,
  errore,
  report,
  objections: initial,
  storeError,
  titoli,
  avvisi,
  selezioneIniziale,
  modificaIniziale,
  iconeIniziali,
  scartiIcone,
}: Props) {
  const [objections, setObjections] = useState<Objection[]>(initial);
  const [catalogoAperto, setCatalogoAperto] = useState(false);
  const router = useRouter();

  // Le icone scelte: lo stato vive qui, la verità vive sul server.
  // La scelta si applica subito alla vista (ottimistica) e poi si manda al
  // server; se il server la rifiuta o non risponde, si torna al valore che il
  // server aveva — la vista non racconta una scelta che sul disco non c'è.
  // `scarti` dice i valori del file che non erano ammessi: la pagina li mostra
  // una volta, e non si perde in silenzio un'impostazione rotta.
  const [icone, setIcone] = useState<Icone>(iconeIniziali);
  const [scarti, setScarti] = useState<Scarto[]>(scartiIcone);
  const [scrivendoIcona, setScrivendoIcona] = useState<string | null>(null);
  const [erroreIcona, setErroreIcona] = useState<string | null>(null);

  // se il server manda un set diverso (dopo un refresh), lo si adotta: è la
  // verità del disco, e sovrascrive un'eventuale modifica locale superata
  useEffect(() => {
    setIcone(iconeIniziali);
  }, [iconeIniziali]);

  const cambiaIcona = useCallback(
    async (dimensione: Dimensione, icona: string) => {
      const precedente = icone[dimensione];
      if (precedente === icona) return;
      setErroreIcona(null);
      setScrivendoIcona(dimensione);
      setIcone((prec) => ({ ...prec, [dimensione]: icona }));
      try {
        const res = await fetch("/api/impostazioni/modifica", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ dimensione, icona }),
        });
        const dati = await res.json().catch(() => null);
        if (!res.ok || !dati?.ok) {
          throw new Error(dati?.error ?? "la scelta non è stata registrata");
        }
        // il server ha scritto le impostazioni complete: le si adotta
        if (dati.impostazioni?.icone) {
          setIcone(dati.impostazioni.icone);
          setScarti([]);
        }
      } catch (e) {
        // tornare indietro: la scelta non è arrivata al server
        setIcone((prec) => ({ ...prec, [dimensione]: precedente }));
        setErroreIcona(e instanceof Error ? e.message : "la scelta non è stata registrata");
      } finally {
        setScrivendoIcona(null);
      }
    },
    [icone]
  );

  const ripristinaIcone = useCallback(async () => {
    const precedente = icone;
    setErroreIcona(null);
    setScrivendoIcona("tutte");
    setIcone(iconePredefinite());
    try {
      const res = await fetch("/api/impostazioni/modifica", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ripristina: true }),
      });
      const dati = await res.json().catch(() => null);
      if (!res.ok || !dati?.ok) throw new Error(dati?.error ?? "il ripristino non è riuscito");
      if (dati.impostazioni?.icone) setIcone(dati.impostazioni.icone);
      setScarti([]);
    } catch (e) {
      setIcone(precedente);
      setErroreIcona(e instanceof Error ? e.message : "il ripristino non è riuscito");
    } finally {
      setScrivendoIcona(null);
    }
  }, [icone]);

  // dopo un salvataggio il catalogo e la struttura si rileggono dal disco: il
  // catalogo non ha cache, quindi basta ridisegnare la pagina dal server. Il
  // pannello centrale tiene la sua base già aggiornata e non perde il focus.
  const aggiorna = useCallback(() => {
    router.refresh();
  }, [router]);
  const [selezione, setSelezione] = useState<Selezione>(() => {
    if (!selezioneIniziale || !ragionamento) return null;
    if (ragionamento.elementi.some((e) => e.id === selezioneIniziale)) {
      return { tipo: "elemento", id: selezioneIniziale };
    }
    if (ragionamento.interessati.some((i) => i.id === selezioneIniziale)) {
      return { tipo: "interessato", id: selezioneIniziale };
    }
    return null;
  });

  // la selezione resta nell'indirizzo, e la si può aprire da fuori
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (casoId) url.searchParams.set("caso", casoId);
    if (selezione) url.searchParams.set("sel", selezione.id);
    else url.searchParams.delete("sel");
    window.history.replaceState(null, "", url.toString());
  }, [casoId, selezione]);

  const byId = useMemo(
    () => new Map((ragionamento?.elementi ?? []).map((e) => [e.id, e])),
    [ragionamento]
  );

  const intervalli = useMemo(
    () => (ragionamento ? intervalliRighe(ragionamento) : new Map<string, { da: number; a: number }>()),
    [ragionamento]
  );

  const elementoSelezionato: Elemento | null =
    selezione?.tipo === "elemento" ? byId.get(selezione.id) ?? null : null;

  const perDimensione = useMemo(() => {
    const m: Record<Dimensione, Elemento[]> = {
      reality: [],
      context: [],
      scenario: [],
      problem: [],
      decision: [],
    };
    for (const e of ragionamento?.elementi ?? []) m[e.dimensione].push(e);
    return m;
  }, [ragionamento]);

  const analisiFilosofica = useMemo(
    () => (ragionamento ? analyzePhilosophy(ragionamento) : []),
    [ragionamento]
  );

  const onObiezione = useCallback((o: Objection) => setObjections((prev) => [...prev, o]), []);

  const casoCorrente = useMemo(() => catalog.find((c) => c.id === casoId) ?? null, [catalog, casoId]);

  // aprire un caso dal catalogo: la selezione torna pulita, perché gli id
  // dell'editor non sono quelli del caso precedente. `restaAperto` serve a un
  // caso solo: quando si sposta *il caso aperto*, l'indirizzo deve seguirlo ma
  // il modale resta aperto, così l'utente vede l'esito e dove è finito il caso
  // invece di ritrovarsi la pagina cambiata senza spiegazione.
  const apriCaso = useCallback(
    (id: string, modifica: boolean, restaAperto = false) => {
      if (!restaAperto) setCatalogoAperto(false);
      setSelezione(null);
      const url = new URL(window.location.href);
      url.searchParams.set("caso", id);
      url.searchParams.delete("sel");
      if (modifica) url.searchParams.set("modo", "modifica");
      else url.searchParams.delete("modo");
      router.push(url.pathname + url.search);
    },
    [router]
  );

  const scegli = useCallback((s: Selezione) => {
    setSelezione(s);
  }, []);

  // un clic venuto da fuori (outline a sinistra, reperto o riferimento a
  // destra) chiede sempre il salto nel codice, anche se l'elemento era già
  // selezionato: il contatore lo segnala al pannello centrale
  const [saltoNonce, setSaltoNonce] = useState(0);
  const vaiA = useCallback((s: Selezione) => {
    setSelezione(s);
    if (s) setSaltoNonce((n) => n + 1);
  }, []);

  return (
    <div className="ide">
      {(erroreIcona || scarti.length > 0) && (
        <p className="icone-avviso" role="status">
          {erroreIcona
            ? `Icona non cambiata: ${erroreIcona}.`
            : `Nel file delle impostazioni c'erano valori non ammessi, sostituiti con l'icona predefinita: ${scarti
                .map((s) => (s.dimensione ? `${s.dimensione} (${s.motivo})` : s.motivo))
                .join("; ")}.`}
        </p>
      )}
      <aside className="pannello pannello-sinistro" aria-label="outline del caso aperto">
        <CatalogPanel
          catalog={catalog}
          casoId={casoId}
          casoCorrente={casoCorrente}
          ragionamento={ragionamento}
          report={report}
          perDimensione={perDimensione}
          selezione={selezione}
          onScegli={vaiA}
          onApriCatalogo={() => setCatalogoAperto(true)}
          icone={icone}
          onCambiaIcona={cambiaIcona}
          onRipristinaIcone={ripristinaIcone}
          scrivendoIcona={scrivendoIcona}
        />
      </aside>

      <section className="pannello pannello-centro" aria-label="codice del caso">
        {source === null ? (
          <div className="centro-vuoto">
            <p className="occhiello">nessun caso</p>
            <h1>il catalogo è vuoto</h1>
            <p>
              Non c&apos;è nessun documento <code>.ragio</code> nella cartella dei casi. Aggiungerne uno la
              fa comparire qui: il catalogo si legge dal disco, non dalla build.
            </p>
          </div>
        ) : errore ? (
          <div className="centro-vuoto">
            <p className="occhiello">
              {file} · il file non si legge
            </p>
            <h1>questo caso non parsa</h1>
            <p className="editor-esito ko">
              Riga {errore.line}: {errore.message}
              {errore.hint ? ` ${errore.hint}` : ""}
            </p>
            <p className="meta">
              Il catalogo continua a funzionare: il caso resta elencato a sinistra con l&apos;errore
              accanto, e gli altri casi si aprono normalmente.
            </p>
            <CodePanel
              source={source}
              intervalli={new Map()}
              selezione={null}
              onSeleziona={(id) => scegli({ tipo: "elemento", id })}
              solaLettura
            />
          </div>
        ) : ragionamento && report ? (
          <CodePanel
            key={casoId}
            source={source}
            impronta={impronta}
            intervalli={intervalli}
            selezione={selezione?.tipo === "elemento" ? selezione.id : null}
            onSeleziona={(id) => scegli({ tipo: "elemento", id })}
            caso={ragionamento}
            casoId={casoId}
            file={file}
            report={report}
            avvisi={avvisi}
            saltoNonce={saltoNonce}
            onSalvato={aggiorna}
            modificaIniziale={modificaIniziale}
            icone={icone}
          />
        ) : null}
      </section>

      {catalogoAperto && (
        <CatalogModal
          casoId={casoId}
          onChiudi={() => setCatalogoAperto(false)}
          onCambiato={aggiorna}
          onApri={(id) => apriCaso(id, false)}
          onApriInModifica={(id) => apriCaso(id, true)}
          onSostituisciCaso={(id) => apriCaso(id, false, true)}
        />
      )}

      <aside className="pannello pannello-destro" aria-label="struttura dell'elemento selezionato">
        <StructurePanel
          ragionamento={ragionamento}
          report={report}
          analisiFilosofica={analisiFilosofica}
          selezione={selezione}
          perDimensione={perDimensione}
          objections={objections}
          storeError={storeError}
          titoli={titoli}
          casoId={casoId}
          onSeleziona={(s) => vaiA(s)}
          onObiezione={onObiezione}
          icone={icone}
        />
      </aside>
    </div>
  );
}
