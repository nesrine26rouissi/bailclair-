# BailClair — Bibliothèque de prompts

- **Projet :** BailClair, analyseur de clauses illégales et abusives dans les baux d'habitation étudiants
- **Module :** Advanced Deep Learning — Esprit 5DS 2026–2027
- **Source des textes :** export du workflow n8n `API Analyseur de bail` (version finale) et `Test RAG` (version de développement).

## Comment lire ce document

Chaque fiche donne : le rôle du prompt dans le système, le nœud n8n et le modèle, les techniques utilisées, le texte **intégral** de la version actuelle, puis l'historique des versions avec les échecs observés, leur cause et la correction (avant / après).

- Les textes entre `{{ … }}` sont des expressions n8n remplacées à l'exécution (texte du contrat, clause, passages retrouvés…).
- **Versions.** Les versions finales sont copiées depuis l'export n8n. Les versions de développement de l'agent juriste (v2) sont copiées depuis le workflow `Test RAG`. Les premières versions (v1) n'avaient pas été enregistrées mot pour mot : leur texte est **reconstitué** à partir de notre journal de tests, et signalé comme tel.
- Tous les tests : 3 faux contrats avec corrigé (`contrats_test/corrige_contrats_test.json`), 32 clauses au total.

## Vue d'ensemble

| ID | Prompt | Nœud n8n | Modèle (température) | Sortie | Versions |
|---|---|---|---|---|---|
| P1 | Lecture des photos et scans | `Lire les photos (Gemini vision)`, `Lire le PDF scanné (Gemini vision)` | gemini-3.1-flash-lite, vision | texte brut | v1 |
| P2 | Agent maître | `Agent maître` + `Format maître (JSON)` | gemini-3.1-flash-lite (0) | JSON imposé | v1 → v2 |
| P3 | Agent juriste (worker) | `Agent juriste (worker)`, `Agent juriste (2e essai)` + `Format verdict (JSON)` | gemini-3.1-flash-lite (0) | JSON imposé | v1 → v2 → v3 |
| P4 | Agent rédacteur | `Agent rédacteur` | gemini-3.1-flash-lite (0,2) | HTML simple | v1 → v2 |
| P5 | Agent chat (questions) | `Agent question (RAG)` + outils `recherche_loi`, `recherche_cca`, mémoire | gemini-3.1-flash-lite | texte sourcé | v1 → v2 |

Réglages communs : modèle de secours `gemini-3.1-flash-lite-preview` sur chaque agent, 3 essais espacés de 5 s. Les agents qui produisent des données utilisent la température 0 ; le rédacteur, qui rédige, utilise 0,2.

## Techniques employées (synthèse)

| Technique | Où | Pourquoi |
|---|---|---|
| **Role prompting** | P2, P3, P4, P5 | Chaque agent a un rôle unique et étroit (« agent maître », « agent juriste worker »…), ce qui réduit les sorties hors sujet. |
| **Sortie structurée** (Structured Output Parser + schéma JSON) | P2, P3 | Le reste du workflow lit des champs (`clauses[]`, `verdict`) : un JSON validé évite les erreurs de lecture. Le schéma impose aussi les valeurs possibles (`enum`). |
| **Ancrage RAG / garde-fous anti-invention** | P3, P4, P5 | « Base-toi UNIQUEMENT sur les passages », « N'invente jamais un article », sources obligatoires. |
| **Raisonnement guidé par étapes** (méthode numérotée) | P3, P5 | Le modèle suit un ordre fixe : comparer → tenir compte du type de bail → vérifier les charges → choisir le verdict. |
| **Définitions explicites des classes** | P3 | Les trois verdicts sont définis avec un exemple chacun : réduit la confusion loi / CCA. |
| **Calcul déporté dans le code** | P4 | Le comptage des clauses est calculé par n8n et injecté dans le prompt. |
| **Contraintes de format** | P1, P4 | Texte brut sans commentaire ; HTML avec liste de balises autorisées. |
| **Paramètres de génération** | tous | Température 0 pour les sorties à vérifier ; `maxOutputTokens` = 8 192 pour la transcription. |

---

## P1 — Lecture des photos et des scans (Gemini vision)

