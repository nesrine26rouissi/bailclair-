import { useState } from 'react'
import { FileText, Trash2, ChevronRight } from 'lucide-react'
import { effacerHistorique, lireHistorique, type AnalyseSauvee } from '../historique'

export default function PageHistorique({ ouvrir }: { ouvrir: (a: AnalyseSauvee) => void }) {
  const [liste, setListe] = useState(lireHistorique())

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Mes analyses</h1>
          <p className="mt-1 text-sm text-encre-600/80">Gardées uniquement dans ce navigateur.</p>
        </div>
        {liste.length > 0 && (
          <button onClick={() => { effacerHistorique(); setListe([]) }} className="flex items-center gap-1.5 rounded-lg border border-encre-100 bg-white px-3 py-2 text-sm hover:bg-encre-50">
            <Trash2 size={15} /> Tout effacer
          </button>
        )}
      </div>

      {liste.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-encre-200 p-8 text-center text-sm text-encre-600/70">Aucune analyse pour l’instant.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {liste.map((a) => {
            const c = a.resultat?.comptage
            return (
              <li key={a.id}>
                <button
                  disabled={!a.resultat}
                  onClick={() => ouvrir(a)}
                  className="flex w-full items-center gap-4 rounded-xl border border-encre-100 bg-white p-4 text-left shadow-carte transition hover:border-encre-200 disabled:cursor-default"
                >
                  <FileText className="shrink-0 text-encre-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{a.fichiers.join(', ')}</p>
                    <p className="text-xs text-encre-600/70">
                      {new Date(a.date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                      {a.resultat && ` · ${a.resultat.type_bail === 'meuble' ? 'meublé' : a.resultat.type_bail}`}
                    </p>
                  </div>
                  {c ? (
                    <div className="flex gap-1.5 text-xs font-medium">
                      <span className="rounded-full bg-illegal-bg px-2 py-0.5 text-illegal">{c.illegale}</span>
                      <span className="rounded-full bg-abusif-bg px-2 py-0.5 text-abusif">{c.abusive_cca}</span>
                      <span className="rounded-full bg-conforme-bg px-2 py-0.5 text-conforme">{c.conforme}</span>
                    </div>
                  ) : (
                    <span className="text-xs text-encre-600/70">Pas un bail</span>
                  )}
                  {a.resultat && <ChevronRight size={18} className="text-encre-600/50" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
