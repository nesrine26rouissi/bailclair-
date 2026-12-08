import { useEffect, useState } from 'react'
import { FileSearch, MessageCircleQuestion, History } from 'lucide-react'
import PageAnalyser from './pages/PageAnalyser'
import PageQuestion from './pages/PageQuestion'
import PageHistorique from './pages/PageHistorique'
import { serviceDisponible } from './api'
import type { AnalyseSauvee } from './historique'

type Onglet = 'analyser' | 'question' | 'historique'

export default function App() {
  const [onglet, setOnglet] = useState<Onglet>('analyser')
  const [enLigne, setEnLigne] = useState<boolean | null>(null)
  const [aRouvrir, setARouvrir] = useState<AnalyseSauvee | null>(null)

  useEffect(() => {
    const verifier = () => serviceDisponible().then(setEnLigne)
    verifier()
    const t = setInterval(verifier, 30000)
    return () => clearInterval(t)
  }, [])

  const onglets: { id: Onglet; label: string; icone: JSX.Element }[] = [
    { id: 'analyser', label: 'Analyser mon bail', icone: <FileSearch size={16} /> },
    { id: 'question', label: 'Poser une question', icone: <MessageCircleQuestion size={16} /> },
    { id: 'historique', label: 'Mes analyses', icone: <History size={16} /> },
  ]

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-encre-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-6">
          <button onClick={() => setOnglet('analyser')} className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-encre text-white">
              <svg viewBox="0 0 32 32" className="h-5 w-5"><path d="M9 7h10l5 5v13H9z" fill="white" /><path d="M12.5 18.5l3 3 6-6" stroke="#22c55e" strokeWidth="2.6" fill="none" strokeLinecap="round" /></svg>
            </span>
            <span className="font-serif text-xl font-semibold tracking-tight">BailClair</span>
          </button>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {onglets.map((o) => (
              <button
                key={o.id}
                onClick={() => setOnglet(o.id)}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  onglet === o.id ? 'bg-encre-50 text-encre' : 'text-encre-600/70 hover:bg-encre-50 hover:text-encre'
                }`}
              >
                {o.icone}
                {o.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-xs text-encre-600/80">
            <span className={`h-2 w-2 rounded-full ${enLigne === null ? 'bg-gray-300' : enLigne ? 'bg-conforme' : 'bg-illegal'}`} />
            {enLigne === null ? 'Connexion…' : enLigne ? 'Agents n8n connectés' : 'n8n injoignable'}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Les pages restent montées : une analyse continue pendant qu'on pose une question. */}
        <div hidden={onglet !== 'analyser'}><PageAnalyser aRouvrir={aRouvrir} /></div>
        <div hidden={onglet !== 'question'}><PageQuestion /></div>
        {onglet === 'historique' && (
          <PageHistorique
            ouvrir={(a) => { setARouvrir(a); setOnglet('analyser') }}
          />
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-encre-600/60 sm:px-6">
        Projet étudiant — Advanced Deep Learning. Sources : loi n° 89-462 du 6 juillet 1989, décrets 87-712, 87-713, 2015-587,
        recommandations de la Commission des clauses abusives. Ce service n'est pas un avis juridique.
      </footer>
    </div>
  )
}