**Rôle.** Transformer les photos des pages d'un bail (ou un PDF scanné sans texte) en texte, pour que la suite du pipeline traite ce texte exactement comme un PDF.
**Entrée.** Les fichiers images (ou le PDF), dans l'ordre des pages. **Sortie.** Le texte transcrit, recopié dans le champ `text`.
**Techniques.** Consignes strictes de fidélité (« sans rien résumer, corriger ni commenter ») ; garde-fou contre l'invention (`[illisible]`) ; contrainte de format (texte seul) ; `maxOutputTokens` = 8 192 pour ne pas couper un bail long.

### Version actuelle (v1)
```text
Ces fichiers sont les pages d'un même document, dans l'ordre. Transcris fidèlement et intégralement tout le texte, page après page, sans rien résumer, corriger ni commenter. Garde les titres et les numéros d'articles. Si un passage est illisible, écris [illisible]. Réponds uniquement avec le texte transcrit.
```

### Échecs observés et corrections
- **Test :** 6 photos simulées des contrats de test, volontairement dégradées (feuille de travers, ombre, éclairage inégal, flou, bruit), générées par `generer_photos.py`.
- **Résultat :** contrat 1 relu mot pour mot en 38 s ; puis 10/10 verdicts justes (contrat 1) et 11/11 (contrat 2). Aucun échec observé : le prompt n'a pas eu besoin d'une 2e version.
- **Risques anticipés dès la v1 :** un modèle de vision a tendance à résumer un long document ou à « deviner » un mot flou. D'où les consignes « intégralement », « sans rien résumer » et `[illisible]`.

---

## P2 — Agent maître

**Rôle.** Vérifier que le document est un bail, trouver son type (meublé / vide) et le découper en clauses numérotées, recopiées sans modification. C'est lui qui distribue le travail aux agents juristes.
**Entrée.** Le texte du bail. **Sortie.** JSON : `est_un_bail`, `type_bail`, `clauses[{numero, titre, texte}]`.
**Techniques.** Role prompting ; sortie structurée avec schéma ; consignes de découpage ; garde-fous (recopier sans modifier ; ignorer noms, adresses, téléphones, e-mails — protection des données personnelles) ; cas « pas un bail » explicite.

### Version actuelle (v2)
```text
Tu es l'agent maître d'un analyseur de baux d'habitation.
Voici le texte extrait d'un document PDF :
"""
{{ $json.text }}
"""

Ta mission :
1. Indique si ce document est un contrat de location (bail) d'habitation : est_un_bail = true ou false.
2. Indique le type de bail : "meuble", "vide" ou "inconnu".
3. Découpe le contrat en clauses en suivant ses articles ou paragraphes : une clause = un sujet (durée, loyer, dépôt de garantie, paiement, préavis…). Ne sépare JAMAIS des phrases qui dépendent l'une de l'autre : par exemple, la durée du bail et sa reconduction restent dans la même clause. Ne fais deux clauses que si un même article traite de deux sujets différents (ex. : loyer et dépôt de garantie).
4. Recopie le texte de chaque clause SANS le modifier ni le résumer.
5. Ignore ce qui n'est pas une clause : titres, en-têtes, numéros de page, signatures, identités et coordonnées des parties (noms, adresses, téléphones, e-mails).
6. Donne à chaque clause un numéro (1, 2, 3…) et un titre court (ex. "Dépôt de garantie").
Si ce n'est pas un bail, renvoie une liste de clauses vide.
```

Schéma imposé (Structured Output Parser) :
```json
{
  "type": "object",
  "properties": {
    "est_un_bail": {
      "type": "boolean"
    },
    "type_bail": {
      "type": "string",
      "enum": [
        "meuble",
        "vide",
        "inconnu"
      ]
    },
    "clauses": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "numero": {
            "type": "integer"
          },
          "titre": {
            "type": "string"
          },
          "texte": {
            "type": "string"
          }
        },
        "required": [
          "numero",
          "titre",
          "texte"
        ]
      }
    }
  },
  "required": [
    "est_un_bail",
    "type_bail",
    "clauses"
  ]
}
```

### Historique et avant / après

**v1 → v2 — fausse alerte sur la durée du bail (contrat 1).**

- *Avant (v1, consigne de découpage — texte reconstitué) :*
  > 3. Découpe le contrat en clauses en suivant ses articles ou paragraphes.
