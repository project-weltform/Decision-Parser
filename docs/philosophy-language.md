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

## Semantic specification (v1)

The graph records an author's explicit reconstruction; element and relation
types constrain what a declaration means, but do not certify its truth or
interpretive fidelity. The parser checks graph integrity and relation endpoint
types. Structural analysis reports missing links as review prompts. Neither
layer evaluates whether a premise is true, an inference is valid, or an
interpretation is faithful to a source.

### Element contracts

| Kind | Meaning in the graph | Structural expectation |
| --- | --- | --- |
| `contesto` | Historical, intellectual, or practical setting in which a position is situated. | Can be the target of `collocata_in`; it is not itself evidence for a thesis. |
| `fatto` | A descriptive claim about a state of affairs. | May be a `premessa_di` an argument or illustrate another element; a source is recommended, not proof of truth. |
| `scenario` | A described possible situation or development. | Can illustrate a case or objection, test a thesis or argument, or be declared as addressed by a response. |
| `concetto` | A term or distinction used in the reconstruction. | Can define or illustrate a claim and be presupposed; it is not automatically a premise. |
| `metodo` | A procedure or practice for investigating, describing, or arguing. | Can be presupposed, situated in a context, or linked to a consequence. |
| `assunzione` | An explicit commitment treated as a starting point. | Can be a premise of an argument or be presupposed by a thesis or argument. |
| `tesi` | A claim whose content or implications are at issue. | Can be supported, contested, tested, situated, or treated as a variant of another thesis. |
| `premessa` | A proposition explicitly used in an argument. | Connect it to an `argomento` with `premessa_di`; a statement merely in the background is not a premise unless the author makes that role explicit. |
| `argomento` | A reason-giving unit offered in support of a thesis. | Expected to link premises with `premessa_di` and a thesis with `sostiene`; these are structural expectations, not proof of validity. |
| `obiezione` | A challenge to a thesis, argument, or premise. | Declare its target with `contesta`; a response is optional in the theory, though its absence can be surfaced for review. |
| `risposta` | A reply to a particular objection. | Link to that objection with `risponde_a`; use `affronta` separately to state which cases or scenarios the reply addresses. |
| `conseguenza` | An implication or result proposed by the reconstruction. | Link its source claim or argument with `produce`; the link does not establish causation. |
| `caso` | An example, historical instance, or thought experiment used in discussion. | Can test a thesis or argument, illustrate another element, or be declared as addressed by a response. `forma_caso` distinguishes its form. |

`natura` qualifies the kind of assertion (descriptive, normative, definitional,
metaphysical, epistemic, or evaluative); it does not replace the element kind.
`statuto` and `attribuita_a` identify whether a formulation is reconstructed
or attributed, but do not by themselves establish authorship or fidelity.
Fields whose applicability is not mechanically decidable remain author
declared. Missing optional fields are not treated as false claims.

### Field contracts

| Field | Applicability and meaning | Cardinality and validation |
| --- | --- | --- |
| `dice` | Optional statement text for any element kind. Without it, the node is only a typed placeholder, not a fully expressed claim. | At most one; repetition warns and the last value is kept. Empty or absent text is allowed for drafts. |
| `natura` | Optional assertion qualifier. Use it when the element's text makes an assertion; it is not the element's role and does not determine relation compatibility. | At most one; repetition warns and the last value is kept. No node kind is rejected solely for lacking it. |
| `statuto` | Optional provenance stance: `ricostruzione` says the formulation is the author's reconstruction; `attribuita` says it is attributed to someone. | At most one; repetition warns and the last value is kept. `attribuita` requires `attribuita_a`. |
| `attribuita_a` | Optional person or source of an attributed formulation. It is not a bibliographic citation. | At most one; repetition warns and the last value is kept. It requires `statuto attribuita`; either missing side warns. |
| `forma_caso` | Optional subtype that distinguishes historical, schematic, and thought-experimental cases. | At most one; repetition warns and the last value is kept. Using it on a non-`caso` warns. |
| `nota` / legacy `stato` | Optional editorial qualification, caveat, or reconstruction note; it is not part of the formal proposition. | One normalized value; repetition across either spelling warns and the last value is kept. The printer emits `nota`. |
| `fonte` | Zero or more bibliographic references attached to an element. A source may have a local ID, title, and optional URL. | Repeatable. Explicit IDs must be unique for anchors to resolve unambiguously; duplicate IDs warn. An omitted ID is generated from the element ID and title. |
| `ancora` | Zero or more pointers from an element to one of its declared sources, optionally with a quotation and/or locator. | Repeatable. The source ID must resolve uniquely; missing or duplicate source IDs warn. An anchor is a navigation aid, not verification. |

