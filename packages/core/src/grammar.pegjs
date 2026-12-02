/*  Ragio — grammatica del linguaggio a cinque dimensioni
 *
 *  Un documento è una sequenza di righe di primo livello (colonna 1), ognuna
 *  delle quali apre un blocco i cui campi stanno indentati sotto.
 *
 *  Documento  := (riga)*
 *
 *  Righe di primo livello:
 *      ragionamento "titolo"
 *      tipo politica|regolatoria|clinica|tecnica|etica|aziendale|esempio
 *      caso "descrizione del caso"
 *      decisore <id>: "nome"
 *      interessato <id>: "nome"                 (ripetibile)
 *      documento <id>: "titolo" @ <url>         (ripetibile: fonti del caso)
 *      elemento <id> :: <natura>                (ripetibile) + campi
 *
 *  Nature, e a quale dimensione appartiene ciascuna:
 *      entita, relazione, assunzione            → Reality
 *      condizione, perimetro                    → Context
 *      scenario                                 → Scenario
 *      criticita, obiettivo, vincolo            → Problem
 *      alternativa, conseguenza                 → Decision
 *
 *  Campi (indentati sotto il proprio «elemento»):
 *      dice "il testo"
 *      fonte "riferimento" [@ indirizzo]
 *      dipende da <id>[, <id>...]      la dipendenza, dichiarata dall'autore
 *      sostegno stimata|plausibile|speculativa     (solo scenario)
 *      valuta <id>[, <id>...]          gli obiettivi su cui si valuta (alternativa)
 *      scartata "perché è stata esclusa"           (alternativa)
 *      adottata                                    (alternativa: è quella scelta)
 *      di <id>                         l'alternativa da cui discende (conseguenza)
 *      cambiato "che cosa è cambiato"               (marca l'elemento come modificato)
 *      allineato                                   (riletto dopo il cambiamento a monte)
 *      tocca <id>[, <id>...]           i portatori di interesse coinvolti
 *      obietta <id>[, <id>...]         gli elementi a cui si obietta
 *      risponde a <id>                 l'obiezione che questa replica affronta
 *      replica "la risposta all'obiezione"
 *
 *  I commenti («#» fino a fine riga) sono rimossi prima del parsing dal
 *  preprocessore in parse.ts, che rispetta le stringhe.
 */

{
  function at(node) { node.line = location().start.line; return node; }
}

Document
  = entries:Entry* !. {
      return { items: entries.filter(function (e) { return e !== null; }) };
    }

Entry
  = H* it:(Header / Interessato / Documento / Elemento) { return it; }
  / EmptyLine

EmptyLine
  = H* NL { return null; }

Header
  = "ragionamento" __ s:Str LineEnd {
      return at({ kind: "ragionamento", titolo: s });
    }
  / "tipo" __ t:TipoCaso LineEnd {
      return at({ kind: "tipo", tipo: t });
    }
  / "caso" __ s:Str LineEnd {
      return at({ kind: "caso", caso: s });
    }
  / "decisore" __ id:Id H* ":" H* s:Str LineEnd {
      return at({ kind: "decisore", id: id, nome: s });
    }

Interessato
  = "interessato" __ id:Id H* ":" H* s:Str LineEnd {
      return at({ kind: "interessato", id: id, nome: s });
    }

Documento
  = "documento" __ id:Id H* ":" H* s:Str u:(H* "@" __ url:Url { return url; })? LineEnd {
      return at({ kind: "documento", id: id, titolo: s, url: u !== null && u !== undefined ? u : null });
    }

Elemento
  = "elemento" __ id:Id H* "::" H* nat:Natura LineEnd fields:ElemField* {
      return at({ kind: "elemento", id: id, natura: nat, campi: fields });
    }

ElemField
  = H* "dice" __ v:Str le:LineEnd { return { t: "dice", v: v, line: location().start.line }; }
  / H* "fonte" __ v:Str u:(H* "@" __ url:Url { return url; })? le:LineEnd {
      return { t: "fonte", v: v, url: u !== null && u !== undefined ? u : null, line: location().start.line };
    }
  / H* "dipende" __ "da" __ v:Refs le:LineEnd { return { t: "dipendeDa", v: v, line: location().start.line }; }
  / H* "sostegno" __ v:Sostegno le:LineEnd { return { t: "sostegno", v: v, line: location().start.line }; }
  / H* "valuta" __ v:Refs le:LineEnd { return { t: "valuta", v: v, line: location().start.line }; }
  / H* "scartata" __ v:Str le:LineEnd { return { t: "scartata", v: v, line: location().start.line }; }
  / H* "di" __ v:Id le:LineEnd { return { t: "di", v: v, line: location().start.line }; }
  / H* "adottata" le:LineEnd { return { t: "adottata", v: true, line: location().start.line }; }
  / H* "cambiato" __ v:Str le:LineEnd { return { t: "cambiato", v: v, line: location().start.line }; }
  / H* "allineato" le:LineEnd { return { t: "allineato", v: true, line: location().start.line }; }
  / H* "tocca" __ v:Refs le:LineEnd { return { t: "tocca", v: v, line: location().start.line }; }
  / H* "obietta" __ v:Refs le:LineEnd { return { t: "obietta", v: v, line: location().start.line }; }
  / H* "risponde" __ "a" __ v:Id le:LineEnd { return { t: "rispondeA", v: v, line: location().start.line }; }
  / H* "replica" __ v:Str le:LineEnd { return { t: "replica", v: v, line: location().start.line }; }

Natura "natura dell'elemento"
  = n:("entita" / "relazione" / "assunzione" / "condizione" / "perimetro" / "scenario"
      / "criticita" / "obiettivo" / "vincolo" / "alternativa" / "conseguenza"
      / "contesto" / "fatto" / "concetto" / "metodo" / "tesi" / "premessa" / "argomento" / "obiezione" / "risposta" / "caso") !IdChar {
      return n;
    }

TipoCaso "tipo della decisione"
  = t:("politica" / "regolatoria" / "clinica" / "tecnica" / "etica" / "aziendale" / "esempio") !IdChar {
      return t;
    }

Sostegno "grado di sostegno"
  = g:("speculativa" / "plausibile" / "stimata") !IdChar { return g; }

Refs "elenco di nomi"
  = first:Id rest:(H* "," H* i:Id { return i; })* { return [first].concat(rest); }

Url
  = $( [^ \t\r\n"]+ )

Str "testo tra virgolette"
  = '"' chars:Char* '"' { return chars.join(""); }

Char
  = "\\" c:Escapable { return c; }
  / [^"\\\n]

Escapable
  = '"' { return '"'; }
  / "\\" { return "\\"; }
  / "n" { return "\n"; }
  / "t" { return "\t"; }

Id "nome"
  = $( [a-z] [a-z0-9_]* )

IdChar = [a-z0-9_]

H = [ \t]
NL = "\r\n" / "\n"
__ = [ \t]+

LineEnd = H* (NL / EOF)
EOF = !.
