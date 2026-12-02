# The `ragio` language

This document is the technical reference for the decision profile, its model, parser, and validator. The in-app guide at `/documentazione` explains how to use the workbench and is generated from the validator and the case catalog. The README introduces both profiles; the [philosophical profile reference](philosophy-language.md) documents its graph model, typed relations, metadata, and structural analysis.

`ragio` is a language for recording the reasons behind decisions and philosophical theories so that other people can read, question, and object to them. It does not produce a conclusion. Decision documents make explicit what supports a choice; philosophical documents make explicit concepts, claims, arguments, contexts, and their typed relations.

A document beginning with `filosofia "title"` uses the philosophical profile in the same `.ragio` catalog and IDE. Its graph and analysis are distinct from the five-dimension decision model; philosophical documents do not receive decision-validator findings. Existing decision documents and their validator remain unchanged.

## 1. The model: five dimensions

A decision is not a linear chain of steps. It is an object with five dimensions, connected by relationships that the author **declares** rather than the system infers.

| Dimension | Contents | Epistemic character |
| --- | --- | --- |
| **Reality** | The world, its entities, and their relationships | Descriptive |
| **Context** | Current conditions and the scope of observation | Descriptive |
| **Scenario** | Possible events, developments, and uncertainty | Modal |
| **Problem** | Problems, objectives, and constraints | Normative |
| **Decision** | Alternatives, criteria, and consequences | Prescriptive |

The order describes how reasoning is built: Reality and Context describe what is; Scenario describes what might happen; Problem states what matters and what must not happen; Decision chooses a course of action.

The distinctions matter to the checks:

- Descriptive claims can be accompanied by sources.
- A Scenario can state how strongly its author believes it (`stimata`, `plausibile`, or `speculativa`).
- Objectives live in Problem and provide criteria for evaluating alternatives.
- A Decision that depends only on descriptive or modal premises, without reaching an objective or constraint in Problem, is flagged as `prescrittivo_da_descrittivo`.

## 2. Syntax

A document consists of top-level declarations starting in column 1. Fields are indented beneath their element. Comments begin with `#` and continue to the end of the line; a `#` inside a quoted string is text.

```ragio
ragionamento "A decision about..."
tipo tecnica
caso "What was decided, where, and when"

decisore authority: "Who decides"
interessato community: "Who is affected"
documento source: "Source title" @ https://example.org/source

elemento r_population :: entita
  dice "The population covered by the decision."
  fonte "Population data" @ https://example.org/data

elemento o_health :: obiettivo
  dice "Protect public health."

elemento a_campaign :: alternativa
  dice "Launch a vaccination campaign."
  adottata
  valuta o_health
  dipende da r_population
  obietta r_population

elemento r_response :: entita
  dice "The objection is addressed in the review."
  risponde a a_campaign
  replica "The objection was considered and answered."
```

The syntax keywords remain Italian because they are part of the `ragio` grammar. Every case must declare a `tipo`: `politica`, `regolatoria`, `clinica`, `tecnica`, `etica`, `aziendale`, or `esempio`. Use `esempio` for a fictional case rather than assigning it a real-world category. Identifiers use lowercase letters, digits, and underscores.

### 2.1 Element kinds

An element's kind determines its dimension:

| Kind | Dimension | Meaning |
| --- | --- | --- |
| `entita` | Reality | An entity in the world: a person, structure, or established fact |
| `relazione` | Reality | A relationship between entities |
| `assunzione` | Reality | Something treated as true without a documented source |
| `condizione` | Context | A condition that makes the decision urgent or possible |
| `perimetro` | Context | What the observation includes and excludes |
| `scenario` | Scenario | A possible development of the world |
| `criticita` | Problem | What is wrong and needs to be addressed |
| `obiettivo` | Problem | What the decision aims to achieve; also an evaluation criterion |
| `vincolo` | Problem | What the decision must not violate |
| `alternativa` | Decision | A possible course of action |
| `conseguenza` | Decision | What an alternative may bring about |

### 2.2 Fields

Fields are optional syntactically; the validator may report when an expected field is absent.

