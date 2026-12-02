// La pagina di documentazione, raggiungibile da /documentazione.
//
// È un componente server: legge i casi dal disco a ogni richiesta, come fa la
// pagina principale, e ne estrae gli esempi veri («esempioDiCampo», «blocchiElementi»
// in lib/documentazione.ts). Nessun frammento di linguaggio è scritto a mano qui:
// quello che la pagina mostra come esempio è una riga del catalogo.
//
// Le tre parti corrispondono a tre lettori: chi arriva la prima volta, chi scrive
// un caso, chi legge i reperti. La quarta parte dichiara i limiti.

import Link from "next/link";
import { promises as fs } from "node:fs";
import { join } from "node:path";
import {
  DIMENSIONI,
  DIMENSIONE_CARATTERE,
  DIMENSIONE_DESCRIZIONE,
  DIMENSIONE_LABEL,
  NATURA_DIMENSIONE,
  NATURA_LABEL,
  NATURE,
  parse,
  validate,
  type Finding,
  type Ragionamento,
} from "@ragio/core";
import { casoPredefinito, casesDir, loadCase, readCatalog, type CasoCaricato } from "../../lib/catalog";
import { iconeCorrenti } from "../../lib/impostazioni";
import IconaDimensione from "../../components/IconaDimensione";
import {
  CAMPI,
  KIND_DESCRIZIONE,
  KIND_LABEL,
  LIMITI,
  NATURA_SPIEGA,
  ORDINE_KIND,
  REGISTRO_REPERTI,
  blocchiElementi,
  campiLeggibili,
  esempioDiCampo,
  esempioGrezzo,
  intestazione,
  parolaDelCampo,
  type EsempioRiga,
} from "../../lib/documentazione";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Decision Parser — documentazione",
  description:
    "Che cosa fa Decision Parser, come si scrive un caso nel linguaggio ragio, che cosa significano i reperti del validatore e che cosa lo strumento non sa fare.",
};

/** Un caso letto, con il suo testo: la base di ogni esempio della pagina. */
interface CasoLetto {
  id: string;
  file: string;
  source: string;
  rag: Ragionamento;
  reperti: Finding[];
}

async function leggiCasi(): Promise<CasoLetto[]> {
  const catalog = await readCatalog();
  const out: CasoLetto[] = [];
  for (const voce of catalog) {
    if (voce.errore) continue;
    const caricato: CasoCaricato | null = await loadCase(voce.id);
    if (!caricato || !caricato.parsed.ok) continue;
    const rag = caricato.parsed.ragionamento;
    const report = validate(rag);
    out.push({
      id: voce.id,
      file: voce.file,
      source: caricato.source,
      rag,
      reperti: [...report.lacune, ...report.fallacie, ...report.difetti, ...report.sospetti, ...report.stantii],
    });
  }
  return out;
}

/** Il primo caso del catalogo che soddisfa una condizione, Vajont per primo. */
function primoCaso(casi: CasoLetto[], pred: (c: CasoLetto) => boolean): CasoLetto | null {
  const ordinati = [...casi].sort((a, b) =>
    a.id === "decisioni/infrastrutture/vajont-1963" ? -1 : b.id === "decisioni/infrastrutture/vajont-1963" ? 1 : a.id.localeCompare(b.id)
  );
  return ordinati.find(pred) ?? null;
}

interface Esempio {
  caso: CasoLetto;
  elemento: string;
  riga: number;
  testo: string;
}

/** L'esempio di un campo, cercato in tutti i casi e non solo nel primo. */
function esempioCampo(casi: CasoLetto[], chiave: string): Esempio | null {
  const parola = parolaDelCampo(chiave);
  for (const c of casi) {
    const e: EsempioRiga | null = esempioDiCampo(c.rag, c.source, parola);
    if (e) return { caso: c, elemento: e.id, riga: e.line, testo: e.testo };
  }
  return null;
}

/**
 * Il caso superato, letto per gli esempi che il catalogo non offre più. Non è
 * nel catalogo — è scritto nel vecchio modello a passi — ma il suo testo è
 * reale: l'obiezione interna, per esempio, là c'è e qui no.
 */
