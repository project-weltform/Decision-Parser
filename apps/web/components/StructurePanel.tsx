"use client";

// Il pannello destro: la struttura, in forma contestuale.
//
// Non è il grafo completo: è il vicinato dell'elemento selezionato, nei due
// versi. Per l'elemento mostra da chi dipende e chi dipende da lui, il percorso
// di propagazione se è stantio, i reperti del validatore che lo riguardano (con
// il «perché» apribile, e un clic che porta all'elemento), e le obiezioni umane
// su quel punto — che restano, così, locali a ciò che si sta leggendo.
//
// Una seconda scheda dello stesso pannello dà la vista d'insieme delle cinque
// dimensioni: consultabile, ma non la vista principale.

import { useMemo, useState } from "react";
import type { Ragionamento, Report, Finding, Elemento, Dimensione, PhilosophyFinding } from "@ragio/core";
import {
  DIMENSIONI,
  DIMENSIONE_LABEL,
  DIMENSIONE_CARATTERE,
  DIMENSIONE_DESCRIZIONE,
  NATURA_LABEL,
  GRADO_LABEL,
} from "@ragio/core";
import type { Objection } from "../lib/store";
import type { Icone } from "../lib/icone";
import { iconePredefinite } from "../lib/icone";
import { GRUPPI_FILOSOFICI, GRUPPO_FILOSOFICO_PER_NATURA } from "../lib/gruppi-filosofia";
import type { Selezione } from "./IdeShell";
import IconaDimensione from "./IconaDimensione";
import ObjectionForm from "./ObjectionForm";

interface Props {
  ragionamento: Ragionamento | null;
  report: Report | null;
  analisiFilosofica: PhilosophyFinding[];
  selezione: Selezione;
  perDimensione: Record<Dimensione, Elemento[]>;
  objections: Objection[];
  storeError: string | null;
  titoli: Record<string, string>;
  casoId: string | null;
  onSeleziona: (s: Selezione) => void;
  onObiezione: (o: Objection) => void;
  /** le icone scelte per le dimensioni */
  icone?: Icone;
}

