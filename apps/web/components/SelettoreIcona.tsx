"use client";

// Il selettore dell'icona di una dimensione.
//
// Si apre cliccando l'icona accanto al nome della dimensione nell'outline della
// sidebar sinistra. Mostra le alternative del set curato *alla dimensione con
// cui appariranno davvero* — non ingrandite: quello che si vede nel selettore è
// quello che comparirà accanto al nome. Ogni voce ha il proprio disegno e il
// proprio nome scritto, perché un'icona senza nome non si sceglie: si indovina.
//
// Da tastiera: il pulsante che apre è un bottone (Tab per raggiungerlo, Invio o
// Spazio per aprirlo), le frecce muovono fra le alternative, Invio sceglie, Esc
// chiude senza cambiare e riporta il fuoco al pulsante di partenza. Un clic
// fuori dal riquadro chiude senza cambiare.
//
// Non tiene lo stato: chi lo usa (`IdeShell`) applica la scelta e la manda al
// server. Il selettore riceve `occupato` per non accettare due scelte mentre la
// prima sta ancora scrivendo.

import { useEffect, useId, useRef } from "react";
import type { Dimensione } from "@ragio/core";
import { DIMENSIONE_LABEL } from "@ragio/core";
import { ICONE } from "../lib/icone";
import IconaDimensione from "./IconaDimensione";

interface Props {
  dimensione: Dimensione;
  /** l'icona in uso adesso */
  corrente: string;
  /** l'icona predefinita: è quella a cui torna «predefinita» */
  predefinita: string;
  onScegli: (icona: string) => void;
  onChiudi: () => void;
  /** mentre una scelta è in scrittura sul server */
  occupato?: boolean;
}

export default function SelettoreIcona({
  dimensione,
  corrente,
  predefinita,
  onScegli,
  onChiudi,
  occupato = false,
}: Props) {
  const riquadro = useRef<HTMLDivElement>(null);
  const voci = useRef<Array<HTMLButtonElement | null>>([]);
  const idTitolo = useId();
  const varianti = ICONE[dimensione];

  // il fuoco entra sulla voce corrente all'apertura, così le frecce partono da lì
  useEffect(() => {
    const attuale = varianti.findIndex((v) => v.id === corrente);
    const indice = attuale >= 0 ? attuale : 0;
    voci.current[indice]?.focus();
  }, [corrente, varianti]);

  // un clic fuori dal riquadro chiude senza cambiare
  useEffect(() => {
    const suPuntatore = (e: MouseEvent) => {
      if (!riquadro.current) return;
      if (!riquadro.current.contains(e.target as Node)) onChiudi();
    };
    // `pointerdown` arriva prima del clic sul pulsante che ha aperto il
    // selettore: si ascolta sul documento ma con un giro di ritardo, altrimenti
    // il primo clic chiuderebbe subito quello che sta per aprirsi
    let attivo = false;
    const timer = window.setTimeout(() => {
      attivo = true;
    }, 0);
    const ascolta = (e: MouseEvent) => {
      if (attivo) suPuntatore(e);
    };
    document.addEventListener("pointerdown", ascolta);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", ascolta);
    };
  }, [onChiudi]);

  const suTasto = (e: React.KeyboardEvent, indice: number) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onChiudi();
      return;
    }
    // Invio e Spazio scelgono la voce che ha il fuoco. Si gestiscono qui e non
    // si lasciano al clic nativo del bottone: così la scelta è la stessa con un
    // lettore di schermo, con la tastiera e con il puntatore, e il
    // `preventDefault` evita che il browser aggiunga un secondo clic sopra.
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      onScegli(varianti[indice].id);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      const n = (indice + 1) % varianti.length;
      voci.current[n]?.focus();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      const n = (indice - 1 + varianti.length) % varianti.length;
      voci.current[n]?.focus();
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      voci.current[0]?.focus();
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      voci.current[varianti.length - 1]?.focus();
    }
  };

  return (
    <div
      className="selettore-icona"
      ref={riquadro}
      role="dialog"
      aria-label={`icona di ${DIMENSIONE_LABEL[dimensione]}`}
      aria-describedby={idTitolo}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onChiudi();
        }
      }}
    >
      <p className="selettore-testa" id={idTitolo}>
        icona di {DIMENSIONE_LABEL[dimensione]}
      </p>
      <ul className="selettore-voci">
        {varianti.map((v, i) => {
          const attiva = v.id === corrente;
          return (
            <li key={v.id}>
              <button
                ref={(el) => {
                  voci.current[i] = el;
                }}
                className={`selettore-voce ${attiva ? "attiva" : ""}`}
                aria-pressed={attiva}
                disabled={occupato}
                onClick={() => onScegli(v.id)}
                onKeyDown={(e) => suTasto(e, i)}
                title={v.descrizione}
              >
                <IconaDimensione dimensione={dimensione} icona={v.id} decorativa />
                <span className="selettore-etichetta">{v.etichetta}</span>
                {attiva && <span className="selettore-scelta">in uso</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="selettore-piede">
        <button
          className="selettore-default"
          disabled={occupato || corrente === predefinita}
          onClick={() => onScegli(predefinita)}
        >
          torna alla predefinita
        </button>
        <button className="selettore-chiudi" onClick={onChiudi}>
          chiudi
        </button>
      </div>
    </div>
  );
}
