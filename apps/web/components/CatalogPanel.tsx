"use client";

// Il pannello sinistro: il pulsante del catalogo e l'outline del caso aperto.
//
// Il catalogo non sta più qui. Il catalogo è un'attività occasionale e distinta
// dal lavorare su un caso: tenerlo sempre in vista sporcava il pannello che
// serve a navigare dentro il caso aperto. Al suo posto resta un solo pulsante
// che dice come si chiama il caso aperto e quanti casi ci sono, e apre il
// modale del catalogo.
//
// Sotto, l'outline del caso aperto: le cinque dimensioni con i loro elementi,
// cliccabili per saltare all'elemento nell'editor e nel pannello destro.

import { useMemo, useState } from "react";
import type { Ragionamento, Report, Elemento, Dimensione } from "@ragio/core";
import {
  DIMENSIONI,
  DIMENSIONE_LABEL,
  DIMENSIONE_CARATTERE,
  DIMENSIONE_DESCRIZIONE,
  NATURA_LABEL,
} from "@ragio/core";
import type { CatalogEntry } from "../lib/catalog";
import type { Icone } from "../lib/icone";
import { ICONA_PREDEFINITA } from "../lib/icone";
import type { Selezione } from "./IdeShell";
import IconaDimensione from "./IconaDimensione";
import SelettoreIcona from "./SelettoreIcona";

interface Props {
  catalog: CatalogEntry[];
  casoId: string | null;
  /** il caso aperto, se è nel catalogo */
  casoCorrente: CatalogEntry | null;
  ragionamento: Ragionamento | null;
  report: Report | null;
  perDimensione: Record<Dimensione, Elemento[]>;
  selezione: Selezione;
  onScegli: (s: Selezione) => void;
  onApriCatalogo: () => void;
  /** l'icona scelta per ciascuna dimensione */
  icone: Icone;
  onCambiaIcona: (dimensione: Dimensione, icona: string) => void;
  onRipristinaIcone: () => void;
  /** la dimensione la cui icona si sta scrivendo sul server, o "tutte" */
  scrivendoIcona: string | null;
}

const CARATTERE_CLASSE: Record<string, string> = {
  descrittiva: "descr",
  modale: "modale",
  normativa: "norma",
  prescrittiva: "prescr",
};

export default function CatalogPanel({
  catalog,
  casoId,
  casoCorrente,
  ragionamento,
  report,
  perDimensione,
  selezione,
  onScegli,
  onApriCatalogo,
  icone,
  onCambiaIcona,
  onRipristinaIcone,
  scrivendoIcona,
}: Props) {
  const [outlineAperto, setOutlineAperto] = useState(true);
  // la dimensione il cui selettore è aperto, o null. Ne sta aperto uno solo.
  const [selettoreAperto, setSelettoreAperto] = useState<Dimensione | null>(null);
  // il pulsante dell'icona che ha aperto il selettore: al chiudi il fuoco ci torna
  const [fuocoDaRipristinare, setFuocoDaRipristinare] = useState<Dimensione | null>(null);

  const stantii = useMemo(
    () => new Set((report?.stantii ?? []).map((f) => (f.dove.tipo === "elemento" ? f.dove.id : ""))),
    [report]
  );
  const repertoPer = useMemo(() => {
    const m = new Set<string>();
    if (!report) return m;
    for (const f of [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti]) {
      if (f.dove.tipo === "elemento") m.add(f.dove.id);
    }
    return m;
  }, [report]);

  return (
    <div className="catalogo">
      <button className="apri-catalogo" onClick={onApriCatalogo} aria-haspopup="dialog">
        <span className="apri-catalogo-occhiello">catalogo · {catalog.length} decisioni</span>
        <span className="apri-catalogo-nome">{casoCorrente?.titolo ?? casoCorrente?.file ?? "nessun caso"}</span>
        <span className="apri-catalogo-azione">apri il catalogo →</span>
      </button>

      {ragionamento ? (
        <div className={`outline ${outlineAperto ? "aperto" : "chiuso"}`}>
          <button
            className="outline-testa"
            aria-expanded={outlineAperto}
            onClick={() => setOutlineAperto((v) => !v)}
          >
            <span>outline del caso aperto</span>
            <span className="outline-segno">{outlineAperto ? "−" : "+"}</span>
          </button>

          {outlineAperto && (
            <div className="outline-corpo">
              {DIMENSIONI.map((dim) => {
                const elementi = perDimensione[dim];
                const selettoreQui = selettoreAperto === dim;
                return (
                  <div className={`outline-dim outline-${dim}`} key={dim}>
                    <div className="outline-dim-testa">
                      <button
                        id={`icona-${dim}`}
                        className={`outline-icona ${selettoreQui ? "aperta" : ""}`}
                        aria-haspopup="dialog"
                        aria-expanded={selettoreQui}
                        aria-label={`cambia l'icona di ${DIMENSIONE_LABEL[dim]}`}
                        title={`cambia l'icona di ${DIMENSIONE_LABEL[dim]}`}
                        onClick={() => {
                          setSelettoreAperto((v) => (v === dim ? null : dim));
                          setFuocoDaRipristinare(dim);
                        }}
                      >
                        <IconaDimensione dimensione={dim} icona={icone[dim]} decorativa />
                      </button>
                      <span className="outline-dim-nome">{DIMENSIONE_LABEL[dim]}</span>
                      <span className={`carattere ${CARATTERE_CLASSE[DIMENSIONE_CARATTERE[dim]] ?? ""}`}>
                        {DIMENSIONE_CARATTERE[dim]}
                      </span>
                    </div>
                    {selettoreQui && (
                      <SelettoreIcona
                        dimensione={dim}
                        corrente={icone[dim]}
                        predefinita={ICONA_PREDEFINITA[dim]}
                        occupato={scrivendoIcona !== null}
                        onScegli={(icona) => {
                          onCambiaIcona(dim, icona);
                          setSelettoreAperto(null);
                          window.setTimeout(() => document.getElementById(`icona-${dim}`)?.focus(), 0);
                        }}
                        onChiudi={() => {
                          setSelettoreAperto(null);
                          if (fuocoDaRipristinare) {
                            window.setTimeout(
                              () => document.getElementById(`icona-${fuocoDaRipristinare}`)?.focus(),
                              0
                            );
                          }
                        }}
                      />
                    )}
                    <p className="outline-dim-descr">{DIMENSIONE_DESCRIZIONE[dim]}</p>
                    {elementi.length === 0 && <p className="outline-vuoto">nessun elemento</p>}
                    <ul className="outline-lista">
                      {elementi.map((e) => {
                        const attiva = selezione?.tipo === "elemento" && selezione.id === e.id;
                        return (
                          <li key={e.id}>
                            <button
                              className={[
                                "outline-voce",
                                attiva ? "attiva" : "",
                                stantii.has(e.id) ? "stantia" : "",
                                repertoPer.has(e.id) ? "con-reperto" : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                              onClick={() => onScegli({ tipo: "elemento", id: e.id })}
                              title={`${e.id} · ${NATURA_LABEL[e.natura]}`}
                            >
                              <span className="outline-id">{e.id}</span>
                              <span className="outline-natura">{NATURA_LABEL[e.natura]}</span>
                              <span className="outline-riga">riga {e.line}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        casoId && (
          <p className="outline-vuoto" style={{ marginTop: 16 }}>
            Il caso aperto non parsa: l&apos;outline compare quando il testo torna leggibile.
          </p>
        )
      )}
    </div>
  );
}
