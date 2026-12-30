/* ============================================================
   v20.379 — 🧾 Factures fournisseurs lues par l'IA, étape 1 (Phil, 13/12/2026 : « mes bons de livraison et
   factures doivent être lus par un OCR », « Oui, B »). Déposer → lecture (fonction lire-facture, simulée ici) →
   vérifier → valider : prix d'achat datés de la facture, gros écarts confirmés, ce que l'app retient chez le
   fournisseur (réf → matière + contenance) appliqué à la facture suivante, fournisseur nouveau créé, doublon signalé.
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
  d.ft_sites = [{ site: 'veigne', nom: 'Veigné', societe: 'societe_1' }, { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' }];
  d.fab_ingredients = [
    { id: 'ing_farine', nom: 'Farine T65', categorie: 'farine', unite: 'kg', actif: true, allergenes: ['gluten'] },
    { id: 'ing_beurre', nom: 'Beurre AOP', categorie: 'beurre', unite: 'kg', actif: true, allergenes: ['lait'] },
  ];
  d.ft_recettes = []; d.ft_lignes = []; d.ft_compositions = []; d.ft_produits = []; d.ft_tva = [];
  d.ic_clients = []; d.ic_familles = []; d.ic_prix = [];
  d.ft_prix_achat = [{ id: 1, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 80, qte: 10, unite: 'kg', date_effet: '2026-11-01', fournisseur: 'Metro' }];
  d.ach_fournisseurs = [{ id: 'four_metro', nom: 'Metro', alias: [], actif: true }];
  d.ach_documents = []; d.ach_lignes = []; d.ach_articles = [];
  return d;
}
const LECTURE = {
  type_document: 'facture', fournisseur: 'METRO France SAS', client: 'Les Blés de Demain', numero: 'F-1001', date: '2026-12-10',
  total_ht: 145, total_tva: 8, total_ttc: 153, remarques: null,
  lignes: [
    { ref: '123456', libelle: 'BEURRE DOUX AOP 10X1KG', qte: 1, unite_facture: 'colis', prix_unitaire_ht: 100, montant_ht: 100, tva_pct: 5.5, ingredient_id: 'ing_beurre', contenance: 10, contenance_unite: 'kg', ignore: false, confiance: 'haute' },
    { ref: '777', libelle: 'FARINE T65 SAC 25KG', qte: 2, unite_facture: 'sac', prix_unitaire_ht: 20, montant_ht: 40, tva_pct: 5.5, ingredient_id: null, contenance: null, contenance_unite: null, ignore: false, confiance: 'moyenne' },
    { ref: null, libelle: 'Frais de livraison', qte: 1, unite_facture: null, prix_unitaire_ht: 5, montant_ht: 5, tva_pct: 20, ingredient_id: null, contenance: null, contenance_unite: null, ignore: true, confiance: 'haute' },
  ],
};
async function ouvrir(ctx, lecture) {
  const page = await preparePage(ctx, { db: db() });
  await page.goto('http://127.0.0.1:8787/fiches.html');
  await page.waitForSelector('#code');
  await page.fill('#code', '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
  // stockage et fonction serveur simulés
  await page.evaluate((lec) => {
    window.__uploads = []; window.__appels = [];
    supa.storage = { from: () => ({ upload: async (p) => { window.__uploads.push(p); return { data: { path: p }, error: null }; },
      createSignedUrl: async (p) => ({ data: { signedUrl: 'https://x/' + p }, error: null }), remove: async () => ({ error: null }) }) };
    supa.functions = { invoke: async (nom, o) => { window.__appels.push({ nom, n: o.body.matieres.length, mime: o.body.mimeType });
      return window.__lecture ? { data: { ok: true, lecture: JSON.parse(JSON.stringify(window.__lecture)), modele: 'claude-opus-5-5' }, error: null }
        : { data: { error: 'Réservé au BackOffice' }, error: null }; } };
    window.__lecture = lec;
  }, lecture);
  return page;
}
function fichier(nom, type) { return new File([new Uint8Array([37, 80, 68, 70])], nom, { type }); }

export const tests = [
  {
    name: 'Factures — déposer un PDF : lu, à vérifier ; fournisseur reconnu par son nom ; contrôle des totaux ; valider = prix datés de la facture, gros écart confirmé, articles retenus',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, LECTURE);
      await page.evaluate(() => ftTab('fac'));
      const id = await page.evaluate(async () => { facSoc = 'societe_1'; return await facLireUn(new File([new Uint8Array([37, 80, 68, 70])], 'metro.pdf', { type: 'application/pdf' })); });
      const st = await page.evaluate(() => ({ up: window.__uploads, ap: window.__appels, doc: window.__mockDB.ach_documents[0], l: window.__mockDB.ach_lignes }));
      assert(st.up.length === 1 && /^societe_1\/\d{4}-\d{2}\/fac_.*\.pdf$/.test(st.up[0]) && st.ap[0].nom === 'lire-facture' && st.ap[0].mime === 'application/pdf' && st.ap[0].n === 2, JSON.stringify(st));
      assert(st.doc.fournisseur_id === 'four_metro' && st.doc.statut === 'a_verifier' && st.doc.date_doc === '2026-12-10' && st.doc.numero === 'F-1001', JSON.stringify(st.doc));
      assert(st.l.length === 3 && st.l[2].ignore === true, JSON.stringify(st.l));
      await page.evaluate(async (i) => { renderFac(); await facOuvrir(i); }, String(id));
      let txt = await page.locator('#ovb').innerText();
      // beurre 100 € / 10 kg = 10 €/kg (avant 8) → +25 % ⚠️ ; farine sans matière ; somme 145 = total : pas d'alerte
      assert(txt.includes('10,00 €/kg') && txt.includes('+25 %') && txt.includes('pas une matière suivie') && !txt.includes('une ligne manque'), txt);
      // Phil choisit la farine et tape la contenance
      await page.evaluate(() => { facSetL(1, 'ingredient_id', 'ing_farine'); facSetL(1, 'contenance', 25); });
      txt = await page.locator('#ovb').innerText();
      assert(txt.includes('0,80 €/kg') && txt.includes('1er prix') && txt.includes('2 prix mis à jour'), txt);
      if (process.env.LBDD_SHOT) { await page.setViewportSize({ width: 1180, height: 820 }); await page.screenshot({ path: process.env.LBDD_SHOT, fullPage: true }); }
      // total faux → alerte
      await page.evaluate(() => facSet('total_ht', 150));
      assert((await page.locator('#facCtl').innerText()).includes('une ligne manque'), 'contrôle des totaux');
      await page.evaluate(() => facSet('total_ht', 145));
      // gros écart : refusé une fois → rien d'écrit
      await page.evaluate(async () => { window.confirm = () => false; await facValider(); });
      assert(await page.evaluate(() => window.__mockDB.ft_prix_achat.length === 1), 'annulé : rien d\'écrit');
      const msg = await page.evaluate(async () => { let m = ''; window.confirm = (t) => { m = t; return true; }; await facValider(); return m; });
      assert(msg.includes('Beurre AOP') && msg.includes('8,00 → 10,00 €/kg'), msg);
      const fin = await page.evaluate(() => ({ p: window.__mockDB.ft_prix_achat, a: window.__mockDB.ach_articles, d: window.__mockDB.ach_documents[0], f: window.__mockDB.ach_fournisseurs[0] }));
      const pb = fin.p.find((r) => r.ingredient_id === 'ing_beurre' && r.id !== 1), pf = fin.p.find((r) => r.ingredient_id === 'ing_farine');
      assert(pb && pb.prix === 100 && pb.qte === 10 && pb.unite === 'kg' && pb.date_effet === '2026-12-10' && pb.fournisseur === 'Metro' && pb.societe === 'societe_1' && pb.saisi_par === 'backoffice · facture F-1001', JSON.stringify(pb));
      assert(pf && pf.prix === 20 && pf.qte === 25, JSON.stringify(pf));
      assert(fin.a.length === 3 && fin.a.some((a) => a.cle === 'ref:777' && a.ingredient_id === 'ing_farine' && a.contenance === 25) && fin.a.some((a) => a.cle === 'lib:frais de livraison' && a.ignore === true), JSON.stringify(fin.a));
      assert(fin.d.statut === 'valide' && fin.f.alias.includes('METRO France SAS'), JSON.stringify({ d: fin.d.statut, f: fin.f }));
      txt = await page.locator('#main').innerText();
      assert(txt.includes('décembre 2026') && txt.includes('145,00 €') && txt.includes('✓ validée'), txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Factures — la facture suivante reprend ce qui a été appris ; même n° = doublon signalé ; fournisseur nouveau créé ; lecture impossible = gardée à saisir',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, LECTURE);
      await page.evaluate(() => ftTab('fac'));
      await page.evaluate(async () => { facSoc = 'societe_1';
        window.__mockDB.ach_articles.push({ id: 9, fournisseur_id: 'four_metro', cle: 'ref:777', ingredient_id: 'ing_farine', contenance: 25, contenance_unite: 'kg', ignore: false });
        facArt = window.__mockDB.ach_articles.slice();
        window.__mockDB.ach_documents.push({ id: 50, type: 'facture', societe: 'societe_1', fournisseur_id: 'four_metro', numero: 'F-0999', date_doc: '2026-12-01', statut: 'valide' });
        facDocs.push(window.__mockDB.ach_documents[0]); });
      const id = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 20; const b = await new Promise((o) => c.toBlob(o, 'image/jpeg')); return await facLireUn(new File([b], 'photo.jpg', { type: 'image/jpeg' })); });
      const l = await page.evaluate(() => window.__mockDB.ach_lignes.find((x) => x.ref === '777'));
      assert(l.ingredient_id === 'ing_farine' && l.contenance === 25 && l.contenance_unite === 'kg', JSON.stringify(l));
      await page.evaluate(async (i) => { await facOuvrir(i); facSet('numero', 'F-0999'); }, String(id));   // n° corrigé à la main sur un n° existant
      assert((await page.locator('#facCtl').innerText()).includes('déjà enregistrée'), 'doublon');
      // fournisseur inconnu → « Nouveau », créé à la validation
      await page.evaluate(() => { window.__lecture = Object.assign({}, window.__lecture, { fournisseur: 'Moulin de la Vallée', numero: 'M-1', lignes: [] }); facFermer(); });
      const id2 = await page.evaluate(async () => await facLireUn(new File([new Uint8Array([1])], 'm.pdf', { type: 'application/pdf' })));
      await page.evaluate(async (i) => { await facOuvrir(i); }, String(id2));
      assert((await page.locator('#ovb').innerText()).includes('Nouveau : Moulin de la Vallée'), 'nouveau fournisseur proposé');
      await page.evaluate(async () => { window.confirm = () => true; await facValider(); });
      const f = await page.evaluate(() => window.__mockDB.ach_fournisseurs.find((x) => x.nom === 'Moulin de la Vallée'));
      assert(f && /^four_moulin_de_la_vallee_/.test(f.id), JSON.stringify(f));
      // lecture refusée : la facture est gardée, à saisir à la main
      await page.evaluate(() => { window.__lecture = null; });
      const id3 = await page.evaluate(async () => await facLireUn(new File([new Uint8Array([1])], 'x.pdf', { type: 'application/pdf' })));
      await page.evaluate(async (i) => { renderFac(); }, String(id3));
      assert((await page.locator('#main').innerText()).includes('à saisir à la main'), 'gardée');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Factures — « ➕ Nouvelle matière » sur une ligne : matière créée (nom proposé, unité de la contenance), ligne reliée, nom existant = simplement relié',
    fn: async (ctx) => {
      const L = JSON.parse(JSON.stringify(LECTURE));
      L.lignes[1] = { ref: '204', libelle: 'CREME UHT SUP PRESIDENT 35%', qte: 6, unite_facture: 'bidon', prix_unitaire_ht: 48, montant_ht: 288, tva_pct: 5.5, ingredient_id: null, contenance: 10, contenance_unite: 'L', ignore: false, confiance: 'haute' };
      const page = await ouvrir(ctx, L);
      await page.evaluate(() => ftTab('fac'));
      const id = await page.evaluate(async () => { facSoc = 'societe_1'; return await facLireUn(new File([new Uint8Array([37, 80, 68, 70])], 'f.pdf', { type: 'application/pdf' })); });
      await page.evaluate(async (i) => { renderFac(); await facOuvrir(i); }, String(id));
      const propose = await page.evaluate(async () => { let p = ''; window.prompt = (t, v) => { p = v; return 'Crème UHT 35 %'; }; await facNouvMat(1); return p; });
      assert(propose === 'Creme uht sup president 35%', propose);
      const r = await page.evaluate(() => ({ m: window.__mockDB.fab_ingredients.find((x) => x.nom === 'Crème UHT 35 %'), l: facEd.l[1], txt: document.getElementById('ovb').innerText }));
      assert(r.m && r.m.unite === 'L' && r.m.fiches_seul === true && r.m.allergenes === null, JSON.stringify(r.m));
      assert(r.l.ingredient_id === r.m.id && r.txt.includes('4,80 €/L') , r.txt.slice(0, 2000));
      // un nom qui existe déjà : pas de doublon, la ligne est reliée
      const n = await page.evaluate(async () => { window.prompt = () => 'farine t65'; await facNouvMat(0); return { n: window.__mockDB.fab_ingredients.length, l: facEd.l[0].ingredient_id }; });
      assert(n.n === 3 && n.l === 'ing_farine', JSON.stringify(n));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Factures — redéposer une facture déjà enregistrée (même fournisseur, même n°) : écartée, rien de créé, celle qui existe est rendue',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, LECTURE);
      await page.evaluate(() => ftTab('fac'));
      const r = await page.evaluate(async () => {
        facSoc = 'societe_1';
        const f = () => new File([new Uint8Array([37, 80, 68, 70])], 'metro.pdf', { type: 'application/pdf' });
        const a = await facLireUn(f()); const b = await facLireUn(f());
        return { a, b, docs: window.__mockDB.ach_documents.length, lignes: window.__mockDB.ach_lignes.length, txt: document.body.innerText };
      });
      assert(String(r.a) === String(r.b) && r.docs === 1 && r.lignes === 3, JSON.stringify({ a: r.a, b: r.b, docs: r.docs, lignes: r.lignes }));
      assert(r.txt.includes('déjà déposée'), 'message attendu');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
