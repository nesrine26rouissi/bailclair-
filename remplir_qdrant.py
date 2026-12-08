"""
remplir_qdrant.py — Remplit le Qdrant de votre PC avec les chunks déjà calculés dans Colab.

- Utilise les vecteurs déjà enregistrés : AUCUN appel à l'API Gemini, aucun quota consommé.
- Stratégie A+ -> collection "corpus_a_plus" (si chunks_Aplus_avec_vecteurs.json est présent)
- Stratégie A  -> collection "corpus_par_article"
- Stratégie B  -> collection "corpus_taille_fixe"
- Chaque point reçoit le format attendu par le nœud "Qdrant Vector Store" de n8n :
    content  : le texte du chunk
    metadata : source, article(s), url, famille ("loi_decrets" ou "CCA")
  Le champ "famille" sert au filtre par source (loi et décrets d'abord, CCA en complément).

Lancement (PowerShell, depuis le dossier Projet Deep, Qdrant doit tourner) :
  docker run --rm -v "${PWD}:/data" -w /data python:3.12-slim bash -c "pip install -q qdrant-client && python remplir_qdrant.py"
"""
import json
import os

from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PayloadSchemaType, PointStruct, VectorParams

# Depuis un conteneur Docker, le Qdrant du PC s'atteint par host.docker.internal
QDRANT_URL = os.environ.get("QDRANT_URL", "http://host.docker.internal:6333")

A_REMPLIR = [
    ("chunks_Aplus_avec_vecteurs.json", "corpus_a_plus"),     # stratégie A+ (structure + contexte)
    ("chunks_A_avec_vecteurs.json", "corpus_par_article"),   # stratégie A
    ("chunks_B_avec_vecteurs.json", "corpus_taille_fixe"),   # stratégie B (comparaison)
]
A_REMPLIR = [(f, c) for f, c in A_REMPLIR if os.path.exists(f)]   # ignore les fichiers absents

client = QdrantClient(location=":memory:") if QDRANT_URL == ":memory:" else QdrantClient(url=QDRANT_URL)
print("Connexion à Qdrant :", QDRANT_URL)

for fichier, collection in A_REMPLIR:
    with open(fichier, encoding="utf-8") as f:
        donnees = json.load(f)
    chunks, dimension = donnees["chunks"], donnees["dimension"]

    # Crée la collection si elle n'existe pas. Si elle existe avec une autre taille de
    # vecteurs (ex. 768 au lieu de 3072), elle est recréée : elle ne contient que nos chunks.
    if client.collection_exists(collection):
        taille = client.get_collection(collection).config.params.vectors.size
        if taille != dimension:
            print(f"   {collection} était en {taille} dimensions : recréation en {dimension} dimensions")
            client.delete_collection(collection)
    if not client.collection_exists(collection):
        client.create_collection(collection, vectors_config=VectorParams(size=dimension, distance=Distance.COSINE))

    points = []
    for i, c in enumerate(chunks):
        source = c["articles"][0]["source"]
        metadata = {
            "source": source,
            "articles": ", ".join(a["article"] for a in c["articles"]),
            "url": c["url"],
            "famille": "CCA" if source == "CCA" else "loi_decrets",
        }
        points.append(PointStruct(
            id=i,
            vector=c["vecteur"],
            payload={"content": c["texte"], "metadata": metadata},
        ))

    for debut in range(0, len(points), 64):
        client.upsert(collection, points=points[debut:debut + 64])

    # Index sur le champ utilisé par le filtre (accélère les recherches filtrées)
    client.create_payload_index(collection, field_name="metadata.famille", field_schema=PayloadSchemaType.KEYWORD)

    total = client.count(collection).count
    cca = sum(p.payload["metadata"]["famille"] == "CCA" for p in points)
    print(f"✅ {collection} : {total} points ({len(points) - cca} loi/décrets, {cca} CCA)")

    # Vérification : un chunk doit se retrouver lui-même en 1re position
    test = client.query_points(collection, query=chunks[0]["vecteur"], limit=1).points[0]
    print(f"   test de recherche : {'OK' if test.id == 0 else 'ÉCHEC'} (score {test.score:.3f})")

print("\nTerminé. Vérifiez dans http://localhost:6333/dashboard → Collections.")
