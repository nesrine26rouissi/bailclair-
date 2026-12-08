# BailClair — workflow n8n et instructions d'exécution

Analyseur de clauses illégales et abusives dans les baux d'habitation étudiants.

## Contenu de ce dossier

**Le livrable, c'est le workflow principal + ces instructions :**

| Fichier | Rôle |
|---|---|
| `API_Analyseur_de_bail.json` | **Le workflow n8n du projet** (61 nœuds) : réception du bail (PDF ou photos), agent maître, agents juristes + RAG Qdrant, agent rédacteur, API de suivi, chat RAG. C'est le seul fichier nécessaire pour faire tourner BailClair. |
| `README.md` | Ce fichier : les instructions pour le lancer. |

Les exports ne contiennent **aucune clé API ni donnée personnelle** : les identifiants des credentials ont été remplacés par `A_RECONFIGURER`.

Autres fichiers nécessaires, à la racine du dossier `Projet Deep` :
`remplir_qdrant.py`, `chunks_Aplus_avec_vecteurs.json` (vecteurs déjà calculés) et le dossier `front/` (application web).

## Prérequis

- Docker Desktop.
- Une clé API Google AI Studio (Gemini). Elle est stockée **uniquement** dans les credentials n8n, jamais dans le code ni dans le front.

## Lancement, étape par étape

### 1. Qdrant (base vectorielle)

```powershell
docker run -d -p 6333:6333 -v qdrant_data:/qdrant/storage --name qdrant qdrant/qdrant
```

### 2. Remplir Qdrant avec le corpus (sans consommer de quota Gemini)

Depuis le dossier `Projet Deep` (PowerShell) :

```powershell
docker run --rm -v "${PWD}:/data" -w /data python:3.12-slim bash -c "pip install -q qdrant-client && python remplir_qdrant.py"
```

Cela crée la collection `corpus_a_plus` (331 passages, 3 072 dimensions, cosinus) ainsi que les collections de comparaison `corpus_par_article` et `corpus_taille_fixe`.
Vérification : http://localhost:6333/dashboard

### 3. n8n

```powershell
docker run -d -p 5678:5678 -v n8n_data:/home/node/.n8n --name n8n n8nio/n8n
```

Ouvrir http://localhost:5678 et créer le compte propriétaire.

### 4. Credentials n8n

Dans *Credentials → Add credential* :
- **Google Gemini(PaLM) Api** : la clé Gemini (host par défaut).
- **Qdrant API** : URL `http://host.docker.internal:6333` (pas de clé en local).

### 5. Table de suivi

Dans n8n, créer une **Data table** nommée `analyses` avec les colonnes :
`analyse_id`, `statut`, `etape`, `clause_courante`, `total_clauses`, `resultat`.

### 6. Importer le workflow

1. *Create workflow → … → Import from file* : `API_Analyseur_de_bail.json`.
2. Sur chaque nœud qui affiche une alerte de credential (modèles Gemini, embedding, vision, Qdrant), choisir le credential créé à l'étape 4.
3. Sur les nœuds « Suivi : … » et « Lire l'état », choisir la table `analyses`.
4. Cliquer **Publish** (activation).

*Optionnel :* importer aussi `optionnel/Erreurs_analyse_de_bail.json`, l'enregistrer, puis dans le workflow principal *Settings → Error workflow* → « Erreurs analyse de bail ».

Les trois webhooks sont alors disponibles :

| Méthode | URL | Rôle |
|---|---|---|
| POST | `http://localhost:5678/webhook/analyser-bail` | Envoi du bail (champ `Contrat`, 1 PDF ou les photos des pages dans l'ordre). Réponse immédiate `202` avec `analyse_id`. |
| GET | `http://localhost:5678/webhook/etat-analyse?id=<analyse_id>` | État de l'analyse (étape, clause en cours), puis le résultat final. |
| POST | `http://localhost:5678/webhook/question` | Chat : `question` et `sessionId` (formulaire). |

### 7. Application web (BailClair)

Version déjà compilée, servie par nginx (remplacer le chemin par celui de votre dossier) :

```powershell
docker run -d -p 8080:80 -v "C:\Users\<vous>\Desktop\Projet Deep\front\dist:/usr/share/nginx/html:ro" --name bailclair nginx
```

Ouvrir http://localhost:8080.

Pour développer : dans `front/`, `npm install` puis `npm run dev` (Vite redirige `/webhook` vers n8n sur le port 5678).

## Test rapide

Avec l'application : déposer `contrats_test/contrat_test_1_meuble_etudiant.pdf` (ou les 2 photos de `contrats_test/photos/`).
Résultat attendu (corrigé : `contrats_test/corrige_contrats_test.json`) : **5 illégales, 1 abusive (CCA), 4 conformes**, en 1 min 30 environ.

En ligne de commande :

```bash
curl -X POST http://localhost:5678/webhook/analyser-bail -F "Contrat=@contrats_test/contrat_test_1_meuble_etudiant.pdf"
# → {"statut": "en_cours", "analyse_id": "..."}
curl "http://localhost:5678/webhook/etat-analyse?id=<analyse_id>"
```

## Modèles utilisés

| Rôle | Modèle | Secours |
|---|---|---|
| Agents (maître, juristes, rédacteur, chat) | `gemini-3.1-flash-lite` | `gemini-3.1-flash-lite-preview` |
| Lecture des photos et scans | `gemini-3.1-flash-lite` (vision) | — (3 essais) |
| Embeddings | `gemini-embedding-001` (3 072 dimensions) | — |

## Dépannage

- **Erreur 503 / « model overloaded »** : Gemini est saturé (offre gratuite). Le workflow réessaie 3 fois, bascule sur le modèle de secours, puis relance la clause une 2e fois après 4 s. Si une clause échoue encore, elle apparaît comme « non analysée ».
- **Le site ne répond pas** : vérifier que les 3 conteneurs tournent (`docker ps`) et que le workflow est publié.
- **Conflit de nom au redémarrage** : utiliser `docker start n8n qdrant bailclair` plutôt que `docker run`.
- **Mot de passe n8n perdu** : `docker exec -it n8n n8n user-management:reset` puis `docker restart n8n`.

## Avertissement

BailClair aide à repérer des clauses à vérifier ; ce n'est pas un avis juridique. En cas de doute, contacter l'ADIL de son département.
