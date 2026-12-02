# Philosophical documents in `.ragio`

Philosophical documents are part of the shared `.ragio` catalog and use the same three-panel IDE as decision documents. A document beginning with `filosofia` selects the philosophical profile; existing decision files keep their current syntax and validation behavior.

## Example

```ragio
filosofia "A philosophical theory"
ambito "Normative ethics"

elemento benessere :: concetto
  dice "The good whose value the theory considers morally relevant."
  natura definitoria

elemento tesi :: tesi
  dice "The central claim of the theory."
  natura normativa

elemento argomento :: argomento
  dice "An argument offered in support of the claim."

elemento premessa :: premessa
  dice "A premise used by the argument."

elemento obiezione :: obiezione
  dice "A challenge to the theory's central claim."

relazione presuppone tesi -> benessere
relazione premessa_di premessa -> argomento
relazione sostiene argomento -> tesi
relazione contesta obiezione -> tesi
```

## Elements and relations

Philosophical element kinds include `contesto`, `fatto`, `scenario`, `concetto`, `assunzione`, `tesi`, `premessa`, `argomento`, `obiezione`, `risposta`, `conseguenza`, and `caso`. A `scenario` describes a possible development of the world; a `caso` is an example or thought experiment used to test a claim. Each element can have `dice`, `natura`, `stato`, and repeatable `fonte` fields.

The optional `natura` field qualifies the statement as `descrittiva`, `normativa`, `definitoria`, `metafisica`, `epistemica`, or `valutativa`. `stato` can distinguish a reconstruction, an open question, or another editorial qualification. Sources can include an optional URL.

Relations use `relazione TYPE source -> target`. Available types are `definisce`, `presuppone`, `premessa_di`, `sostiene`, `contesta`, `risponde_a`, `illustra`, `mette_alla_prova`, `collocata_in`, `produce`, and `variante_di`. The parser checks that relation endpoints exist; it does not judge whether the interpretation is sound or whether an argument is valid.

The right-hand editor panel also runs a separate structural analysis on the declared graph. It reports supporting arguments with no linked premises, assumptions presupposed by a thesis but not linked as premises to its supporting argument, and cases whose coverage by a response to a related objection is not explicitly declared. Findings link back to the involved elements. These are prompts to review the reconstruction, not claims that an argument is false, invalid, or conclusively answered. In particular, the tool cannot infer from prose whether consequences are the only moral criterion or whether aggregation and maximization are justified; the author must represent those steps as elements and relations.

The left outline keeps the IDE's familiar grouped navigation, but philosophical documents use theory-specific groups: context and facts, concepts and premises, theses and arguments, objections and responses, and scenarios, cases, and consequences. Each group has a customizable icon using the same picker as decision documents. The groups organize elements for navigation without changing their meaning or asserting that a philosophical thesis is a decision problem. The detail panel shows the statement's nature, state, sources, and typed relations.

[`cases/utilitarismo-classico.ragio`](../cases/utilitarismo-classico.ragio) is an introductory, commented reconstruction. Its comments explain how to read the sections and clarify that sources, replies, and thought experiments have limited roles; they are not parsed as claims or relations. It separates historical context, empirical claims, normative assumptions, thesis, supporting argument, objection, response, and thought experiment. The decision validator does not score or issue decision findings for philosophical documents.

Create a philosophical document from the shared catalog by choosing the `filosofia` profile. The file is stored under `cases/`, can be edited and versioned in the same IDE, and can be imported, renamed, moved, archived, or deleted through the same catalog operations.
