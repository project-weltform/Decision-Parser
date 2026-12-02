# Decision Parser

> **GitHub description:** A DSL and workbench for explicit decision reasoning and philosophical argument graphs—without scoring decisions or judging theses.

Decision Parser is an experimental, local-first workbench for making explicit how decisions and philosophical theories are structured, inspecting how their elements relate, and making room for objections. Its `.ragio` language has two distinct profiles: decision documents model a choice across five dimensions; philosophical documents model a theory as a typed graph of concepts, claims, arguments, contexts, and examples. The profiles share the catalog and editor, but their analyses and corpus statistics remain separate.

The decision validator checks the *structure* of a justification. It can point out missing elements, unsupported links, circular dependencies, and assumptions that may need attention. The philosophical analyzer identifies structural gaps and review reminders in a declared argument graph. Neither profile decides whether a policy or thesis is correct, verifies whether a source is true, or assigns a score.

The web interface is currently in Italian; the project documentation is in English.

## What it includes

- A PEG grammar, parser, normalized model, printer, and structural validator in `packages/core`.
- A Next.js workbench with a three-panel editor: case outline, `ragio` source, and the selected element's context.
- A file-based case catalog modal with folders, import, archive, and delete operations.
- Atomic saves, concurrent-edit checks, revision history, diff, and restore.
- Separate decision and philosophical corpus summaries, plus a JSON endpoint for the underlying data.
- A shared three-panel IDE and catalog for both decision and philosophical documents.
- Human-authored objections attached to individual elements.
- Historical and deliberately incomplete example cases in `cases/`.

## The five dimensions

| Dimension | What it describes | Epistemic character |
| --- | --- | --- |
| **Reality** | Entities and relationships | Descriptive |
| **Context** | Current conditions and scope | Descriptive |
| **Scenario** | Possible events and uncertainty | Modal |
| **Problem** | Problems, objectives, and constraints | Normative |
| **Decision** | Alternatives, criteria, and consequences | Prescriptive |

Authors declare dependencies explicitly with `dipende da`. When an element is marked `cambiato`, the validator traces its declared dependents and marks unreconciled elements as stale. This is a review reminder, not a claim that those elements are wrong.

## Quick start

**Requirements:** Node.js and npm.

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To run the checks and production build:

```sh
npm test
npm run build
npm start
```

`npm run build` regenerates both parsers from their PEG grammars, builds the core package, and builds the web app. `npm test` builds the grammars and core package before running the core and web-library tests.

## Working with cases

Cases are `.ragio` files under `cases/`. They are read from disk at runtime; add a file there or in a subfolder and it will appear in the catalog without rebuilding. A case ID is its path relative to `cases/`, without the extension. The catalog groups philosophical reconstructions by area under `cases/filosofia/` and decision examples under `cases/decisioni/`; for example, `cases/decisioni/infrastrutture/vajont-1963.ragio` has the ID `decisioni/infrastrutture/vajont-1963`.

The interface includes:

- `/` — the workbench, which opens the Vajont case by default.
- `/documentazione` — in-app guide to the language and validator findings.
- `/corpus` — separate counts for decision cases and philosophical reconstructions.
- `/api/catalogo` — the current case catalog as JSON.
- `/api/corpus` — corpus data as JSON.

`cases/superati/` is reserved for archived cases and is excluded from the active catalog. Set `RAGIO_CASES_DIR` to use a different cases directory.

## Repository map

```text
apps/web/                 Next.js application and file-backed case operations
packages/core/            ragio grammar, parser, model, printer, and validator
cases/                    Example decision records and philosophical reconstructions
docs/language.md          Decision-language and validator reference
docs/philosophy-language.md
                          Philosophical profile, relations, and metadata reference
scripts/build-grammar.mjs Parser generation from the PEG grammar
```

## Data and deployment warning

This application is designed for local, personal use. **It has no authentication or access control. Do not expose it to the public internet or run it on a network with untrusted users.** Its write APIs can modify and delete case files.

Case files in `cases/` are ordinary files and may be included in commits. Runtime settings, objections, and revision history are stored under `.data/`, which is ignored by Git; back up that directory separately if you need to keep those records.

## Examples and scope

- [`cases/decisioni/infrastrutture/vajont-1963.ragio`](cases/decisioni/infrastrutture/vajont-1963.ragio) is an interpretive reconstruction of the Vajont dam decision. It explicitly marks assumptions where the sources do not establish a fact.
- [`cases/decisioni/salute/influenza-suina-1976.ragio`](cases/decisioni/salute/influenza-suina-1976.ragio) models the 1976 US swine-flu vaccination campaign, a case where the decision and its outcome remain contested.
- [`cases/esempi/decisioni/esempio-carenze.ragio`](cases/esempi/decisioni/esempio-carenze.ragio) is a fictional, intentionally incomplete example for exercising validator findings.

These are research examples, not authoritative historical records. The validator checks declared structure; it does not fact-check the examples or adjudicate their conclusions. See [the technical reference](docs/language.md) for the model, syntax, findings, and known limitations.

## Philosophical profile

Philosophical documents use the same `.ragio` files, catalog, and three-panel IDE as decision documents. A document beginning with `filosofia "title"` uses typed elements (`tesi`, `premessa`, `argomento`, `obiezione`, `risposta`, `metodo`, and others) joined by explicit relations such as `sostiene`, `contesta`, and `risponde_a`.

The profile can record whether a statement is a reconstruction or attributed to an author, distinguish case forms, attach sources and text anchors, and declare outcomes (`aperta`, `attenuata`, `superata`, `non_valutata`) or relation strength (`forte`, `debole`, `contestata`). These are author-declared metadata: the analyzer can flag missing graph links and reminders, but it does not determine whether an argument is valid or an objection has truly been answered. Philosophical counts appear in their own section of `/corpus` and under the `filosofia` key in `/api/corpus`; they are not added to decision findings.

Start with the commented [classical utilitarianism example](cases/filosofia/etica/utilitarismo-classico.ragio), or compare [Kantian ethics](cases/filosofia/etica/etica-kantiana.ragio), [virtue ethics](cases/filosofia/etica/etica-delle-virtu.ragio), [Stoic ethics](cases/filosofia/etica/stoicismo.ragio), and [care ethics](cases/filosofia/etica/etica-della-cura.ragio). Political philosophy includes [Rawls](cases/filosofia/politica/giustizia-rawls.ragio), [Hobbes](cases/filosofia/politica/contrattualismo-hobbesiano.ragio), and [contemporary critical theory](cases/filosofia/politica/teoria-critica-contemporanea.ragio). Other areas include [Kuhn's philosophy of science](cases/filosofia/scienza/paradigmi-kuhn.ragio), [philosophy of mind](cases/filosofia/mente/spazio-lavoro-neuronale-globale.ragio), [structural realism](cases/filosofia/metafisica/realismo-strutturale.ragio), and [phenomenology](cases/filosofia/esperienza/fenomenologia.ragio). The [philosophical format reference](docs/philosophy-language.md) documents the grammar, metadata, analysis, and limitations.
