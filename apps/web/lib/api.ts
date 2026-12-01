// L'ingresso delle rotte di scrittura: un solo punto in cui si decide se una
// richiesta è ammessa.
//
// Oggi il tool è personale e non ha autenticazione, quindi `ammesso` risponde
// sempre `null` — nessun impedimento. Quando l'autenticazione servirà, si
// aggiunge qui il controllo (un cookie, un token, quello che si sceglie) e le
// rotte non cambiano: sono già scritte come «prima si chiede il permesso, poi
// si legge il corpo, poi si opera».
//
// La forma del diniego è già quella che le rotte sanno restituire: 401 con un
// messaggio in italiano. Non c'è codice morto che finga un'autenticazione che
// non esiste: c'è il posto dove metterla.

export interface Diniego {
  stato: number;
  messaggio: string;
}

/**
 * Chi può fare questa operazione. `null` = ammessa.
 *
 * Da leggere come un contratto: quando c'è un'autenticazione, questa funzione
 * diventa l'unico posto da toccare per proteggere tutte le scritture.
 */
export async function ammesso(_request: Request): Promise<Diniego | null> {
  return null;
}
