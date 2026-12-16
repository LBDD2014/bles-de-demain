/* ============================================================
   v20.406 — Fiche produit unique (Phil, 16/12/2026, maquette fiche-produit-mockup.html) : une fiche pour créer /
   modifier un produit, enregistrée partout en un appui (products, ft_compositions, ft_produits ; produit acheté =
   matière + prix d'achat en pièces). Actif + saison, où vendu / qui fait, prix + TVA + marge, caisse.
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }, { tenant_id: T, boutique_id: 'recettes', code: '531902' },
    { tenant_id: T, boutique_id: 'communication', code: '640217' }];
  d.ft_sites = [
    { site: 'local', nom: 'Le Local', societe: 'societe_1' }, { site: 'veigne', nom: 'Veigné', societe: 'societe_1' },
    { site: 'saint-avertin', nom: 'St-Avertin', societe: 'societe_1' }, { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' },
  ];
  d.fab_ingredients = [
    { id: 'ing_farine', nom: 'Farine T55', categorie: 'farine', unite: 'kg', actif: true, allergenes: ['gluten'] },
    { id: 'ing_beurre', nom: 'Beurre', categorie: 'beurre', unite: 'kg', actif: true, allergenes: ['lait'] },
    { id: 'ing_citron', nom: 'Citron', categorie: 'fruits', unite: 'kg', actif: true, allergenes: [] },
  ];
  d.ft_recettes = [{ id: 'r_sucree', nom: 'Pâte sucrée', famille: 'patisserie', sous_cat: 'Fonds', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true, procede: 'Sabler, fraser, repos 2 h.' },
    { id: 'r_breton', nom: 'Sablé breton', famille: 'patisserie', sous_cat: 'Fonds', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true },
    { id: 'r_cia', nom: 'Ciabatta', famille: 'boulangerie', sous_cat: 'Pains', rendement: 10, unite: 'kg de farine', site: null, parent_id: null, actif: true }];
  d.ft_lignes = [
    { id: 'l1', recette_id: 'r_sucree', ingredient_id: 'ing_farine', quantite: 0.6, unite: 'kg', position: 1 },
    { id: 'l2', recette_id: 'r_sucree', ingredient_id: 'ing_beurre', quantite: 0.4, unite: 'kg', position: 2 },
    { id: 'l3', recette_id: 'r_breton', ingredient_id: 'ing_beurre', quantite: 1, unite: 'kg', position: 1 },
    { id: 'l4', recette_id: 'r_cia', ingredient_id: 'ing_farine', quantite: 10, unite: 'kg', position: 1 },
    { id: 'l5', recette_id: 'r_cia', ingredient_id: 'ing_eau', quantite: 8, unite: 'L', position: 2 },
  ];
  d.fab_ingredients.push({ id: 'ing_eau', nom: 'Eau', categorie: 'eau', unite: 'L', actif: true, allergenes: [] },
    { id: 'ing_olive', nom: 'Olives Kalamata', categorie: 'fruits', unite: 'kg', actif: true, allergenes: [] });
  d.products.push({ id: 'vp_tci', tenant_id: T, name: 'Tartelette citron', category: 'patisserie_petits', unit: 'pièce', usage: 'both', actif: true,
    prix_vente: 4.2, prix_vente_unite: 'piece', supply_by_boutique: { veigne: 'on_site', tours: 'veigne' }, marches: [], code_caisse: 'LBDD-0007' });
  d.ft_compositions = [{ id: 'c1', product_id: 'vp_tci', recette_id: 'r_sucree', grammes: 50, position: 1 }];
  d.ft_produits = [];
  d.ft_prix_achat = [
    { id: 1, societe: 'societe_1', ingredient_id: 'ing_farine', prix: 25, qte: 25, unite: 'kg', date_effet: '2026-01-05' },
    { id: 2, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 80, qte: 10, unite: 'kg', date_effet: '2026-11-01' },
  ];
  d.ft_tva = [];
  d.ic_clients = [{ id: 'tours', nom: 'Tours Grand Marché', site: 'tours', actif: true }];
  d.ic_familles = [{ client_id: 'tours', famille: 'patisserie_petits', remise_pct: 30, tva_pct: 5.5 }];
  d.ic_prix = [];
  d.ach_fournisseurs = [{ id: 'f_fuseau', nom: 'Fuseau', actif: true }];
  d.ach_documents = []; d.ach_lignes = []; d.ach_articles = [];
  // ventes : hier et il y a 8 jours (Veigné), un autre petit gâteau, un pain ; une journée pas validée
  const iso = (n) => { const x = new Date('2026-07-22T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); };
  d.products.push({ id: 'vp_ecl', tenant_id: T, name: 'Éclair', category: 'patisserie_petits', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_trad', tenant_id: T, name: 'Tradition', category: 'pains', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } });
  d.sales = [
    { tenant_id: T, boutique_id: 'veigne', product_id: 'vp_tci', date: iso(-1), matin: 12, aprem: 0, reste_j1: 2, perte: 0, day_closed: true },
    { tenant_id: T, boutique_id: 'tours', product_id: 'vp_tci', date: iso(-1), matin: 5, aprem: 0, reste_j1: 0, perte: 0, day_closed: false },
    { tenant_id: T, boutique_id: 'veigne', product_id: 'vp_tci', date: iso(-8), matin: 8, aprem: 0, reste_j1: 0, perte: 0, day_closed: true },
    { tenant_id: T, boutique_id: 'veigne', product_id: 'vp_ecl', date: iso(-1), matin: 30, aprem: 0, reste_j1: 0, perte: 0, day_closed: true },
    { tenant_id: T, boutique_id: 'veigne', product_id: 'vp_trad', date: iso(-1), matin: null, aprem: 0, reste_j1: 0, perte: 0, day_closed: true },
  ];
  d.previs = [{ tenant_id: T, boutique_id: 'veigne', product_id: 'vp_trad', service_date: iso(-1), qty: 60 }];
  return d;
}
async function ouvrir(ctx, url, code) {
  const page = await preparePage(ctx, { db: db() });
  await page.goto('http://127.0.0.1:8787/' + (url || 'fiches.html?onglet=pv'));
  await page.waitForSelector('#code');
  await page.fill('#code', code || '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex');
  return page;
}

export const tests = [
  {
    name: 'Fiche existante — recette, allergènes, procédé, marge par boutique (Tours = prix du relevé 🤝) ; Enregistrer partout écrit products + composition + procédé',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&pid=vp_tci');
      await page.waitForSelector('#fpPrixCard');
      const txt = await page.locator('#main').innerText();
      assert(txt.includes('Tartelette citron') && txt.includes('LBDD-0007'), 'titre + code caisse');
      assert(txt.includes('Gluten') && txt.includes('Lait') && txt.includes('Sabler, fraser'), 'allergènes + procédé de la recette');
      // coût : 50 g de pâte = 30 g farine (1 €/kg) + 20 g beurre (8 €/kg) = 0,03 + 0,16 = 0,19 € ; HT 4,20/1,055 = 3,98
      const prix = await page.locator('#fpPrixCard').innerText();
      assert(prix.includes('3,98 €') && prix.includes('0,19 €') && prix.includes('3,79 €'), prix);
      // Tours livré par Veigné (autre société) : 4,20 × 0,7 = 2,94 TTC → 2,79 HT
      assert(prix.includes('2,79 €') && prix.includes('prix de vente − 30 %'), prix);
      await page.evaluate(() => { fpe.f.procede = 'Garnir de crème citron.'; fpVendu('saint-avertin', true); fpMarche('amboise'); fpSetSaison('mois'); fpMois(6); fpMois(7); });
      await page.evaluate(async () => { await fpEnregistrer(); });
      const r = await page.evaluate(() => ({ p: window.__mockDB.products.find((x) => x.id === 'vp_tci'), f: window.__mockDB.ft_produits.find((x) => x.product_id === 'vp_tci'), c: window.__mockDB.ft_compositions.filter((x) => x.product_id === 'vp_tci') }));
      assert(r.p.supply_by_boutique['saint-avertin'] === 'local' && r.p.marches.includes('amboise'), JSON.stringify(r.p));
      assert(r.p.saison && r.p.saison.mode === 'mois' && r.p.saison.mois.join() === '6,7', JSON.stringify(r.p.saison));
      assert(r.p.nom_ticket === 'TARTELETTE CITRON', r.p.nom_ticket);
      assert(r.f && r.f.procede === 'Garnir de crème citron.' && r.c.length === 1 && r.c[0].recette_id === 'r_sucree', JSON.stringify(r));
    },
  },
  {
    name: 'Nouveau produit acheté (boisson) — matière créée, prix du colis → prix d\'une pièce, allergènes vérifiés, composition en pièces, marge',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&nouveau=1');
      await page.waitForSelector('#fpNom');
      await page.evaluate(() => { fpSetNom('Coca-Cola 33 cl'); fpSetCat('boissons'); });
      assert(await page.evaluate(() => fpe.p.type_produit === 'achete'), 'boissons = acheté');
      await page.evaluate(() => { fpe.achat.fournisseur = 'Fuseau'; fpe.achat.ref = 'COCA33'; fpe.achat.colis = 24; fpe.achat.prix = 12.48; fpe.achat.allergenes = [];
        fpVendu('veigne', true); fpe.p.prix_vente = 2.5; fpe.p.ean = '5449000000996'; fpRender(); });
      const prix = await page.locator('#fpPrixCard').innerText();
      // 12,48 / 24 = 0,52 € ; 2,50 / 1,055 = 2,37 HT ; marge 1,85
      assert(prix.includes('0,52 €') && prix.includes('2,37 €') && prix.includes('1,85 €'), prix);
      await page.evaluate(async () => { await fpEnregistrer(); });
      const r = await page.evaluate(() => { const d = window.__mockDB; const p = d.products.find((x) => x.name === 'Coca-Cola 33 cl');
        return { p, m: d.fab_ingredients.find((x) => x.nom === 'Coca-Cola 33 cl'), pa: d.ft_prix_achat.filter((x) => x.prix === 12.48), c: d.ft_compositions.filter((x) => x.product_id === (p && p.id)), f: d.ft_produits.find((x) => x.product_id === (p && p.id)) }; });
      assert(r.p && r.p.type_produit === 'achete' && r.p.category === 'boissons' && r.p.ean === '5449000000996' && r.p.supply_by_boutique.veigne === 'on_site', JSON.stringify(r.p));
      assert(r.m && r.m.fiches_seul && r.m.code_fournisseur === 'COCA33' && Array.isArray(r.m.allergenes) && !r.m.allergenes.length, JSON.stringify(r.m));
      assert(r.pa.length === 1 && r.pa[0].qte === 24 && r.pa[0].unite === 'pièce' && r.pa[0].fournisseur === 'Fuseau', JSON.stringify(r.pa));
      assert(r.c.length === 1 && r.c[0].pieces === 1 && r.c[0].ingredient_id === r.m.id, JSON.stringify(r.c));
      assert(r.f && Array.isArray(r.f.allergenes) && !r.f.allergenes.length, 'allergènes déclarés = aucun');
    },
  },
  {
    name: 'Saison — « une partie de l\'année » hors des mois cochés coupe le produit ; nom et catégorie obligatoires',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&nouveau=1');
      await page.waitForSelector('#fpNom');
      await page.evaluate(async () => { await fpEnregistrer(); });
      assert(await page.evaluate(() => window.__mockDB.products.length) === await page.evaluate(() => prodsAll.length), 'rien créé sans nom');
      const m = await page.evaluate(() => { fpSetSaison('mois'); const mois = new Date().getMonth() + 1; fpMois(mois === 1 ? 2 : 1); return fpe.p.actif; });
      assert(m === false, 'hors saison → inactif');
      const m2 = await page.evaluate(() => { fpMois(new Date().getMonth() + 1); return fpe.p.actif; });
      assert(m2 === true, 'mois en cours coché → actif');
    },
  },
  {
    name: 'Étape 2 — déclinaison Ciabatta olives : pâte de base + garniture en % de la pâte (suit le poids de pâte) ; rangée sous sa base',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=rec');
      await page.waitForSelector('#recList');
      await page.evaluate(() => { recOpen('r_cia'); });
      assert((await page.locator('#ovb').innerText()).includes('Déclinaisons'), 'bandeau famille');
      await page.evaluate(() => { recDecliner(); ed.r.nom = 'Ciabatta olives'; ed.l.push({ id: 'x1', recette_id: ed.r.id, ingredient_id: 'ing_olive', quantite: null, unite: 'kg' }); renderEdLines(); recPctSet(1, '20'); });
      assert(await page.evaluate(() => ed.l[1].quantite) === 0.5, '20 % de 2,5 kg = 0,5 kg');
      await page.evaluate(() => { ed.l[0].quantite = 3; recPctRecalc(); });
      assert(await page.evaluate(() => ed.l[1].quantite) === 0.6, 'suit la pâte : 0,6 kg');
      await page.evaluate(async () => { await recSave(); });
      const r = await page.evaluate(() => ({ rec: window.__mockDB.ft_recettes.find((x) => x.nom === 'Ciabatta olives'), l: window.__mockDB.ft_lignes.filter((x) => x.recette_id === (window.__mockDB.ft_recettes.find((y) => y.nom === 'Ciabatta olives') || {}).id) }));
      assert(r.rec && r.rec.declinaison_de === 'r_cia' && r.l.length === 2 && r.l[0].sous_recette_id === 'r_cia' && r.l[1].pct_base === 20, JSON.stringify(r));
      const list = await page.locator('#recList').innerText();
      assert(list.includes('↳ Ciabatta olives') && list.includes('1 déclinaison'), list);
    },
  },
  {
    name: 'Étape 2 — tuiles : changer « Pâte sucrée » pour « Sablé breton » (même sous-catégorie) ; fond acheté compté en pièces ; fiche recette imprimable',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&pid=vp_tci');
      await page.waitForSelector('#fpPrixCard');
      await page.evaluate(() => fpTuiles(0));
      const t = await page.locator('#ovb').innerText();
      assert(t.includes('Pâte sucrée') && t.includes('Sablé breton') && !t.includes('Ciabatta'), t);
      await page.evaluate(() => fpTuileSet(0, 'r', 'r_breton'));
      assert(await page.evaluate(() => fpe.c[0].recette_id) === 'r_breton', 'tuile prise');
      await page.evaluate(() => { fpe.c[0].ingredient_id = 'ing_citron'; fpe.c[0].recette_id = null; fpUnite(0, 'pc'); });
      assert(await page.evaluate(() => fpe.c[0].pieces === 1 && fpe.c[0].grammes == null), 'en pièces');
      const html = await page.evaluate(() => { let out = ''; const o = window.fpImprimer; window.fpImprimer = (h) => { out = h; }; fpe.c[0] = { id: 'z', recette_id: 'r_sucree', grammes: 50 };
        window.prompt = () => '20'; fpFicheRecette(); window.fpImprimer = o; return out; });
      // 20 × 50 g = 1 kg de pâte sucrée → 600 g farine, 400 g beurre
      assert(html.includes('Pour <b>20 pièces</b>') && html.includes('1,00 kg') && html.includes('600 g') && html.includes('400 g') && html.includes('Sabler'), html.slice(0, 900));
    },
  },
  {
    name: 'Étape 3 — ses ventes : hier 10 (validé seulement, Tours pas validé signalé), +25 % sur la semaine d\'avant, rang 2e sur 2 ; camemberts par catégorie (pains 60 = prévis)',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&pid=vp_tci');
      await page.waitForSelector('#fpVentes .fp-kpi');
      await page.evaluate(async () => { fpV.per = 'j'; await fpVentesCharger(); });
      const t = await page.locator('#fpVentes').innerText();
      assert(/Vendu hier\s*10/.test(t) && t.includes('+25 %') && /2e\s*sur 2/.test(t) && t.includes('1 journée(s)'), t);
      assert(t.includes('Pains · 60 %') && t.includes('Petits gâteaux · 40 %') && t.includes('Tartelette citron · 25 %') && t.includes('Éclair · 75 %'), t);
      await page.evaluate(() => { fpV.unite = 'e'; fpVentesRender(); });
      assert(/Vendu hier\s*42 €/.test(await page.locator('#fpVentes').innerText()), '10 × 4,20 €');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    },
  },
  {
    name: 'Étape 4 — import Excel : aperçu (nouveau / modifié / erreurs), case vide = pas touché ; export caisse par boutique (code fixe, HT), « seulement ce qui a changé »',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv');
      await page.waitForSelector('#pvList');
      const plan = await page.evaluate(() => { pxPlan = pxAnalyse([
        ['Code caisse', 'Produit', 'Catégorie', 'Prix TTC', 'TVA %', 'Veigné', 'Tours', 'St-Avertin', 'Allergènes', 'EAN'],
        ['LBDD-0007', 'Tartelette citron', '', '4,50', '', '', '', 'Le Local', 'gluten, lait, œufs', ''],
        ['', 'Coca-Cola 33 cl', 'Boissons', 2.2, '5,5', 'Sur place', 'Non', 'Non', 'aucun', '5449000000996'],
        ['LBDD-9999', 'Fantôme', 'Pains', 1, '', '', '', '', '', ''],
        ['', 'Pain mystère', 'Gâteaux bizarres', 3, '', '', '', '', '', ''],
      ]); pxRenderPlan(); return { n: pxPlan.nouveaux.length, m: pxPlan.modifs.length, e: pxPlan.erreurs.length, t: document.getElementById('coRes').innerText }; });
      assert(plan.n === 1 && plan.m === 1 && plan.e === 2, JSON.stringify(plan));
      assert(plan.t.includes('4,20 €') && plan.t.includes('4,50 €') && plan.t.includes('LBDD-9999') && plan.t.includes('catégorie « Gâteaux bizarres »'), plan.t);
      await page.evaluate(async () => { await pxAppliquer(); });
      const r = await page.evaluate(() => ({ t: window.__mockDB.products.find((x) => x.id === 'vp_tci'), c: window.__mockDB.products.find((x) => x.name === 'Coca-Cola 33 cl'), f: window.__mockDB.ft_produits.find((x) => x.product_id === 'vp_tci') }));
      assert(r.t.prix_vente === 4.5 && r.t.supply_by_boutique['saint-avertin'] === 'local' && r.t.supply_by_boutique.tours === 'veigne' && r.t.name === 'Tartelette citron', JSON.stringify(r.t));
      assert(r.f && JSON.stringify(r.f.allergenes) === '["gluten","oeufs","lait"]', JSON.stringify(r.f));
      assert(r.c && r.c.category === 'boissons' && r.c.type_produit === 'achete' && r.c.ean === '5449000000996' && r.c.tva_pct === 5.5 && r.c.nom_ticket === 'COCA-COLA 33 CL', JSON.stringify(r.c));
      // export caisse
      const ex = await page.evaluate(() => { window.__mockDB.products.find((x) => x.name === 'Coca-Cola 33 cl').code_caisse = 'LBDD-0300';
        prodsAll.find((x) => x.name === 'Coca-Cola 33 cl').code_caisse = 'LBDD-0300';
        pxCaisseOuvrir(); const v = pxCaisseChoix(); const st = pxCaisseLignes('saint-avertin');
        localStorage.setItem(pxCaisseCle('veigne'), JSON.stringify(Object.fromEntries(v.L.map((l) => [l[0], l.join('|')]))));
        prodsAll.find((x) => x.id === 'vp_tci').prix_vente = 4.8; document.getElementById('pxChange').checked = true; const ch = pxCaisseChoix();
        return { v: v.L, st: st.map((l) => l[0]), ch: ch.L.map((l) => l[0]) }; });
      assert(ex.v.length === 2 && ex.v[0][0] === 'LBDD-0007' && ex.v[0][4] === '4,50' && ex.v[0][6] === '4,27' && ex.v[1][1] === 'COCA-COLA 33 CL', JSON.stringify(ex.v));
      assert(JSON.stringify(ex.st) === '["LBDD-0007"]' && JSON.stringify(ex.ch) === '["LBDD-0007"]', JSON.stringify(ex));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    },
  },
  {
    name: 'Accès — code « recettes » : Matières / Recettes / Produits seulement, aucun prix (coût, marge, € des ventes, prix de cession) ; « communication » : prix et marges',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=pv&pid=vp_tci', '531902');
      await page.waitForSelector('#fpVentes');
      const r = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs button')].filter((b) => b.style.display !== 'none').map((b) => b.dataset.t),
        prix: !!document.getElementById('fpPrixCard'), sansPrix: document.body.classList.contains('sans-prix'),
        coutVisible: [...document.querySelectorAll('.fp-cout')].some((x) => x.offsetParent !== null), qui: document.getElementById('ftQui').textContent,
        texte: document.getElementById('main').innerText }));
      assert(JSON.stringify(r.tabs) === '["mat","rec","pv"]' && !r.prix && r.sansPrix && !r.coutVisible && r.qui.includes('sans les prix'), JSON.stringify(r).slice(0, 400));
      assert(!r.texte.includes('€') && r.texte.includes('Réglés par le BackOffice'), r.texte);
      await page.evaluate(() => fpSetType('achete'));
      assert(await page.evaluate(() => fpe.p.type_produit !== 'achete'), 'pas de produit acheté');
      await page.evaluate(() => { recOpen('r_sucree'); });
      assert(await page.evaluate(() => document.getElementById('edCout').innerText.trim() === ''), 'pas de coût dans la recette');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
      const p2 = await ouvrir(ctx, 'fiches.html?onglet=pv&pid=vp_tci', '640217');
      await p2.waitForSelector('#fpPrixCard');
      const t2 = await p2.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs button')].filter((b) => b.style.display !== 'none').map((b) => b.dataset.t), m: document.getElementById('fpPrixCard').innerText }));
      assert(JSON.stringify(t2.tabs) === '["mat","rec","pv","pa","mg","cmp"]' && t2.m.includes('3,79'), JSON.stringify(t2));
    },
  },
];
