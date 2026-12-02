// Il corpus dei ragionamenti codificati: il livello d'insieme del catalogo.
//
// La pagina non è un secondo elenco di casi. È il posto in cui i reperti di
// tutte le decisioni si guardano insieme, si filtrano, si contano e si
// scaricano come dati — ciò che serve a un ricercatore quando i casi saranno
// molti e i singoli casi non bastano più.
//
// Componente server: legge il catalogo e il registro delle obiezioni dal disco a
// ogni richiesta. Ogni numero viene da `validate()` sul ragionamento vero
// (lib/corpus.ts); qui non si somma e non si scrive a mano nessun conteggio.
// Nessuna classifica, nessun punteggio: i numeri sono conteggi per leggere il
// corpus, non giudizi sui casi.

import Link from "next/link";
import { DIMENSIONE_LABEL, TIPI_CASO, TIPO_LABEL } from "@ragio/core";
import { DIMENSIONI_REPERTI, FAMIGLIE, FAMIGLIA_LABEL, periodo, linkAlCaso } from "../../lib/corpus";
import { leggiCorpus } from "../../lib/corpus-letto";
import { iconeCorrenti } from "../../lib/impostazioni";
import CorpusReperti from "../../components/CorpusReperti";
import IconaDimensione from "../../components/IconaDimensione";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Decision Parser — corpus dei ragionamenti",
  description:
    "I profili decisionali e filosofici come insiemi distinti: elementi, reperti, relazioni, rilievi e accesso ai dati in forma strutturata.",
};

/** «12» o «a 2 cifre con lo zero», per tenere le colonne di numeri allineate. */
function num(n: number): string {
  return String(n);
}

/** «1 lacuna» / «3 lacune»: il conteggio si legge, non si decifra. */
function conta(n: number, singolare: string, plurale: string): string {
  return `${n} ${n === 1 ? singolare : plurale}`;
}

/**
 * La sigla di una famiglia: due lettere, perché «lacuna» e «stantio» non sono
 * le sole a contendersi una lettera e «s» da sola vorrebbe dire due cose.
 * Per le dimensioni basta l'iniziale: R, C, S, P, D sono già distinte.
 */
function siglaFamiglia(kind: string): string {
  return FAMIGLIA_LABEL[kind as keyof typeof FAMIGLIA_LABEL].slice(0, 2);
}

