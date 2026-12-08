import { useEffect, useRef, useState } from 'react'
import { Send, Scale } from 'lucide-react'
import { poserQuestion } from '../api'

interface Message { role: 'moi' | 'agent'; texte: string; erreur?: boolean }

const EXEMPLES = [
  'Quel est le montant maximum du dépôt de garantie pour un studio meublé ?',
  'Mon propriétaire peut-il m’imposer le prélèvement automatique ?',
  'Quel préavis dois-je respecter pour quitter un logement meublé ?',
  'Qui paie le remplacement des clés perdues ?',
]

function nouvelleSession() {
  try {
    const s = sessionStorage.getItem('bailclair.session')
    if (s) return s
    const n = crypto.randomUUID()
    sessionStorage.setItem('bailclair.session', n)
    return n
  } catch {
    return crypto.randomUUID()
  }
}

// Met en valeur les sources entre parenthèses : (Loi 89-462, article 22)
function avecSources(texte: string) {
  const morceaux = texte.split(/(\((?:Loi|Décret|Recommandation)[^)]*\))/g)
  return morceaux.map((m, i) =>
    /^\((Loi|Décret|Recommandation)/.test(m) ? (
      <span key={i} className="mx-0.5 whitespace-nowrap rounded bg-encre-50 px-1.5 py-0.5 text-xs font-medium text-encre-600">
        {m.slice(1, -1)}
      </span>
    ) : (
      <span key={i}>{m}</span>
    ),
  )
}

export default function PageQuestion() {
  const [messages, setMessages] = useState<Message[]>([])
  const [saisie, setSaisie] = useState('')
  const [attente, setAttente] = useState(false)
  const session = useRef(nouvelleSession())
  const bas = useRef<HTMLDivElement>(null)

  // Accolades obligatoires : les navigateurs récents font renvoyer une Promise à scrollIntoView,
  // et React prendrait cette valeur pour une fonction de nettoyage.
  useEffect(() => {
    const z = bas.current?.parentElement
    if (z) z.scrollTo({ top: z.scrollHeight, behavior: 'smooth' })
  }, [messages, attente])

  async function envoyer(q: string) {
    const question = q.trim()
    if (!question || attente) return
    setSaisie('')
    setMessages((m) => [...m, { role: 'moi', texte: question }])
    setAttente(true)
    try {
      const rep = await poserQuestion(question, session.current)
      setMessages((m) => [...m, { role: 'agent', texte: rep || 'Je n’ai pas trouvé de réponse dans les textes.' }])
    } catch {
      setMessages((m) => [...m, { role: 'agent', texte: 'Le service est momentanément indisponible. Réessayez dans un instant.', erreur: true }])
    } finally {
      setAttente(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <section className="flex h-[calc(100vh-170px)] min-h-[480px] flex-col rounded-2xl border border-encre-100 bg-white shadow-carte">
        <div className="border-b border-encre-100 px-5 py-4">
          <h1 className="font-serif text-2xl font-semibold">Poser une question</h1>
          <p className="text-sm text-encre-600/80">Réponses fondées uniquement sur la loi, les décrets et les recommandations de la CCA, avec leurs sources.</p>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="rounded-xl bg-encre-50 p-4 text-sm text-encre-600">
              Bonjour&nbsp;! Posez une question sur votre location : dépôt de garantie, préavis, charges, réparations, clauses de votre bail…
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'moi' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'agent' && (
                <span className="mr-2 mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-encre text-white">
                  <Scale size={14} />
                </span>
              )}
              <div
                className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'moi' ? 'rounded-br-md bg-encre text-white' : m.erreur ? 'bg-illegal-bg text-illegal' : 'rounded-bl-md bg-encre-50'
                }`}
              >
                {m.role === 'agent' ? avecSources(m.texte) : m.texte}
              </div>
            </div>
          ))}
          {attente && (
            <div className="flex items-center gap-2 text-sm text-encre-600/70">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-encre text-white"><Scale size={14} /></span>
              <span className="flex gap-1">
                {[0, 1, 2].map((k) => (
                  <span key={k} className="h-2 w-2 animate-bounce rounded-full bg-encre-200" style={{ animationDelay: `${k * 150}ms` }} />
                ))}
              </span>
              L’agent consulte les textes…
            </div>
          )}
          <div ref={bas} />
        </div>
        <form
          onSubmit={(e) => { e.preventDefault(); envoyer(saisie) }}
          className="flex gap-2 border-t border-encre-100 p-3"
        >
          <input
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="Écrivez votre question…"
            className="min-w-0 flex-1 rounded-xl border border-encre-100 px-4 py-2.5 text-sm outline-none focus:border-encre-600"
          />
          <button disabled={!saisie.trim() || attente} className="grid h-10 w-10 place-items-center rounded-xl bg-encre text-white disabled:opacity-40" aria-label="Envoyer">
            <Send size={16} />
          </button>
        </form>
      </section>

      <aside className="space-y-3">
        <p className="text-sm font-semibold">Exemples</p>
        {EXEMPLES.map((ex) => (
          <button key={ex} onClick={() => envoyer(ex)} className="block w-full rounded-xl border border-encre-100 bg-white p-3 text-left text-sm shadow-carte transition hover:border-encre-200 hover:bg-encre-50">
            {ex}
          </button>
        ))}
        <p className="pt-2 text-xs text-encre-600/70">Ces réponses ne sont pas un avis juridique. En cas de doute, contactez l’ADIL de votre département.</p>
      </aside>
    </div>
  )
}