These are v1 rules, not a claim that every element must have every field.
Only `forma_caso` has a strict element-kind restriction today. The attribution
pair and source-anchor references are checked for consistency. Other fields
remain optional because whether a qualification is relevant often depends on
the reconstruction and cannot be inferred reliably from the node kind alone.

### Relation contracts

The arrow is always read from `da` to `a`. The parser emits
`relazione_tipizzata_non_compatibile` when either endpoint kind falls outside
the contract. This is a warning: the relation is preserved in the parsed graph
so the author can inspect and correct it.

| Relation | Allowed source → target | Meaning |
| --- | --- | --- |
| `definisce` | `concetto` → `concetto`, `tesi`, `premessa` | Clarifies the content of a term or claim. |
| `presuppone` | `tesi`, `argomento` → `concetto`, `metodo`, `assunzione`, `premessa`, `fatto` | Marks something treated as a presupposition. |
| `premessa_di` | `premessa`, `assunzione`, `fatto` → `argomento` | Declares an input used by an argument. |
| `sostiene` | `argomento` → `tesi` | Offers support; does not entail validity or conclusiveness. |
| `contesta` | `obiezione` → `tesi`, `argomento`, `premessa` | Identifies what the objection challenges. |
| `risponde_a` | `risposta` → `obiezione` | Identifies the objection to which a reply responds. |
| `affronta` | `risposta` → `caso`, `scenario` | Declares a case or scenario addressed by a reply. |
| `illustra` | `concetto`, `fatto`, `scenario`, `caso` → `tesi`, `premessa`, `argomento`, `obiezione`, `caso` | Shows or clarifies a target; it is not automatically evidence for it. |
| `mette_alla_prova` | `caso`, `scenario` → `tesi`, `argomento` | Declares a test or application, not its result. |
| `collocata_in` | `tesi`, `argomento`, `concetto`, `metodo` → `contesto` | Situates an element in a context. |
| `produce` | `tesi`, `argomento`, `metodo` → `conseguenza` | Declares an implication or proposed result, not verified causation. |
| `variante_di` | `tesi` → `tesi` | Relates a thesis to an alternative formulation. |

These are typed contracts, not claims that every philosophical tradition uses
the same conceptual taxonomy. A relation with a different meaning should not
be forced into a nearby type merely to satisfy the table; extend the language
with a documented relation if a recurring use case requires it. No transitivity,
acyclicity, or automatic truth conditions are imposed.

Relation metadata is also optional and author-declared:

| Metadata | Applicable relations | Meaning and behavior |
| --- | --- | --- |
| `forza` | `sostiene`, `contesta` | The author's characterization of support or challenge as `forte`, `debole`, or `contestata`; not a computed score. |
| `esito` | `risponde_a`, `mette_alla_prova` | The author's characterization as `aperta`, `attenuata`, `superata`, or `non_valutata`; not a system verdict. |

Each metadata kind can occur once per relation. Repetition warns and keeps the
last value; use on another relation kind warns but is preserved for inspection.

### Validation levels and limits

1. **Parse and graph integrity:** syntax, duplicate identifiers, missing
   endpoints, source anchors, duplicate relations, and relation endpoint types.
2. **Structural review:** declared but missing argument, premise, objection,
   response, or case links. These findings indicate omissions in the graph;
   they are not universal requirements that every theory close every debate.