async function casoSuperato(): Promise<{ file: string; source: string } | null> {
  const dir = casesDir();
  if (!dir) return null;
  try {
    const source = await fs.readFile(join(dir, "superati", "legge-180-1978.ragio"), "utf8");
    return { file: "superati/legge-180-1978.ragio", source };
  } catch {
    return null;
  }
}

/** Il primo elemento di una natura, con il suo blocco di testo completo. */
function esempioNatura(casi: CasoLetto[], natura: string): Esempio | null {
  for (const c of casi) {
    const el = c.rag.elementi.find((e) => e.natura === natura);
    if (!el) continue;
    const blocchi = blocchiElementi(c.rag, c.source);
    const righe = blocchi.get(el.id) ?? [];
    const testo = righe.map((r) => r.replace(/\s+$/, "")).join("\n");
    return { caso: c, elemento: el.id, riga: el.line, testo };
  }
  return null;
}

/** Dove un reperto compare davvero: dettaglio reale, caso e riga. */
interface OccorrenzaReperto {
  caso: CasoLetto;
  dettaglio: string;
  elemento: string | null;
  riga: number | null;
}

function occorrenza(casi: CasoLetto[], code: string): OccorrenzaReperto | null {
  for (const c of casi) {
    const f = c.reperti.find((r) => r.code === code);
    if (!f) continue;
    return {
      caso: c,
      dettaglio: f.dettaglio,
      elemento: f.dove.tipo === "elemento" ? f.dove.id : null,
      riga: f.dove.tipo === "elemento" ? f.dove.line : null,
    };
  }
  return null;
}

/** Una riga di codice, con il riferimento al caso da cui viene. */
function EsempioCodice({
  testo,
  caso,
  riga,
  nota,
}: {
  testo: string;
  caso: CasoLetto;
  riga?: number;
  nota?: string;
}) {
  return (
    <figure className="doc-esempio">
      <pre className="doc-codice">{testo}</pre>
      <figcaption className="doc-fonte">
        da <code>{caso.file}</code>
        {riga ? `, riga ${riga}` : ""}
        {nota ? ` — ${nota}` : ""}
      </figcaption>
    </figure>
  );
}

