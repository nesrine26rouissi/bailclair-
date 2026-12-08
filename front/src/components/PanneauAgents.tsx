import { Check, Loader2, ScanText, Scissors, Scale, PenLine, FileCheck2 } from 'lucide-react'
import type { Etat } from '../api'

interface Props {
  etat: Etat | null
  secondes: number
  actif: boolean
}

type Statut = 'attente' | 'en_cours' | 'fait'

// Déduit l'état de chaque agent à partir de ce que renvoie n8n.
function statuts(etat: Etat | null, secondes: number, actif: boolean): Statut[] {
  if (!actif && !etat) return ['attente', 'attente', 'attente', 'attente', 'attente']
  const e = etat?.etape ?? 'lecture'
  if (etat?.statut === 'termine' || etat?.statut === 'pas_un_bail') return ['fait', 'fait', 'fait', 'fait', 'fait']
  if (e === 'lecture') return secondes < 15 ? ['en_cours', 'attente', 'attente', 'attente', 'attente'] : ['fait', 'en_cours', 'attente', 'attente', 'attente']
  if (e === 'verification') return ['fait', 'fait', 'en_cours', 'attente', 'attente']
  if (e === 'redaction') return ['fait', 'fait', 'fait', 'en_cours', 'attente']
  return ['fait', 'fait', 'fait', 'fait', 'fait']
}

export default function PanneauAgents({ etat, secondes, actif }: Props) {
  const s = statuts(etat, secondes, actif)
  const total = etat?.total_clauses ?? 0
  const faites = Math.min(etat?.clause_courante ?? 0, total)
  const etapes = [
    { icone: ScanText, titre: 'Lecture du document', detail: 'Texte du PDF, ou Gemini vision pour les photos et scans' },
    { icone: Scissors, titre: 'Agent maître', detail: 'Vérifie que c’est un bail et le découpe en clauses' },
    {
      icone: Scale,
      titre: 'Agents juristes (workers)',
      detail: total ? `Clause ${Math.min(faites + (s[2] === 'en_cours' ? 1 : 0), total)} / ${total} — loi + CCA` : 'Chaque clause comparée à la loi et à la CCA',
    },
    { icone: PenLine, titre: 'Agent rédacteur', detail: 'Classe les clauses et rédige le rapport' },
    { icone: FileCheck2, titre: 'Rapport prêt', detail: 'Avec les sources de chaque verdict' },
  ]
  const min = Math.floor(secondes / 60)
  const sec = String(secondes % 60).padStart(2, '0')

  return (
    <aside className="rounded-2xl border border-encre-100 bg-white p-5 shadow-carte">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Les agents au travail</h2>
        {actif && <span className="font-mono text-xs text-encre-600/70">{min}:{sec}</span>}
      </div>
      <ol className="relative space-y-4">
        {etapes.map((et, i) => {
          const Icone = et.icone
          const st = s[i]
          return (
            <li key={et.titre} className="flex gap-3">
              <span
                className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border transition ${
                  st === 'fait'
                    ? 'border-conforme bg-conforme text-white'
                    : st === 'en_cours'
                      ? 'border-encre bg-encre text-white'
                      : 'border-encre-200 bg-white text-encre-200'
                }`}
              >
                {st === 'fait' ? <Check size={14} /> : st === 'en_cours' ? <Loader2 size={14} className="animate-spin" /> : <Icone size={14} />}
              </span>
              <div className="min-w-0">
                <p className={`text-sm font-medium ${st === 'attente' ? 'text-encre-600/50' : ''}`}>{et.titre}</p>
                <p className="text-xs text-encre-600/70">{et.detail}</p>
                {i === 2 && total > 0 && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-encre-100">
                    <div className="h-full rounded-full bg-encre transition-all duration-700" style={{ width: `${(faites / total) * 100}%` }} />
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {actif && (
        <p className="mt-5 rounded-lg bg-encre-50 p-3 text-xs leading-relaxed text-encre-600">
          Une analyse prend en général <b>1 à 3 minutes</b> (un peu plus si le service Gemini est saturé). Vous pouvez laisser cette page ouverte.
        </p>
      )}
    </aside>
  )
}
