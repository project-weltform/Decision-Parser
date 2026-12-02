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

The optional `natura` field qualifies the statement as `descrittiva`, `normativa`, `definitoria`, `metafisica`, `epistemica`, or `valutativa`. `stato` can distinguish a reconstruction, an open question, or another editorial qualification. `dice`, `natura`, and `stato` are single-valued fields: repeating one produces a parser warning, and the last value is used. `fonte` is repeatable and preserves each declared source; a source can include an optional URL.

Relations use `relazione TYPE source -> target`. Available types are `definisce`, `presuppone`, `premessa_di`, `sostiene`, `contesta`, `risponde_a`, `affronta`, `illustra`, `mette_alla_prova`, `collocata_in`, `produce`, and `variante_di`. Use `risponde_a risposta -> obiezione` to connect a response to an objection, and `affronta risposta -> caso` to declare that it addresses a test case. The parser checks that relation endpoints exist and warns when an identical relation is declared more than once; duplicate declarations are retained in the parsed graph. It does not judge whether the interpretation is sound or whether an argument is valid.

The right-hand editor panel also runs a separate structural analysis on the declared graph. Structural findings include theses without a linked supporting argument, arguments without premises or a supported thesis, assumptions presupposed by a thesis but not linked as premises to its supporting argument, objections without a declared response, and cases whose coverage by a related response is not explicitly declared with `affronta`. Exploratory reminders flag isolated elements and facts or descriptive premises without a declared source; these are not treated as defects. Findings link back to the involved elements. They are prompts to review the reconstruction, not claims that an argument is false, invalid, or conclusively answered; an objection may intentionally remain open. In particular, the tool cannot infer from prose whether consequences are the only moral criterion or whether aggregation and maximization are justified; the author must represent those steps as elements and relations.

The left outline and the right-hand overview use the same theory-specific groups: context and facts, concepts and premises, theses and arguments, objections and responses, and scenarios, cases, and consequences. The philosophical overview does not display the five decision dimensions or their epistemic character. Each group has a customizable icon using the same picker as decision documents. The groups organize elements for navigation without changing their meaning or asserting that a philosophical thesis is a decision problem. The detail panel shows the statement's nature, state, sources, typed relations, and structural findings.

[`cases/utilitarismo-classico.ragio`](../cases/utilitarismo-classico.ragio) is an introductory, commented reconstruction. Its comments explain how to read the sections and clarify that sources, replies, and thought experiments have limited roles; they are not parsed as claims or relations. It separates historical context, empirical claims, normative assumptions, thesis, supporting argument, objection, response, and thought experiment. The decision validator does not score or issue decision findings for philosophical documents.

[`cases/spazio-lavoro-neuronale-globale.ragio`](../cases/spazio-lavoro-neuronale-globale.ragio) reconstructs the Global Neuronal Workspace Theory (GNWT) as an account primarily of conscious access. It includes blindsight as a test case and the 2025 adversarial comparison with Integrated Information Theory as a contemporary challenge to specific GNWT predictions, not as a definitive refutation.

[`cases/informazione-integrata-iit.ragio`](../cases/informazione-integrata-iit.ragio) presents IIT 4.0 as a competing account, separating its phenomenological assumptions, central argument, empirical test, and open objection. The 2025 comparison challenges a specific prediction about sustained posterior cortical synchrony; the document does not treat this as a definitive refutation of IIT.

[`cases/teoria-critica-contemporanea.ragio`](../cases/teoria-critica-contemporanea.ragio) compares Habermas's deliberative account of democratic legitimacy, Honneth's focus on recognition, and Fraser's multidimensional account of justice. It keeps their theses and arguments distinct and tests them against a shared schematic case; it does not present them as a unified theory.

[`cases/transumanesimo.ragio`](../cases/transumanesimo.ragio) presents transhumanism as a heterogeneous family of positions. It contrasts a conditional defense of voluntary enhancement with concerns about unequal access, competitive pressure, and the contested boundary between therapy and enhancement.

[`cases/realismo-strutturale.ragio`](../cases/realismo-strutturale.ragio) distinguishes epistemic structural realism, which limits realist knowledge primarily to relational structure, from ontic structural realism, which makes the stronger claim that structure is fundamental. It makes explicit that continuity across theory change does not by itself establish the ontic thesis, and includes objections about the informativeness of structure and the identity of relata.

Create a philosophical document from the shared catalog by choosing the `filosofia` profile. The file is stored under `cases/`, can be edited and versioned in the same IDE, and can be imported, renamed, moved, archived, or deleted through the same catalog operations.