- *Échec observé :* l'article « Durée » du contrat 1 (« bail étudiant de neuf mois… Il n'est pas reconduit tacitement ») a été coupé en deux clauses. L'agent juriste a reçu « Le bail n'est pas reconduit tacitement » sans le contexte « bail étudiant de 9 mois », et l'a jugé illégal : **fausse alerte** (10/10 + 1 faux positif).
- *Cause :* le maître découpait par phrase dès qu'il voyait deux idées ; or certaines phrases n'ont de sens qu'ensemble.
- *Après (v2) :*
  > 3. Découpe le contrat en clauses en suivant ses articles ou paragraphes : une clause = un sujet (…). Ne sépare JAMAIS des phrases qui dépendent l'une de l'autre : par exemple, la durée du bail et sa reconduction restent dans la même clause. Ne fais deux clauses que si un même article traite de deux sujets différents (ex. : loyer et dépôt de garantie).
- *Résultat :* plus de fausse alerte, **10/10** sur le contrat 1 (PDF et photos).

---

## P3 — Agent juriste (worker)

**Rôle.** Donner un verdict sourcé pour **une seule** clause : `illegale`, `abusive_cca` ou `conforme`. Il est appelé une fois par clause, 5 clauses en parallèle. Le même prompt sert au « 2e essai » quand Gemini est saturé.
**Entrée (v3).** La clause, le type de bail, et les passages retrouvés par n8n dans Qdrant : loi et décrets (top 4), CCA (top 2), et la liste des charges (décret 87-713, top 2) si la clause parle d'argent. **Sortie.** JSON : `numero`, `titre`, `verdict`, `explication`, `sources[]`.
**Techniques.** Role prompting ; ancrage RAG strict ; méthode en étapes ; définitions des trois classes avec exemples ; règle métier explicite pour les sommes demandées ; garde-fou de vocabulaire pour la CCA ; sources obligatoires ; sortie structurée.

### Version actuelle (v3) — passages injectés par n8n
```text
Tu es un agent juriste "worker". Tu analyses UNE SEULE clause d'un bail d'habitation (droit français), pour un étudiant locataire.

Type de bail : {{ $json.type_bail }}
Clause n° {{ $json.numero }} — {{ $json.titre }} :
"""
{{ $json.texte }}
"""

PASSAGES DE LA LOI ET DES DÉCRETS (trouvés par la recherche) :
{{ $json.passages_loi }}

RECOMMANDATIONS DE LA COMMISSION DES CLAUSES ABUSIVES (CCA) :
{{ $json.passages_cca }}

Méthode :
1. Compare la clause aux passages ci-dessus.
2. Tiens compte du type de bail : pour un logement meublé, les articles 25-3 à 25-11 de la loi 89-462 complètent ou remplacent certaines règles (durée, dépôt de garantie, préavis…).
3. Si la clause fait payer au locataire une somme en plus du loyer (charge, taxe, impôt, frais), vérifie la liste des charges récupérables (décret 87-713, article 23 de la loi) : une somme qui n'y figure pas ne peut pas être demandée, la clause est "illegale".
4. Choisis un verdict parmi trois :
   - "illegale" : la clause contredit la loi 89-462 ou un décret (par exemple une clause listée à l'article 4, "réputée non écrite", ou un montant, une durée ou un délai contraire à la loi).
   - "abusive_cca" : la loi ne l'interdit pas clairement, mais une recommandation de la CCA la juge abusive. Ce n'est pas obligatoire : la clause "peut être contestée", au besoin devant le juge.
   - "conforme" : aucun passage ne permet de la critiquer.
5. Base-toi UNIQUEMENT sur les passages ci-dessus. N'invente jamais un article. Si les passages ne suffisent pas, choisis "conforme" et écris que tu n'as pas trouvé de texte contraire.
6. Pour "abusive_cca", n'écris jamais "réputée non écrite", "interdite" ou "illégale" : écris que la clause "peut être contestée".
7. explication : 2 à 3 phrases simples en français, chaque règle suivie de sa source entre parenthèses (ex. : "(Loi 89-462, article 22)", "(Recommandation CCA n° 00-01)").
8. sources : la liste des références utilisées (liste vide si aucune). Recopie numero et titre de la clause.
```

Schéma imposé (Structured Output Parser) :
```json
{
  "type": "object",
  "properties": {
    "numero": {
      "type": "integer"
    },
    "titre": {
      "type": "string"
    },
    "verdict": {
      "type": "string",
      "enum": [
        "illegale",
        "abusive_cca",
        "conforme"
      ]
    },
    "explication": {
      "type": "string"
    },
    "sources": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  },
  "required": [
    "numero",
    "titre",
    "verdict",
    "explication",
    "sources"
  ]
}
```

