"use client";

// Le icone delle dimensioni, disegnate come SVG monocromo.
//
// Perché disegnate e non emoji: un'emoji cambia forma e colore da un sistema
// all'altro, e in un tool che deve avere lo stesso apparato visivo per chiunque
// apra il corpus questo è un difetto. Questi simboli sono tratti che prendono il
// colore del testo (`currentColor`), quindi seguono il tema chiaro e scuro senza
// una seconda tavolozza, e la loro dimensione è quella del testo che affiancano.
//
// Il nome accessibile: quando l'icona sta da sola (dentro un pulsante che non ha
// altro testo) si dà `role="img"` con `aria-label`; quando accanto c'è già il
// nome della dimensione scritto, l'icona è `decorativa` e viene nascosta agli
// lettori di schermo, che leggerebbero due volte la stessa parola.

import type { Dimensione } from "@ragio/core";
import { DIMENSIONE_LABEL } from "@ragio/core";

interface Props {
  dimensione: Dimensione;
  /** l'id dell'icona scelta per quella dimensione */
  icona: string;
  /** la dimensione, in pixel; il default è la dimensione del testo */
  misura?: number;
  /**
   * true quando accanto all'icona c'è già il nome della dimensione scritto:
   * l'icona non si annuncia, perché il nome c'è. false (default) quando l'icona
   * è l'unico segno e deve portare lei il nome.
   */
  decorativa?: boolean;
  className?: string;
}

/** I tratti di ogni icona, nel sistema di coordinate 0 0 24 24. */
function Tratti({ icona }: { icona: string }) {
  switch (icona) {
    case "cubo":
      return (
        <>
          <path d="M12 3 20.5 7.7v8.6L12 21 3.5 16.3V7.7L12 3Z" />
          <path d="M3.5 7.7 12 12.4l8.5-4.7M12 12.4V21" />
        </>
      );
    case "globo":
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <ellipse cx="12" cy="12" rx="3.8" ry="8.5" />
          <path d="M3.7 9.2h16.6M3.7 14.8h16.6" />
        </>
      );
    case "montagna":
      return (
        <>
          <path d="M2.5 19 9 8l3.4 5.4L15 9l6.5 10H2.5Z" />
          <path d="M7.2 11.6 9 14l1.8-2.4" />
        </>
      );
    case "onda":
      return <path d="M2 13.5c2.2-5 4.4-5 6.6 0s4.4 5 6.6 0 4.4-5 6.6 0" />;
    case "griglia":
      return (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" />
          <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
        </>
      );
    case "cornice":
      return (
        <>
          <rect x="2.5" y="4.5" width="19" height="15" />
          <rect x="6.5" y="8.5" width="11" height="7" />
        </>
      );
    case "cerchio":
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
        </>
      );
    case "lampada":
      return (
        <>
          <path d="M12 3.5a5 5 0 0 0-3 9v2h6v-2a5 5 0 0 0-3-9Z" />
          <path d="M9.8 17.5h4.4M10.5 20.5h3" />
        </>
      );
    case "mappa":
      return (
        <>
          <path d="M2.5 6.5 9 4l6 2.5 6.5-2.5v13L15 19.5 9 17l-6.5 2.5v-13Z" />
          <path d="M9 4v13M15 6.5v13" />
        </>
      );
    case "bussola":
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M15.2 8.8 13.4 13.4 8.8 15.2l1.8-4.6 4.6-1.8Z" />
        </>
      );
    case "biforcazione":
      return (
        <>
          <path d="M4 12h6" />
          <path d="M10 12c3 0 3-5 6-5h4M10 12c3 0 3 5 6 5h4" />
          <circle cx="4" cy="12" r="1.4" />
        </>
      );
    case "orizzonte":
      return (
        <>
          <path d="M2.5 17h19" />
          <path d="M8.5 17a3.5 3.5 0 0 1 7 0" />
          <path d="M12 4v3M5.6 7.6l2.1 2.1M18.4 7.6l-2.1 2.1M2.5 12.5h1.6M19.9 12.5h1.6" />
        </>
      );
    case "dado":
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none" />
        </>
      );
    case "nuvola":
      return <path d="M6.5 18.5h11a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.4A3.8 3.8 0 0 0 6.5 18.5Z" />;
    case "traiettoria":
      return (
        <>
          <path d="M3 19c6 0 4-12 9-12s4 9 9 9" strokeDasharray="3 2.4" />
          <path d="M18.4 13.6 21 16l-2.6 2.4" />
        </>
      );
    case "bersaglio":
      return (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.8" />
          <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
        </>
      );
    case "nodo":
      return (
        <>
          <circle cx="9" cy="12" r="5" />
          <circle cx="15" cy="12" r="5" />
        </>
      );
    case "crepa":
      return <path d="M13 2.5 9 9.5h4l-3 5h3.5l-1.5 7" />;
    case "lucchetto":
      return (
        <>
          <rect x="4.5" y="10.5" width="15" height="10" rx="1.5" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
          <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        </>
      );
    case "segnale":
      return (
        <>
          <path d="M12 3.5 21.5 20h-19L12 3.5Z" />
          <path d="M12 9.5v5" />
          <circle cx="12" cy="17.2" r="1" fill="currentColor" stroke="none" />
        </>
      );
    case "bilancia":
      return (
        <>
          <path d="M12 3.5v17M7.5 20.5h9" />
          <path d="M4 8h16" />
          <path d="M4 8 1.8 13.2a3.6 3.6 0 0 0 4.4 0L4 8ZM20 8l-2.2 5.2a3.6 3.6 0 0 0 4.4 0L20 8Z" />
        </>
      );
    case "bivio":
      return (
        <>
          <path d="M12 20.5V13" />
          <path d="M12 13 6 5.5M12 13l6-7.5" />
          <path d="M3.6 8.6 6 5.5l2.7 2.6M15.3 8.1l2.7-2.6 2.4 3.1" />
        </>
      );
    case "bandiera":
      return (
        <>
          <path d="M6 21V3.5" />
          <path d="M6 4h11.5l-2.5 4 2.5 4H6" />
        </>
      );
    case "faro":
      return (
        <>
          <path d="M9.5 20.5 10.6 9h2.8l1.1 11.5" />
          <path d="M10.6 9h2.8M9.8 6.2h4.4V9H9.8V6.2Z" />
          <path d="M9.8 7.6 5 4.6M14.2 7.6 19 4.6" />
        </>
      );
    case "chiave":
      return (
        <>
          <circle cx="8" cy="8" r="3.8" />
          <path d="M10.7 10.7 20 20M17.4 17.4l-2 2M14.6 14.6l-2 2" />
        </>
      );
    default:
      // un id che non conosciamo (file vecchio) non deve lasciare un buco:
      // si disegna un segno neutro, e il testo accanto dice comunque chi è
      return <circle cx="12" cy="12" r="7" strokeDasharray="2.5 3" />;
  }
}

export default function IconaDimensione({ dimensione, icona, misura, decorativa = false, className }: Props) {
  const nome = DIMENSIONE_LABEL[dimensione];
  return (
    <svg
      className={["icona-dim", className].filter(Boolean).join(" ")}
      width={misura ?? "1em"}
      height={misura ?? "1em"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={decorativa ? true : undefined}
      role={decorativa ? undefined : "img"}
      aria-label={decorativa ? undefined : nome}
      focusable="false"
    >
      <Tratti icona={icona} />
    </svg>
  );
}
