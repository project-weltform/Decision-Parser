"use client";

// Le revisioni del caso aperto: elenco, testo di una versione, confronto e
// ripristino.
//
// Occupa l'area del codice nel pannello centrale — si apre e si chiude dalla
// barra dell'editor, senza toccare il layout a tre pannelli. Ogni revisione
// arriva con il suo testo integrale: aprirne una mostra il testo di allora,
// «confronta» la mette accanto al file attuale riga per riga, «ripristina» la
// riporta nel file passando dagli stessi controlli di un salvataggio (e
// conservando la versione corrente nello storico).

import { useCallback, useEffect, useMemo, useState } from "react";
import { diffRighe, conteggioDiff, type RigaDiff } from "../lib/diff";
import type { Revisione } from "../lib/salvataggio";

interface RevisioneConTesto extends Revisione {
  testo: string;
}

interface Props {
  casoId: string;
  /** impronta del file che l'editor ha in mano: base del ripristino */
  improntaFile: string | null;
  /** testo del file attuale, per il confronto */
  source: string;
  file: string | null;
  onChiudi: () => void;
  /** dopo un ripristino riuscito: il client si riallinea al nuovo testo */
  onRipristinata: (testo: string, impronta: string) => void;
}

type Vista = "testo" | "confronto";

function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(
    d.getUTCMinutes()
  )}:${p(d.getUTCSeconds())} UTC`;
}

function dimensione(r: Revisione): string {
  return `${r.righe} ${r.righe === 1 ? "riga" : "righe"} · ${r.elementi} elementi · ${r.caratteri} caratteri`;
}

function RigaDiffVista({ r }: { r: RigaDiff }) {
  const segno = r.tipo === "aggiunta" ? "+" : r.tipo === "rimozione" ? "−" : " ";
  return (
    <div className={`diff-riga diff-${r.tipo}`}>
      <span className="diff-num">{r.numeroDa ?? ""}</span>
      <span className="diff-num">{r.numeroA ?? ""}</span>
      <span className="diff-segno" aria-hidden="true">
        {segno}
      </span>
      <span className="diff-testo">{r.testo === "" ? "\u00a0" : r.testo}</span>
    </div>
  );
}

export default function RevisioniPanel({ casoId, improntaFile, source, file, onChiudi, onRipristinata }: Props) {
  const [revisioni, setRevisioni] = useState<RevisioneConTesto[] | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [scelta, setScelta] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>("testo");
  const [inCorso, setInCorso] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);
  const [confermaRipristino, setConfermaRipristino] = useState(false);
  /** contro cosa si confronta: il file attuale o un'altra revisione */
  const [contro, setContro] = useState<string>("__file__");

  const carica = useCallback(async () => {
    try {
      const res = await fetch(`/api/casi/revisioni?id=${encodeURIComponent(casoId)}`, { cache: "no-store" });
      const dati = await res.json();
      if (!dati.ok) {
        setErrore(dati.error ?? "storico non leggibile");
        setRevisioni([]);
        return;
      }
      setErrore(null);
      setRevisioni(dati.revisioni as RevisioneConTesto[]);
    } catch (e) {
      setErrore(e instanceof Error ? e.message : "storico non leggibile");
      setRevisioni([]);
    }
  }, [casoId]);

  useEffect(() => {
    setRevisioni(null);
    setScelta(null);
    setVista("testo");
    setEsito(null);
    setConfermaRipristino(false);
    void carica();
  }, [carica]);

  const selezionata = useMemo(
    () => revisioni?.find((r) => r.id === scelta) ?? null,
    [revisioni, scelta]
  );

  /** il testo che fa da «dopo» nel confronto: il file attuale o un'altra revisione */
  const altro = useMemo(() => {
    if (contro === "__file__") {
      return { testo: source, etichetta: "file attuale", revisione: null as RevisioneConTesto | null };
    }
    const r = revisioni?.find((x) => x.id === contro) ?? null;
    return { testo: r?.testo ?? "", etichetta: r ? `revisione ${r.id}` : "revisione", revisione: r };
  }, [contro, revisioni, source]);

  const diff = useMemo(() => {
    if (!selezionata || vista !== "confronto") return null;
    const righe = diffRighe(selezionata.testo, altro.testo);
    return { righe, conteggio: conteggioDiff(righe) };
  }, [selezionata, altro, vista]);

  const ripristina = async () => {
    if (!selezionata || !improntaFile) return;
    setInCorso(true);
    setEsito(null);
    try {
      const res = await fetch("/api/casi/ripristina", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: casoId, rev: selezionata.id, improntaAttesa: improntaFile }),
      });
      const dati = await res.json();
      if (!res.ok || !dati.ok) {
        setEsito(
          dati.motivo === "conflitto"
            ? `Ripristino rifiutato: ${dati.messaggio}`
            : `Ripristino rifiutato: ${dati.messaggio ?? dati.error ?? "errore"}`
        );
        return;
      }
      setEsito(
        `Ripristinata la revisione ${selezionata.id}: il file ora ha ${dati.righe} righe e la versione che hai scartato è nello storico come ${dati.revisione?.id ?? "nuova revisione"}.`
      );
      setScelta(null);
      setContro("__file__");
      setConfermaRipristino(false);
      await carica();
      onRipristinata(selezionata.testo, dati.impronta);
    } catch (e) {
      setEsito(`Ripristino rifiutato: ${e instanceof Error ? e.message : "errore di rete"}`);
    } finally {
      setInCorso(false);
    }
  };

  return (
    <div className="storico">
      <div className="storico-testa">
        <p className="occhiello">revisioni di {file ?? casoId}</p>
        <span className="meta">
          {revisioni === null
            ? "carico le versioni…"
            : revisioni.length === 1
              ? "1 versione conservata"
              : `${revisioni.length} versioni conservate`}
        </span>
        <button onClick={onChiudi} className="storico-chiudi" aria-label="chiudi le revisioni">
          chiudi
        </button>
      </div>

      {esito && (
        <p className={`storico-esito ${esito.startsWith("Ripristinata") ? "ok" : "ko"}`} role="status">
          {esito}
        </p>
      )}
      {errore && <p className="storico-esito ko">storico non leggibile: {errore}</p>}

      <div className="storico-corpo">
        <ul className="storico-elenco">
          {revisioni === null && <li className="vuoto">carico le revisioni…</li>}
          {revisioni !== null && revisioni.length === 0 && (
            <li className="vuoto">
              nessuna revisione: la prima versione verrà conservata al primo salvataggio.
            </li>
          )}
          {revisioni?.map((r) => (
            <li key={r.id}>
              <button
                className={`storico-voce ${r.id === scelta ? "attiva" : ""}`}
                onClick={() => {
                  setScelta(r.id);
                  setVista("testo");
                  setConfermaRipristino(false);
                  setEsito(null);
                }}
                aria-pressed={r.id === scelta}
              >
                <span className="storico-quando">{quando(r.at)}</span>
                <span className="storico-id">{r.id}</span>
                <span className="storico-dim">{dimensione(r)}</span>
                {!r.parsabile && <span className="storico-rotto">non parsa</span>}
              </button>
            </li>
          ))}
        </ul>

        <div className="storico-dettaglio">
          {!selezionata && (
            <p className="storico-vuoto">
              Scegli una revisione a sinistra: qui vedi il suo testo e, se vuoi, il confronto con il
              file attuale.
            </p>
          )}
          {selezionata && (
            <>
              <div className="storico-azioni">
                <div className="schede">
                  <button
                    className={vista === "testo" ? "primary" : ""}
                    aria-pressed={vista === "testo"}
                    onClick={() => setVista("testo")}
                  >
                    testo
                  </button>
                  <button
                    className={vista === "confronto" ? "primary" : ""}
                    aria-pressed={vista === "confronto"}
                    onClick={() => setVista("confronto")}
                  >
                    confronta
                  </button>
                </div>
                {vista === "confronto" && (
                  <label className="storico-contro">
                    <span className="meta">con</span>
                    <select
                      value={contro}
                      onChange={(e) => setContro(e.target.value)}
                      aria-label="confronta questa revisione con"
                    >
                      <option value="__file__">il file attuale</option>
                      {revisioni
                        ?.filter((r) => r.id !== selezionata.id)
                        .map((r) => (
                          <option value={r.id} key={r.id}>
                            la revisione {r.id} ({quando(r.at)})
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <span className="meta">{dimensione(selezionata)}</span>
                {!confermaRipristino && (
                  <button
                    className="storico-ripristina"
                    onClick={() => setConfermaRipristino(true)}
                    disabled={inCorso || !improntaFile}
                  >
                    ripristina questa versione
                  </button>
                )}
              </div>

              {confermaRipristino && (
                <div className="conferma" role="alertdialog" aria-label="conferma del ripristino">
                  <p>
                    Riportare il file <code>{file ?? casoId}</code> alla versione{" "}
                    <strong>{selezionata.id}</strong> del {quando(selezionata.at)}?
                  </p>
                  <p className="meta">
                    Il testo attuale ({source === "" ? 0 : source.split("\n").length} righe) verrà
                    conservato nello storico prima della sovrascrittura: non si perde nulla.
                  </p>
                  <div className="conferma-azioni">
                    <button className="primary" onClick={ripristina} disabled={inCorso}>
                      {inCorso ? "ripristino…" : "sì, ripristina"}
                    </button>
                    <button onClick={() => setConfermaRipristino(false)} disabled={inCorso}>
                      annulla
                    </button>
                  </div>
                </div>
              )}

              {vista === "testo" && (
                <pre className="storico-testo" aria-label={`testo della revisione ${selezionata.id}`}>
                  {selezionata.testo}
                </pre>
              )}

              {diff && (
                <>
                  <p className="diff-legenda">
                    <span className="diff-campione aggiunta">+ aggiunte {diff.conteggio.aggiunte}</span>
                    <span className="diff-campione rimozione">− rimosse {diff.conteggio.rimosse}</span>
                    <span className="meta">
                      {diff.conteggio.aggiunte + diff.conteggio.rimosse === 0
                        ? `nessuna differenza: ${altro.etichetta} è identico a questa revisione`
                        : `revisione ${selezionata.id} → ${altro.etichetta}: ${
                            diff.conteggio.aggiunte + diff.conteggio.rimosse
                          } ${diff.conteggio.aggiunte + diff.conteggio.rimosse === 1 ? "riga differisce" : "righe differiscono"}`}
                    </span>
                  </p>
                  <div className="diff" aria-label={`confronto fra ${selezionata.id} e ${altro.etichetta}`}>
                    <div className="diff-riga diff-intestazione">
                      <span className="diff-num">rev</span>
                      <span className="diff-num">dopo</span>
                      <span className="diff-segno" />
                      <span className="diff-testo">
                        revisione {selezionata.id} → {altro.etichetta}
                      </span>
                    </div>
                    {diff.righe.map((r, i) => (
                      <RigaDiffVista r={r} key={i} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
