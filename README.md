# Decision Parser

> **GitHub description:** A DSL and workbench for making decision reasoning explicit across five dimensions—without scoring the decision.

Decision Parser is an experimental, local-first workbench for making explicit how decisions and philosophical theories are structured, inspecting how their elements relate, and making room for objections. Its `.ragio` language supports decision documents across five dimensions and philosophical documents as typed graphs of concepts, claims, arguments, contexts, and examples.

The validator checks the *structure* of a justification. It can point out missing elements, unsupported links, circular dependencies, and assumptions that may need attention. It does **not** decide whether a policy is good, verify whether a source is true, or assign a score.

The web interface is currently in Italian; the project documentation is in English.

## What it includes

- A PEG grammar, parser, normalized model, printer, and structural validator in `packages/core`.
- A Next.js workbench with a three-panel editor: case outline, `ragio` source, and the selected element's context.
- A file-based case catalog modal with folders, import, archive, and delete operations.
- Atomic saves, concurrent-edit checks, revision history, diff, and restore.
- A corpus view and JSON endpoint for inspecting validator findings across cases.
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

`npm run build` regenerates the parser from `packages/core/src/grammar.pegjs`, builds the core package, and builds the web app. `npm test` builds the grammar and core package before running the core and web-library tests.

## Working with cases

Cases are `.ragio` files under `cases/`. They are read from disk at runtime; add a file there or in a subfolder and it will appear in the catalog without rebuilding. A case ID is its path relative to `cases/`, without the extension. For example, `cases/historical/vajont-1963.ragio` has the ID `historical/vajont-1963`.

The interface includes:

- `/` — the workbench, which opens the Vajont case by default.
- `/documentazione` — in-app guide to the language and validator findings.
- `/corpus` — findings and counts across readable cases.
- `/api/catalogo` — the current case catalog as JSON.
- `/api/corpus` — corpus data as JSON.

`cases/superati/` is reserved for archived cases and is excluded from the active catalog. Set `RAGIO_CASES_DIR` to use a different cases directory.

## Repository map

```text
apps/web/                 Next.js application and file-backed case operations
packages/core/            ragio grammar, parser, model, printer, and validator
cases/                    Example decision records in .ragio format
docs/language.md          Technical reference for the language and validator
scripts/build-grammar.mjs Parser generation from the PEG grammar
```

## Data and deployment warning

This application is designed for local, personal use. **It has no authentication or access control. Do not expose it to the public internet or run it on a network with untrusted users.** Its write APIs can modify and delete case files.

Case files in `cases/` are ordinary files and may be included in commits. Runtime settings, objections, and revision history are stored under `.data/`, which is ignored by Git; back up that directory separately if you need to keep those records.

## Examples and scope

- `cases/vajont-1963.ragio` is an interpretive reconstruction of the Vajont dam decision. It explicitly marks assumptions where the sources do not establish a fact.
- `cases/influenza-suina-1976.ragio` models the 1976 US swine-flu vaccination campaign, a case where the decision and its outcome remain contested.
- `cases/esempio-carenze.ragio` is a fictional, intentionally incomplete example for exercising validator findings.

These are research examples, not authoritative historical records. The validator checks declared structure; it does not fact-check the examples or adjudicate their conclusions. See [the technical reference](docs/language.md) for the model, syntax, findings, and known limitations.

## Philosophical theory format (prototype)

Philosophical documents use the same `.ragio` files, catalog, and IDE as decisions. They start with `filosofia "title"` and use typed elements and relations; the decision profile, validator, and existing cases remain intact. Create one from the catalog or open the [utilitarianism example](cases/utilitarismo-classico.ragio). See [the format reference](docs/philosophy-language.md).
