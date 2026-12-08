import { useCallback, useEffect, useRef, useState } from 'react'
import { UploadCloud, FileText, Image as ImageIcon, X, ArrowUp, ArrowDown, ShieldCheck, Loader2, AlertCircle } from 'lucide-react'
import PanneauAgents from '../components/PanneauAgents'
import Rapport from '../components/Rapport'
import { lancerAnalyse, lireEtat, type Etat, type Resultat } from '../api'
import { sauver, type AnalyseSauvee } from '../historique'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const DELAI_MAX = 25 * 60 // secondes
const EN_COURS = 'bailclair.enCours'

type Phase = 'choix' | 'analyse' | 'rapport' | 'erreur' | 'pas_un_bail'

export default function PageAnalyser({ aRouvrir }: { aRouvrir: AnalyseSauvee | null }) {
  const [fichiers, setFichiers] = useState<File[]>([])
  const [phase, setPhase] = useState<Phase>('choix')
  const [etat, setEtat] = useState<Etat | null>(null)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [erreur, setErreur] = useState('')
  const [secondes, setSecondes] = useState(0)
  const [survol, setSurvol] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const arret = useRef(false)

  useEffect(() => {
    if (aRouvrir?.resultat) {
      setResultat(aRouvrir.resultat)
      setPhase('rapport')
    }
  }, [aRouvrir])

  useEffect(() => () => { arret.current = true }, [])

  const ajouter = useCallback((liste: FileList | null) => {
    if (!liste) return
    const ok = Array.from(liste).filter((f) => TYPES.includes(f.type))
    if (ok.length < liste.length) setErreur('Formats acceptés : PDF, JPG, PNG.')
    else setErreur('')
    setFichiers((prev) => {
      const tout = [...prev, ...ok]
      // un seul PDF, ou des images (pas de mélange)
      const pdf = tout.filter((f) => f.type === 'application/pdf')
      if (pdf.length) return [pdf[pdf.length - 1]]
      return tout.slice(0, 10)
    })
  }, [])

  const deplacer = (i: number, d: number) =>
    setFichiers((p) => {
      const n = [...p]
      const j = i + d
      if (j < 0 || j >= n.length) return p
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  // Reprend une analyse en cours si la page a été rechargée.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(EN_COURS) || 'null')
      if (s?.id && Date.now() - s.debut < DELAI_MAX * 1000) suivre(s.id, s.debut, s.fichiers)
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function analyser() {
    setErreur('')
    setPhase('analyse')
    setEtat(null)
    setSecondes(0)
    try {
      const id = await lancerAnalyse(fichiers)
      const debut = Date.now()
      try { localStorage.setItem(EN_COURS, JSON.stringify({ id, debut, fichiers: fichiers.map((f) => f.name) })) } catch { /* ignore */ }
      await suivre(id, debut, fichiers.map((f) => f.name))
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Erreur inconnue.')
      setPhase('erreur')
    }
  }

  async function suivre(id: string, debut: number, noms: string[]) {
    setPhase('analyse')
    arret.current = false
    setSecondes(Math.round((Date.now() - debut) / 1000))
    const chrono = setInterval(() => setSecondes(Math.round((Date.now() - debut) / 1000)), 1000)
    try {
      let echecs = 0
      while (!arret.current) {
        await new Promise((r) => setTimeout(r, 4000))
        if ((Date.now() - debut) / 1000 > DELAI_MAX) throw new Error('L’analyse prend trop de temps. Le service est peut-être saturé : réessayez plus tard.')
        let e: Etat
        try {
          e = await lireEtat(id)
          echecs = 0
        } catch {
          if (++echecs > 5) throw new Error('Connexion perdue avec le service d’analyse.')
          continue
        }
        if (e.statut === 'inconnu') continue
        setEtat(e)
        const base = { id, date: new Date().toISOString(), fichiers: noms }
        if (e.statut === 'erreur') {
          throw new Error(e.resultat?.message || 'Le service d’analyse a rencontré une erreur. Réessayez dans quelques minutes.')
        }
        if (e.statut === 'pas_un_bail') {
          sauver({ ...base, statut: 'pas_un_bail' })
          setPhase('pas_un_bail')
          break
        }
        if (e.statut === 'termine' && e.resultat) {
          sauver({ ...base, statut: 'termine', resultat: e.resultat })
          await new Promise((r) => setTimeout(r, 900))
          setResultat(e.resultat)
          setPhase('rapport')
          break
        }
      }
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Erreur inconnue.')
      setPhase('erreur')
    } finally {
      clearInterval(chrono)
      if (!arret.current) try { localStorage.removeItem(EN_COURS) } catch { /* ignore */ }
    }
  }

  function recommencer() {
    arret.current = true
    try { localStorage.removeItem(EN_COURS) } catch { /* ignore */ }
    setFichiers([])
    setEtat(null)
    setResultat(null)
    setErreur('')
    setPhase('choix')
  }

  if (phase === 'rapport' && resultat) return <Rapport resultat={resultat} nouvelle={recommencer} />

  const enCours = phase === 'analyse'
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section>
        <h1 className="font-serif text-3xl font-semibold leading-tight sm:text-4xl">Votre bail contient-il des clauses illégales&nbsp;?</h1>
        <p className="mt-3 max-w-2xl text-encre-600">
          Déposez votre contrat de location. Nos agents le lisent, vérifient chaque clause dans la loi du 6 juillet 1989 et les
          recommandations de la Commission des clauses abusives, puis vous expliquent ce qui pose problème — avec les sources.
        </p>

        {phase === 'pas_un_bail' ? (
          <Message
            icone={<AlertCircle className="text-abusif" />}
            titre="Ce document ne semble pas être un bail d’habitation"
            texte="Vérifiez que vous avez envoyé le bon fichier, ou des photos nettes de chaque page, dans l’ordre."
            action={recommencer}
          />
        ) : phase === 'erreur' ? (
          <Message icone={<AlertCircle className="text-illegal" />} titre="L’analyse n’a pas pu aboutir" texte={erreur} action={recommencer} />
        ) : (
          <div className="mt-6 rounded-2xl border border-encre-100 bg-white p-5 shadow-carte">
            <div
              onDragOver={(e) => { e.preventDefault(); setSurvol(true) }}
              onDragLeave={() => setSurvol(false)}
              onDrop={(e) => { e.preventDefault(); setSurvol(false); if (!enCours) ajouter(e.dataTransfer.files) }}
              onClick={() => !enCours && input.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
                survol ? 'border-encre bg-encre-50' : 'border-encre-200 hover:border-encre-600 hover:bg-encre-50/50'
              } ${enCours ? 'pointer-events-none opacity-50' : ''}`}
            >
              <UploadCloud className="mb-3 text-encre-600" size={34} />
              <p className="font-medium">Glissez votre bail ici, ou cliquez pour choisir</p>
              <p className="mt-1 text-sm text-encre-600/70">Un PDF, ou les photos de chaque page (JPG, PNG)</p>
              <input ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => { ajouter(e.target.files); e.target.value = '' }} />
            </div>

            {fichiers.length > 0 && (
              <ul className="mt-4 space-y-2">
                {fichiers.map((f, i) => (
                  <li key={f.name + i} className="flex items-center gap-3 rounded-lg border border-encre-100 px-3 py-2 text-sm">
                    {f.type === 'application/pdf' ? <FileText size={18} className="text-illegal" /> : <ImageIcon size={18} className="text-encre-600" />}
                    <span className="min-w-0 flex-1 truncate">
                      {fichiers.length > 1 && <b className="mr-1">Page {i + 1} ·</b>}
                      {f.name}
                    </span>
                    <span className="text-xs text-encre-600/60">{(f.size / 1024).toFixed(0)} Ko</span>
                    {!enCours && (
                      <span className="flex gap-1">
                        {fichiers.length > 1 && (
                          <>
                            <IconeBouton titre="Monter" onClick={() => deplacer(i, -1)}><ArrowUp size={14} /></IconeBouton>
                            <IconeBouton titre="Descendre" onClick={() => deplacer(i, 1)}><ArrowDown size={14} /></IconeBouton>
                          </>
                        )}
                        <IconeBouton titre="Retirer" onClick={() => setFichiers((p) => p.filter((_, k) => k !== i))}><X size={14} /></IconeBouton>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {erreur && <p className="mt-3 text-sm text-illegal">{erreur}</p>}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs text-encre-600/70">
                <ShieldCheck size={14} /> Masquez si possible vos nom et adresse avant l’envoi.
              </p>
              <button
                disabled={!fichiers.length || enCours}
                onClick={analyser}
                className="flex items-center gap-2 rounded-xl bg-encre px-5 py-2.5 text-sm font-medium text-white transition hover:bg-encre-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {enCours && <Loader2 size={16} className="animate-spin" />}
                {enCours ? 'Analyse en cours…' : 'Analyser mon bail'}
              </button>
            </div>
          </div>
        )}

        {phase === 'choix' && (
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              ['Illégale', 'Contraire à la loi : sans effet, même si vous l’avez signée.', 'text-illegal bg-illegal-bg border-illegal-bord'],
              ['Abusive (CCA)', 'Jugée déséquilibrée par la Commission des clauses abusives : contestable.', 'text-abusif bg-abusif-bg border-abusif-bord'],
              ['Conforme', 'Aucun texte contraire trouvé.', 'text-conforme bg-conforme-bg border-conforme-bord'],
            ].map(([t, d, c]) => (
              <div key={t} className={`rounded-xl border p-3 ${c.split(' ').slice(1).join(' ')}`}>
                <p className={`text-sm font-semibold ${c.split(' ')[0]}`}>{t}</p>
                <p className="mt-1 text-xs text-encre-600">{d}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <PanneauAgents etat={etat} secondes={secondes} actif={enCours} />
    </div>
  )
}

function IconeBouton({ titre, onClick, children }: { titre: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={titre} aria-label={titre} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-md text-encre-600 hover:bg-encre-50">
      {children}
    </button>
  )
}

function Message({ icone, titre, texte, action }: { icone: React.ReactNode; titre: string; texte: string; action: () => void }) {
  return (
    <div className="mt-6 rounded-2xl border border-encre-100 bg-white p-6 shadow-carte">
      <div className="flex gap-3">
        {icone}
        <div>
          <p className="font-semibold">{titre}</p>
          <p className="mt-1 text-sm text-encre-600">{texte}</p>
          <button onClick={action} className="mt-4 rounded-lg bg-encre px-4 py-2 text-sm text-white hover:bg-encre-700">
            Recommencer
          </button>
        </div>
      </div>
    </div>
  )
}