3. **Editorial and epistemic reminders:** for example, isolated elements or
   descriptive claims without a declared source. A source supports inspection
   and attribution; it is not an automatic verification.
4. **Interpretive and logical assessment:** validity of inference, truth of
   premises, adequacy of an objection or reply, and fidelity to an author remain
   outside automatic validation.

## Elements and relations

Philosophical element kinds include `contesto`, `fatto`, `scenario`, `concetto`, `metodo`, `assunzione`, `tesi`, `premessa`, `argomento`, `obiezione`, `risposta`, `conseguenza`, and `caso`. A `metodo` describes a procedure or practice used to investigate or describe a phenomenon. A `scenario` describes a possible development of the world; a `caso` is an example or thought experiment used to test a claim. Elements can have `dice`, `natura`, `statuto`, `attribuita_a`, `forma_caso`, `nota`, `fonte`, and `ancora` fields.

The optional `natura` field qualifies an assertion as `descrittiva`, `normativa`, `definitoria`, `metafisica`, `epistemica`, or `valutativa`; it is separate from the element kind, so a method need not itself be an assertion. `statuto ricostruzione` marks an authorial reconstruction, while `statuto attribuita` must be paired with `attribuita_a "Author"` to identify the person to whom the position is attributed. `forma_caso` is available on cases with values `storico`, `schematico`, or `esperimento_mentale`. `nota` is free editorial context. The older `stato "..."` spelling remains accepted as an alias for `nota`; the canonical printer writes `nota`. Single-valued fields (`dice`, `natura`, `statuto`, `attribuita_a`, `forma_caso`, and `nota`) warn on repetition and use the last value.

Each `fonte` has an ID, title, and optional URL: `fonte husserl_ideen "Edmund Husserl, Ideen I (1913)"`. For compatibility, the ID may be omitted; the parser then derives a stable slug from the element ID and source title, and the canonical printer writes it explicitly. An `ancora` refers to a source ID and may include a quotation and/or locator, for example `ancora husserl_ideen citazione "..." localizzatore "§ 31"`. Anchors are preserved in the parsed model and checked against declared source IDs; the current editor does not yet provide a dedicated anchor-management interface. An anchor helps a reader inspect a reconstruction against a source, but does not by itself establish interpretive fidelity.

Relations use `relazione TYPE source -> target`; see the typed relation contracts above. Use `risponde_a risposta -> obiezione` to connect a response to an objection, and `affronta risposta -> caso` to declare that it addresses a test case. A response or test relation may declare `esito aperta`, `esito attenuata`, `esito superata`, or `esito non_valutata`; a support or challenge relation may declare `forza forte`, `forza debole`, or `forza contestata`. For example, `relazione risponde_a risposta -> obiezione esito aperta`. These optional fields are absent from legacy relations and do not change their interpretation. In the editor, non-conclusive response outcomes appear as reminders, not as judgments about the argument. The parser checks that relation endpoints exist, warns when endpoint kinds do not match the relation contract, and warns when metadata is repeated or used with an incompatible relation type or when an identical relation is declared more than once; duplicate declarations are retained in the parsed graph. It does not judge whether the interpretation is sound or whether an argument is valid.

The right-hand editor panel also runs a separate structural analysis on the declared graph. Structural findings include theses without a linked supporting argument, arguments without premises or a supported thesis, assumptions presupposed by a thesis but not linked as premises to its supporting argument, objections without a declared response, and cases whose coverage by a related response is not explicitly declared with `affronta`. Exploratory reminders flag isolated elements and facts or descriptive premises without a declared source; these are not treated as defects. Findings link back to the involved elements. They are prompts to review the reconstruction, not claims that an argument is false, invalid, or conclusively answered; an objection may intentionally remain open. In particular, the tool cannot infer from prose whether consequences are the only moral criterion or whether aggregation and maximization are justified; the author must represent those steps as elements and relations.

