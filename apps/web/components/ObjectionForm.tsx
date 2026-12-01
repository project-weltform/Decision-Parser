"use client";

import { useState } from "react";
import type { Objection } from "../lib/store";

interface Props {
  caseId: string;
  targetId: string;
  code: string | null;
  onAdded: (o: Objection) => void;
}

export default function ObjectionForm({ caseId, targetId, code, onAdded }: Props) {
  const [aperto, setAperto] = useState(false);
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [invio, setInvio] = useState(false);

  if (!aperto) {
    return (
      <button onClick={() => setAperto(true)} style={{ marginTop: 12 }}>
        obietta a questo punto
      </button>
    );
  }

  const invia = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrore(null);
    setInvio(true);
    try {
      const res = await fetch("/api/objections", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ caseId, targetId, code, author, text }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrore(data.error ?? "obiezione non registrata");
        return;
      }
      onAdded(data.objection as Objection);
      setText("");
      setAperto(false);
    } catch {
      setErrore("non è stato possibile raggiungere il registro delle obiezioni");
    } finally {
      setInvio(false);
    }
  };

  return (
    <form className="modulo-obiezione" onSubmit={invia}>
      <div>
        <label htmlFor={`autore-${targetId}`}>
          chi scrive (l'attribuzione è parte del dato)
        </label>
        <input
          id={`autore-${targetId}`}
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="nome o sigla, come vuoi essere citato"
          required
          maxLength={120}
        />
      </div>
      <div>
        <label htmlFor={`testo-${targetId}`}>la motivazione, in prosa</label>
        <textarea
          id={`testo-${targetId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="che cosa non regge, e perché"
          required
          maxLength={4000}
        />
      </div>
      {errore && <p className="errore-modulo">{errore}</p>}
      <div style={{ display: "flex", gap: 12 }}>
        <button type="submit" className="primary" disabled={invio}>
          {invio ? "registro…" : "registra obiezione"}
        </button>
        <button type="button" onClick={() => setAperto(false)} disabled={invio}>
          annulla
        </button>
      </div>
      <p className="meta" style={{ margin: 0 }}>
        L'obiezione viene conservata nel registro del caso insieme al nome che scrivi qui e
        all'ora in cui la registri.
      </p>
    </form>
  );
}
