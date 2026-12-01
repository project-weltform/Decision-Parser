import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import ThemeToggle from "../components/ThemeToggle";

export const metadata: Metadata = {
  title: "Decision Parser — idee e ragionamenti strutturati",
  description:
    "Un IDE locale per strutturare ragionamenti decisionali e teorie filosofiche, collegando elementi, fonti e obiezioni.",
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
            Decision Parser è uno strumento di ricerca: rende visibili strutture, presupposti e obiezioni.
            Non verifica automaticamente la verità delle fonti né la validità degli argomenti.
          </div>
        </footer>
      </body>
    </html>
  );
}
