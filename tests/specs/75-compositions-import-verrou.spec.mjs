/* ============================================================
   v20.378 (Phil, 13/12/2026 : « A puis B ») —
   A. Fiches → 🥐 Produits vendus : import / export Excel des compositions (une ligne par composant, grammes par pièce,
      étiquette facultative), aperçu avant d'écrire, même produit = composition remplacée, erreurs = produit pas touché.
   B. BackOffice → Codes : « Prêt pour le verrou ? » (codes obligatoires à 6 chiffres solides, chefs facultatifs).
   ============================================================ */
import { preparePage, gotoApp, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }, { tenant_id: T, boutique_id: 'veigne', code: '1111' },
    { tenant_id: T, boutique_id: 'master', code: '531864' }];
  d.ft_sites = [];
  d.fab_ingredients = [
    { id: 'ing_pomme', nom: 'Pommes', categorie: 'fruits', unite: 'kg', actif: true, allergenes: [] },
    { id: 'ing_sucre', nom: 'Sucre', categorie: 'sucre', unite: 'kg', actif: true, allergenes: [] },
  ];
  d.ft_recettes = [{ id: 'r_brisee', nom: 'Pâte brisée', famille: 'patisserie', rendement: 1, unite: 'kg', site: null, parent_id: null, actif: true }];
  d.ft_lignes = [{ id: 'l1', recette_id: 'r_brisee', ingredient_id: 'ing_sucre', quantite: 1, unite: 'kg', position: 1 }];
  d.products.push(
    { id: 'vp_tpo', tenant_id: T, name: 'Tarte pommes', category: 'patisserie_petits', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_ch', tenant_id: T, name: 'Chausson', category: 'viennoiserie', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } },
    { id: 'vp_x', tenant_id: T, name: 'Flan', category: 'patisserie_petits', unit: 'pièce', usage: 'ventes', actif: true, supply_by_boutique: { veigne: 'on_site' } });
  d.ft_compositions = [{ id: 'old', product_id: 'vp_ch', ingredient_id: 'ing_sucre', grammes: 5, position: 1 }];
  d.ft_produits = [];
  d.ft_prix_achat = []; d.ft_tva = [];
  return d;
}

export const tests = [
  {
    name: 'Compositions — import Excel : aperçu, nouvelle / remplacée / étiquette seule, nom ou code, erreurs = produit pas touché ; export pré-rempli',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await page.goto('http://127.0.0.1:8787/fiches.html');
      await page.waitForSelector('#code');
      await page.fill('#code', '908172');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
      await page.evaluate(() => { ftTab('pv'); });
      const plan = await page.evaluate(() => {
        coPlan = coAnalyse([
          ['Code', 'Produit', 'Composant', 'Grammes', 'Nom étiquette', 'Poids net (g)', 'DLC (jours)', 'Conservation'],
          ['vp_tpo', 'Tarte pommes', 'pâte brisée', 60, 'Tartelette aux pommes', 120, 2, 'À conserver au frais (0 à 4 °C)'],
          ['vp_tpo', 'Tarte pommes', 'Pommes', 60, '', '', '', ''],
          ['', 'chausson', 'Pommes', 40, '', '', '', ''],          // trouvé par le nom, remplace l'ancienne
          ['vp_x', 'Flan', '', '', 'Flan pâtissier', '', '', ''],  // étiquette seule
          ['vp_inconnu', 'Truc', 'Pommes', 10, '', '', '', ''],
          ['vp_x', 'Flan', 'Crème mystère', 50, '', '', '', ''],    // erreur : le flan garde son étiquette, pas de composition
        ]);
        renderCoPlan();
        return coPlan.prods.map((e) => ({ id: e.p.id, n: e.c.length, f: !!e.f, r: e.remplace })).sort((a, b) => a.id.localeCompare(b.id));
      });
      assert(JSON.stringify(plan) === JSON.stringify([{ id: 'vp_ch', n: 1, f: false, r: true }, { id: 'vp_tpo', n: 2, f: true, r: false }, { id: 'vp_x', n: 0, f: true, r: false }]), JSON.stringify(plan));
      const ap = await page.locator('#coRes').innerText();
      assert(ap.includes('remplacée') && ap.includes('Truc') && ap.includes('Crème mystère') && ap.includes('Importer (3 produits)'), ap);
      await page.evaluate(async () => { await coAppliquer(); });
      const r = await page.evaluate(() => ({ c: window.__mockDB.ft_compositions.map((x) => x.product_id + ':' + (x.recette_id || x.ingredient_id) + ':' + x.grammes).sort(),
        f: window.__mockDB.ft_produits.map((x) => x.product_id + ':' + x.denomination + ':' + (x.poids_net_g || '') + ':' + (x.dlc_jours || '')).sort() }));
      assert(JSON.stringify(r.c) === JSON.stringify(['vp_ch:ing_pomme:40', 'vp_tpo:ing_pomme:60', 'vp_tpo:r_brisee:60']), JSON.stringify(r.c));
      assert(JSON.stringify(r.f) === JSON.stringify(['vp_tpo:Tartelette aux pommes:120:2', 'vp_x:Flan pâtissier::']), JSON.stringify(r.f));
      // export : une ligne par composant, une ligne vide pour un produit sans composition
      const rows = await page.evaluate(() => { let got = null; const w = window.XLSX;
        window.XLSX = { utils: { book_new: () => ({ S: {} }), aoa_to_sheet: (a) => a, book_append_sheet: (wb, sh, n) => { wb.S[n] = sh; } }, writeFile: (wb) => { got = wb.S.Compositions; } };
        coExport(); window.XLSX = w; return got; });
      assert(rows[0].join('|') === 'Code|Produit|Composant|Grammes|Nom étiquette|Poids net (g)|DLC (jours)|Conservation', rows[0].join('|'));
      assert(rows.some((x) => x[0] === 'vp_tpo' && x[2] === 'Pâte brisée' && x[3] === 60 && x[4] === 'Tartelette aux pommes'), 'compo exportée');
      assert(rows.some((x) => x[0] === 'vp_x' && !x[2]), 'produit sans composition présent');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Codes — « Prêt pour le verrou ? » : 4 chiffres / pas réglé en orange, chefs facultatifs, tout vert quand les 8 codes sont à 6 chiffres',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await page.evaluate(async () => { await loadBoutiqueCodes(); Object.assign(boutiqueCodes, { backoffice: '908172', master: '531864' }); renderAccessCodes(); });
      let t = await page.locator('#verrou-pret').innerText();
      assert(t.includes('Pas encore') && t.includes('Veigné · encore à 4 chiffres') && t.includes('Tours · pas réglé') && t.includes('Chef pâtissier · pas réglé (facultatif)') && t.includes('BackOffice · 6 chiffres ✓'), t);
      await page.evaluate(() => { Object.assign(boutiqueCodes, { local: '604917', veigne: '715028', tours: '826139', 'saint-avertin': '937240', livreur: '148351', marche: '259462' }); document.getElementById('verrou-pret').innerHTML = verrouPretHtml(); });
      t = await page.locator('#verrou-pret').innerText();
      assert(t.includes('tous les codes sont à 6 chiffres') && !t.includes('✗'), t);
      await page.close();
    },
  },
];
