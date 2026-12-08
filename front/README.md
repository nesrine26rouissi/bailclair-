# BailClair — interface de l'analyseur de bail

Site web (React + Vite + Tailwind) branché sur le workflow n8n **« API Analyseur de bail »**.

## Pages
- **Analyser mon bail** : dépôt d'un PDF ou des photos des pages, panneau « Les agents au travail » mis à jour en direct, rapport (illégales / abusives CCA / conformes, sources, texte de la clause).
- **Poser une question** : chat RAG (loi + CCA) avec mémoire de la conversation.
- **Mes analyses** : historique gardé dans le navigateur.

## Liaison avec n8n (workflow « API Analyseur de bail », doit être publié)
| Appel | Rôle |
|---|---|
| `POST /webhook/analyser-bail` (multipart, champ `Contrat`, 1 PDF ou plusieurs photos dans l'ordre) | lance l'analyse, répond tout de suite `{ statut: "en_cours", analyse_id }` |
| `GET /webhook/etat-analyse?id=...` | `{ statut, etape, clause_courante, total_clauses, resultat }` — le front l'appelle toutes les 4 s |
| `POST /webhook/question` (formulaire : `question`, `sessionId`) | `{ reponse }` |

L'état de chaque analyse est stocké dans la Data table n8n **analyses**.
Le code de liaison est dans `src/api.ts`.

## Lancer le site

### Option 1 — avec Node.js (pour développer)
```
npm install
npm run dev
```
Ouvrir http://localhost:5173 (Vite redirige `/webhook` vers n8n : pas de problème de CORS).

### Option 2 — sans Node.js, avec Docker (version déjà construite dans `dist/`)
PowerShell, dans ce dossier :
```
docker run -d -p 8080:80 -v "${PWD}\dist:/usr/share/nginx/html:ro" --name bailclair nginx
```
Ouvrir http://localhost:8080 (n8n attendu sur http://localhost:5678 ; pour une autre adresse, construire avec `VITE_N8N_URL=... npm run build`).
Après une modification du code : `npm run build`, puis `docker restart bailclair`.

## Prérequis
- n8n (port 5678) et Qdrant (port 6333) lancés, collection `corpus_a_plus` remplie.
- Workflow « API Analyseur de bail » **publié** (bouton Publish).
- Aucune clé API dans ce code : c'est n8n qui appelle Gemini.