| Field | Form | Purpose |
| --- | --- | --- |
| `dice` | `dice "text"` | Describes the element |
| `fonte` | `fonte "reference"` or `fonte "reference" @ https://...` | Records a source |
| `dipende da` | `dipende da id1, id2` | Declares dependencies |
| `sostegno` | `sostegno stimata`, `plausibile`, or `speculativa` | States support for a scenario |
| `valuta` | `valuta objective_id, ...` | Names the objectives used to assess an alternative |
| `scartata` | `scartata "reason"` | Records why an alternative was rejected |
| `adottata` | `adottata` | Marks the chosen alternative |
| `di` | `di alternative_id` | Associates a consequence with an alternative |
| `cambiato` | `cambiato "what changed"` | Marks an element whose basis has changed |
| `allineato` | `allineato` | Marks an element as reviewed after an upstream change |
| `tocca` | `tocca stakeholder_id, ...` | Names affected stakeholders |
| `obietta` | `obietta element_id, ...` | Associates an in-document objection with an element |
| `risponde a` | `risponde a element_id` | Identifies the objection this element responds to |
| `replica` | `replica "response"` | Records a response to an in-document objection |

Fields are restricted by kind. For example, `sostegno` belongs to a Scenario, `valuta` to an alternative, and `di` to a consequence. `risponde a` and `replica` can be used on any element kind. A field used on the wrong kind is discarded from the model and reported as `campo_non_ammesso`; it does not prevent the rest of the document from parsing.

## 3. Declared dependencies and stale elements

Authors declare dependencies explicitly. `dipende da X` means that if X changes, this element should be reviewed because it was built on a version of X that may no longer hold. It does not claim that the element logically follows from X; it is an author-declared relationship that can itself be challenged.

Dependencies usually run from Reality through Context, Scenario, and Problem to Decision. A dependency in the reverse direction is not automatically wrong, but it is reported as the suspicion `dipendenza_retrograda`.

When an element is marked `cambiato`, the model traces declared dependencies outward. Dependent elements become **stale** until marked `allineato`. The finding includes the path through which the change propagated. Stale means “not yet reviewed against this change,” not “incorrect.”

## 4. The validator

The validator accepts a normalized `Ragionamento` and returns a `Report`. It does not score a decision. Its six report sections are `lacune`, `fallacie`, `difetti`, `sospetti`, `stantii`, and `conteggi`; counts support the interface and are not rankings.

Each finding has a case-specific detail, a stable explanation, and a location (an element, the whole document, or a stakeholder).

### 4.1 Gaps (`lacune`)

| Code | What it detects |
| --- | --- |
| `manca_dato_empirico` | No descriptive element, or one without a source or declared dependencies |
| `manca_conseguenza` | No consequences, or an alternative with no consequence associated through `di` |
| `manca_alternativa` | No alternatives, only one alternative, or a rejected alternative without a reason |
| `manca_interesse` | No stakeholder, an unaddressed declared stakeholder, or a Decision that affects no one |
| `manca_valore` | No objective in Problem |
| `manca_sostegno_scenario` | A Scenario has no stated support level |
| `manca_obiettivo_valutato` | An objective is not evaluated by any alternative |
| `manca_valuta` | An alternative states no evaluation criteria |
| `obiezione_non_affrontata` | An element declares `obietta`, but no element declares that it responds to that element |
| `fonte_mai_citata` | A document declared in the header is not referenced by any element's `fonte` |

### 4.2 Fallacies (`fallacie`)

| Code | What it detects |
| --- | --- |
| `prescrittivo_da_descrittivo` | An alternative's dependency chain never reaches Problem |
| `valore_travestito` | A lexical heuristic finds evaluative language in a descriptive or modal element |
| `circolarita` | A cycle in declared dependencies |
| `assunzione_non_dichiarata` | A premise in a decision's chain lacks both a source and dependencies and is not declared as an assumption, or uses language associated with an unstated assumption |

### 4.3 Defects (`difetti`)

