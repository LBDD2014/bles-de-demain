/* ============================================================
   v20.381 — 📸 Bons de livraison photographiés en boutique + avoirs (Phil, 13/12/2026 : photo + pointage,
   bouton en haut de l'écran de chaque boutique, bons bio de Fabrication réutilisés, manquants chez Phil avec mail d'avoir).
   App : 📸 Bon → photo → lecture (simulée) → « ✓ Tout est bon » ou manquant / abîmé + quantité reçue ; aucun prix.
   Fiches → 🧾 Factures : la facture retrouve ses bons par leurs numéros, manquants à créditer, mail d'avoir, bons en attente.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

const LECTURE_BON = {
  type_document: 'bon_livraison', fournisseur: 'FUSEAU Distribution', numero: '1553133', date: '2026-12-11', total_ht: null, total_tva: null, total_ttc: null,
  lignes: [
    { ref: '29313A', libelle: 'COULE D\'OEUF 10L BIB CARTON TDCP', qte: 4, unite_facture: 'carton', prix_unitaire_ht: null, montant_ht: null, ignore: false },
    { ref: '26738', libelle: 'MELANGE 5 GRAINES SELECTION 25KG', qte: 1, unite_facture: 'sac', prix_unitaire_ht: null, montant_ht: null, ignore: false },
  ],
};
function dbApp() {
  const d = makeDB();
  d.ach_fournisseurs = [{ id: 'four_fuseau', nom: 'Fuseau', actif: true }, { id: 'four_suire', nom: 'Suire / Girardeau', actif: true }];
  d.ach_documents = []; d.ach_lignes = [];
  d.ft_sites = [{ site: 'veigne', societe: 'societe_1' }, { site: 'tours', societe: 'societe_2' }];
  return d;
}
async function ouvrirApp(ctx, boutique, lecture) {
  const page = await preparePage(ctx, { db: dbApp() });
  await gotoApp(page);
  await enterBoutique(page, boutique);
  await page.evaluate((lec) => {
    window.__uploads = []; window.__appels = [];
    supa.storage = { from: () => ({ upload: async (p) => { window.__uploads.push(p); return { data: { path: p }, error: null }; } }) };
    supa.functions = { invoke: async (nom, o) => { window.__appels.push({ nom, bon: o.body.bon, n: o.body.matieres.length });
      return lec ? { data: { ok: true, lecture: JSON.parse(JSON.stringify(lec)) }, error: null } : { data: { error: 'illisible' }, error: null }; } };
  }, lecture);
  return page;
}
const photo = () => new File([new Uint8Array([255, 216, 255])], 'bon.pdf', { type: 'application/pdf' });

export const tests = [
  {
    name: 'Bon de livraison — bouton 📸 seulement dans les 4 boutiques ; photo → lu → manquant pointé avec la quantité reçue ; aucun prix',
    fn: async (ctx) => {
      const page = await ouvrirApp(ctx, 'veigne', LECTURE_BON);
      assert(await page.locator('#bl-btn').isVisible(), 'bouton visible à Veigné');
      await page.evaluate(() => openBonLivraison());
      await page.waitForFunction(() => document.getElementById('bl-four'));
      await page.evaluate(async (f) => { document.getElementById('bl-four').value = 'four_fuseau';
        await blEnvoyer({ files: [new File([new Uint8Array([37, 80, 68, 70])], 'bon.pdf', { type: 'application/pdf' })], value: '' }); });
      const st = await page.evaluate(() => ({ up: window.__uploads, ap: window.__appels, d: window.__mockDB.ach_documents[0], l: window.__mockDB.ach_lignes }));
      assert(/^bons\/veigne\/\d{4}-\d{2}\/bl_.*\.pdf$/.test(st.up[0]) && st.ap[0].nom === 'lire-facture' && st.ap[0].bon === true && st.ap[0].n === 0, JSON.stringify(st.ap));
      assert(st.d.type === 'bon_livraison' && st.d.site === 'veigne' && st.d.societe === 'societe_1' && st.d.fournisseur_id === 'four_fuseau' && st.d.numero === '1553133' && st.d.statut === 'a_pointer', JSON.stringify(st.d));
      assert(st.l.length === 2 && st.l.every((l) => l.etat === 'ok' && l.qte_recue === l.qte), JSON.stringify(st.l));
      let txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('COULE D\'OEUF') && txt.includes('livré : 4') && txt.includes('✓ Tout est bon') && !txt.includes('€'), txt);
      // coulé d'œuf : manquant, 3 reçus
      await page.evaluate(() => { blSetL(0, 'manquant'); blSetQ(0, '3'); });
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('il manque quelque chose') && txt.includes('Reçu en bon état'), txt);
      await page.evaluate(async () => { document.getElementById('bl-note').value = 'un carton en moins'; await blValider(false); });
      const fin = await page.evaluate(() => ({ d: window.__mockDB.ach_documents[0], l: window.__mockDB.ach_lignes }));
      assert(fin.d.statut === 'pointe' && fin.d.avoir_note === 'manquant' && fin.d.note === 'un carton en moins', JSON.stringify(fin.d));
      assert(fin.l[0].etat === 'manquant' && fin.l[0].qte_recue === 3 && fin.l[1].etat === 'ok', JSON.stringify(fin.l));
      txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('Derniers bons ici') && txt.includes('manquant / abîmé'), txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Bon de livraison — « Tout est bon » en un appui ; bon illisible : la note suffit ; pas de bouton au BackOffice ni au livreur',
    fn: async (ctx) => {
      let page = await ouvrirApp(ctx, 'tours', LECTURE_BON);
      await page.evaluate(() => openBonLivraison());
      await page.waitForFunction(() => document.getElementById('bl-four'));
      await page.evaluate(async () => { await blEnvoyer({ files: [new File([new Uint8Array([1])], 'b.pdf', { type: 'application/pdf' })], value: '' }); });
      let d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.fournisseur_id === 'four_fuseau' && d.societe === 'societe_2', 'fournisseur reconnu par le nom lu, Tours = société 2 : ' + JSON.stringify(d));
      await page.evaluate(async () => { await blValider(true); });
      d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.statut === 'pointe' && !d.avoir_note, JSON.stringify(d));
      await page.close();
      page = await ouvrirApp(ctx, 'saint-avertin', null);
      await page.evaluate(() => openBonLivraison());
      await page.waitForFunction(() => document.getElementById('bl-four'));
      await page.evaluate(async () => { await blEnvoyer({ files: [new File([new Uint8Array([1])], 'b.pdf', { type: 'application/pdf' })], value: '' }); });
      const txt = await page.locator('#bl-modal').innerText();
      assert(txt.includes('pas pu être lu') && txt.includes('Il manque quelque chose'), txt);
      await page.evaluate(async () => { await blValider(false, true); });
      assert((await page.evaluate(() => window.__mockDB.ach_documents[0].statut)) === 'a_pointer', 'note obligatoire');
      await page.evaluate(async () => { document.getElementById('bl-note').value = '2 seaux de crème au lieu de 3'; await blValider(false, true); });
      d = await page.evaluate(() => window.__mockDB.ach_documents[0]);
      assert(d.statut === 'pointe' && d.avoir_note === 'manquant' && d.site === 'saint-avertin', JSON.stringify(d));
      await page.close();
      page = await ouvrirApp(ctx, 'livreur', null);
      assert(!(await page.locator('#bl-btn').isVisible()), 'pas de bouton au livreur');
      await page.close();
    },
  },
  {
    name: 'Factures — la facture retrouve ses bons (boutique + bio) ; manquant à créditer ; mail d\'avoir pré-rempli ; bon en attente de facture',
    fn: async (ctx) => {
      const d = makeDB();
      d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
      d.ft_sites = [{ site: 'veigne', nom: 'Veigné', societe: 'societe_1' }, { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' }];
      d.fab_ingredients = [{ id: 'ing_oeuf', nom: 'Coulé d\'œuf', unite: 'L', actif: true, allergenes: ['oeufs'] }];
      d.ft_recettes = []; d.ft_lignes = []; d.ft_compositions = []; d.ft_produits = []; d.ft_tva = []; d.ic_clients = []; d.ic_familles = []; d.ic_prix = []; d.ft_prix_achat = [];
      d.ach_fournisseurs = [{ id: 'four_fuseau', nom: 'Fuseau', alias: [], actif: true, emails: ['factures@fuseau-sas.com'] }];
      d.ach_articles = [];
      d.fab_livraisons = [{ id: 1, numero_bon: 'GIR29082775-0', ingredient_id: 'ing_t65', quantite_kg: 500, site: 'local', date_livraison: '2026-12-10' }];
      d.ach_documents = [
        { id: 20, type: 'facture', societe: 'societe_1', fournisseur_id: 'four_fuseau', numero: '27022599', date_doc: '2026-12-12', total_ht: 136, statut: 'valide', saisi_le: '2026-12-12T08:00:00Z',
          lecture: { bons_livraison: ['1553133', 'GIR29082775-0', '1555132'], lignes: [] } },
        { id: 21, type: 'bon_livraison', site: 'veigne', societe: 'societe_1', fournisseur_id: 'four_fuseau', numero: '1553 133', statut: 'pointe', pointe_par: 'Zora', avoir_note: 'manquant', saisi_le: '2026-12-11T07:00:00Z', lecture: {} },
        { id: 22, type: 'bon_livraison', site: 'tours', societe: 'societe_1', fournisseur_id: 'four_fuseau', numero: '9999', statut: 'pointe', avoir_note: 'manquant', note: 'carton écrasé', saisi_le: '2026-12-12T07:00:00Z', lecture: {} },
      ];
      d.ach_lignes = [
        { id: 1, document_id: 20, ordre: 0, ref: '29313A', libelle: 'COULE D\'OEUF 10L BIB', qte: 4, prix_unitaire_ht: 34, montant_ht: 136, ingredient_id: 'ing_oeuf', contenance: 10, contenance_unite: 'L', ignore: false },
        { id: 2, document_id: 21, ordre: 0, ref: '29313A', libelle: 'COULE D\'OEUF 10L BIB CARTON', qte: 4, etat: 'manquant', qte_recue: 3 },
      ];
      const page = await preparePage(ctx, { db: d });
      await page.goto('http://127.0.0.1:8787/fiches.html');
      await page.waitForSelector('#code');
      await page.fill('#code', '908172');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
      await page.evaluate(() => { supa.storage = { from: () => ({ createSignedUrl: async (p) => ({ data: { signedUrl: 'https://x/' + p }, error: null }) }) }; facSoc = 'societe_1'; facMois = '2026-12'; ftTab('fac'); });
      let body = await page.locator('#main').innerText();
      assert(body.includes('Avoirs à demander (1)') && body.includes('⚠️ manquant au bon') && body.includes('facture pas encore arrivée (1)') && body.includes('carton écrasé'), body);
      assert(!body.includes('bon n° 1553'), 'le bon rattaché n\'est pas « en attente »');
      await page.evaluate(async () => { await facOuvrir('20'); });
      let txt = await page.locator('#ovb').innerText();
      assert(txt.includes('n° 1553133') && txt.includes('1 manquant') && txt.includes('par Zora') && txt.includes('bon de farine bio') && txt.includes('500 kg') && txt.includes('pas photographié en boutique'), txt);
      assert(txt.includes('34,00 €') && txt.includes('Demander un avoir'), 'à créditer 1 × 34 : ' + txt);
      const mail = await page.evaluate(() => facAvoirTexte(facEd.d));
      assert(mail.to === 'factures@fuseau-sas.com' && mail.sujet.includes('27022599') && mail.corps.includes('facturé 4, reçu 3') && mail.corps.includes('34,00 € HT') && mail.corps.includes('Veigné'), JSON.stringify(mail));
      await page.evaluate(async () => { window.location.assign = () => {}; const h = Object.getOwnPropertyDescriptor(window, 'location'); await facAvoir().catch(() => {}); });
      const dem = await page.evaluate(() => window.__mockDB.ach_documents.find((x) => x.id === 20).avoir_demande_le);
      assert(!!dem, 'avoir noté comme demandé');
      txt = await page.locator('#ovb').innerText();
      assert(txt.includes('avoir demandé le') && txt.includes('Redemander'), txt);
    },
  },
];
