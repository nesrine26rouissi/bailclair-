// ---------------------------------------------------------------------------
// Liaison avec n8n (workflow « API Analyseur de bail »)
//   POST /webhook/analyser-bail   -> lance l'analyse, renvoie { analyse_id }
//   GET  /webhook/etat-analyse?id -> où en est l'analyse (+ résultat à la fin)
//   POST /webhook/question        -> chat RAG : { question, sessionId } -> { reponse }
// En dev (npm run dev), Vite redirige /webhook vers http://localhost:5678.
// ---------------------------------------------------------------------------
// En dev : '' (le proxy Vite redirige vers n8n). Une fois construit : adresse de n8n
// (modifiable avec la variable VITE_N8N_URL au moment du « npm run build »).
const BASE =
  (import.meta.env.VITE_N8N_URL as string | undefined) ?? (import.meta.env.DEV ? '' : 'http://localhost:5678')

export type Verdict = 'illegale' | 'abusive_cca' | 'conforme' | 'non_analysee'

export interface VerdictClause {
  numero?: number
  titre?: string
  verdict: Verdict
  explication: string
  sources: string[]
  texte?: string
}

export interface Resultat {
  statut: 'ok'
  type_bail: 'meuble' | 'vide' | 'inconnu'
  comptage: { total: number; illegale: number; abusive_cca: number; conforme: number; non_analysee: number }
  verdicts: VerdictClause[]
  rapport_html: string
}

export interface Etat {
  analyse_id?: string
  statut: 'en_cours' | 'termine' | 'pas_un_bail' | 'erreur' | 'inconnu'
  etape?: 'lecture' | 'verification' | 'redaction' | 'termine'
  clause_courante?: number
  total_clauses?: number
  resultat?: (Resultat & { message?: string }) | null
}

export async function lancerAnalyse(fichiers: File[]): Promise<string> {
  const form = new FormData()
  for (const f of fichiers) form.append('Contrat', f) // l'ordre = l'ordre des pages
  const rep = await fetch(`${BASE}/webhook/analyser-bail`, { method: 'POST', body: form })
  if (!rep.ok) throw new Error(`Le service n'a pas accepté le fichier (code ${rep.status}).`)
  const data = await rep.json()
  if (!data.analyse_id) throw new Error('Réponse inattendue du service.')
  return String(data.analyse_id)
}

export async function lireEtat(id: string): Promise<Etat> {
  const rep = await fetch(`${BASE}/webhook/etat-analyse?id=${encodeURIComponent(id)}`)
  if (!rep.ok) throw new Error(`code ${rep.status}`)
  return rep.json()
}

export async function poserQuestion(question: string, sessionId: string): Promise<string> {
  // Formulaire encodé (requête « simple ») : pas de pré-requête CORS.
  const rep = await fetch(`${BASE}/webhook/question`, {
    method: 'POST',
    body: new URLSearchParams({ question, sessionId }),
  })
  if (!rep.ok) throw new Error(`code ${rep.status}`)
  const data = await rep.json()
  return data.reponse ?? ''
}

export async function serviceDisponible(): Promise<boolean> {
  try {
    const rep = await fetch(`${BASE}/webhook/etat-analyse?id=ping`, { signal: AbortSignal.timeout(5000) })
    return rep.ok
  } catch {
    return false
  }
}
