"use client";

import type { Ragionamento } from "@ragio/core";
import { NATURA_LABEL } from "@ragio/core";
import { GRUPPI_FILOSOFICI, GRUPPO_FILOSOFICO_PER_NATURA } from "../lib/gruppi-filosofia";
import type { Icone } from "../lib/icone";
import IconaDimensione from "./IconaDimensione";

interface Props {
  caso: Ragionamento;
  selezione: string | null;
  onSeleziona: (id: string) => void;
  icone: Icone;
}

export default function PhilosophyGrid({ caso, selezione, onSeleziona, icone }: Props) {
  const relazioni = caso.relazioniFilosofiche ?? [];
  const gruppi = GRUPPI_FILOSOFICI.map((gruppo) => ({
    ...gruppo,
    elementi: caso.elementi
      .filter((elemento) => GRUPPO_FILOSOFICO_PER_NATURA[elemento.natura] === gruppo.id)
      .sort((a, b) => a.line - b.line),
  })).filter((gruppo) => gruppo.elementi.length > 0);
  const conteggi = new Map<string, number>();
  for (const relazione of relazioni) {
    conteggi.set(relazione.da, (conteggi.get(relazione.da) ?? 0) + 1);
    if (relazione.a !== relazione.da) {
      conteggi.set(relazione.a, (conteggi.get(relazione.a) ?? 0) + 1);
    }
  }
  const byId = new Map(caso.elementi.map((elemento) => [elemento.id, elemento]));
  const collegate = new Set(
    relazioni
      .filter((relazione) => relazione.da === selezione || relazione.a === selezione)
      .flatMap((relazione) => [relazione.da, relazione.a])
  );
  const relazioniSelezione = relazioni.filter(
    (relazione) => relazione.da === selezione || relazione.a === selezione
  );

  return (
    <div className="griglia-filosofica">
      <div className="griglia-filosofica-intro">
        <p className="occhiello">vista d&apos;insieme · {caso.elementi.length} elementi</p>
        <p className="meta">celle raggruppate per dimensione · l&apos;intensità indica quante relazioni coinvolgono l&apos;elemento</p>
      </div>
      {caso.elementi.length > 0 ? (
        <div className="griglia-contenuto">
          <div className="griglia-gruppi">
            {gruppi.map((gruppo) => (
              <section className="griglia-gruppo" key={gruppo.id} aria-label={gruppo.nome}>
                <header className="griglia-gruppo-testa">
                  <h2>
                    <IconaDimensione
                      dimensione={gruppo.dimensioneIcona}
                      icona={icone[gruppo.dimensioneIcona]}
                      misura={18}
                      decorativa
                    />
                    {gruppo.nome}
                  </h2>
                  <span>{gruppo.elementi.length}</span>
                </header>
                <p>{gruppo.descrizione}</p>
                <div className="griglia-celle">
                  {gruppo.elementi.map((elemento) => {
                    const numeroRelazioni = conteggi.get(elemento.id) ?? 0;
                    const livello = numeroRelazioni === 0 ? 0 : numeroRelazioni === 1 ? 1 : numeroRelazioni <= 3 ? 2 : numeroRelazioni <= 6 ? 3 : 4;
                    const selezionato = elemento.id === selezione;
                    const collegato = collegate.has(elemento.id) && !selezionato;
                    const attenuato = Boolean(selezione) && !collegate.has(elemento.id) && !selezionato;
                    return (
                      <button
                        key={elemento.id}
                        className={`griglia-cella livello-${livello}${selezionato ? " selezionata" : ""}${collegato ? " collegata" : ""}${attenuato ? " attenuata" : ""}`}
                        onClick={() => onSeleziona(elemento.id)}
                        aria-label={`${elemento.id}, ${NATURA_LABEL[elemento.natura]}, ${numeroRelazioni} ${numeroRelazioni === 1 ? "relazione" : "relazioni"}, riga ${elemento.line}`}
                        aria-pressed={selezionato}
                        title={`${elemento.id} · ${NATURA_LABEL[elemento.natura]} · ${numeroRelazioni} ${numeroRelazioni === 1 ? "relazione" : "relazioni"} · riga ${elemento.line}`}
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          <div className="griglia-legenda">
            <span>relazioni per elemento</span>
            <span className="griglia-livello livello-0">0</span>
            <span className="griglia-livello livello-1">1</span>
            <span className="griglia-livello livello-2">2–3</span>
            <span className="griglia-livello livello-3">4–6</span>
            <span className="griglia-livello livello-4">7+</span>
          </div>
          {selezione && (
            <section className="griglia-connessioni" aria-label={`collegamenti di ${selezione}`}>
              <h2>collegamenti · <code>{selezione}</code></h2>
              {relazioniSelezione.length > 0 ? (
                <ul>
                  {relazioniSelezione.map((relazione, index) => {
                    const uscente = relazione.da === selezione;
                    const altroId = uscente ? relazione.a : relazione.da;
                    const altro = byId.get(altroId);
                    return (
                      <li key={`${relazione.tipo}-${relazione.da}-${relazione.a}-${index}`}>
                        <span className={`griglia-relazione griglia-relazione-${relazione.tipo}`}>
                          {uscente ? "→" : "←"} {relazione.tipo.replaceAll("_", " ")}
                        </span>
                        <button onClick={() => onSeleziona(altroId)} title={`seleziona ${altroId}`}>
                          {altroId}
                        </button>
                        {altro && <span className="meta">{NATURA_LABEL[altro.natura]}</span>}
                        {relazione.strength && <span className="meta">{relazione.strength}</span>}
                        {relazione.outcome && <span className="meta">{relazione.outcome}</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="meta">nessuna relazione dichiarata per questo elemento.</p>
              )}
            </section>
          )}
          {!selezione && <p className="griglia-aiuto">seleziona una cella per evidenziare i collegamenti</p>}
        </div>
      ) : (
        <p className="momento">la teoria non contiene elementi.</p>
      )}
    </div>
  );
}
