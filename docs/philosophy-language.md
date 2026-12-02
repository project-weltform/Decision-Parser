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

Philosophical element kinds include `contesto`, `fatto`, `scenario`, `concetto`, `metodo`, `assunzione`, `tesi`, `premessa`, `argomento`, `obiezione`, `risposta`, `conseguenza`, and `caso`. A `metodo` describes a procedure or practice used to investigate or describe a phenomenon. A `scenario` describes a possible development of the world; a `caso` is an example or thought experiment used to test a claim. Elements can have `dice`, `natura`, `statuto`, `attribuita_a`, `forma_caso`, `nota`, `fonte`, and `ancora` fields.

The optional `natura` field qualifies an assertion as `descrittiva`, `normativa`, `definitoria`, `metafisica`, `epistemica`, or `valutativa`; it is separate from the element kind, so a method need not itself be an assertion. `statuto ricostruzione` marks an authorial reconstruction, while `statuto attribuita` must be paired with `attribuita_a "Author"` to identify the person to whom the position is attributed. `forma_caso` is available on cases with values `storico`, `schematico`, or `esperimento_mentale`. `nota` is free editorial context. The older `stato "..."` spelling remains accepted as an alias for `nota`; the canonical printer writes `nota`. Single-valued fields (`dice`, `natura`, `statuto`, `attribuita_a`, `forma_caso`, and `nota`) warn on repetition and use the last value.

Each `fonte` has an ID, title, and optional URL: `fonte husserl_ideen "Edmund Husserl, Ideen I (1913)"`. For compatibility, the ID may be omitted; the parser then derives a stable slug from the element ID and source title, and the canonical printer writes it explicitly. An `ancora` refers to a source ID and may include a quotation and/or locator, for example `ancora husserl_ideen citazione "..." localizzatore "§ 31"`. Anchors are preserved in the parsed model and checked against declared source IDs; the current editor does not yet provide a dedicated anchor-management interface. An anchor helps a reader inspect a reconstruction against a source, but does not by itself establish interpretive fidelity.

Relations use `relazione TYPE source -> target`. Available types are `definisce`, `presuppone`, `premessa_di`, `sostiene`, `contesta`, `risponde_a`, `affronta`, `illustra`, `mette_alla_prova`, `collocata_in`, `produce`, and `variante_di`. Use `risponde_a risposta -> obiezione` to connect a response to an objection, and `affronta risposta -> caso` to declare that it addresses a test case. A response or test relation may declare `esito aperta`, `esito attenuata`, `esito superata`, or `esito non_valutata`; a support or challenge relation may declare `forza forte`, `forza debole`, or `forza contestata`. For example, `relazione risponde_a risposta -> obiezione esito aperta`. These optional fields are absent from legacy relations and do not change their interpretation. In the editor, non-conclusive response outcomes appear as reminders, not as judgments about the argument. The parser checks that relation endpoints exist, warns when metadata is repeated or used with an incompatible relation type, and warns when an identical relation is declared more than once; duplicate declarations are retained in the parsed graph. It does not judge whether the interpretation is sound or whether an argument is valid.

The right-hand editor panel also runs a separate structural analysis on the declared graph. Structural findings include theses without a linked supporting argument, arguments without premises or a supported thesis, assumptions presupposed by a thesis but not linked as premises to its supporting argument, objections without a declared response, and cases whose coverage by a related response is not explicitly declared with `affronta`. Exploratory reminders flag isolated elements and facts or descriptive premises without a declared source; these are not treated as defects. Findings link back to the involved elements. They are prompts to review the reconstruction, not claims that an argument is false, invalid, or conclusively answered; an objection may intentionally remain open. In particular, the tool cannot infer from prose whether consequences are the only moral criterion or whether aggregation and maximization are justified; the author must represent those steps as elements and relations.

The left outline and the right-hand overview use the same theory-specific groups: context and facts, concepts, methods and premises, theses and arguments, objections and responses, and scenarios, cases, and consequences. The philosophical overview does not display the five decision dimensions or their epistemic character. Each group has a customizable icon using the same picker as decision documents. The groups organize elements for navigation without changing their meaning or asserting that a philosophical thesis is a decision problem. The detail panel shows the statement's nature, note, sources, typed relations, and structural findings.

[`cases/filosofia/utilitarismo-classico.ragio`](../cases/filosofia/utilitarismo-classico.ragio) is an introductory, commented reconstruction. Its comments explain how to read the sections and clarify that sources, replies, and thought experiments have limited roles; they are not parsed as claims or relations. It separates historical context, empirical claims, normative assumptions, thesis, supporting argument, objection, response, and thought experiment. The decision validator does not score or issue decision findings for philosophical documents.

[`cases/spazio-lavoro-neuronale-globale.ragio`](../cases/spazio-lavoro-neuronale-globale.ragio) reconstructs the Global Neuronal Workspace Theory (GNWT) as an account primarily of conscious access. It includes blindsight as a test case and the 2025 adversarial comparison with Integrated Information Theory as a contemporary challenge to specific GNWT predictions, not as a definitive refutation.

[`cases/informazione-integrata-iit.ragio`](../cases/informazione-integrata-iit.ragio) presents IIT 4.0 as a competing account, separating its phenomenological assumptions, central argument, empirical test, and open objection. The 2025 comparison challenges a specific prediction about sustained posterior cortical synchrony; the document does not treat this as a definitive refutation of IIT.

[`cases/teoria-critica-contemporanea.ragio`](../cases/teoria-critica-contemporanea.ragio) compares Habermas's deliberative account of democratic legitimacy, Honneth's focus on recognition, and Fraser's multidimensional account of justice. It keeps their theses and arguments distinct and tests them against a shared schematic case; it does not present them as a unified theory.

[`cases/transumanesimo.ragio`](../cases/transumanesimo.ragio) presents transhumanism as a heterogeneous family of positions. It contrasts a conditional defense of voluntary enhancement with concerns about unequal access, competitive pressure, and the contested boundary between therapy and enhancement.

[`cases/realismo-strutturale.ragio`](../cases/realismo-strutturale.ragio) distinguishes epistemic structural realism, which limits realist knowledge primarily to relational structure, from ontic structural realism, which makes the stronger claim that structure is fundamental. It makes explicit that continuity across theory change does not by itself establish the ontic thesis, and includes objections about the informativeness of structure and the identity of relata.

[`cases/filosofia/fenomenologia.ragio`](../cases/filosofia/fenomenologia.ragio) introduces Husserlian phenomenology through intentionality, epoché, and the lifeworld, then distinguishes Merleau-Ponty's embodied development. It includes open questions about first-person description, intersubjectivity, and the relation between phenomenology and causal science; it does not present the tradition as a single settled doctrine.

Create a philosophical document from the shared catalog by choosing the `filosofia` profile. The file is stored under `cases/`, can be edited and versioned in the same IDE, and can be imported, renamed, moved, archived, or deleted through the same catalog operations.
