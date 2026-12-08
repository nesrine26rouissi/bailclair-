# BailClair — Analyseur de clauses illégales et abusives dans les baux étudiants

Un système d'automatisation IA construit avec **n8n**.

L'étudiant dépose son bail (PDF ou photos des pages) dans une application web. Des agents IA vérifient chaque clause dans la loi et rendent un rapport : clause **illégale**, **abusive** (Commission des clauses abusives) ou **conforme**, toujours avec la source.

## Ce que le projet couvre

| Exigence | Dans BailClair |
|---|---|
| Plateforme d'automatisation | Workflow n8n déclenché par 3 webhooks |
| Prompt engineering | 5 prompts versionnés (rôle, sortie JSON, garde-fous, raisonnement guidé) |
| RAG | Loi 89-462, 3 décrets et recommandations CCA dans Qdrant (331 passages, embeddings Gemini 3 072 dimensions) |
| Multi-agent | Agent maître → agents juristes (5 en parallèle) → agent rédacteur, plus un agent chat avec outils |
| Multimodalité | Lecture des photos et scans avec Gemini vision |

## Résultats

- **32 verdicts justes sur 32** sur 3 contrats de test fictifs
- **~1 min 30** par analyse (première version : plus de 10 min)
- Recherche : le bon article est dans les 3 premiers résultats pour **29 questions sur 30** (Hit@3 = 0,97, MRR = 0,84 avec le découpage A+)

## Organisation du dépôt

| Dossier / fichier | Contenu |
|---|---|
| `livrables/1_workflow_n8n/` | Le workflow n8n exporté (`API_Analyseur_de_bail.json`) et les instructions pour le lancer |
| `livrables/3_bibliotheque_prompts/` | Les 5 prompts, leurs versions, les erreurs observées et les corrections |
| `livrables/4_evaluation_retrieval/` | Les 30 questions de test et les résultats question par question |
| `front/` | Application web (React + Vite + Tailwind) |
| `contrats_test/` | 3 faux contrats, leurs photos simulées et le corrigé |
| `*.json` (loi, décrets, CCA) | Corpus juridique extrait de Légifrance et du site de la CCA |
| `chunks_Aplus_avec_vecteurs.json` | Passages découpés (méthode A+) avec leurs vecteurs, pour remplir Qdrant |
| `remplir_qdrant.py` | Remplit Qdrant sans consommer de quota Gemini |
| `etape5_chunking_evaluation.ipynb`, `questions_test.json`, `resultats_*.csv` | Évaluation des stratégies de découpage |

## Lancer le projet

Suivre `livrables/1_workflow_n8n/README.md` : Docker (Qdrant, n8n, nginx), import du workflow `API_Analyseur_de_bail.json`, credentials Gemini et Qdrant, table de suivi `analyses`. La clé API Gemini reste uniquement dans n8n, jamais dans le code.