export default async function Documentazione() {
  const casi = await leggiCasi();
  // le icone scelte: la tabella delle dimensioni e quella delle nature le
  // mostrano accanto al nome, come il guscio, perché il lettore ritrovi lo
  // stesso segno per la stessa dimensione
  const icone = await iconeCorrenti();
  const catalogo = await readCatalog();
  const predefinito = casoPredefinito(catalogo);
  const vajont = casi.find((c) => c.id === "decisioni/infrastrutture/vajont-1963") ?? casi[0] ?? null;
  const superato = await casoSuperato();

  // un esempio per campo: prima dal catalogo, poi — per i campi che nessun caso
  // del catalogo usa più — dal caso superato, che è testo reale ma fuori dal
  // catalogo, e la pagina lo dice nella didascalia.
  const esempiCampo = new Map<string, { testo: string; fonte: string }>();
  for (const campo of CAMPI) {
    const e = esempioCampo(casi, campo.chiave);
    if (e) {
      esempiCampo.set(campo.chiave, {
        testo: e.testo,
        fonte: `${e.elemento}, ${e.caso.file} riga ${e.riga}`,
      });
      continue;
    }
    if (superato) {
      const g = esempioGrezzo(superato.source, parolaDelCampo(campo.chiave), superato.file);
      if (g) {
        esempiCampo.set(campo.chiave, {
          testo: g.testo,
          fonte: `${g.file} riga ${g.line} — caso superato, fuori dal catalogo (vecchio modello a passi)`,
        });
      }
    }
  }

  return (
    <main className="doc">
      <nav className="doc-indice" aria-label="indice della documentazione">
        <p className="occhiello">documentazione</p>
        <p className="doc-introduzione">
          Quattro parti, per quattro lettori diversi. Si può leggere solo quella che serve.
        </p>
        <ol className="doc-indice-elenco">
          <li>
            <a href="#capire">
              <span className="doc-num">1</span> capire
            </a>
            <span className="doc-indice-nota">per chi arriva la prima volta</span>
          </li>
          <li>
            <a href="#usare">
              <span className="doc-num">2</span> usare
            </a>
            <span className="doc-indice-nota">la sintassi, campo per campo</span>
          </li>
          <li>
            <a href="#interpretare">
              <span className="doc-num">3</span> interpretare
            </a>
            <span className="doc-indice-nota">che cosa significano i reperti</span>
          </li>
          <li>
            <a href="#limiti">
              <span className="doc-num">4</span> limiti dichiarati
            </a>
            <span className="doc-indice-nota">che cosa lo strumento non sa fare</span>
          </li>
        </ol>
        <p className="doc-indice-piede">
          <Link href="/">← torna ai casi</Link>
          {predefinito ? (
            <>
              <br />
              <Link href={`/?caso=${predefinito.id}`}>apri {predefinito.id}</Link>
            </>
          ) : null}
        </p>
      </nav>

      <article className="doc-corpo">
        <header className="doc-testa">
          <p className="occhiello">ragio · documentazione</p>
          <h1>Che cos&apos;è ragio</h1>
          <p className="doc-sommario">
            Uno strumento per mettere per iscritto le ragioni di una decisione in modo che qualcun
            altro possa leggerle, contestarle e obiettarle. Non dice se la decisione è giusta: dice
            che cosa la sostiene, e che cosa è rimasto fuori.
          </p>
          <p className="doc-nota">
            Questa pagina spiega il singolo caso. Per leggere i ragionamenti come insieme — reperti,
            conteggi, obiezioni, dati in JSON — c&apos;è la pagina <Link href="/corpus">corpus</Link>.
          </p>
        </header>

        {/* ============================ 1. CAPIRE ============================ */}
        <section id="capire" className="doc-sezione">
          <p className="doc-lettore">parte 1 · per chi arriva la prima volta</p>
          <h2>Capire</h2>

          <h3>Che cosa rappresenta</h3>
          <p>
            Una decisione politica non è una catena di passi da cui discende una conclusione. È un
            oggetto con cinque facce, e la cosa interessante è come stanno insieme. Ragio scrive
            ciascuna faccia come una <em>dimensione</em>, e scrive le relazioni fra le dimensioni
            come un fatto dichiarato da chi scrive.
          </p>
          <table className="doc-tabella">
            <thead>
              <tr>
                <th>Dimensione</th>
                <th>Che cosa contiene</th>
                <th>Carattere</th>
              </tr>
            </thead>
            <tbody>
              {DIMENSIONI.map((d) => (
                <tr key={d}>
                  <td>
                    <span className="doc-dim">
                      <IconaDimensione dimensione={d} icona={icone[d]} decorativa />
                      <strong>{DIMENSIONE_LABEL[d]}</strong>
                    </span>
                  </td>
                  <td>{DIMENSIONE_DESCRIZIONE[d]}</td>
                  <td>
                    <span className={`carattere ${DIMENSIONE_CARATTERE[d] === "descrittiva" ? "descr" : DIMENSIONE_CARATTERE[d] === "modale" ? "modale" : DIMENSIONE_CARATTERE[d] === "normativa" ? "norma" : "prescr"}`}>
                      {DIMENSIONE_CARATTERE[d]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Il carattere non è un&apos;etichetta decorativa: è ciò che rende possibile chiedere
            conti diversi a parti diverse. Da un fatto («descrittiva») si può pretendere una fonte;
            da un evento possibile («modale») si può pretendere di sapere quanto ci si crede; da una
            scelta («prescrittiva») si può pretendere che tocchi un criterio. Se una scelta poggia
            solo su descrizioni, manca il passaggio che la rende doverosa — ed è esattamente ciò che
            lo strumento segnala.
          </p>

          <h3>Due profili, due tipi di analisi</h3>
          <p>
            Il profilo decisionale descrive un processo di scelta attraverso le cinque dimensioni
            qui sopra. Il profilo filosofico, attivato da <code>filosofia</code>, ricostruisce invece
            una teoria come grafo esplicito di contesti, concetti, metodi, tesi, argomenti, obiezioni,
            risposte e casi, collegati da relazioni nominate. I suoi conteggi e controlli restano
            separati da quelli decisionali.
          </p>
          <p>
            Nell&apos;editor il profilo filosofico distingue ricostruzione e attribuzione, conserva
            note, fonti e ancore testuali, e permette di dichiarare esito e forza di alcune relazioni.
            Per esempio, una risposta a un&apos;obiezione può avere esito <code>aperta</code> o{" "}
            <code>superata</code>; il parser controlla che la sintassi e i collegamenti siano
            espliciti, ma non decide se una risposta sia filosoficamente convincente.
          </p>
          <p>
            L&apos;analisi filosofica segnala lacune nella struttura dichiarata — per esempio una
            tesi senza argomento collegato — e promemoria da rivedere, senza trasformarli in voti
            sulla verità delle tesi o sulla validità degli argomenti. La pagina{" "}
            <Link href="/corpus#filosofia">corpus filosofico</Link> mostra conteggi distinti per
            elementi, relazioni, esiti, forze e rilievi; per una ricostruzione concreta si può{" "}
            <Link href="/?caso=filosofia%2Ffenomenologia">aprire il caso sulla fenomenologia</Link>.
          </p>

          <h3>Che cosa non fa</h3>
          <p className="doc-enfasi">
            Ragio non dà un voto sulla bontà della decisione, e non ne darà mai uno.
          </p>
          <p>
            Non esiste un criterio verificabile per dire se una decisione politica sia giusta, e uno
            strumento che ne inventasse uno starebbe fingendo di sapere qualcosa che non sa. Ragio
            guarda la <em>struttura</em> che sostiene la decisione: che cosa chiama a sostegno, di
            quale natura sono quegli elementi, che cosa dipende da che cosa, che cosa è rimasto
            fuori. Non c&apos;è un campo «punteggio» nel report, e un test fallisce se qualcuno ne
            aggiunge uno.
          </p>

          {vajont ? (
            <>
              <h3>Un esempio concreto</h3>
              <p>
                Il caso del catalogo è il Vajont. La decisione — portare il lago oltre la quota di
                sicurezza indicata dal modello idraulico — non si reggeva su un giudizio politico ma
                su una previsione. Ecco come il caso la scrive:
              </p>
              {(() => {
                const el = vajont.rag.elementi.find((e) => e.natura === "scenario");
                if (!el || el.testo === null) return null;
                return (
                  <blockquote className="doc-citazione">
                    <p>{el.testo}</p>
                    <footer>
                      <code>{el.id}</code> · scenario, <code>{vajont.file}</code>
                      {el.sostegno ? ` · sostegno ${el.sostegno}` : ""}
                    </footer>
                  </blockquote>
                );
              })()}
              <p>
                Lo scenario dichiara il grado di sostegno («stimata»: poggia su un calcolo), dipende
                da un&apos;assunzione e da un perimetro, e — questo è il punto — porta la marca{" "}
                <code>cambiato</code>, perché i fatti del 9 ottobre 1963 smentirono la previsione.
                Tutto ciò che dipendeva da quello scenario risulta perciò <em>stantio</em>: non
                sbagliato, ma costruito su qualcosa che non vale più, e non ancora riletto. Il
                pannello di destra lo mostra elemento per elemento.
              </p>
            </>
          ) : null}

          <h3>Il flusso di lavoro</h3>
          <p>Chi apre il tool fa cinque cose, sempre nello stesso ordine:</p>
          <ol className="doc-elenco">
            <li>
              <strong>legge il caso</strong> — il codice al centro, con la sua struttura a destra;
            </li>
            <li>
              <strong>vede i reperti</strong> — il validatore ha già segnalato lacune, fallacie,
              difetti, sospetti e stantii; ognuno dice dove, che cosa ha visto e perché conta;
            </li>
            <li>
              <strong>obietta</strong> — dal pannello di destra si scrive un&apos;obiezione in prosa
              su un punto preciso: l&apos;obiezione resta nel registro del caso, con il nome
              dichiarato da chi la scrive;
            </li>
            <li>
              <strong>modifica</strong> — la scheda «modifica» apre l&apos;editor sul testo del caso;
              «verifica» lo passa allo stesso parser della lettura e dice riga e motivo
              dell&apos;errore;
            </li>
            <li>
              <strong>salva</strong> — con conferma, con il rifiuto del testo che non parsa e del
              file cambiato altrove, e conservando ogni versione sostituita nello storico, dove si
              confrontano e si ripristinano.
            </li>
            <li>
              <strong>guarda l&apos;insieme</strong> — la pagina{" "}
              <Link href="/corpus">corpus</Link> raccoglie i reperti di tutti i casi come dati: si
              filtrano per codice, famiglia, caso e dimensione, si contano, e si scaricano in JSON.
              È il livello che i singoli casi, uno alla volta, non danno.
            </li>
          </ol>
          <p className="doc-nota">
            Le obiezioni umane non sono un accessorio: sono la parte che il validatore non può
            sostituire (vedi <a href="#limiti">limiti</a>).
          </p>
        </section>

        {/* ============================ 2. USARE ============================ */}
        <section id="usare" className="doc-sezione">
          <p className="doc-lettore">parte 2 · per chi scrive un caso</p>
          <h2>Usare</h2>
          <p>
            Un caso è un file di testo con estensione <code>.ragio</code> nella cartella{" "}
            <code>cases/</code>. Le righe di primo livello stanno in colonna 1 e aprono un blocco; i
            campi stanno indentati sotto il proprio blocco. I commenti cominciano con{" "}
            <code>#</code> e vanno a fine riga (dentro le virgolette il <code>#</code> è testo).
          </p>

          <h3>Aprire un caso</h3>
          <p>
            Cinque righe di apertura: il titolo del ragionamento, il caso in prosa, chi decide, i
            portatori di interesse e i documenti da cui vengono le citazioni. Questi ultimi due sono
            ripetibili. Ogni identificatore è un nome minuscolo: lettere, cifre, trattino basso.
          </p>
          {vajont ? (
            <EsempioCodice
              caso={vajont}
              testo={intestazione(vajont.rag, vajont.source)}
              nota="le righe di apertura del caso"
            />
          ) : null}
          <table className="doc-tabella">
            <thead>
              <tr>
                <th>Riga</th>
                <th>Che cosa dichiara</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <code>ragionamento &quot;titolo&quot;</code>
                </td>
                <td>il titolo del caso, quello che compare nel catalogo</td>
              </tr>
              <tr>
                <td>
                  <code>caso &quot;testo&quot;</code>
                </td>
                <td>
                  che cosa è stato deciso, dove e quando: la descrizione che chi apre il caso legge
                  per prima
                </td>
              </tr>
              <tr>
                <td>
                  <code>decisore nome: &quot;chi&quot;</code>
                </td>
                <td>chi ha deciso, con una qualifica che lo renda riconoscibile</td>
              </tr>
              <tr>
                <td>
                  <code>interessato nome: &quot;chi&quot;</code>
                </td>
                <td>
                  un portatore di interesse toccato dalla decisione; ripetibile, e i campi{" "}
                  <code>tocca</code> lo richiamano per nome
                </td>
              </tr>
              <tr>
                <td>
                  <code>documento nome: &quot;titolo&quot; @ url</code>
                </td>
                <td>
                  una fonte dichiarata una volta sola, così chiunque può ritrovarla; ripetibile
                </td>
              </tr>
            </tbody>
          </table>

          <h3>Le cinque dimensioni e le nature</h3>
          <p>
            La dimensione non si sceglie a parte: la implica la <em>natura</em> dell&apos;elemento.
            Un elemento si apre con <code>elemento nome :: natura</code>.
          </p>
          <table className="doc-tabella">
            <thead>
              <tr>
                <th>Natura</th>
                <th>Dimensione</th>
                <th>Che cosa è</th>
              </tr>
            </thead>
            <tbody>
              {NATURE.map((n) => (
                <tr key={n}>
                  <td>
                    <code>{n}</code>
                  </td>
                  <td>
                    <span className="doc-dim">
                      <IconaDimensione
                        dimensione={NATURA_DIMENSIONE[n]}
                        icona={icone[NATURA_DIMENSIONE[n]]}
                        decorativa
                      />
                      {DIMENSIONE_LABEL[NATURA_DIMENSIONE[n]]}
                    </span>
                  </td>
                  <td>{NATURA_SPIEGA[n]}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {(() => {
            const es = esempioNatura(casi, "scenario");
            return es ? (
              <>
                <p>Un elemento intero, con i suoi campi, preso dal catalogo:</p>
                <EsempioCodice caso={es.caso} riga={es.riga} testo={es.testo} />
              </>
            ) : null;
          })()}

          <h3>I campi</h3>
          <p>
            I campi sono facoltativi, ma la loro assenza ha un costo: il validatore la nomina.
            Ciascuno ha un esempio vero, tirato dal catalogo, con il caso e la riga da cui viene.
          </p>
          <div className="doc-campi">
            {CAMPI.map((campo) => {
              const es = esempiCampo.get(campo.chiave);
              return (
                <div key={campo.chiave} className="doc-campo">
                  <p className="doc-campo-forma">
                    <code>{campo.forma}</code>
                  </p>
                  <p className="doc-campo-spiega">{campo.spiega}</p>
                  {es ? (
                    <p className="doc-campo-esempio">
                      <code>{es.testo}</code>
                      <span className="doc-fonte"> — {es.fonte}</span>
                    </p>
                  ) : (
                    <p className="doc-campo-esempio doc-assente">
                      nessun caso del catalogo, né il caso superato, usa questo campo
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <h3>Quali campi, per quale natura</h3>
          <p>
            Un campo scritto fuori dalla propria natura non ferma il parsing: viene letto, scartato,
            e il validatore lo segnala. La tabella viene dal modello, non da questo testo.
          </p>
          <table className="doc-tabella">
            <thead>
              <tr>
                <th>Natura</th>
                <th>Campi ammessi</th>
              </tr>
            </thead>
            <tbody>
              {NATURE.map((n) => (
                <tr key={n}>
                  <td>{NATURA_LABEL[n]}</td>
                  <td>
                    {campiLeggibili(n)
                      .sort()
                      .map((c) => (
                        <code key={c} className="doc-sigillo">
                          {c}
                        </code>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Le dipendenze, «cambiato» e la propagazione</h3>
          <p>
            <strong>Le dipendenze le dichiara chi scrive</strong>, con <code>dipende da</code>. Il
            linguaggio non le inferisce: se non scrivi che un elemento poggia su un altro, la
            struttura non lo sa. Dichiararle è un impegno, ed è per questo contestabile.
          </p>
          <p>
            «Dipende da X» significa una cosa sola: <em>se X cambia, questo elemento va riletto</em>.
            Quando X porta la marca <code>cambiato</code>, tutto ciò che dipende da X — e tutto ciò
            che dipende da quelli, a catena — diventa <strong>stantio</strong>, finché non viene
            marcato <code>allineato</code>. La propagazione va nel verso inverso alle dipendenze ed è
            calcolata dal testo: non è un&apos;inferenza del sistema, è la conseguenza di ciò che
            l&apos;autore ha dichiarato.
          </p>
          {(() => {
            const es = esempiCampo.get("dipendeDa");
            return es ? (
              <figure className="doc-esempio">
                <pre className="doc-codice">{es.testo}</pre>
                <figcaption className="doc-fonte">una dipendenza dichiarata — {es.fonte}</figcaption>
              </figure>
            ) : null;
          })()}
          <p>
            Vale anche l&apos;ordine: una dipendenza che risale le dimensioni (uno scenario che
            dipende da una decisione, un obiettivo da un&apos;alternativa) non è vietata, ma diventa
            un <em>sospetto</em>. Lo strumento non decide che sia sbagliata: la mostra, e chi legge
            giudica.
          </p>

          <h3>Le obiezioni interne</h3>
          <p>
            Un caso può contenere le obiezioni contro sé stesso: <code>obietta</code> punta a un
            elemento del documento, <code>replica</code> dà la risposta. Le due cose restano
            entrambe nel testo — la struttura non cancella il dissenso, lo mostra. Accanto a queste
            ci sono le obiezioni <em>umane</em>, scritte dall&apos;interfaccia: quelle non stanno nel
            file, stanno nel registro del caso.
          </p>
          {(() => {
            const es = esempiCampo.get("obietta");
            const rep = esempiCampo.get("replica");
            if (!es) return null;
            return (
              <figure className="doc-esempio">
                <pre className="doc-codice">
                  {[es.testo, rep?.testo].filter(Boolean).join("\n")}
                </pre>
                <figcaption className="doc-fonte">obiezione e replica, nello stesso elemento — {es.fonte}</figcaption>
              </figure>
            );
          })()}

          <h3>Aggiungere un caso nuovo</h3>
          <p>
            Il modo normale è il <strong>modale del catalogo</strong>: si apre dal pulsante in cima al
            pannello di sinistra, e da lì si crea un caso nuovo — da una bozza minima che parsa subito,
            con i posti vuoti da riempire — oppure se ne carica uno, da un file <code>.ragio</code> del
            disco o incollando il testo. In entrambe le vie il testo passa dal parser <em>prima</em> di
            essere scritto: se non parsa viene rifiutato con riga e messaggio, e nulla viene scritto.
          </p>
          <p>
            Si può anche mettere un file a mano sotto <code>cases/</code>, o in una sua sottocartella:
            non serve ricompilare nulla, il catalogo legge dal disco a ogni richiesta. L&apos;identificatore
            di un caso è il suo percorso relativo senza estensione, quindi un caso in{" "}
            <code>cases/decisioni/infrastrutture/vajont-1963.ragio</code> si apre con{" "}
            <code>/?caso=decisioni/infrastrutture/vajont-1963</code>. Le sottocartelle sono organizzazione fisica: il
            modale le mostra come albero, e spostare un caso porta con sé il suo storico delle revisioni
            e le sue obiezioni. La cartella <code>cases/superati/</code> è l&apos;archivio e resta fuori
            dal catalogo.
          </p>
          <p className="doc-nota">
            Un consiglio che viene dalla struttura stessa: si comincia da Reality (che cosa c&apos;è)
            e da Problem (che cosa non va e che cosa si vuole). Una Decision scritta prima dei suoi
            criteri produce sempre un <code>prescrittivo_da_descrittivo</code>.
          </p>
        </section>

        {/* ============================ 3. INTERPRETARE ============================ */}
        <section id="interpretare" className="doc-sezione">
          <p className="doc-lettore">parte 3 · per chi legge i reperti</p>
          <h2>Interpretare</h2>
          <p>
            Il validatore produce <strong>{REGISTRO_REPERTI.length} tipi di reperto</strong> in{" "}
            {ORDINE_KIND.length} famiglie. Ogni reperto porta tre cose: che cosa ha visto in{" "}
            <em>questo</em> documento (con elemento e riga), perché è un problema strutturale, e dove
            sta. Qui c&apos;è la terza cosa che il codice non dice: che cosa farne.
          </p>
          <p className="doc-enfasi">
            Non tutti i reperti sono errori. Le lacune chiedono una parte che manca, le fallacie
            chiedono un passaggio che non regge, i difetti sono guasti del testo; i sospetti e gli
            stantii sono <em>osservazioni</em>: segnalano qualcosa da guardare, non qualcosa da
            correggere.
          </p>

          {ORDINE_KIND.map((kind) => {
            const gruppo = REGISTRO_REPERTI.filter((r) => r.kind === kind);
            if (gruppo.length === 0) return null;
            return (
              <div key={kind} className="doc-famiglia">
                <h3>
                  {KIND_LABEL[kind]} <span className="doc-conteggio">({gruppo.length})</span>
                </h3>
                <p className="doc-famiglia-spiega">{KIND_DESCRIZIONE[kind]}</p>
                {gruppo.map((r) => {
                  const occ = occorrenza(casi, r.code);
                  return (
                    <div key={r.code} className={`doc-reperto doc-reperto-${kind}`}>
                      <p className="doc-reperto-codice">
                        <code>{r.code}</code>
                        <span className="doc-reperto-titolo">{r.titolo}</span>
                      </p>
                      <p>
                        <span className="doc-etichetta">perché conta</span> {r.perche}
                      </p>
                      <p>
                        <span className="doc-etichetta">che cosa fare</span> {r.cosaFare}
                      </p>
                      {occ ? (
                        <div className="doc-occorrenza">
                          <span className="doc-etichetta">
                            nel catalogo{occ.caso.id === "decisioni/infrastrutture/vajont-1963" ? " · Vajont" : ""}
                          </span>
                          <p>{occ.dettaglio}</p>
                          <p className="doc-fonte">
                            <code>{occ.elemento ?? "ragionamento"}</code>
                            {occ.riga ? `, riga ${occ.riga}` : ""} — {occ.caso.file}
                          </p>
                        </div>
                      ) : (
                        <p className="doc-occorrenza doc-assente">
                          <span className="doc-etichetta">nel catalogo</span> nessun caso attuale
                          produce questo reperto: la spiegazione viene dal codice del validatore.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          <h3>Un reperto, letto per intero</h3>
          <p>
            Su un reperto reale, però, la cosa più utile è vedere le tre parti insieme. Ecco il
            reperto del Vajont:
          </p>
          {(() => {
            const f = vajont?.reperti.find((r) => r.code === "manca_conseguenza");
            if (!f) return null;
            return (
              <div className="doc-reperto doc-reperto-esempio">
                <p className="doc-reperto-codice">
                  <code>{f.code}</code>
                  <span className="doc-reperto-titolo">{f.titolo}</span>
                </p>
                <p>
                  <span className="doc-etichetta">che cosa è stato visto</span> {f.dettaglio}
                </p>
                <p>
                  <span className="doc-etichetta">perché conta</span> {f.perche}
                </p>
                <p>
                  <span className="doc-etichetta">dove</span>{" "}
                  {f.dove.tipo === "elemento" ? (
                    <>
                      <code>{f.dove.id}</code>, riga {f.dove.line} di <code>{vajont?.file}</code>
                    </>
                  ) : (
                    "il ragionamento intero"
                  )}
                </p>
              </div>
            );
          })()}
        </section>

        {/* ============================ 4. LIMITI ============================ */}
        <section id="limiti" className="doc-sezione">
          <p className="doc-lettore">parte 4 · per chi deve fidarsi, o non fidarsi</p>
          <h2>Limiti dichiarati</h2>
          <p>
            La credibilità di uno strumento di ricerca non dipende da quanto promette, ma da quanto
            dichiara di non saper fare. Questi sono i limiti che conosco, e li scrivo qui perché chi
            legge i reperti li tenga presenti mentre li legge.
          </p>
          <ol className="doc-elenco doc-limiti">
            {LIMITI.map((l, i) => (
              <li key={l.titolo}>
                <strong>{l.titolo}.</strong> {l.testo}
                <span className="doc-limite-num">{String(i + 1).padStart(2, "0")}</span>
              </li>
            ))}
          </ol>
          <p className="doc-nota">
            Le voci tecniche — come è fatta la grammatica, come si costruisce il parser, come
            funziona il confronto fra versioni — stanno in <code>docs/language.md</code> e nel{" "}
            <code>README</code>: questa pagina è quella che si legge, quelli sono quelli che si
            consultano scrivendo il codice.
          </p>
        </section>

        <footer className="doc-piede">
          <Link href="/">← torna ai casi</Link>
        </footer>
      </article>
    </main>
  );
}
