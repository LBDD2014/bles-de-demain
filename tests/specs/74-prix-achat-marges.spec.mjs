/* ============================================================
   v20.377 — Fiches techniques, étape 2 (Phil, 13/12/2026) : 💶 prix d'achat PAR SOCIÉTÉ (saisie + import Excel,
   historique daté), coût matière des recettes et des produits vendus (eau = 0, levain = sa farine, rendement %),
   📊 marges par boutique (prix de vente TTC → HT avec la TVA de la famille). Tours : un produit livré par la
   société 1 coûte le prix du relevé 🤝 (prix de vente − remise de la famille, ou prix « entre nous »).
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }];
  d.ft_sites = [
    { site: 'local', nom: 'Le Local', societe: 'societe_1' }, { site: 'veigne', nom: 'Veigné', societe: 'societe_1' },
    { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' },
  ];
  d.fab_ingredients = [
    { id: 'ing_farine', nom: 'Farine T65', categorie: 'farine', unite: 'kg', actif: true, allergenes: ['gluten'] },
    { id: 'ing_eau', nom: 'Eau', categorie: 'eau', unite: 'L', actif: true, allergenes: [] },
    { id: 'ing_levain', nom: 'Levain liquide', categorie: 'levain', unite: 'kg', actif: true, allergenes: ['gluten'], farine_levain_id: 'ing_farine', eau_ratio: 1 },
    { id: 'ing_beurre', nom: 'Beurre AOP', categorie: 'beurre', unite: 'kg', actif: true, allergenes: ['lait'], code_fournisseur: 'B123' },
    { id: 'ing_pomme', nom: 'Pommes', categorie: 'fruits', unite: 'kg', actif: true, allergenes: [], rendement_pct: 80 },
  ];
  d.ft_recettes = [{ id: 'r_pate', nom: 'Pâte feuilletée', famille: 'boulangerie', rendement: 2, unite: 'kg', site: null, parent_id: null, actif: true }];
  d.ft_lignes = [
    { id: 'l1', recette_id: 'r_pate', ingredient_id: 'ing_farine', quantite: 1, unite: 'kg', position: 1 },
    { id: 'l2', recette_id: 'r_pate', ingredient_id: 'ing_eau', quantite: 0.4, unite: 'L', position: 2 },
    { id: 'l3', recette_id: 'r_pate', ingredient_id: 'ing_levain', quantite: 0.1, unite: 'kg', position: 3 },
    { id: 'l4', recette_id: 'r_pate', ingredient_id: 'ing_beurre', quantite: 0.5, unite: 'kg', position: 4 },
  ];
  d.products.push(
    { id: 'vp_crb', tenant_id: T, name: 'Croissant pur beurre', category: 'viennoiserie', unit: 'pièce', usage: 'ventes', actif: true, prix_vente: 1.4, prix_vente_unite: 'piece', supply_by_boutique: { veigne: 'on_site', tours: 'local' } },
    { id: 'vp_tpo', tenant_id: T, name: 'Tarte pommes', category: 'patisserie_petits', unit: 'pièce', usage: 'ventes', actif: true, prix_vente: 3, prix_vente_unite: 'piece', supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_nc', tenant_id: T, name: 'Pain sans compo', category: 'pains', unit: 'pièce', usage: 'ventes', actif: true, prix_vente: 2, prix_vente_unite: 'piece', supply_by_boutique: { veigne: 'on_site' } });
  d.ft_compositions = [
    { id: 'c1', product_id: 'vp_crb', recette_id: 'r_pate', grammes: 50, position: 1 },
    { id: 'c2', product_id: 'vp_tpo', ingredient_id: 'ing_pomme', grammes: 100, position: 1 },
  ];
  d.ft_produits = [];
  d.ft_prix_achat = [
    { id: 1, societe: 'societe_1', ingredient_id: 'ing_farine', prix: 20, qte: 25, unite: 'kg', date_effet: '2026-01-05' },
    { id: 2, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 80, qte: 10, unite: 'kg', date_effet: '2026-11-01', fournisseur: 'Laiterie' },
  ];
  d.ft_tva = [];
  d.ic_clients = [{ id: 'tours', nom: 'Tours Grand Marché', site: 'tours', actif: true }];
  d.ic_familles = [{ client_id: 'tours', famille: 'viennoiserie', remise_pct: 40, tva_pct: 5.5 }];
  d.ic_prix = [];
  return d;
}
async function ouvrir(ctx) {
  const page = await preparePage(ctx, { db: db() });
  await page.goto('http://127.0.0.1:8787/fiches.html');
  await page.waitForSelector('#code');
  await page.fill('#code', '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
  return page;
}

export const tests = [
  {
    name: 'Prix d\'achat — par société : « à saisir », eau / levain auto ; un nouveau prix daté prend la suite (historique), écart > 15 % signalé ; coût de la recette',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      // v20.415 — Tours sans prix propre = prix de la société 1 ; un prix de Tours passe avant
      const sec = await page.evaluate(() => { const mats = [{ id: 'm1', nom: 'Cheddar' }];
        const P = [{ id: 1, societe: 'societe_1', ingredient_id: 'm1', prix: 10, qte: 1, unite: 'kg', date_effet: '2026-12-01' }];
        const a = FTC.coutMatieres({ mats, prix: P, societe: 'societe_2' }).kg('m1');
        const b = FTC.coutMatieres({ mats, prix: P.concat([{ id: 2, societe: 'societe_2', ingredient_id: 'm1', prix: 12, qte: 1, unite: 'kg', date_effet: '2026-11-01' }]), societe: 'societe_2' }).kg('m1');
        return [a, b]; });
      assert(sec[0] === 10 && sec[1] === 12, JSON.stringify(sec));
      await page.evaluate(() => { ftSetSite('veigne'); ftTab('pa'); });
      const txt = await page.locator('#paList').innerText();
      // farine 20 € / 25 kg = 0,80 €/kg ; levain = 0,80 / 2 = 0,40 ; eau = 0 ; pommes : à saisir
      assert(txt.includes('0,80 €/kg') && txt.includes('auto · 0,40 €/kg') && txt.includes('auto · 0,00 €/L'), txt);
      assert(txt.includes('à saisir'), 'pommes sans prix');
      await page.evaluate(() => { paOpen('ing_farine', 'societe_1'); paCur.prix = 25; paCur.date = '2026-12-13'; paApercu(); });
      const ap = await page.locator('#paAp').innerText();
      assert(ap.includes('1,00 € HT / kg') && ap.includes('+25 %') && ap.includes('vérifie'), ap);
      await page.evaluate(async () => { await paSave(); });
      const rows = await page.evaluate(() => window.__mockDB.ft_prix_achat.filter((r) => r.ingredient_id === 'ing_farine'));
      assert(rows.length === 2 && rows.some((r) => r.prix === 25 && r.date_effet === '2026-12-13' && r.saisi_par === 'backoffice'), JSON.stringify(rows));
      assert((await page.locator('#paList').innerText()).includes('1,00 €/kg'), 'nouveau prix en cours');
      // Tours (société 2) n'a pas de prix : le coût prend celui de la société 1 (v20.415, « mêmes prix qu'à Veigné »)
      const soc2 = await page.evaluate(() => [FTC.coutMatieres({ mats, prix: pa, societe: 'societe_2' }).kg('ing_farine'), FTC.coutMatieres({ mats, prix: pa, societe: 'societe_1' }).kg('ing_farine')]);
      assert(soc2[0] != null && Math.abs(soc2[0] - soc2[1]) < 1e-9, 'Tours = prix de la société 1 ' + JSON.stringify(soc2));
      // coût de la recette : farine 1 kg × 1 + eau 0 + levain 0,1 × 0,5 + beurre 0,5 × 8 = 5,05 € pour 2 kg
      await page.evaluate(() => { ftTab('rec'); recOpen('r_pate'); });
      const c = await page.locator('#edCout').innerText();
      assert(c.includes('5,05 € HT') && c.includes('2,53 € / kg'), c);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Prix d\'achat — import Excel : aperçu (nom ou code fournisseur, société, sac de 25 kg, prix au kg), noms inconnus signalés, prix identiques ignorés',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => { ftTab('pa'); });
      const plan = await page.evaluate(() => {
        paImp = paAnalyse([
          ['Matière', 'Société', 'Prix HT', 'Quantité', 'Unité', 'Fournisseur', 'Date'],
          ['farine t65', 'Société 1', 20, 25, 'kg', '', '05/01/2026'],      // identique : ignoré
          ['Pommes', 'Tours', 30, 10, 'kg', 'Primeur', '13/12/2026'],      // nouveau, société 2
          ['', '', '', '', '', '', ''],
          ['Chocolat 70 %', '1', 12, 1, 'kg', '', ''],                       // inconnu
        ]);
        renderPaImp();
        const p2 = paAnalyse([['Code', 'Désignation', 'Prix au kg'], ['B123', 'BEURRE DOUX 82%', 9.6]]);
        return { n: paImp.lignes.length, inch: paImp.inchanges, inc: paImp.inconnues, l: paImp.lignes[0] && paImp.lignes[0].row, p2: p2.lignes.map((x) => x.row) };
      });
      assert(plan.n === 1 && plan.inch === 1 && plan.inc[0] === 'Chocolat 70 %', JSON.stringify(plan));
      assert(plan.l.societe === 'societe_2' && plan.l.ingredient_id === 'ing_pomme' && plan.l.fournisseur === 'Primeur' && plan.l.date_effet === '2026-12-13', JSON.stringify(plan.l));
      assert(plan.p2.length === 1 && plan.p2[0].ingredient_id === 'ing_beurre' && plan.p2[0].prix === 9.6 && plan.p2[0].unite === 'kg', 'code fournisseur + prix au kg : ' + JSON.stringify(plan.p2));
      const ap = await page.locator('#paImpRes').innerText();
      assert(ap.includes('pas trouvé') && ap.includes('Chocolat 70 %') && ap.includes('identiques'), ap);
      await page.evaluate(async () => { await paImpAppliquer(); });
      const n = await page.evaluate(() => window.__mockDB.ft_prix_achat.filter((r) => r.societe === 'societe_2').length);
      assert(n === 1, 'importé');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Marges — Veigné : coût matière (pièce = grammes de la recette), HT avec la TVA de la famille, rendement des pommes ; Tours : prix du relevé 🤝 ; TVA réglable',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => { ftSetSite('veigne'); ftTab('mg'); });
      const r = await page.evaluate(() => {
        const o = {}; mgRows().forEach((x) => { o[x.p.id] = { etat: x.etat, cout: x.cout, ht: x.ht, pct: x.pct, src: x.source }; }); return o;
      });
      // croissant : 50 g de pâte à (0,8 + 0,04 + 4) / 2 = 2,42 €/kg → 0,121 € ; HT = 1,40 / 1,055 = 1,327 → 9 %
      assert(Math.abs(r.vp_crb.cout - 0.121) < 1e-6 && Math.abs(r.vp_crb.ht - 1.4 / 1.055) < 1e-6 && r.vp_crb.etat === 'ok', JSON.stringify(r.vp_crb));
      assert(r.vp_tpo.etat === 'incomplet' && r.vp_nc.etat === 'sanscompo', JSON.stringify(r));
      const txt = await page.locator('#mgList').innerText();
      if (process.env.LBDD_SHOT) { await page.setViewportSize({ width: 820, height: 1100 }); await page.screenshot({ path: process.env.LBDD_SHOT, fullPage: true }); }
      assert(txt.includes('Croissant pur beurre') && txt.includes('9 %') && txt.includes('pas de composition') && txt.includes('1 prix manquant'), txt);
      // v20.408 : vert ≤ 25 %, orange ≤ 40 %, rouge au-delà ; filtre « 🔴 Pas rentables »
      const coul = await page.evaluate(() => [mgCoulPct(25), mgCoulPct(26), mgCoulPct(40), mgCoulPct(41)]);
      assert(coul.join() === 'var(--green),var(--orange),var(--orange),var(--red)', coul.join());
      await page.evaluate(() => { mgFiltre = 'rouge'; renderMg(); });
      const rouge = await page.locator('#mgList').innerText();
      assert(!rouge.includes('Croissant pur beurre') && (await page.locator('#main').innerText()).includes('🔴 Pas rentables (0)'), rouge);
      await page.evaluate(() => { mgFiltre = ''; renderMg(); });
      // pommes 2 € / kg, rendement 80 % → 2,50 €/kg utilisable → 0,25 € la tarte
      await page.evaluate(async () => { await supa.from('ft_prix_achat').insert({ societe: 'societe_1', ingredient_id: 'ing_pomme', prix: 2, qte: 1, unite: 'kg', date_effet: '2026-12-13' }); await paRecharger(); });
      const tpo = await page.evaluate(() => mgCalc(prods.find((p) => p.id === 'vp_tpo'), 'veigne'));
      assert(tpo.etat === 'ok' && Math.abs(tpo.cout - 0.25) < 1e-6, JSON.stringify({ e: tpo.etat, c: tpo.cout }));
      // TVA 10 % sur la viennoiserie
      await page.evaluate(async () => { await tvaSet('viennoiserie', '10'); });
      const tv = await page.evaluate(() => ({ db: window.__mockDB.ft_tva, ht: mgCalc(prods.find((p) => p.id === 'vp_crb'), 'veigne').ht }));
      assert(tv.db.some((x) => x.famille === 'viennoiserie' && x.tva_pct === 10) && Math.abs(tv.ht - 1.4 / 1.1) < 1e-6, JSON.stringify(tv));
      // Tours : croissant livré par le Local (société 1) → prix du relevé 1,40 × 0,6 = 0,84 TTC / 1,055 HT
      await page.evaluate(() => { ftSetSite('tours'); });
      const t = await page.evaluate(() => mgCalc(prods.find((p) => p.id === 'vp_crb'), 'tours'));
      assert(t.source === 'releve' && Math.abs(t.cout - 0.84 / 1.055) < 1e-6, JSON.stringify({ s: t.source, c: t.cout }));
      await page.evaluate(() => { mgDetail('vp_crb'); });
      const d = await page.locator('#ovb').innerText();
      assert(d.includes('prix du relevé') && d.includes('remise 40 %'), d);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