| Code | What it detects |
| --- | --- |
| `riferimento_ignoto` | A `dipende da`, `valuta`, `obietta`, or `tocca` reference names no known element or stakeholder |
| `identificatore_duplicato` | Two elements use the same ID |
| `elemento_senza_testo` | An element has no `dice` field |
| `campo_non_ammesso` | A field is not allowed for the element's kind |
| `fonte_ignota` | A cited URL is not among the `documento` declarations |
| `conseguenza_senza_alternativa` | A consequence has no valid `di` association |
| `nessun_elemento` | The document contains no elements |
| `nessuna_decisione` | The document has elements but no alternative |
| `decisione_ambigua` | More than one alternative is marked `adottata` |
| `tipo_mancante` | The required case type is missing or invalid |
| `replica_fuori_posto` | A `replica` has no `risponde a`, names no existing element, or points to an element that does not declare an objection |
| `fonte_non_dichiarata` | Elements cite sources, but the case declares no documents in its header |

### 4.4 Suspicion and staleness

| Code | Section | What it detects |
| --- | --- | --- |
| `dipendenza_retrograda` | `sospetti` | A dependency points against the usual order of dimensions |
| `elemento_stantio` | `stantii` | An element downstream of a changed element has not been marked `allineato` |

These are structural signals, not judgments about whether the decision or its author is right.

## 5. Example cases

The repository includes three active examples:

- **Vajont, 1963** (`cases/decisioni/infrastrutture/vajont-1963.ragio`): an interpretive reconstruction of the decision to raise the reservoir beyond the level indicated by the hydraulic model. The file marks assumptions where sources do not establish a fact. Its findings include a missing estimated consequence for the rejected alternative and stale elements downstream of a changed prediction.
- **US swine flu campaign, 1976** (`cases/decisioni/salute/influenza-suina-1976.ragio`): a reconstruction of the US mass-immunization decision. The case illustrates a defensible decision with a contested outcome; the validator reports stale elements downstream of an unrealized scenario, not a retrospective verdict.
- **Intentionally incomplete example** (`cases/esempi/decisioni/esempio-carenze.ragio`): a fictional case designed to demonstrate several findings.

`cases/superati/` contains an older case written in a different, flat-chain model. It is retained for documentary purposes and excluded from the active catalog and tests.

The historical reconstructions are interpretations, not transcripts. Their files declare sources and identify assumptions; the validator does not independently verify either.

## 6. Known limitations

1. **No fact-checking.** The validator does not check whether a source exists, supports a claim, or is accurate. It checks declared structure.
2. **Lexical heuristics can be wrong.** `valore_travestito` looks for words in a fixed list; it can produce false positives and false negatives.
3. **Circularity is structural only.** A cycle in declared dependencies is detectable; conceptual circular reasoning with no corresponding link is not.
4. **Staleness has no degree.** An element is stale or not; the model cannot express how significant a change is.
5. **Stakeholder coverage is limited to declared stakeholders.** The validator can find a declared stakeholder that no element affects, but cannot identify a stakeholder nobody declared.
6. **Staleness depends on author input.** Change and review markers are explicit; an unmarked change cannot propagate.
7. **Objection authorship is not authenticated.** A name is supplied by the person writing an objection but is not verified.
8. **There is no full graph visualization.** The interface shows the selected element's context and a five-dimension outline, rather than drawing every dependency in one graph.
9. **Case IDs are paths.** Moving or renaming a file changes its ID and any URL that references it. Objections use the old case ID and do not automatically follow a renamed case.
10. **The application has no authentication.** Its write endpoints are intended for local, personal use; do not expose the app to untrusted users.

## 7. Development

```sh
npm install
npm run build:grammar
npm test
npm run build
npm run dev
```

- The grammar is maintained in `packages/core/src/grammar.pegjs`; `peggy` generates `packages/core/src/grammar.js`.
- The core package contains the parser, model, printer, syntax highlighting, and validator. The validator has no React dependency.
- The web app reads `.ragio` files from `cases/` at runtime. `RAGIO_CASES_DIR` can point it at another cases directory.
- `npm test` runs Node's built-in test runner for the core package and web-library tests.
- Saves use an atomic file replacement and preserve prior versions under `.data/storico/`. Objections and settings also live under `.data/`; that directory is excluded from Git.

When adding or changing validator findings, keep the in-app documentation and the validator aligned. Tests check that findings, explanation text, and field documentation stay in sync.