function AnalisiFilosofica({
  reperti,
  onSeleziona,
}: {
  reperti: PhilosophyFinding[];
  onSeleziona: (s: Selezione) => void;
}) {
  return (
    <div className="blocco analisi-filosofica">
      <h4>analisi strutturale · {reperti.length}</h4>
      {reperti.length === 0 ? (
        <p className="momento">nessuna lacuna strutturale rilevata in questa vista.</p>
      ) : (
        <ul className="rifi">
          {reperti.map((finding, index) => (
            <li key={`${finding.code}-${index}`}>
              <span className={`analisi-categoria ${finding.category}`}>
                {finding.category === "promemoria" ? "promemoria" : "strutturale"}
              </span>
              <strong>{finding.title}</strong>
              <p className="momento">{finding.detail}</p>
              <div className="analisi-riferimenti">
                {finding.elementIds.map((id) => (
                  <button className="rif" key={id} onClick={() => onSeleziona({ tipo: "elemento", id })}>
                    {id}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const CARATTERE_CLASSE: Record<string, string> = {
  descrittiva: "descr",
  modale: "modale",
  normativa: "norma",
  prescrittiva: "prescr",
};

function dataLeggibile(iso: string): string {
  const d = new Date(iso);
  const gg = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${gg}/${mm}/${d.getUTCFullYear()} ${hh}:${mi} UTC`;
}

export default function StructurePanel({
  ragionamento,
  report,
  analisiFilosofica,
  selezione,
  perDimensione,
  objections,
  storeError,
  titoli,
  casoId,
  onSeleziona,
  onObiezione,
  icone,
}: Props) {
  const iconeUsa = icone ?? iconePredefinite();
  const [scheda, setScheda] = useState<"elemento" | "insieme">("elemento");

  const byId = useMemo(
    () => new Map((ragionamento?.elementi ?? []).map((e) => [e.id, e])),
    [ragionamento]
  );
  const nomeInteressato = useMemo(
    () => new Map((ragionamento?.interessati ?? []).map((i) => [i.id, i.nome])),
    [ragionamento]
  );

  // chi dipende da chi: il verso inverso delle dipendenze dichiarate.
  // `di` e `dipende da` possono nominare lo stesso elemento (una conseguenza
  // dichiara entrambi verso la sua alternativa): si conta una volta sola.
  const inverse = useMemo(() => {
    const m = new Map<string, string[]>();
    const aggiungi = (da: string, a: string) => {
      const arr = m.get(da) ?? [];
      if (!arr.includes(a)) arr.push(a);
      m.set(da, arr);
    };
    for (const e of ragionamento?.elementi ?? []) {
      for (const d of e.dipendeDa) aggiungi(d, e.id);
      for (const v of e.valuta) aggiungi(v, e.id);
      if (e.di) aggiungi(e.di, e.id);
    }
    for (const relation of ragionamento?.relazioniFilosofiche ?? []) aggiungi(relation.da, relation.a);
    return m;
  }, [ragionamento]);

  const repertiPer = useMemo(() => {
    const m = new Map<string, Finding[]>();
    if (!report) return m;
    for (const f of [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti, ...report.stantii]) {
      if (f.dove.tipo !== "elemento") continue;
      const arr = m.get(f.dove.id) ?? [];
      arr.push(f);
      m.set(f.dove.id, arr);
    }
    return m;
  }, [report]);

  const globali = useMemo(() => {
    if (!report) return [] as Finding[];
    return [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti, ...report.stantii].filter(
      (f) => f.dove.tipo !== "elemento"
    );
  }, [report]);

  const obiezioniPer = useMemo(() => {
    const m = new Map<string, Objection[]>();
    for (const o of objections) {
      const arr = m.get(o.targetId) ?? [];
      arr.push(o);
      m.set(o.targetId, arr);
    }
    return m;
  }, [objections]);

  if (!ragionamento || !report) {
    return (
      <div className="struttura">
        <div className="struttura-testa">
          <p className="occhiello">struttura</p>
        </div>
        <p className="struttura-vuota">nessun caso aperto da mostrare.</p>
      </div>
    );
  }

  const elemento = selezione?.tipo === "elemento" ? byId.get(selezione.id) ?? null : null;
  const interessato = selezione?.tipo === "interessato" ? selezione.id : null;

  return (
    <div className="struttura">
      <div className="struttura-testa">
        <p className="occhiello">struttura</p>
        <div className="schede">
          <button
            className={scheda === "elemento" && !selezione ? "primary" : ""}
            aria-pressed={scheda === "elemento" && !selezione}
            onClick={() => {
              setScheda("elemento");
              onSeleziona(null);
            }}
          >
            panoramica
          </button>
          <button
            className={scheda === "elemento" && Boolean(selezione) ? "primary" : ""}
            aria-pressed={scheda === "elemento" && Boolean(selezione)}
            onClick={() => setScheda("elemento")}
          >
            contesto
          </button>
          <button
            className={scheda === "insieme" ? "primary" : ""}
            aria-pressed={scheda === "insieme"}
            onClick={() => setScheda("insieme")}
          >
            insieme
          </button>
        </div>
      </div>

      {storeError && (
        <p className="editor-esito ko">
          Il registro non è leggibile: {storeError}. Le obiezioni già scritte non vengono sovrascritte.
        </p>
      )}

      {scheda === "insieme" ? (
        <VistaInsieme
          perDimensione={perDimensione}
          report={report}
          profiloFilosofia={ragionamento.profilo === "filosofia"}
          analisiFilosofica={analisiFilosofica}
          onSeleziona={onSeleziona}
          selezione={selezione}
          icone={iconeUsa}
        />
      ) : elemento ? (
        <Contesto
          e={elemento}
          byId={byId}
          inverse={inverse}
          reperti={repertiPer.get(elemento.id) ?? []}
          repertiPer={repertiPer}
          obiezioni={obiezioniPer.get(elemento.id) ?? []}
          onSeleziona={onSeleziona}
          onObiezione={onObiezione}
          storeError={storeError}
          titoli={titoli}
          casoId={casoId}
          nomeInteressato={nomeInteressato}
          icona={iconeUsa[elemento.dimensione]}
          relazioniFilosofiche={ragionamento.relazioniFilosofiche ?? []}
          profiloFilosofia={ragionamento.profilo === "filosofia"}
          analisiFilosofica={analisiFilosofica}
        />
      ) : interessato ? (
        <ContestoInteressato
          id={interessato}
          nome={nomeInteressato.get(interessato) ?? interessato}
          ragionamento={ragionamento}
          onSeleziona={onSeleziona}
        />
      ) : ragionamento.profilo === "filosofia" ? (
        <SintesiFilosofica
          ragionamento={ragionamento}
          analisiFilosofica={analisiFilosofica}
          onSeleziona={onSeleziona}
        />
      ) : (
        <SenzaSelezione report={report} globali={globali} titoli={titoli} onSeleziona={onSeleziona} />
      )}
    </div>
  );
}

function SintesiFilosofica({
  ragionamento,
  onSeleziona,
  analisiFilosofica,
}: {
  ragionamento: Ragionamento;
  onSeleziona: (s: Selezione) => void;
  analisiFilosofica: PhilosophyFinding[];
}) {
  return (
    <div className="contesto">
      <div className="contesto-intestazione">
        <p className="contesto-id">{ragionamento.titolo ?? "filosofia senza titolo"}</p>
        <p className="contesto-natura">profilo filosofico · {ragionamento.elementi.length} elementi · {ragionamento.relazioniFilosofiche?.length ?? 0} relazioni</p>
      </div>
      {ragionamento.ambito && <p className="contesto-testo">{ragionamento.ambito}</p>}
      <AnalisiFilosofica reperti={analisiFilosofica} onSeleziona={onSeleziona} />
      <p className="momento">
        L&apos;analisi rileva solo lacune nei collegamenti dichiarati: non valuta la verità delle premesse né la validità degli argomenti.
      </p>
      <div className="blocco">
        <h4>elementi della teoria</h4>
        <ul className="rifi">
          {ragionamento.elementi.map((element) => (
            <li key={element.id}>
              <button className="rif" onClick={() => onSeleziona({ tipo: "elemento", id: element.id })}>
                {element.id}<span className="rif-natura">{NATURA_LABEL[element.natura]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------- contesto di un elemento ----------

function Contesto({
  e,
  byId,
  inverse,
  reperti,
  repertiPer,
  obiezioni,
  onSeleziona,
  onObiezione,
  storeError,
  titoli,
  casoId,
  nomeInteressato,
  icona,
  relazioniFilosofiche,
  profiloFilosofia,
  analisiFilosofica,
}: {
  e: Elemento;
  byId: Map<string, Elemento>;
  inverse: Map<string, string[]>;
  reperti: Finding[];
  repertiPer: Map<string, Finding[]>;
  obiezioni: Objection[];
  onSeleziona: (s: Selezione) => void;
  onObiezione: (o: Objection) => void;
  storeError: string | null;
  titoli: Record<string, string>;
  casoId: string | null;
  nomeInteressato: Map<string, string>;
  icona: string;
  relazioniFilosofiche: NonNullable<Ragionamento["relazioniFilosofiche"]>;
  profiloFilosofia: boolean;
  analisiFilosofica: PhilosophyFinding[];
}) {
  const aValle = inverse.get(e.id) ?? [];
  const stantioFinding = reperti.find((f) => f.code === "elemento_stantio");
  const altriReperti = reperti.filter((f) => f.code !== "elemento_stantio");
  const relazioniInUscita = relazioniFilosofiche.filter((relation) => relation.da === e.id);
  const relazioniInEntrata = relazioniFilosofiche.filter((relation) => relation.a === e.id);

  return (
    <div className="contesto">
      <div className="contesto-intestazione">
        <p className="contesto-id">{e.id}</p>
        <p className="contesto-natura">
          {NATURA_LABEL[e.natura]} ·{" "}
          <span className="contesto-dim">
            <IconaDimensione dimensione={e.dimensione} icona={icona} decorativa />
            {DIMENSIONE_LABEL[e.dimensione]}
          </span>{" "}
          · riga {e.line}
        </p>
      </div>

      <p className="contesto-testo">{e.testo ?? <em>elemento dichiarato e vuoto</em>}</p>

      {e.naturaEnunciato && <p className="contesto-natura">natura dell'enunciato: {e.naturaEnunciato}</p>}
      {e.stato && <p className="contesto-fonte">stato della ricostruzione: {e.stato}</p>}

      {!profiloFilosofia && e.natura === "scenario" && (
        <p className={`grado ${e.sostegno ?? "assente"}`}>
          {e.sostegno ? GRADO_LABEL[e.sostegno] : "grado di sostegno non dichiarato"}
        </p>
      )}
      {e.adottata && <p className="adottata">alternativa adottata</p>}
      {e.scartata && <p className="scarto">scartata: {e.scartata}</p>}
      {e.cambiato && <p className="cambiato">cambiato: {e.cambiato}</p>}
      {e.allineato && <p className="allineato">riallineato dopo il cambiamento</p>}
      {e.fonte && (!e.fonti || e.fonti.length <= 1) && (
        <p className="contesto-fonte">
          fonte: {e.fonte}
          {e.fonteUrl && (
            <>
              {" — "}
              <a href={e.fonteUrl} target="_blank" rel="noreferrer">
                apri
              </a>
            </>
          )}
        </p>
      )}
      {e.fonti && e.fonti.length > 0 && (
        <div className="blocco">
          <h4>fonti collegate</h4>
          <ul className="rifi">
            {e.fonti.map((source, index) => (
              <li key={`${source.titolo}-${index}`}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noreferrer">{source.titolo}</a>
                ) : source.titolo}
              </li>
            ))}
          </ul>
        </div>
      )}
      {e.replica && <p className="contesto-fonte">replica: {e.replica}</p>}

      {profiloFilosofia ? (
        <>
          <div className="blocco">
            <h4>relazioni dichiarate</h4>
            {relazioniInUscita.length + relazioniInEntrata.length === 0 && (
              <p className="momento">nessun legame dichiarato</p>
            )}
            {relazioniInUscita.length > 0 && (
              <div className="relazioni-verso">
                <h5>parte da questo elemento</h5>
                <ul className="rifi">
                  {relazioniInUscita.map((relation, index) => (
                    <li key={`${relation.tipo}-${relation.da}-${relation.a}-${index}`}>
                      <span className="relazione-tipo">
                        {relation.tipo} →{relation.outcome ? ` esito: ${relation.outcome}` : ""}
                        {relation.strength ? ` · forza: ${relation.strength}` : ""}
                      </span>
                      <Rif id={relation.a} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {relazioniInEntrata.length > 0 && (
              <div className="relazioni-verso">
                <h5>arriva a questo elemento</h5>
                <ul className="rifi">
                  {relazioniInEntrata.map((relation, index) => (
                    <li key={`${relation.tipo}-${relation.da}-${relation.a}-${index}`}>
                      <span className="relazione-tipo">
                        ← {relation.tipo}
                        {relation.outcome ? ` · esito: ${relation.outcome}` : ""}
                        {relation.strength ? ` · forza: ${relation.strength}` : ""}
                      </span>
                      <Rif id={relation.da} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {analisiFilosofica.some((finding) => finding.elementIds.includes(e.id)) && (
            <AnalisiFilosofica
              reperti={analisiFilosofica.filter((finding) => finding.elementIds.includes(e.id))}
              onSeleziona={onSeleziona}
            />
          )}
        </>
      ) : (
        <>
      {stantioFinding && (
        <div className="blocco blocco-stantio">
          <h4>stantio</h4>
          <p className="momento">{stantioFinding.dettaglio}</p>
          <details>
            <summary>perché conta</summary>
            <p>{stantioFinding.perche}</p>
          </details>
        </div>
      )}

      <div className="blocco">
        <h4>dipende da</h4>
        {e.dipendeDa.length === 0 && <p className="momento">nessuna dipendenza dichiarata</p>}
        {e.dipendeDa.length > 0 && (
          <ul className="rifi">
            {e.dipendeDa.map((id) => (
              <li key={id}>
                <Rif id={id} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {e.valuta.length > 0 && (
        <div className="blocco">
          <h4>valuta</h4>
          <ul className="rifi">
            {e.valuta.map((id) => (
              <li key={id}>
                <Rif id={id} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {e.di && (
        <div className="blocco">
          <h4>discende da</h4>
          <ul className="rifi">
            <li>
              <Rif id={e.di} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
            </li>
          </ul>
        </div>
      )}

      <div className="blocco">
        <h4>chi dipende da lui</h4>
        {aValle.length === 0 && <p className="momento">nessun elemento dipende da questo</p>}
        {aValle.length > 0 && (
          <ul className="rifi">
            {aValle.map((id) => (
              <li key={id}>
                <Rif id={id} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {(e.tocca.length > 0 || e.obietta.length > 0) && (
        <div className="blocco">
          {e.tocca.length > 0 && (
            <>
              <h4>tocca</h4>
              <ul className="rifi-interessati">
                {e.tocca.map((id) => (
                  <li key={id}>
                    <button className="rif-interessato" onClick={() => onSeleziona({ tipo: "interessato", id })}>
                      {nomeInteressato.get(id) ?? id}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {e.obietta.length > 0 && (
            <>
              <h4>obietta a</h4>
              <ul className="rifi">
                {e.obietta.map((id) => (
                  <li key={id}>
                    <Rif id={id} byId={byId} repertiPer={repertiPer} onSeleziona={onSeleziona} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="blocco">
        <h4>reperti su questo elemento</h4>
        {altriReperti.length === 0 && <p className="momento">nessun reperto del validatore lo riguarda</p>}
        {altriReperti.length > 0 && (
          <ul className="reperti-pannello">
            {altriReperti.map((f, i) => (
              <li key={`${f.code}-${i}`} className={`reperto-pannello reperto-${f.kind}`}>
                <span className="tipo">{f.kind}</span>
                <span className="titolo">{titoli[f.code] ?? f.titolo}</span>
                <p className="dettaglio">{f.dettaglio}</p>
                <details>
                  <summary>perché</summary>
                  <p>{f.perche}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="blocco">
        <h4>obiezioni umane</h4>
        {obiezioni.length === 0 && <p className="momento">nessuna obiezione registrata su questo punto</p>}
        {obiezioni.length > 0 && (
          <ul className="obiezioni-pannello">
            {obiezioni.map((o) => (
              <li key={o.id} className="obiezione">
                <span className="autore">{o.author}</span>
                <span className="quando"> · {dataLeggibile(o.createdAt)}</span>
                <p className="prosa">{o.text}</p>
              </li>
            ))}
          </ul>
        )}
        {storeError && <p className="momento">il registro non è leggibile adesso; nulla viene sovrascritto.</p>}
        {casoId && (
          <div onClick={(ev) => ev.stopPropagation()}>
            <ObjectionForm
              caseId={casoId}
              targetId={e.id}
              code={altriReperti[0]?.code ?? null}
              onAdded={onObiezione}
            />
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}

function Rif({
  id,
  byId,
  repertiPer,
  onSeleziona,
}: {
  id: string;
  byId: Map<string, Elemento>;
  repertiPer: Map<string, Finding[]>;
  onSeleziona: (s: Selezione) => void;
}) {
  const esiste = byId.get(id);
  return (
    <button
      className={`rif ${esiste ? "" : "rotto"} ${repertiPer.has(id) ? "con-reperto" : ""}`}
      onClick={() => (esiste ? onSeleziona({ tipo: "elemento", id }) : undefined)}
      disabled={!esiste}
      title={esiste ? `${NATURA_LABEL[esiste.natura]} · riga ${esiste.line}` : "riferimento a un nome che non esiste"}
    >
      {id}
      {esiste && <span className="rif-natura">{NATURA_LABEL[esiste.natura]}</span>}
    </button>
  );
}

// ---------- contesto di un interessato ----------

function ContestoInteressato({
  id,
  nome,
  ragionamento,
  onSeleziona,
}: {
  id: string;
  nome: string;
  ragionamento: Ragionamento;
  onSeleziona: (s: Selezione) => void;
}) {
  const toccato = ragionamento.elementi.filter((e) => e.tocca.includes(id));
  return (
    <div className="contesto">
      <div className="contesto-intestazione">
        <p className="contesto-id">{nome}</p>
        <p className="contesto-natura">portatore di interesse</p>
      </div>
      <div className="blocco">
        <h4>chi lo tocca</h4>
        {toccato.length === 0 && <p className="momento">nominato e mai toccato da nessun elemento</p>}
        {toccato.length > 0 && (
          <ul className="rifi">
            {toccato.map((e) => (
              <li key={e.id}>
                <button className="rif" onClick={() => onSeleziona({ tipo: "elemento", id: e.id })}>
                  {e.id}
                  <span className="rif-natura">{NATURA_LABEL[e.natura]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- nessuna selezione ----------

function SenzaSelezione({
  report,
  globali,
  titoli,
  onSeleziona,
}: {
  report: Report;
  globali: Finding[];
  titoli: Record<string, string>;
  onSeleziona: (s: Selezione) => void;
}) {
  const totale =
    report.lacune.length + report.fallacie.length + report.difetti.length + report.sospetti.length + report.stantii.length;
  return (
    <div className="contesto">
      <p className="momento">
        Seleziona un elemento — una riga nell&apos;editor, una voce nell&apos;outline o un riferimento qui
        — e questo pannello mostra le sue dipendenze nei due versi, i reperti che lo riguardano, il
        percorso che lo rende stantio e le obiezioni che lo toccano.
      </p>
      <div className="sintesi">
        <div className="gruppo">
          <span className="numero">{report.lacune.length}</span>
          <span className="nome">lacune</span>
        </div>
        <div className="gruppo">
          <span className="numero">{report.fallacie.length}</span>
          <span className="nome">fallacie</span>
        </div>
        <div className="gruppo">
          <span className="numero">{report.difetti.length}</span>
          <span className="nome">difetti</span>
        </div>
        <div className="gruppo">
          <span className="numero">{report.sospetti.length}</span>
          <span className="nome">sospetti</span>
        </div>
        <div className="gruppo">
          <span className="numero">{report.stantii.length}</span>
          <span className="nome">stantii</span>
        </div>
      </div>
      <div className="blocco">
        <h4>reperti sull&apos;intero ragionamento</h4>
        {globali.length === 0 && <p className="momento">nessun reperto globale: {totale} reperti, tutti su elementi</p>}
        {globali.length > 0 && (
          <ul className="reperti-pannello">
            {globali.map((f, i) => (
              <li key={`${f.code}-${i}`} className={`reperto-pannello reperto-${f.kind}`}>
                <span className="tipo">{f.kind}</span>
                <span className="titolo">{titoli[f.code] ?? f.titolo}</span>
                <p className="dettaglio">{f.dettaglio}</p>
                <details>
                  <summary>perché</summary>
                  <p>{f.perche}</p>
                </details>
                {f.dove.tipo === "interessato" && (
                  <button className="rif" onClick={() => onSeleziona({ tipo: "interessato", id: f.dove.tipo === "interessato" ? f.dove.id : "" })}>
                    vai al portatore di interesse
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- vista d'insieme ----------

function VistaInsieme({
  perDimensione,
  report,
  profiloFilosofia,
  analisiFilosofica,
  onSeleziona,
  selezione,
  icone,
}: {
  perDimensione: Record<Dimensione, Elemento[]>;
  report: Report;
  profiloFilosofia: boolean;
  analisiFilosofica: PhilosophyFinding[];
  onSeleziona: (s: Selezione) => void;
  selezione: Selezione;
  icone: Icone;
}) {
  const stantii = new Set(report.stantii.map((f) => (f.dove.tipo === "elemento" ? f.dove.id : "")));
  const conReperto = new Set<string>();
  for (const f of [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti]) {
    if (f.dove.tipo === "elemento") conReperto.add(f.dove.id);
  }
  for (const finding of analisiFilosofica) {
    for (const id of finding.elementIds) conReperto.add(id);
  }
  const gruppi = profiloFilosofia
    ? GRUPPI_FILOSOFICI.map((gruppo) => ({
        id: gruppo.id,
        nome: gruppo.nome,
        dimensione: gruppo.dimensioneIcona,
        descrizione: gruppo.descrizione,
        carattere: null,
        elementi: Object.values(perDimensione)
          .flat()
          .filter((element) => GRUPPO_FILOSOFICO_PER_NATURA[element.natura] === gruppo.id),
      }))
    : DIMENSIONI.map((dimensione) => ({
        id: dimensione,
        nome: DIMENSIONE_LABEL[dimensione],
        dimensione,
        descrizione: DIMENSIONE_DESCRIZIONE[dimensione],
        carattere: DIMENSIONE_CARATTERE[dimensione],
        elementi: perDimensione[dimensione],
      }));
  return (
    <div className="insieme">
      <p className="momento">
        {profiloFilosofia
          ? "Mappa della teoria per contesto, concetti, argomenti, controversie e casi. È una vista d'insieme, non il grafo delle relazioni: seleziona un elemento per esplorare i suoi legami."
          : "Le cinque dimensioni, nell'ordine in cui si costruisce un ragionamento, con il carattere epistemico di ciascuna. È una vista d'insieme per orientarsi, non il grafo delle dipendenze: per quello si seleziona un elemento e si torna alla scheda «contesto»."}
      </p>
      {gruppi.map((gruppo) => {
        const elementi = gruppo.elementi;
        return (
          <div className={`insieme-dim insieme-${gruppo.dimensione}`} key={gruppo.id}>
            <div className="insieme-dim-testa">
              <IconaDimensione dimensione={gruppo.dimensione} icona={icone[gruppo.dimensione]} decorativa />
              <span className="insieme-dim-nome">{gruppo.nome}</span>
              {gruppo.carattere && (
                <span className={`carattere ${CARATTERE_CLASSE[gruppo.carattere] ?? ""}`}>
                  {gruppo.carattere}
                </span>
              )}
              <span className="insieme-dim-numero">{elementi.length}</span>
            </div>
            <p className="insieme-dim-descr">{gruppo.descrizione}</p>
            <ul className="insieme-lista">
              {elementi.map((e) => {
                const attiva = selezione?.tipo === "elemento" && selezione.id === e.id;
                return (
                  <li key={e.id}>
                    <button
                      className={[
                        "insieme-voce",
                        attiva ? "attiva" : "",
                        stantii.has(e.id) ? "stantia" : "",
                        conReperto.has(e.id) ? "con-reperto" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onClick={() => onSeleziona({ tipo: "elemento", id: e.id })}
                    >
                      {e.id}
                    </button>
                  </li>
                );
              })}
              {elementi.length === 0 && <li className="insieme-vuoto">vuota</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