export default async function Corpus() {
  const { corpus, erroreObiezioni, cartella } = await leggiCorpus();
  // le icone scelte vivono sul server e valgono per tutto il tool: la pagina del
  // corpus le riflette dove nomina una dimensione, così l'apparato visivo resta
  // lo stesso del guscio
  const icone = await iconeCorrenti();

  const famiglie = FAMIGLIE.map((k) => ({ kind: k, label: FAMIGLIA_LABEL[k] }));
  const dimensioni = DIMENSIONI_REPERTI.map((d) => ({ chiave: d, label: DIMENSIONE_LABEL[d] }));

  // I codici di cui la pagina parla: la lista del validatore, una volta ciascuno.
  const codici = corpus.perCodice.map((c) => ({
    code: c.code,
    kind: c.kind,
    titolo: c.titolo,
    totale: c.totale,
  }));

  // I casi con più elementi stantii: un ordine per leggere, non una graduatoria.
  const stantiiPerCaso = [...corpus.casi]
    .filter((c) => c.stantii > 0)
    .sort((a, b) => b.stantii - a.stantii);

  const lacunePerCodice = corpus.perCodice.filter((c) => c.kind === "lacuna");
  const fallaciePerCodice = corpus.perCodice.filter((c) => c.kind === "fallacia");

  const repertiDalDisco = cartella;

  return (
    <main className="doc corpus">
      <nav className="doc-indice" aria-label="indice del corpus">
        <p className="occhiello">corpus</p>
        <p className="doc-introduzione">
          I ragionamenti del catalogo organizzati in due profili distinti: decisioni, ricostruzioni
          filosofiche, reperti, conteggi e dati.
        </p>
        <ol className="doc-indice-elenco">
          <li>
            <a href="#casi">
              <span className="doc-num">1</span> ragionamenti
            </a>
            <span className="doc-indice-nota">i casi, con i loro numeri</span>
          </li>
          <li>
            <a href="#filosofia">
              <span className="doc-num">2</span> profilo filosofico
            </a>
            <span className="doc-indice-nota">conteggi e analisi, separati dalle decisioni</span>
          </li>
          <li>
            <a href="#reperti">
              <span className="doc-num">3</span> reperti
            </a>
            <span className="doc-indice-nota">filtrabili per codice, famiglia, caso, dimensione</span>
          </li>
          <li>
            <a href="#conteggi">
              <span className="doc-num">4</span> conteggi
            </a>
            <span className="doc-indice-nota">lacune, fallacie, codici assenti, stantii</span>
          </li>
          <li>
            <a href="#obiezioni">
              <span className="doc-num">5</span> obiezioni
            </a>
            <span className="doc-indice-nota">le voci umane raccolte</span>
          </li>
          <li>
            <a href="#dati">
              <span className="doc-num">6</span> i dati
            </a>
            <span className="doc-indice-nota">il corpus in forma strutturata</span>
          </li>
        </ol>
        <p className="doc-indice-piede">
          <Link href="/">← torna ai casi</Link>
          <br />
          <Link href="/documentazione">documentazione</Link>
          <br />
          <a href="/api/corpus">api/corpus</a>
        </p>
      </nav>

      <article className="doc-corpo">
        <header className="doc-testa">
          <p className="occhiello">ragio · corpus</p>
          <h1>I ragionamenti codificati</h1>
          <p className="doc-sommario">
            Il catalogo letto come insieme di dati, con conteggi distinti per profilo. Qui un
            ricercatore può esplorare i reperti decisionali oppure le relazioni e i rilievi delle
            ricostruzioni filosofiche. I numeri descrivono che cosa contiene il corpus, non quanto
            valgono i suoi casi.
          </p>
        </header>

        <p className="doc-nota corpus-provenienza">
          Letto dal disco al momento della richiesta{repertiDalDisco ? <> da <code>{repertiDalDisco}</code></> : null}.
          Aggiungere un caso non richiede ricompilare nulla: compare qui al ricaricamento successivo.
        </p>

        {/* ============================ 1. I CASI ============================ */}
        <section id="casi" className="doc-sezione">
          <p className="doc-lettore">parte 1 · i singoli ragionamenti, con i loro numeri</p>
          <h2>Ragionamenti</h2>

          <p>
            {corpus.casi.length === 0 ? (
              "Il catalogo è vuoto: nessun file leggibile nella cartella dei casi."
            ) : corpus.casi.length === 1 ? (
              <>
                Il corpus contiene <strong>un ragionamento leggibile</strong>.
              </>
            ) : (
              <>
                Il corpus contiene <strong>{corpus.casi.length} ragionamenti leggibili</strong>.
              </>
            )}{" "}
            {corpus.illeggibili.length > 0
              ? corpus.illeggibili.length === 1
                ? "Un altro file non è leggibile e resta fuori da ogni conteggio: è elencato in fondo a questa parte, con il suo errore."
                : `Altri ${num(corpus.illeggibili.length)} file non sono leggibili e restano fuori da ogni conteggio: sono elencati in fondo a questa parte, con il loro errore.`
              : "Ogni file della cartella dei casi si legge."}
          </p>

          {corpus.casi.length > 0 ? (
            <div className="corpus-tabella-scorri">
              <table className="doc-tabella corpus-tabella-casi">
                <thead>
                  <tr>
                    <th>caso</th>
                    <th>tipo</th>
                    <th>periodo</th>
                    <th className="corpus-num">elem.</th>
                    <th>per dimensione</th>
                    <th>per famiglia</th>
                    <th className="corpus-num">stantii</th>
                    <th className="corpus-num">obiezioni</th>
                  </tr>
                </thead>
                <tbody>
                  {corpus.casi.map((c) => (
                    <tr key={c.id}>
                      <td data-etichetta="caso" className="corpus-caso-cella">
                        <Link href={`/?caso=${encodeURIComponent(c.id)}`}>
                          {c.titolo ?? c.id}
                        </Link>
                        <span className="corpus-caso-id">
                          <code>{c.file}</code>
                          {c.decisore ? <> · {c.decisore}</> : null}
                        </span>
                      </td>
                      <td className="corpus-tipo" data-etichetta="tipo">
                        {c.tipo ? (
                          <code className={`corpus-tipo-sigillo corpus-tipo-${c.tipo}`}>
                            {TIPO_LABEL[c.tipo]}
                          </code>
                        ) : (
                          <span className="corpus-tipo-assente">non dichiarato</span>
                        )}
                      </td>
                      <td className="corpus-periodo" data-etichetta="periodo">
                        {periodo(c.anni) ?? "—"}
                      </td>
                      <td className="corpus-num" data-etichetta="elementi">
                        {c.elementi}
                      </td>
                      <td data-etichetta="per dimensione">
                        <span className="corpus-micro">
                          {DIMENSIONI_REPERTI.map((d) => (
                            <span key={d} title={DIMENSIONE_LABEL[d]}>
                              <span className="corpus-micro-sigla">{DIMENSIONE_LABEL[d].slice(0, 1)}</span>
                              {c.perDimensione[d]}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td data-etichetta="per famiglia">
                        <span className="corpus-micro">
                          {FAMIGLIE.map((k) => (
                            <span key={k} title={FAMIGLIA_LABEL[k]}>
                              <span className="corpus-micro-sigla">{siglaFamiglia(k)}</span>
                              {c.perFamiglia[k]}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="corpus-num" data-etichetta="stantii">
                        {c.stantii}
                      </td>
                      <td className="corpus-num" data-etichetta="obiezioni">
                        {c.obiezioni}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <p className="doc-nota">
            Nelle due colonne compatte ogni lettera è l&apos;iniziale della sigla; le famiglie
            hanno due lettere, perché «sospetto» e «stantio» cominciano tutte e due per esse:{" "}
            {DIMENSIONI_REPERTI.map((d) => `${DIMENSIONE_LABEL[d].slice(0, 1)} = ${DIMENSIONE_LABEL[d]}`).join(", ")}
            ; {FAMIGLIE.map((k) => `${siglaFamiglia(k)} = ${FAMIGLIA_LABEL[k]}`).join(", ")}. Passando
            sopra un numero compare il nome intero.
          </p>

          <p className="doc-nota">
            Il periodo è ricavato dagli anni che compaiono nella prosa del caso e nei titoli dei
            documenti citati: il linguaggio non ha un campo «data». Se un caso non nomina anni, la
            cella resta vuota invece di indovinare.
          </p>

          <p className="doc-nota">
            Il <strong>tipo</strong> è il campo obbligatorio che ogni caso dichiara in apertura, scelto
            da una tassonomia chiusa: {TIPI_CASO.length} valori. Serve perché il corpus è eterogeneo:
            una decisione tecnica e una clinica non si confrontano sugli stessi numeri, e sommarle
            senza distinzione misurerebbe un insieme che non esiste. I conteggi qui sotto si leggono
            quindi per tipo, non solo in totale.
          </p>

          {corpus.illeggibili.length > 0 ? (
            <>
              <h3>File non leggibili</h3>
              <p>
                Questi file stanno nella cartella dei casi ma non si leggono o non parsano. Compaiono
                come voci in errore, come nel catalogo, e non entrano in nessun conteggio: un caso
                rotto non è un caso con zero reperti.
              </p>
              <ul className="corpus-illeggibili">
                {corpus.illeggibili.map((c) => (
                  <li key={c.id}>
                    <code>{c.file}</code>
                    <span>
                      {c.errore?.line ? `riga ${c.errore.line}: ` : ""}
                      {c.errore?.message ?? "errore non dichiarato"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        {/* ============================ 2. IL PROFILO FILOSOFICO ============================ */}
        <section id="filosofia" className="doc-sezione">
          <p className="doc-lettore">parte 2 · ricostruzioni filosofiche, conteggiate a parte</p>
          <h2>Profilo filosofico</h2>
          <p>
            Questi documenti rappresentano teorie e argomenti come grafi. I loro elementi, relazioni
            e rilievi non entrano nei conteggi decisionali qui sotto: sono strutture diverse e non
            vanno sommate come se fossero lo stesso tipo di dato.
          </p>
          <ul className="corpus-conteggi" aria-label="totali del profilo filosofico">
            {[
              ["casi leggibili", corpus.filosofia.casi.length],
              ["elementi", corpus.filosofia.elementi],
              ["relazioni", corpus.filosofia.relazioni],
              ["rilievi strutturali", corpus.filosofia.rilieviStrutturali],
              ["promemoria", corpus.filosofia.promemoria],
            ].map(([label, count]) => (
              <li key={label}>
                <span>{label}</span>
                <span className="corpus-conteggio-num">{count}</span>
              </li>
            ))}
          </ul>

          <h3>Elementi e relazioni per tipo</h3>
          <p>
            Le distribuzioni descrivono le scelte di modellazione presenti nei documenti, non la
            rilevanza o la correttezza filosofica dei tipi.
          </p>
          <div className="corpus-tabella-scorri">
            <table className="doc-tabella">
              <thead>
                <tr>
                  <th>tipo di elemento</th>
                  <th className="corpus-num">conteggio</th>
                  <th>tipo di relazione</th>
                  <th className="corpus-num">conteggio</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({
                  length: Math.max(
                    Object.keys(corpus.filosofia.perTipoElemento).length,
                    Object.keys(corpus.filosofia.perTipoRelazione).length
                  ),
                }).map((_, index) => {
                  const elemento = Object.entries(corpus.filosofia.perTipoElemento)[index];
                  const relazione = Object.entries(corpus.filosofia.perTipoRelazione)[index];
                  return (
                    <tr key={elemento?.[0] ?? relazione?.[0]}>
                      <td>
                        <code>{elemento?.[0].replaceAll("_", " ") ?? "—"}</code>
                      </td>
                      <td className="corpus-num">{elemento?.[1] ?? "—"}</td>
                      <td>
                        <code>{relazione?.[0].replaceAll("_", " ") ?? "—"}</code>
                      </td>
                      <td className="corpus-num">{relazione?.[1] ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3>Esiti e forza dichiarati</h3>
          <div className="corpus-tabella-scorri">
            <table className="doc-tabella">
              <thead>
                <tr>
                  <th>esito delle risposte/prove</th>
                  <th className="corpus-num">conteggio</th>
                  <th>forza di sostegni/obiezioni</th>
                  <th className="corpus-num">conteggio</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({
                  length: Math.max(
                    Object.keys(corpus.filosofia.perEsito).length,
                    Object.keys(corpus.filosofia.perForza).length
                  ),
                }).map((_, index) => {
                  const esito = Object.entries(corpus.filosofia.perEsito)[index];
                  const forza = Object.entries(corpus.filosofia.perForza)[index];
                  return (
                    <tr key={esito?.[0] ?? forza?.[0]}>
                      <td>
                        <code>{esito?.[0].replaceAll("_", " ") ?? "—"}</code>
                      </td>
                      <td className="corpus-num">{esito?.[1] ?? "—"}</td>
                      <td>
                        <code>{forza?.[0].replaceAll("_", " ") ?? "—"}</code>
                      </td>
                      <td className="corpus-num">{forza?.[1] ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="doc-nota">
            «Non dichiarato» è contato esplicitamente: l&apos;assenza di un esito o di una forza
            non viene interpretata come un valore implicito.
          </p>

          <h3>Documenti filosofici</h3>
          {corpus.filosofia.casi.length === 0 ? (
            <p className="corpus-vuoto">Nessun documento filosofico leggibile nel catalogo.</p>
          ) : (
            <div className="corpus-tabella-scorri">
              <table className="doc-tabella">
                <thead>
                  <tr>
                    <th>documento</th>
                    <th className="corpus-num">elementi</th>
                    <th className="corpus-num">relazioni</th>
                    <th className="corpus-num">strutturali</th>
                    <th className="corpus-num">promemoria</th>
                  </tr>
                </thead>
                <tbody>
                  {corpus.filosofia.casi.map((caso) => (
                    <tr key={caso.id}>
                      <td>
                        <Link href={`/?caso=${encodeURIComponent(caso.id)}`}>
                          {caso.titolo ?? caso.id}
                        </Link>
                        <small className="corpus-conteggio-nota">{caso.file}</small>
                      </td>
                      <td className="corpus-num">{caso.elementi}</td>
                      <td className="corpus-num">{caso.relazioni}</td>
                      <td className="corpus-num">
                        {caso.rilievi.filter((finding) => finding.category === "strutturale").length}
                      </td>
                      <td className="corpus-num">
                        {caso.rilievi.filter((finding) => finding.category === "promemoria").length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="doc-nota">
            I rilievi strutturali indicano passaggi non esplicitati nel grafo; i promemoria invitano
            a rivedere elementi isolati o senza fonti dichiarate. Nessuno dei due stabilisce se una
            tesi sia vera o un argomento valido. Per esplorare gli elementi e le relazioni di un
            caso, aprire il documento dalla tabella.
          </p>
          {corpus.filosofia.illeggibili.length > 0 ? (
            <>
              <h3>Documenti filosofici non leggibili</h3>
              <ul className="corpus-illeggibili">
                {corpus.filosofia.illeggibili.map((caso) => (
                  <li key={caso.id}>
                    <code>{caso.file}</code>
                    <span>
                      {caso.errore.line ? `riga ${caso.errore.line}: ` : ""}
                      {caso.errore.message}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        {/* ============================ 3. I REPERTI ============================ */}
        <section id="reperti" className="doc-sezione">
          <p className="doc-lettore">parte 3 · i reperti come insieme</p>
          <h2>Reperti</h2>
          <p>
            Tutti i reperti di tutti i casi leggibili, in un solo posto. Si filtrano per codice, per
            famiglia, per caso e per dimensione dell&apos;elemento colpito, e si possono raggruppare
            nello stesso modo. Ogni reperto porta al caso, sull&apos;elemento e sulla riga che
            riguarda.
          </p>
          <p className="doc-nota">
            Sono {conta(corpus.reperti.length, "reperto", "reperti")} in tutto:{" "}
            {conta(corpus.perFamiglia.lacuna, "lacuna", "lacune")}, {conta(corpus.perFamiglia.fallacia, "fallacia", "fallacie")},{" "}
            {conta(corpus.perFamiglia.difetto, "difetto", "difetti")}, {conta(corpus.perFamiglia.sospetto, "sospetto", "sospetti")},{" "}
            {conta(corpus.perFamiglia.stantio, "stantio", "stantii")}. Ogni numero
            è la somma dei reperti del validatore sui singoli casi.
          </p>

          <CorpusReperti
            reperti={corpus.reperti}
            casi={corpus.casi.map((c) => ({ id: c.id, titolo: c.titolo }))}
            tipi={TIPI_CASO.map((t) => ({ chiave: t, label: TIPO_LABEL[t] }))}
            tipoPerCaso={Object.fromEntries(corpus.casi.map((c) => [c.id, c.tipo ?? "senza tipo"]))}
            famiglie={famiglie}
            dimensioni={dimensioni}
            codici={codici}
          />
        </section>

        {/* ============================ 4. I CONTEGGI ============================ */}
        <section id="conteggi" className="doc-sezione">
          <p className="doc-lettore">parte 4 · che cosa dice il corpus decisionale, contato</p>
          <h2>Conteggi d&apos;insieme</h2>
          <p>
            I conteggi per leggere il corpus. Non c&apos;è un totale, non c&apos;è una media e non
            c&apos;è una graduatoria: la stessa regola del report del validatore, che non ha un
            campo «punteggio». Due casi con lo stesso numero di lacune non sono uguali né peggiori
            l&apos;uno dell&apos;altro — è che il numero di lacune è tutto ciò che un conteggio sa
            dire su di loro.
          </p>

          <h3>I casi, per tipo</h3>
          <p>
            Quanti casi di ciascun tipo contiene il corpus. La tassonomia è chiusa, quindi ogni valore
            compare anche con zero: un tipo assente è un fatto sulla copertura del corpus, non una
            cella mancante.
          </p>
          <ul className="corpus-conteggi" aria-label="casi per tipo">
            {TIPI_CASO.map((t) => {
              const n = corpus.perTipo[t] ?? 0;
              return (
                <li key={t}>
                  <code className={`corpus-tipo-sigillo corpus-tipo-${t}`}>{TIPO_LABEL[t]}</code>
                  <span className="corpus-conteggio-num">{n}</span>
                  <span className="corpus-conteggio-nota">
                    {conta(n, "caso", "casi")}
                    {n === 0 ? " — nessun caso dichiara questo tipo" : ""}
                  </span>
                </li>
              );
            })}
            {corpus.perTipo["senza tipo"] ? (
              <li>
                <code className="corpus-tipo-sigillo corpus-tipo-assente">senza tipo</code>
                <span className="corpus-conteggio-num">{corpus.perTipo["senza tipo"]}</span>
                <span className="corpus-conteggio-nota">
                  casi che non dichiarano il tipo: il validatore li segnala con tipo_mancante
                </span>
              </li>
            ) : null}
          </ul>

          <h3>Le lacune, per tipo</h3>
          <p>Quante lacune di ciascun tipo sul totale del corpus.</p>
          <ul className="corpus-conteggi" aria-label="lacune per tipo">
            {lacunePerCodice.map((c) => (
              <li key={c.code}>
                <code className={`corpus-codice corpus-codice-${c.kind}`}>{c.code}</code>
                <span className="corpus-conteggio-num">{c.totale}</span>
                <span className="corpus-conteggio-nota">{c.titolo}</span>
              </li>
            ))}
          </ul>

          <h3>Le fallacie, per tipo</h3>
          <ul className="corpus-conteggi" aria-label="fallacie per tipo">
            {fallaciePerCodice.map((c) => (
              <li key={c.code}>
                <code className={`corpus-codice corpus-codice-${c.kind}`}>{c.code}</code>
                <span className="corpus-conteggio-num">{c.totale}</span>
                <span className="corpus-conteggio-nota">{c.titolo}</span>
              </li>
            ))}
          </ul>

          <h3>I codici che non compaiono</h3>
          <p>
            {corpus.codiciAssenti.length === 0 ? (
              <>Ogni codice del validatore compare almeno una volta nel corpus.</>
            ) : (
              <>
                {corpus.codiciAssenti.length} dei {corpus.perCodice.length} codici del validatore non
                compaiono in nessun caso. Non è un difetto del corpus: è un fatto sul corpus, e
                riguarda la sua copertura. Un codice che non compare non si può studiare.
              </>
            )}
          </p>
          {corpus.codiciAssenti.length > 0 ? (
            <p className="corpus-codici-assenti">
              {corpus.codiciAssenti.map((code) => {
                const c = corpus.perCodice.find((x) => x.code === code)!;
                return (
                  <code key={code} className={`corpus-codice corpus-codice-${c.kind}`}>
                    {code}
                  </code>
                );
              })}
            </p>
          ) : null}

          <h3>Quali casi hanno più elementi stantii</h3>
          <p>
            Gli stantii sono gli elementi costruiti su qualcosa che l&apos;autore ha dichiarato
            cambiato. L&apos;ordine qui sotto è solo una lettura pratica, dal più numeroso al meno:
            non dice che un caso sia peggiore. Un caso può avere molti stantii perché è stato letto
            onestamente, non perché sia scritto male.
          </p>
          {stantiiPerCaso.length === 0 ? (
            <p className="corpus-vuoto">
              Nessun caso del corpus ha elementi stantii: nessun autore ha marcato un elemento
              «cambiato», oppure tutto ciò che ne dipendeva è già stato riallineato.
            </p>
          ) : (
            <ul className="corpus-classifica" aria-label="elementi stantii per caso">
              {stantiiPerCaso.map((c) => (
                <li key={c.id}>
                  <span className="corpus-conteggio-num">{c.stantii}</span>
                  <Link href={`/?caso=${encodeURIComponent(c.id)}`}>{c.titolo ?? c.caso ?? c.id}</Link>
                  <span className="corpus-conteggio-nota">
                    {conta(c.stantii, "stantio", "stantii")} su {conta(c.elementi, "elemento", "elementi")}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h3>Gli obiettivi che nessuna alternativa valuta</h3>
          <p>
            Un obiettivo scritto in Problem e mai richiamato da un <code>valuta</code> è un criterio
            che l&apos;autore ha messo per iscritto e di cui non si serve. Sono{" "}
            {corpus.obiettiviNonValutati.length} in tutto il corpus.
          </p>
          {corpus.obiettiviNonValutati.length === 0 ? (
            <p className="corpus-vuoto">
              Nessun obiettivo del corpus resta senza un&apos;alternativa che lo valuti.
            </p>
          ) : (
            <ul className="corpus-classifica" aria-label="obiettivi non valutati">
              {corpus.obiettiviNonValutati.map((o, i) => (
                <li key={`${o.casoId}-${o.obiettivo}-${i}`}>
                  <code>{o.obiettivo}</code>
                  <a href={linkAlCaso(o.casoId, o.obiettivo)}>apri nel caso</a>
                  <span className="corpus-conteggio-nota">
                    {o.casoId}
                    {o.riga ? `, riga ${o.riga}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h3>Gli elementi per dimensione</h3>
          <p>Come si distribuiscono i {corpus.totaleElementi} elementi del corpus.</p>
          <ul className="corpus-conteggi" aria-label="elementi per dimensione">
            {DIMENSIONI_REPERTI.map((d) => {
              const n = corpus.casi.reduce((s, c) => s + c.perDimensione[d], 0);
              return (
                <li key={d}>
                  <span className="corpus-dimensione">
                    <IconaDimensione dimensione={d} icona={icone[d]} decorativa />
                    {DIMENSIONE_LABEL[d]}
                  </span>
                  <span className="corpus-conteggio-num">{n}</span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ============================ 5. LE OBIEZIONI ============================ */}
        <section id="obiezioni" className="doc-sezione">
          <p className="doc-lettore">parte 5 · le voci umane, raccolte</p>
          <h2>Obiezioni</h2>
          <p>
            Le obiezioni scritte dall&apos;interfaccia, lette come insieme: caso, elemento, autore e
            data. Sono la parte che il validatore non può sostituire — dicono che cosa una persona
            ha contestato, e il validatore non sa farlo.
          </p>

          {erroreObiezioni ? (
            <p className="corpus-avviso">
              Il registro delle obiezioni non è leggibile adesso, quindi questa parte non può
              mostrare le voci raccolte. I casi e i reperti qui sopra restano quelli letti dal disco.
            </p>
          ) : corpus.obiezioni.length === 0 ? (
            <p className="corpus-vuoto">
              Il registro delle obiezioni è vuoto: nessuno ha ancora scritto un&apos;obiezione su
              nessun caso. Non è un dato mancante — è che il registro è stato letto e non contiene
              voci. Le obiezioni si scrivono dal pannello di destra del caso.
            </p>
          ) : (
            <>
              <p className="doc-nota">
                {conta(corpus.obiezioni.length, "obiezione raccolta", "obiezioni raccolte")}, dalla più vecchia alla più recente.
              </p>
              <ul className="corpus-obiezioni">
                {corpus.obiezioni.map((o) => (
                  <li key={o.id} className="corpus-obiezione">
                    <div className="corpus-obiezione-testa">
                      <span className="corpus-obiezione-autore">{o.author}</span>
                      <time dateTime={o.createdAt}>{o.createdAt.slice(0, 10)}</time>
                      {o.code ? <code className="corpus-codice">{o.code}</code> : null}
                    </div>
                    <p className="corpus-obiezione-testo">{o.text}</p>
                    <p className="corpus-reperto-dove">
                      <a href={linkAlCaso(o.caseId, o.targetId)}>
                        <code>{o.targetId}</code> → apri nel caso
                      </a>
                      <span className="corpus-reperto-caso"> · {o.casoTitolo ?? o.caseId}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* ============================ 6. I DATI ============================ */}
        <section id="dati" className="doc-sezione">
          <p className="doc-lettore">parte 6 · per trattare il corpus con altri strumenti</p>
          <h2>I dati</h2>
          <p>
            Tutto ciò che questa pagina mostra è disponibile anche in forma strutturata, perché un
            ricercatore possa scaricarlo o aprirlo con altri strumenti. L&apos;indirizzo è letto dal
            disco a ogni richiesta, come la pagina, e contiene gli stessi numeri.
          </p>
          <p className="corpus-dati">
            <a href="/api/corpus" className="corpus-dati-link">
              <code>/api/corpus</code>
            </a>
            <span className="corpus-conteggio-nota">JSON · nessuna cache</span>
          </p>
          <p>
            Le proprietà preesistenti descrivono il profilo decisionale; il profilo filosofico è
            raccolto separatamente in <code>filosofia</code>.
          </p>
          <ul className="doc-elenco">
            <li>
              <code>conteggi</code> — conteggi decisionali: casi, elementi, reperti, stantii,
              obiezioni, obiettivi e alternative;
            </li>
            <li>
              <code>casi</code> — un record per caso leggibile, con titolo, id, file, tipo, decisore,
              anni, elementi per dimensione, reperti per famiglia, stantii e numero di obiezioni;
            </li>
            <li>
              <code>casiIlleggibili</code> — i file che non si leggono, con il loro errore;
            </li>
            <li>
              <code>elementi</code> — ogni elemento del corpus, con natura, dimensione, riga, testo,
              campi e dipendenze;
            </li>
            <li>
              <code>reperti</code> — ogni reperto, con codice, famiglia, caso, elemento, riga e
              dettaglio;
            </li>
            <li>
              <code>perTipo</code> — quanti casi per ciascun tipo della tassonomia chiusa, anche i
              tipi che nessun caso usa: i conteggi si leggono per tipo, non solo in totale;
            </li>
            <li>
              <code>perCodice</code> — un conteggio per ogni codice del validatore, anche quelli che
              non compaiono, con la ripartizione per caso;
            </li>
            <li>
              <code>codiciAssenti</code> — i codici che il corpus non produce;
            </li>
            <li>
              <code>obiettiviNonValutati</code> e <code>obiezioni</code> — gli obiettivi senza
              alternativa che li valuti, e le voci umane con autore e data.
            </li>
            <li>
              <code>filosofia</code> — casi filosofici, elementi e relazioni per tipo, esiti, forze
              dichiarate e rilievi; resta separato dai conteggi decisionali.
            </li>
          </ul>
          <p className="doc-nota">
            Il campo <code>generato</code> dice il momento UTC della lettura: il corpus è un dato
            vivo, e una copia scaricata vale per l&apos;istante in cui è stata presa.
          </p>
        </section>

        <footer className="doc-piede">
          <Link href="/">← torna ai casi</Link> · <Link href="/documentazione">documentazione</Link>
        </footer>
      </article>
    </main>
  );
}
