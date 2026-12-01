import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import ThemeToggle from "../components/ThemeToggle";

export const metadata: Metadata = {
  title: "Decision Parser — struttura di un ragionamento politico",
  description:
    "Un linguaggio per esporre in forma strutturata le ragioni di una decisione politica, e per obiettarvi.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" data-theme="dark" suppressHydrationWarning>
      <body>
        <header className="site">
          <Link href="/" className="marchio">
            Decision Parser <span>— struttura delle ragioni</span>
          </Link>
          <div className="testata-azioni">
            <Link href="/corpus" className="testata-voce">
              corpus
            </Link>
            <Link href="/documentazione" className="testata-voce">
              documentazione
            </Link>
            <ThemeToggle />
          </div>
        </header>
        {children}
        <footer>
          <div className="dentro">
            Decision Parser è uno strumento di ricerca: non giudica la conclusione politica, guarda
            che cosa la sostiene e che cosa lascia fuori. Le obiezioni scritte qui restano nel registro
            del caso.
          </div>
        </footer>
      </body>
    </html>
  );
}
