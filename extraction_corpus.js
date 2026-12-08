/*
 * extraction_corpus.js
 * Scripts utilisés pour transformer les pages web officielles en fichiers JSON
 * pour le corpus RAG (projet "Analyseur de contrats de bail").
 *
 * UTILISATION
 * 1. Ouvrir la page du texte dans un navigateur, par exemple :
 *    - Loi 89-462        : https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000509310
 *    - Décret 87-713     : https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000333863
 *    - Décret 87-712     : https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000522461
 *    - Décret 2015-587   : https://www.legifrance.gouv.fr/loda/id/JORFTEXT000030649868
 *    - Recommandations CCA : pages "recommandation" de www.clauses-abusives.fr
 * 2. Ouvrir la console du navigateur (F12 > onglet "Console").
 * 3. Coller ce fichier, puis appeler la fonction voulue (exemples en bas du fichier).
 * 4. Le fichier JSON est téléchargé dans le dossier Téléchargements.
 */


/* ------------------------------------------------------------------ */
/* 1. Textes de loi et décrets (Légifrance, version consolidée "LODA") */
/* ------------------------------------------------------------------ */

function extraireLegifrance(meta) {
  // On parcourt, dans l'ordre de la page, les titres de sections
  // (<span id="LEGISCTA...">) et les blocs d'articles (<article>).
  const noeuds = [...document.querySelectorAll('span[id^="LEGISCTA"], article')];

  let titre = null, chapitre = null, section = null;
  const articles = [];

  for (const n of noeuds) {
    // --- Titre de section : on met à jour le contexte (Titre / Chapitre / Section)
    if (n.tagName === 'SPAN') {
      const t = n.innerText.replace(/\s*\(Articles?[^)]*\)\s*$/, '').trim(); // retire "(Articles 1 à 9-2)"
      if (/^Titre/i.test(t))         { titre = t; chapitre = null; section = null; }
      else if (/^Chapitre/i.test(t)) { chapitre = t; section = null; }
      else                           { section = t; }
      continue;
    }

    // --- Bloc d'article
    const h = n.querySelector('.name-article');          // ex. "Article 4"
    if (!h) continue;

    const badge  = n.querySelector('.lgf-dsfr-badge');   // ex. "EN VIGUEUR DEPUIS LE 21 NOV. 2024"
    const statut = badge ? badge.innerText.split('\n')[0].trim() : '';

    const contenu = n.querySelector('.content');
    const texte = contenu
      ? contenu.innerText
          .replace(/\u00a0/g, ' ')      // espaces insécables -> espaces normaux
          .replace(/\n{3,}/g, '\n\n')   // supprime les lignes vides en trop
          .trim()
      : '';

    const id = h.getAttribute('data-anchor');            // identifiant LEGIARTI...

    // Champ dérivé (règle simple, ajoutée par nous) :
    //  - "EN VIGUEUR DU ... AU ..."            -> abroge
    //  - pas de badge + texte "A modifié ..."  -> article_modificatif (modifie une autre loi)
    //  - sinon                                 -> en_vigueur
    let etat = 'en_vigueur';
    if (/\bAU\b/.test(statut)) etat = 'abroge';
    else if (!statut && /^a modifi/i.test(texte)) etat = 'article_modificatif';

    articles.push({
      source: meta.source,
      numero_article: h.innerText.trim(),
      titre, chapitre, section,
      statut,
      etat,
      texte,
      id_legifrance: id,
      url_source: 'https://www.legifrance.gouv.fr/loda/article_lc/' + id
    });
  }

  return {
    document: meta.document,
    source_url: location.href,
    date_extraction: new Date().toISOString().slice(0, 10),
    nb_articles: articles.length,
    nb_en_vigueur: articles.filter(a => a.etat === 'en_vigueur').length,
    articles
  };
}


/* ------------------------------------------------------------------ */
/* 2. Recommandations de la Commission des clauses abusives (CCA)      */
/* ------------------------------------------------------------------ */

