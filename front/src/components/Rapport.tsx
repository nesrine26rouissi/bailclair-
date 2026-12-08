import { useState } from 'react'
import { ChevronDown, Printer, RotateCcw, XCircle, AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react'
import type { Resultat, Verdict, VerdictClause } from '../api'

const STYLE: Record<Verdict, { label: string; court: string; texte: string; fond: string; bord: string; Icone: typeof XCircle; effet: string }> = {
  illegale: { label: 'Illégale', court: 'Illégales', texte: 'text-illegal', fond: 'bg-illegal-bg', bord: 'border-illegal-bord', Icone: XCircle, effet: 'Contraire à la loi : cette clause est sans effet.' },
  abusive_cca: { label: 'Abusive (CCA)', court: 'Abusives (CCA)', texte: 'text-abusif', fond: 'bg-abusif-bg', bord: 'border-abusif-bord', Icone: AlertTriangle, effet: 'Jugée abusive par la Commission des clauses abusives : elle peut être contestée, au besoin devant le juge.' },
  conforme: { label: 'Conforme', court: 'Conformes', texte: 'text-conforme', fond: 'bg-conforme-bg', bord: 'border-conforme-bord', Icone: CheckCircle2, effet: 'Aucun texte contraire trouvé.' },
  non_analysee: { label: 'Non analysée', court: 'Non analysées', texte: 'text-gray-600', fond: 'bg-gray-50', bord: 'border-gray-200', Icone: HelpCircle, effet: 'Le service était indisponible pour cette clause : relancez l’analyse.' },
}
const ORDRE: Verdict[] = ['illegale', 'abusive_cca', 'conforme', 'non_analysee']

function CarteClause({ c }: { c: VerdictClause }) {
  const [ouvert, setOuvert] = useState(false)
  const st = STYLE[c.verdict] ?? STYLE.non_analysee
  return (
    <article className={`rounded-xl border bg-white p-4 shadow-carte ${st.bord}`}>
      <div className="flex items-start gap-3">
        <st.Icone size={20} className={`mt-0.5 shrink-0 ${st.texte}`} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">
              {c.numero ? `${c.numero}. ` : ''}
              {c.titre}
            </h3>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.fond} ${st.texte}`}>{st.label}</span>
          </div>
          <p className="mt-1 text-xs text-encre-600/70">{st.effet}</p>
          <p className="mt-2 text-sm leading-relaxed">{c.explication}</p>
          {c.sources?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.sources.map((s) => (
                <span key={s} className="rounded-md bg-encre-50 px-2 py-0.5 text-xs text-encre-600">
                  {s}
                </span>
              ))}
            </div>
          )}
          {c.texte && (
            <button onClick={() => setOuvert(!ouvert)} className="no-print mt-3 flex items-center gap-1 text-xs font-medium text-encre-600 hover:text-encre">
              <ChevronDown size={14} className={`transition ${ouvert ? 'rotate-180' : ''}`} />
              {ouvert ? 'Masquer' : 'Voir'} le texte de la clause
            </button>
          )}
          {ouvert && <blockquote className="mt-2 border-l-2 border-encre-200 pl-3 text-sm italic text-encre-600">{c.texte}</blockquote>}
        </div>
      </div>
    </article>
  )
}

export default function Rapport({ resultat, nouvelle }: { resultat: Resultat; nouvelle: () => void }) {
  const [filtre, setFiltre] = useState<Verdict | 'toutes'>('toutes')
  const { comptage } = resultat
  const tries = [...resultat.verdicts].sort((a, b) => ORDRE.indexOf(a.verdict) - ORDRE.indexOf(b.verdict) || (a.numero ?? 0) - (b.numero ?? 0))
  const visibles = filtre === 'toutes' ? tries : tries.filter((v) => v.verdict === filtre)
  const typeBail = resultat.type_bail === 'meuble' ? 'Logement meublé' : resultat.type_bail === 'vide' ? 'Logement vide' : 'Type de bail non précisé'
  const problemes = comptage.illegale + comptage.abusive_cca

  return (
    <section>
      <div className="rounded-2xl border border-encre-100 bg-white p-5 shadow-carte sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-encre-600/60">Rapport d’analyse · {typeBail}</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold leading-tight sm:text-3xl">
              {problemes === 0
                ? 'Aucune clause problématique détectée'
                : `${problemes} clause${problemes > 1 ? 's' : ''} à vérifier sur ${comptage.total}`}
            </h2>
          </div>
          <div className="no-print flex gap-2">
            <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-lg border border-encre-100 px-3 py-2 text-sm hover:bg-encre-50">
              <Printer size={15} /> Imprimer
            </button>
            <button onClick={nouvelle} className="flex items-center gap-1.5 rounded-lg bg-encre px-3 py-2 text-sm text-white hover:bg-encre-700">
              <RotateCcw size={15} /> Nouvelle analyse
            </button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(['illegale', 'abusive_cca', 'conforme'] as Verdict[]).map((k) => (
            <div key={k} className={`rounded-xl border p-3 ${STYLE[k].bord} ${STYLE[k].fond}`}>
              <p className={`text-2xl font-semibold ${STYLE[k].texte}`}>{comptage[k]}</p>
              <p className="text-xs text-encre-600">{STYLE[k].court}</p>
            </div>
          ))}
          <div className="rounded-xl border border-encre-100 p-3">
            <p className="text-2xl font-semibold">{comptage.total}</p>
            <p className="text-xs text-encre-600">Clauses analysées</p>
          </div>
        </div>
      </div>

      <div className="no-print mt-6 flex flex-wrap gap-2">
        {(['toutes', ...ORDRE] as const)
          .filter((k) => k === 'toutes' || comptage[k] > 0)
          .map((k) => (
            <button
              key={k}
              onClick={() => setFiltre(k)}
              className={`rounded-full border px-3 py-1 text-sm transition ${
                filtre === k ? 'border-encre bg-encre text-white' : 'border-encre-100 bg-white hover:bg-encre-50'
              }`}
            >
              {k === 'toutes' ? `Toutes (${comptage.total})` : `${STYLE[k].court} (${comptage[k]})`}
            </button>
          ))}
      </div>

      <div className="mt-4 space-y-3">
        {visibles.map((c, i) => (
          <CarteClause key={`${c.numero}-${i}`} c={c} />
        ))}
      </div>

      <p className="mt-6 rounded-xl border border-abusif-bord bg-abusif-bg p-4 text-sm text-encre">
        <b>Ce rapport n’est pas un avis juridique.</b> Il vous aide à repérer les clauses à vérifier. En cas de doute, contactez
        l’ADIL de votre département (conseil gratuit) ou un juriste.
      </p>
    </section>
  )
}