The left outline and the right-hand overview use the same theory-specific groups: context and facts, concepts, methods and premises, theses and arguments, objections and responses, and scenarios, cases, and consequences. The philosophical overview does not display the five decision dimensions or their epistemic character. Each group has a customizable icon using the same picker as decision documents. The groups organize elements for navigation without changing their meaning or asserting that a philosophical thesis is a decision problem. The detail panel shows the statement's nature, note, sources, typed relations, and structural findings.

[`cases/filosofia/etica/utilitarismo-classico.ragio`](../cases/filosofia/etica/utilitarismo-classico.ragio) is an introductory, commented reconstruction. Its comments explain how to read the sections and clarify that sources, replies, and thought experiments have limited roles; they are not parsed as claims or relations. It separates historical context, empirical claims, normative assumptions, thesis, supporting argument, objection, response, and thought experiment. The decision validator does not score or issue decision findings for philosophical documents.

[`cases/filosofia/mente/spazio-lavoro-neuronale-globale.ragio`](../cases/filosofia/mente/spazio-lavoro-neuronale-globale.ragio) reconstructs the Global Neuronal Workspace Theory (GNWT) as an account primarily of conscious access. It includes blindsight as a test case and the 2025 adversarial comparison with Integrated Information Theory as a contemporary challenge to specific GNWT predictions, not as a definitive refutation.

[`cases/filosofia/mente/informazione-integrata-iit.ragio`](../cases/filosofia/mente/informazione-integrata-iit.ragio) presents IIT 4.0 as a competing account, separating its phenomenological assumptions, central argument, empirical test, and open objection. The 2025 comparison challenges a specific prediction about sustained posterior cortical synchrony; the document does not treat this as a definitive refutation of IIT.

[`cases/filosofia/politica/teoria-critica-contemporanea.ragio`](../cases/filosofia/politica/teoria-critica-contemporanea.ragio) compares Habermas's deliberative account of democratic legitimacy, Honneth's focus on recognition, and Fraser's multidimensional account of justice. It keeps their theses and arguments distinct and tests them against a shared schematic case; it does not present them as a unified theory.

[`cases/filosofia/tecnologia/transumanesimo.ragio`](../cases/filosofia/tecnologia/transumanesimo.ragio) presents transhumanism as a heterogeneous family of positions. It contrasts a conditional defense of voluntary enhancement with concerns about unequal access, competitive pressure, and the contested boundary between therapy and enhancement.

[`cases/filosofia/metafisica/realismo-strutturale.ragio`](../cases/filosofia/metafisica/realismo-strutturale.ragio) distinguishes epistemic structural realism, which limits realist knowledge primarily to relational structure, from ontic structural realism, which makes the stronger claim that structure is fundamental. It makes explicit that continuity across theory change does not by itself establish the ontic thesis, and includes objections about the informativeness of structure and the identity of relata.

[`cases/filosofia/esperienza/fenomenologia.ragio`](../cases/filosofia/esperienza/fenomenologia.ragio) introduces Husserlian phenomenology through intentionality, epoché, and the lifeworld, then distinguishes Merleau-Ponty's embodied development. It includes open questions about first-person description, intersubjectivity, and the relation between phenomenology and causal science; it does not present the tradition as a single settled doctrine.

The philosophical catalog is grouped by area: ethics, political philosophy, philosophy of science, philosophy of mind, metaphysics, experience, and technology. Further comparisons include [Stoic ethics](../cases/filosofia/etica/stoicismo.ragio), [care ethics](../cases/filosofia/etica/etica-della-cura.ragio), [Hobbesian contract theory](../cases/filosofia/politica/contrattualismo-hobbesiano.ragio), and [Kuhn's account of paradigms and scientific revolutions](../cases/filosofia/scienza/paradigmi-kuhn.ragio). These are introductory reconstructions with explicit objections, not definitive accounts of the traditions.

Create a philosophical document from the shared catalog by choosing the `filosofia` profile. The file is stored under `cases/`, can be edited and versioned in the same IDE, and can be imported, renamed, moved, archived, or deleted through the same catalog operations.
