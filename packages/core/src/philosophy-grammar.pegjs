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
  / H* "statuto" __ v:ReconstructionStatus le:LineEnd { return { t: "statuto", v: v, line: location().start.line }; }
  / H* "attribuita_a" __ v:Str le:LineEnd { return { t: "attribuita_a", v: v, line: location().start.line }; }
  / H* "forma_caso" __ v:CaseForm le:LineEnd { return { t: "forma_caso", v: v, line: location().start.line }; }
  / H* "nota" __ v:Str le:LineEnd { return { t: "nota", v: v, line: location().start.line }; }
  / H* "stato" __ v:Str le:LineEnd { return { t: "stato", v: v, line: location().start.line }; }
  / H* "fonte" __ id:Id __ v:Str u:(H* "@" __ url:Url { return url; })? le:LineEnd {
      return { t: "fonte", id: id, v: v, url: u !== null && u !== undefined ? u : null, line: location().start.line };
    }
  / H* "fonte" __ v:Str u:(H* "@" __ url:Url { return url; })? le:LineEnd {
      return { t: "fonte", id: null, v: v, url: u !== null && u !== undefined ? u : null, line: location().start.line };
    }
  / H* "ancora" __ sourceId:Id q:(__ "citazione" __ quote:Str { return quote; })? l:(__ "localizzatore" __ locator:Str { return locator; })? le:LineEnd {
      return { t: "ancora", sourceId: sourceId, quote: q !== null && q !== undefined ? q : null, locator: l !== null && l !== undefined ? l : null, line: location().start.line };
    }

Relation
  = "relazione" __ tipo:RelationKind __ da:Id __ "->" __ a:Id metadati:RelationMetadata* LineEnd {
      return at({
        kind: "relazione",
        tipo: tipo,
        da: da,
        a: a,
        metadati: metadati.filter(function (m) { return m !== null; })
      });
    }

RelationMetadata
  = H* "esito" __ v:RelationOutcome { return { t: "esito", v: v }; }
  / H* "forza" __ v:RelationStrength { return { t: "forza", v: v }; }

ElementKind
  = k:("contesto" / "fatto" / "scenario" / "concetto" / "assunzione" / "tesi" / "premessa"
      / "metodo" / "argomento" / "obiezione" / "risposta" / "conseguenza" / "caso") !IdChar { return k; }

AssertionKind
  = k:("descrittiva" / "normativa" / "definitoria" / "metafisica" / "epistemica" / "valutativa") !IdChar { return k; }

ReconstructionStatus
  = k:("ricostruzione" / "attribuita") !IdChar { return k; }

CaseForm
  = k:("storico" / "schematico" / "esperimento_mentale") !IdChar { return k; }

RelationOutcome
  = k:("non_valutata" / "attenuata" / "superata" / "aperta") !IdChar { return k; }

RelationStrength
  = k:("contestata" / "forte" / "debole") !IdChar { return k; }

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