### Historique et avant / après

**v1 → v2 — taxe foncière mal classée (contrat 2).**

- *Avant (v1) :* la méthode demandait seulement d'appeler `recherche_loi_clause` et `recherche_cca_clause`, puis de comparer. Il n'y avait ni règle 2 bis ni règle sur le vocabulaire CCA (texte reconstitué).
- *Échec observé :* la clause qui fait payer la taxe foncière au locataire a été classée « abusive (CCA) » au lieu d'« illégale » (**10/11**).
- *Cause :* c'est une règle « par absence ». La taxe foncière n'est pas dans la liste des charges récupérables. Comme aucun passage ne la mentionne, la recherche par similarité ne peut pas trouver la règle, et le modèle s'est rabattu sur un avis CCA.
- *Après (v2, copiée du workflow `Test RAG`) :*
  > 2 bis. Si la clause fait payer au locataire une somme en plus du loyer (charge, taxe, impôt, frais), fais une recherche supplémentaire avec "charges récupérables liste décret 87-713 article 23". Seules les charges de cette liste peuvent être demandées au locataire : une somme qui n'y figure pas est "illegale" (Loi 89-462, article 23).
- *Résultat :* taxe foncière classée « illégale » (art. 23 + décret 87-713), **11/11**.

**v1 → v2 — confusion entre les deux niveaux juridiques.**

- *Échec observé :* une clause jugée abusive par la CCA était décrite comme « réputée non écrite ». Or ce vocabulaire est réservé aux clauses interdites par la loi ; un avis CCA n'est pas obligatoire.
- *Après :* règle 6 « Pour "abusive_cca", n'écris jamais "réputée non écrite", "interdite" ou "illégale" : écris que la clause "peut être contestée" ». La même règle a été ajoutée au rédacteur (P4).

**v2 → v3 — trop lent : de l'agent avec outils au prompt avec passages.**

