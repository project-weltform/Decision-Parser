// Le impostazioni in lettura: le icone scelte per le cinque dimensioni.
//
// La lettura è pubblica e non chiede un permesso: chi apre il tool deve vedere
// le icone scelte senza autenticarsi, esattamente come vede i casi. La risposta
// porta sempre un set completo: se il file manca o porta un valore scartato,
// `icone` è comunque completo (default al posto del valore rotto) e `scarti`
// dice che cosa non è stato accettato.

import { NextResponse } from "next/server";
import { leggiImpostazioni } from "../../../lib/impostazioni";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const lette = await leggiImpostazioni();
  return NextResponse.json({
    ok: true,
    versione: lette.impostazioni.versione,
    icone: lette.impostazioni.icone,
    scarti: lette.scarti,
    erroreLettura: lette.erroreLettura,
    mancante: lette.mancante,
    file: lette.file,
  });
}
