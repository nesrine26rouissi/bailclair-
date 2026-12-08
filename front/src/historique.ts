import type { Resultat } from './api'

export interface AnalyseSauvee {
  id: string
  date: string
  fichiers: string[]
  statut: 'termine' | 'pas_un_bail'
  resultat?: Resultat
}

const CLE = 'bailclair.analyses'

export function lireHistorique(): AnalyseSauvee[] {
  try {
    return JSON.parse(localStorage.getItem(CLE) || '[]')
  } catch {
    return []
  }
}

export function sauver(a: AnalyseSauvee) {
  try {
    const liste = lireHistorique().filter((x) => x.id !== a.id)
    localStorage.setItem(CLE, JSON.stringify([a, ...liste].slice(0, 30)))
  } catch {
    /* stockage indisponible : on ignore */
  }
}

export function effacerHistorique() {
  try {
    localStorage.removeItem(CLE)
  } catch {
    /* ignore */
  }
}