function extraireRecommandationCCA(numero) {
  const article = document.querySelector('article.recommandation');
  let texte = article.innerText.replace(/\u00a0/g, ' ');
  texte = texte.split(/\n\s*Voir également\s*:/)[0].trim();   // coupe les liens de fin de page

  const paragraphes = texte.split(/\n+/).map(s => s.trim()).filter(Boolean);

  // Découpage approximatif en blocs typés (règles ajoutées par nous).
  // Le texte intégral est conservé à part, intact.
  let partie = 'preambule', rubrique = null;
  const blocs = [];

  for (const p of paragraphes) {
    if (/^Recommande/i.test(p)) {                       // début de la liste des recommandations
      partie = 'recommandations'; rubrique = null;
      blocs.push({ partie, rubrique, type: 'intro_recommandations', texte: p });
      continue;
    }
    // Intitulé de rubrique (ex. "III- Clauses communes...", "Clauses relatives à ...")
    if (/^([IVX]+\s*[-–.]|Clauses? relatives?|[A-Z]\s*[-–.)])/.test(p) && p.length < 220) {
      rubrique = p.replace(/\s*[:;]\s*$/, '');
      continue;
    }
    const m = p.match(/^(\d+)\s*[.°)]\s*(.+)/s);        // paragraphe numéroté "12. ..."
    let type;
    if (/^(\d+\s*[.°)]\s*)?Considérant/i.test(p)) type = 'considerant';
    else if (partie === 'recommandations')         type = 'clause_a_eliminer';
    else if (/^Vu /.test(p))                       type = 'visa';
    else                                           type = 'texte';

    blocs.push({ partie, rubrique, numero: m ? +m[1] : null, type, texte: m ? m[2] : p });
  }

  return {
    recommandation: 'n° ' + numero,
    titre: document.title.replace(' - Commission des clauses abusives', ''),
    url_source: location.href,
    nb_considerants: blocs.filter(b => b.type === 'considerant').length,
    nb_clauses_a_eliminer: blocs.filter(b => b.type === 'clause_a_eliminer').length,
    blocs,
    texte_integral: texte
  };
}


/* ------------------------------------------------------------------ */
/* 3. Téléchargement du résultat en fichier .json                      */
/* ------------------------------------------------------------------ */

function telechargerJSON(objet, nomFichier) {
  const blob = new Blob([JSON.stringify(objet, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  return nomFichier + ' : ' + blob.size + ' octets';
}


/* ------------------------------------------------------------------ */
/* EXEMPLES D'UTILISATION                                              */
/* ------------------------------------------------------------------ */

// Sur la page de la loi 89-462 :
// telechargerJSON(
//   extraireLegifrance({ document: document.title.replace(' - Légifrance', ''), source: 'Loi 89-462' }),
//   'loi_89-462_1989.json'
// );

// Sur la page du décret 87-713 :
// telechargerJSON(extraireLegifrance({ document: document.title.replace(' - Légifrance', ''), source: 'Décret 87-713' }),
//                 'decret_87-713_charges.json');

// Recommandations CCA : la page change à chaque recommandation, donc on garde
// les résultats dans sessionStorage entre deux pages du même site.
// Sur chaque page de recommandation (00-01, 13-01, 80-04) :
//   const liste = JSON.parse(sessionStorage.getItem('cca') || '[]');
//   liste.push(extraireRecommandationCCA('00-01'));       // adapter le numéro
//   sessionStorage.setItem('cca', JSON.stringify(liste));
// Puis, sur la dernière page :
//   telechargerJSON({
//     document: "Recommandations de la Commission des clauses abusives relatives aux baux d'habitation",
//     note: "Recommandations non contraignantes : elles éclairent le juge mais ne s'imposent pas.",
//     date_extraction: new Date().toISOString().slice(0, 10),
//     recommandations: JSON.parse(sessionStorage.getItem('cca'))
//   }, 'cca_recommandation_baux.json');