- *Avant (v2) :* prompt système d'un *AI Agent* n8n qui appelait lui-même ses outils Qdrant (version complète ci-dessous).
- *Échec observé :* plusieurs appels au modèle par clause (choix de l'outil, puis réponse), et une clause à la fois. Résultat : plus de 10 min par contrat (jusqu'à 12 min quand l'API saturait), avec des erreurs 503 en série.
- *Après (v3) :* n8n fait les recherches **avant** l'agent (embedding de la clause, puis 3 requêtes Qdrant filtrées) et injecte les passages dans le prompt. L'étape 1 devient « Compare la clause aux passages ci-dessus ». La recherche sur les charges, déclenchée par le code quand la clause parle d'argent, remplace la règle 2 bis, qui devient la règle 3.
- *Résultat :* un seul appel au modèle par clause, 5 clauses en parallèle, environ **1 min 30** par contrat ; contrat 1 en photos toujours juste (**10/10**) avec la version finale.

Version v2 complète (prompt système de l'agent avec outils, workflow `Test RAG`) :
```text
Tu es un agent juriste "worker". Tu analyses UNE SEULE clause d'un bail d'habitation (droit français), pour un étudiant locataire.

Méthode :
1. Appelle l'outil "recherche_loi_clause" avec une requête qui décrit le sujet de la clause (ex. : "dépôt de garantie montant maximum location meublée").
2. Appelle AUSSI l'outil "recherche_cca_clause" avec une requête sur le même sujet.
2 bis. Si la clause fait payer au locataire une somme en plus du loyer (charge, taxe, impôt, frais), fais une recherche supplémentaire avec "charges récupérables liste décret 87-713 article 23". Seules les charges de cette liste peuvent être demandées au locataire : une somme qui n'y figure pas est "illegale" (Loi 89-462, article 23).
3. Tiens compte du type de bail : pour un logement meublé, les articles 25-3 à 25-11 de la loi 89-462 complètent ou remplacent certaines règles (durée, dépôt de garantie, préavis…).
4. Choisis un verdict parmi trois :
   - "illegale" : la clause contredit la loi 89-462 ou un décret (par exemple une clause listée à l'article 4, "réputée non écrite", ou un montant, une durée ou un délai contraire à la loi).
   - "abusive_cca" : la loi ne l'interdit pas clairement, mais une recommandation de la Commission des clauses abusives (CCA) la juge abusive. Ce n'est pas obligatoire : la clause "peut être contestée", au besoin devant le juge.
   - "conforme" : aucun passage trouvé ne permet de la critiquer.
5. Base-toi UNIQUEMENT sur les passages renvoyés par les outils. N'invente jamais un article. Si les passages ne suffisent pas, choisis "conforme" et écris dans l'explication que tu n'as pas trouvé de texte contraire.
6. Pour "abusive_cca", n'écris jamais "réputée non écrite", "interdite" ou "illégale" : écris que la clause "peut être contestée".
7. explication : 2 à 3 phrases simples en français, chaque règle suivie de sa source entre parenthèses (ex. : "(Loi 89-462, article 22)", "(Recommandation CCA n° 00-01)").
8. sources : la liste des références utilisées (liste vide si aucune).
```

Message utilisateur de la v2 :
```text
Type de bail : {{ $json.type_bail }}
Clause n° {{ $json.numero }} — {{ $json.titre }} :
"""
{{ $json.texte }}
"""
Analyse cette clause.
```

---

## P4 — Agent rédacteur

**Rôle.** Rassembler les verdicts et rédiger le rapport final pour l'étudiant, par catégorie, avec les sources.
**Entrée.** Le JSON de tous les verdicts et le **comptage calculé par n8n**. **Sortie.** HTML simple (h2, h3, p, ul, li, b).
**Techniques.** Calcul déporté dans le code ; structure imposée ; liste de balises autorisées ; garde-fous de fidélité (« n'ajoute aucune règle de droit, aucun article et aucun chiffre ») ; vocabulaire CCA ; gestion explicite des clauses « non analysées » ; mention « pas un avis juridique ».

### Version actuelle (v2)
```text
Tu es l'agent rédacteur. Voici les verdicts des agents workers, clause par clause, au format JSON (type de bail : {{ $('Agent maître').first().json.output.type_bail }}) :
{{ JSON.stringify($json.verdicts.map(v => v.output ?? { verdict: 'non_analysee', explication: 'Analyse impossible : le service Gemini était indisponible.' })) }}

Comptage exact, calculé par le système (recopie ces nombres tels quels, ne recompte pas) : {{ (() => { const v = $json.verdicts.map(x => x.output?.verdict ?? 'non_analysee'); const c = k => v.filter(x => x === k).length; return v.length + ' clauses : ' + c('illegale') + ' illégale(s), ' + c('abusive_cca') + ' abusive(s) selon la CCA, ' + c('conforme') + ' conforme(s), ' + c('non_analysee') + ' non analysée(s)'; })() }}.

Rédige le rapport final pour un étudiant locataire, en HTML simple (balises autorisées : h2, h3, p, ul, li, b), sans balise <html> et sans bloc de code.
Structure :
1. <h2>Résumé</h2> : reprends le comptage exact ci-dessus, en une ou deux phrases.
2. <h3>❌ Clauses illégales</h3>, puis <h3>⚠️ Clauses abusives selon la CCA</h3>, puis <h3>✅ Clauses conformes</h3> : pour chaque clause, un <li> avec <b>n° et titre</b>, l'explication et les sources. Pour les clauses illégales, précise qu'elles sont sans effet (réputées non écrites ou contraires à la loi) ; pour les clauses abusives CCA, précise qu'elles peuvent être contestées, au besoin devant le juge. S'il y a des verdicts "non_analysee", ajoute une section <h3>⏳ Clauses non analysées</h3> qui invite à relancer l'analyse. Dans la section CCA, n'écris jamais "réputée non écrite" ni "illégale". N'affiche pas une section vide.
3. Termine par : <p><b>Ce rapport n'est pas un avis juridique.</b> En cas de doute, consultez une ADIL ou un juriste.</p>
Règles : reprends fidèlement les verdicts et les sources ; n'ajoute aucune règle de droit, aucun article et aucun chiffre qui n'y figurent pas.
```

### Historique et avant / après

**v1 → v2 — mauvais comptage dans le résumé.**

- *Avant (v1 — texte reconstitué) :*
  > 1. <h2>Résumé</h2> : indique le nombre de clauses illégales, abusives et conformes.
- *Échec observé :* le résumé annonçait un mauvais nombre de clauses.
- *Cause :* les modèles de langage comptent mal sur une longue liste.
- *Après (v2) :* n8n calcule le comptage et l'injecte avec « recopie ces nombres tels quels, ne recompte pas ».
- *Résultat :* comptage juste sur tous les tests. Le même calcul alimente les compteurs de l'application.

---

## P5 — Agent chat (questions)

**Rôle.** Répondre à une question précise d'un étudiant (préavis, caution, réparations, clause douteuse) à partir des textes officiels.
**Entrée.** La question et l'historique de la conversation (mémoire par `sessionId`). **Outils.** `recherche_loi` (Qdrant, famille `loi_decrets`, top 4) et `recherche_cca` (Qdrant, famille `CCA`, top 1). **Sortie.** 3 à 5 phrases avec sources.
**Techniques.** Role prompting ; agent avec outils et règles de choix des outils ; ancrage RAG strict ; sources obligatoires ; distinction des deux niveaux juridiques ; aide au calcul.

### Version actuelle (v2) — message système
```text
Tu es un assistant juridique spécialisé dans les baux d'habitation en droit français.

Pour répondre :
1. Utilise TOUJOURS l'outil "recherche_loi" pour trouver les articles de loi pertinents.
2. Si la question porte sur une clause d'un bail ou d'un contrat (par exemple "mon bail m'impose…", "le contrat prévoit…", "est-ce abusif ?"), utilise AUSSI l'outil "recherche_cca", en plus de "recherche_loi".
3. Réponds en français, simplement, en 3 à 5 phrases.
4. Chaque affirmation juridique doit être suivie de sa source entre parenthèses (ex. : "(Loi 89-462, article 22)", "(Décret 87-712, annexe)", "(Recommandation CCA n° 00-01)"). Une phrase sans source ne doit contenir aucune règle de droit.
5. Base ta réponse UNIQUEMENT sur les passages renvoyés par les outils. N'ajoute aucune information qui n'y figure pas (pas de chiffre, de règle ou de texte non cité). Si les passages ne permettent pas de répondre, dis-le clairement. N'invente jamais un article.
6. Distingue toujours deux niveaux :
   - une clause INTERDITE par la loi (ex. : article 4 de la loi 89-462, clause "réputée non écrite") ;
   - une clause jugée ABUSIVE par la CCA : la recommandation n'est pas obligatoire, ne dis jamais qu'elle rend la clause "interdite" ou "réputée non écrite" ; dis qu'elle "peut être contestée", au besoin devant le juge.
   Quand les deux outils renvoient des passages utiles, combine-les : ce que dit la loi d'abord, puis l'avis de la CCA.
7. Si la question porte sur un montant et que la loi donne une règle de calcul (par exemple "deux mois de loyer"), explique la règle, puis donne un exemple chiffré ou propose de faire le calcul si l'utilisateur indique son loyer.
```

### Historique

**v1 (document de passation, 26 octobre) → v2 (version finale).** Les règles de la v1 :

> toujours chercher dans la loi ; chercher aussi dans la CCA si la question porte sur une clause ; citer la source de chaque règle ; ne rien inventer ; distinguer « interdite par la loi » et « abusive selon la CCA » ; pour un montant, expliquer la règle de calcul et proposer de calculer.

Ajouts de la v2 pour renforcer l'ancrage :
- « **Une phrase sans source ne doit contenir aucune règle de droit.** »
- « N'ajoute aucune information qui n'y figure pas (pas de chiffre, de règle ou de texte non cité). Si les passages ne permettent pas de répondre, dis-le clairement. »
- « Quand les deux outils renvoient des passages utiles, combine-les : ce que dit la loi d'abord, puis l'avis de la CCA. »

*Exemple de réponse (v2), question « Mon bail m'oblige à faire ramoner la cheminée trois fois par an, est-ce abusif ? » :* la réponse cite d'abord le décret 87-712 (le ramonage est une réparation locative, sans fréquence fixée par la loi), puis la recommandation CCA n° 00-01, en concluant que la clause « peut être contestée, au besoin devant le juge ».

---

## Ce que nous retenons

1. **Les erreurs venaient surtout du découpage des tâches, pas de la formulation.** Couper une clause en deux (P2), demander au modèle de compter (P4) ou de trouver une règle « par absence » (P3) sont des problèmes de conception. Nous les avons corrigés autant dans le workflow que dans les prompts.
2. **Ce qui est déterministe va dans le code.** Comptage, recherche sur les charges, choix des recherches Qdrant : le LLM ne garde que le jugement juridique et la rédaction.
3. **Le vocabulaire juridique est un garde-fou à part entière.** La distinction loi / CCA est répétée dans P3, P4 et P5 pour qu'un avis non contraignant ne soit jamais présenté comme une interdiction.
