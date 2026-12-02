import { findingTitle, validate, type Finding, type Report } from "@ragio/core";
import { listObjections } from "../lib/store";
import { casoPredefinito, loadCase, readCatalog } from "../lib/catalog";
import { impronta } from "../lib/salvataggio";
import { leggiImpostazioni } from "../lib/impostazioni";
import IdeShell from "../components/IdeShell";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ caso?: string; sel?: string; modo?: string }>;
}

export default async function Home({ searchParams }: Props) {
  const { caso, sel, modo } = await searchParams;

  const catalog = await readCatalog();
  // l'id di un caso è il suo percorso relativo dentro `cases/` (per esempio
  // `decisioni/infrastrutture/vajont-1963`), quindi arriva nell'indirizzo con barre:
  // confronta con gli id del catalogo così com'è, senza decodifiche ulteriori
  const scelto = (caso && catalog.find((c) => c.id === caso)) || casoPredefinito(catalog);
  const caricato = scelto ? await loadCase(scelto.id) : null;

  let objections: Awaited<ReturnType<typeof listObjections>> = [];
  let storeError: string | null = null;
  try {
    objections = await listObjections(scelto?.id);
  } catch (e) {
    storeError = e instanceof Error ? e.message : "registro non leggibile";
  }

  let report: Report | null = null;
  const avvisi: string[] = [];
  if (caricato && caricato.parsed.ok) {
    report = validate(caricato.parsed.ragionamento, {
      obiezioni: objections.map((o) => ({ code: o.code as never, targetId: o.targetId })),
    });
    avvisi.push(...caricato.parsed.avvisi.map((a) => a.message));
  }

  const reperti: Finding[] = report
    ? [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti, ...report.stantii]
    : [];
  const titoli = Object.fromEntries(reperti.map((f) => [f.code, findingTitle(f.code)]));

  // le icone scelte vivono sul server: si leggono a ogni richiesta, come i casi.
  // un file rotto non fa cadere la pagina — `leggiImpostazioni` ricade sui
  // default — ma l'avviso dice che cosa non è stato accettato.
  const impostazioni = await leggiImpostazioni();

  return (
    <main className="app">
      <IdeShell
        catalog={catalog}
        casoId={scelto?.id ?? null}
        file={scelto?.file ?? null}
        source={caricato?.source ?? null}
        impronta={caricato ? impronta(caricato.source) : null}
        ragionamento={caricato && caricato.parsed.ok ? caricato.parsed.ragionamento : null}
        errore={caricato && !caricato.parsed.ok ? caricato.parsed.errore : null}
        report={report}
        objections={objections}
        storeError={storeError}
        titoli={titoli}
        avvisi={avvisi}
        selezioneIniziale={sel ?? null}
        modificaIniziale={modo === "modifica"}
        iconeIniziali={impostazioni.impostazioni.icone}
        scartiIcone={impostazioni.scarti}
      />
    </main>
  );
}
