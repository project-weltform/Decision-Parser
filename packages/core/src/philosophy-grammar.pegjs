{
  function at(node) { node.line = location().start.line; return node; }
}

Document
  = entries:Entry* !. {
      return { items: entries.filter(function (e) { return e !== null; }) };
    }

Entry
  = H* it:(Header / Element / Relation) { return it; }
  / EmptyLine

EmptyLine
  = H* NL { return null; }

Header
  = "filosofia" __ s:Str LineEnd {
      return at({ kind: "filosofia", titolo: s });
    }
  / "ambito" __ s:Str LineEnd {
      return at({ kind: "ambito", testo: s });
    }

Element
  = "elemento" __ id:Id __ "::" __ tipo:ElementKind LineEnd fields:Field* {
      return at({ kind: "elemento", id: id, tipo: tipo, campi: fields });
    }

Field
  = H* "dice" __ v:Str le:LineEnd { return { t: "dice", v: v, line: location().start.line }; }
  / H* "natura" __ v:AssertionKind le:LineEnd { return { t: "natura", v: v, line: location().start.line }; }
  / H* "stato" __ v:Str le:LineEnd { return { t: "stato", v: v, line: location().start.line }; }
  / H* "fonte" __ v:Str u:(H* "@" __ url:Url { return url; })? le:LineEnd {
      return { t: "fonte", v: v, url: u !== null && u !== undefined ? u : null, line: location().start.line };
    }

Relation
  = "relazione" __ tipo:RelationKind __ da:Id __ "->" __ a:Id LineEnd {
      return at({ kind: "relazione", tipo: tipo, da: da, a: a });
    }

ElementKind
  = k:("contesto" / "fatto" / "scenario" / "concetto" / "assunzione" / "tesi" / "premessa"
      / "argomento" / "obiezione" / "risposta" / "conseguenza" / "caso") !IdChar { return k; }

AssertionKind
  = k:("descrittiva" / "normativa" / "definitoria" / "metafisica" / "epistemica" / "valutativa") !IdChar { return k; }

RelationKind
  = k:("definisce" / "presuppone" / "premessa_di" / "sostiene" / "contesta" / "risponde_a" / "affronta"
      / "illustra" / "mette_alla_prova" / "collocata_in" / "produce" / "variante_di") !IdChar { return k; }

Url
  = $( [^ \t\r\n"]+ )

Str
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
