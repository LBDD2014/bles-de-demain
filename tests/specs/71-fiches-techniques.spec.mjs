/* ============================================================
   v20.374 — Fiches techniques, étape 1 (Phil, 12/12/2026 : « Oui, option A »).
   Page fiches.html : matières (allergènes, rendement), recettes de référence copiées de Fabrication,
   versions par boutique (Adapter / Revenir / devient la référence), allergènes calculés (sous-recettes
   comprises), quantités recalculées, import Excel (aperçu puis écriture). Fabrication ne voit pas les
   matières créées dans les fiches. Page réservée au BackOffice / maître.
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }, { tenant_id: T, boutique_id: 'veigne', code: '1111' }];
  d.fab_ingredients = [
    { id: 'ing_t80', nom: 'Farine T80 Bio', categorie: 'farine', unite: 'kg', bio: true, actif: true, fiches_seul: false, allergenes: null },
    { id: 'ing_eau', nom: 'Eau', categorie: 'eau', unite: 'L', bio: false, actif: true, fiches_seul: false, allergenes: [] },
    { id: 'ing_beurre', nom: 'Beurre doux', categorie: 'beurre', unite: 'kg', bio: false, actif: true, fiches_seul: false, allergenes: ['lait'] },
    { id: 'ft_noisette', nom: 'Poudre de noisette', categorie: 'fruits secs', unite: 'kg', bio: false, actif: true, fiches_seul: true, allergenes: ['fruits_coque'] },
  ];
  d.fab_recettes = [{ id: 7, produit_id: 'p_trad', rendement_base: 1, unite_base: 'kg de farine', actif: true }];
  d.fab_recette_lignes = [{ id: 1, recette_id: 7, ingredient_id: 'ing_t80', quantite: 1, unite: 'kg' }, { id: 2, recette_id: 7, ingredient_id: 'ing_eau', quantite: 0.7, unite: 'kg' }];
  d.ft_sites = [];
  d.ft_recettes = [
    { id: 'fab_7', tenant_id: T, nom: 'Tradition', famille: 'boulangerie', sous_cat: 'Pains', rendement: 1, unite: 'kg de farine', site: null, parent_id: null, fab_recette_id: 7, actif: true },
    { id: 'ft_praline', tenant_id: T, nom: 'Praliné maison', famille: 'patisserie', sous_cat: 'Bases', rendement: 1, unite: 'kg', site: null, parent_id: null, fab_recette_id: null, actif: true },
    { id: 'ft_paris', tenant_id: T, nom: 'Paris-Brest', famille: 'patisserie', sous_cat: 'Gâteaux', rendement: 8, unite: 'pièces', site: null, parent_id: null, fab_recette_id: null, actif: true },
  ];
  d.ft_lignes = [
    { id: 'fab_1', recette_id: 'fab_7', ingredient_id: 'ing_t80', quantite: 1, unite: 'kg', position: 1 },
    { id: 'fab_2', recette_id: 'fab_7', ingredient_id: 'ing_eau', quantite: 0.7, unite: 'kg', position: 2 },
    { id: 'l1', recette_id: 'ft_praline', ingredient_id: 'ft_noisette', quantite: 0.5, unite: 'kg', position: 1 },
    { id: 'l2', recette_id: 'ft_paris', ingredient_id: 'ing_beurre', quantite: 0.2, unite: 'kg', position: 1 },
    { id: 'l3', recette_id: 'ft_paris', sous_recette_id: 'ft_praline', quantite: 0.4, unite: 'kg', position: 2 },
  ];
  return d;
}
async function ouvrir(ctx, d) {
  const page = await preparePage(ctx, { db: d || db() });
  await page.goto('http://127.0.0.1:8787/fiches.html');
  await page.waitForSelector('#code');
  await page.fill('#code', '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex' && document.getElementById('recList'));
  return page;
}

export const tests = [
  {
    name: 'Fiches — code BackOffice demandé ; un code boutique est refusé ; la liste des recettes s\'affiche par famille, allergènes calculés (sous-recette comprise), ≠ Fabrication signalé',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await page.goto('http://127.0.0.1:8787/fiches.html');
      await page.waitForSelector('#code');
      await page.fill('#code', '1111');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => document.getElementById('lerr').textContent === 'Code incorrect');
      await page.fill('#code', '908172');
      await page.evaluate(() => ftLoginGo());
      await page.waitForFunction(() => !!document.getElementById('recList'));
      const txt = await page.locator('#recList').innerText();
      assert(txt.includes('Tradition') && txt.includes('Paris-Brest'), txt);
      const al = await page.evaluate(() => { const r = recAllergenes(recById('ft_paris'), ''); return [...r.al].sort().join(','); });
      assert(al === 'fruits_coque,lait', 'Paris-Brest : lait + fruits à coque (via le praliné) : ' + al);
      assert(txt.includes('allergènes') || txt.includes('à renseigner'), 'Tradition : farine pas renseignée');
      assert(!(await page.evaluate(() => ecartFab(recById('fab_7')).length)), 'copie identique à Fabrication');
      await page.evaluate(() => { lignes.find((l) => l.id === 'fab_2').quantite = 0.72; });
      assert((await page.evaluate(() => ecartFab(recById('fab_7')).length)) === 1, 'écart détecté');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Fiches — matière : suggestions d\'allergènes, enregistrement ; matière de Fabrication : nom non modifiable',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      assert((await page.evaluate(() => matSuggest({ nom: 'Farine T80 Bio' }).join(','))) === 'gluten');
      assert((await page.evaluate(() => matSuggest({ nom: 'Farine de sarrasin' }).join(','))) === '', 'sarrasin : pas de gluten');
      assert((await page.evaluate(() => matSuggest({ nom: 'Crème liquide' }).join(','))) === 'lait');
      await page.evaluate(() => { ftTab('mat'); matEdit('ing_t80'); });
      assert(await page.locator('#mNom').isDisabled(), 'nom d\'une matière de Fabrication non modifiable');
      await page.evaluate(async () => { matAcceptSug(); await matSave(); });
      const al = await page.evaluate(() => window.__mockDB.fab_ingredients.find((m) => m.id === 'ing_t80').allergenes);
      assert(JSON.stringify(al) === '["gluten"]', JSON.stringify(al));
      await page.evaluate(async () => { matEdit(null); matCur.nom = 'Pommes'; matCur.allergenes = []; matCur.rendement_pct = 80; await matSave(); });
      const p = await page.evaluate(() => window.__mockDB.fab_ingredients.find((m) => m.nom === 'Pommes'));
      assert(p && p.fiches_seul === true && p.rendement_pct === 80 && p.id.startsWith('ft_'), JSON.stringify(p));
      await page.close();
    },
  },
  {
    name: 'Fiches — Veigné adapte une recette sans toucher la référence ; Revenir efface sa version ; « devient la référence » remplace la référence',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => { ftSetSite('veigne'); recOpen('ft_paris'); });
      assert(!(await page.evaluate(() => edEditable())), 'Veigné sans version : lecture seule');
      await page.evaluate(async () => { await recAdapter(); });
      const v = await page.evaluate(() => window.__mockDB.ft_recettes.find((r) => r.parent_id === 'ft_paris' && r.site === 'veigne'));
      assert(v, 'version Veigné créée');
      await page.evaluate(async () => { ed.l[0].quantite = 0.25; await recSave(); });
      const q = await page.evaluate((id) => ({ v: window.__mockDB.ft_lignes.find((l) => l.recette_id === id && l.ingredient_id === 'ing_beurre').quantite, ref: window.__mockDB.ft_lignes.find((l) => l.id === 'l2').quantite }), v.id);
      assert(q.v === 0.25 && q.ref === 0.2, 'version modifiée, référence intacte : ' + JSON.stringify(q));
      const vue = await page.evaluate(() => effective(recById('ft_paris'), 'veigne').site);
      assert(vue === 'veigne');
      assert((await page.evaluate(() => effective(recById('ft_paris'), 'tours').site)) === null, 'Tours suit la référence');
      // devient la référence
      await page.evaluate(async () => { recOpen('ft_paris'); await recRemonter(); });
      const ref2 = await page.evaluate(() => window.__mockDB.ft_lignes.filter((l) => l.recette_id === 'ft_paris' && l.ingredient_id === 'ing_beurre').map((l) => l.quantite));
      assert(JSON.stringify(ref2) === '[0.25]', 'référence = version Veigné : ' + JSON.stringify(ref2));
      assert(!(await page.evaluate(() => window.__mockDB.ft_recettes.some((r) => r.parent_id === 'ft_paris'))), 'version Veigné effacée');
      // adapter puis revenir
      await page.evaluate(async () => { recOpen('ft_paris'); await recAdapter(); await recRevenir(); });
      assert(!(await page.evaluate(() => window.__mockDB.ft_recettes.some((r) => r.parent_id === 'ft_paris'))), 'revenir efface la version');
      await page.close();
    },
  },
  {
    name: 'Fiches — quantités recalculées pour une autre production ; nouvelle recette enregistrée',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => { recOpen('ft_paris'); ftScale = 16; renderEdLines(); });
      const sc = await page.locator('#edLines td.sc').allInnerTexts();
      assert(sc[0].startsWith('0,4') && sc[1].startsWith('0,8'), 'x2 : ' + sc.join(' | '));
      await page.evaluate(async () => { ftClose(); recNew(); ed.r.nom = 'Pâte sucrée'; ed.l.push({ ingredient_id: 'ing_beurre', quantite: 0.3, unite: 'kg' }); await recSave(); });
      const r = await page.evaluate(() => window.__mockDB.ft_recettes.find((x) => x.nom === 'Pâte sucrée'));
      assert(r && r.site === null && r.maj_par === 'backoffice', JSON.stringify(r));
      await page.close();
    },
  },
  {
    name: 'Fiches — import : aperçu (matières nouvelles / mises à jour, recettes nouvelles / remplacées, erreurs), puis écriture',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const plan = await page.evaluate(() => {
        const p = impAnalyse(
          [['Nom', 'Catégorie', 'Unité', 'Rendement %', 'Allergènes'], ['Crème liquide', 'laitier', 'L', '', 'Lait'], ['Eau', '', '', '', 'aucun'], ['Farine T80 Bio', '', '', '', 'gluten, truc']],
          [['Recette', 'Famille', 'Sous-catégorie', 'Rendement', 'Unité rendement', 'Boutique', 'Ingrédient', 'Quantité', 'Unité', 'Note', 'Procédé'],
            ['Chantilly', 'Pâtisserie', 'Bases', 1, 'kg', '', 'Crème liquide', 1, 'L', '', 'Fouetter'],
            ['Paris-Brest', 'Pâtisserie', 'Gâteaux', 8, 'pièces', '', 'Praliné maison', 0.5, 'kg', '', ''],
            ['Paris-Brest', '', '', '', '', '', 'Chantilly', 0.3, 'kg', '', ''],
            ['Chantilly', '', '', 1, 'kg', 'Veigné', 'Crème liquide', 1.1, 'L', '', ''],
            ['Tarte', 'Pâtisserie', '', 1, 'pièces', '', 'Licorne', 1, 'kg', '', '']]);
        window.__plan = p;
        return { nm: p.newMat.map((m) => m.nom), um: p.updMat.map((m) => m.nom), nr: p.newRec.map((g) => g.nom + (g.site ? '@' + g.site : '')), rr: p.replRec.map((g) => g.nom), e: p.errors.length };
      });
      assert(plan.nm.join() === 'Crème liquide', JSON.stringify(plan));
      assert(plan.um.sort().join() === 'Eau,Farine T80 Bio', JSON.stringify(plan));
      assert(plan.nr.sort().join() === 'Chantilly,Chantilly@veigne', JSON.stringify(plan));
      assert(plan.rr.join() === 'Paris-Brest', JSON.stringify(plan));
      assert(plan.e >= 3, 'allergène inconnu + Licorne + Tarte pas importée');
      await page.evaluate(async () => { ftTab('imp'); impPlan = window.__plan; renderImpPlan(); await impAppliquer(); });
      const res = await page.evaluate(() => {
        const D = window.__mockDB, ch = D.ft_recettes.find((r) => r.nom === 'Chantilly' && !r.site), chv = D.ft_recettes.find((r) => r.nom === 'Chantilly' && r.site === 'veigne');
        const pb = D.ft_lignes.filter((l) => l.recette_id === 'ft_paris');
        return { ch: !!ch, chv: chv && chv.parent_id === ch.id, pbSous: pb.filter((l) => l.sous_recette_id).map((l) => l.sous_recette_id).sort().join(), pbN: pb.length, creme: (D.fab_ingredients.find((m) => m.nom === 'Crème liquide') || {}).allergenes, tarte: D.ft_recettes.some((r) => r.nom === 'Tarte') };
      });
      assert(res.ch && res.chv, 'Chantilly + version Veigné : ' + JSON.stringify(res));
      assert(res.pbN === 2 && res.pbSous.includes('ft_praline'), 'Paris-Brest réécrit avec ses 2 sous-recettes : ' + JSON.stringify(res));
      assert(JSON.stringify(res.creme) === '["lait"]' && !res.tarte, JSON.stringify(res));
      await page.close();
    },
  },
  {
    name: 'Fiches — Fabrication n\'affiche pas les matières créées dans les fiches ; le BackOffice a l\'onglet 📒 Fiches',
    fn: async (ctx) => {
      const d = db();
      d.boutique_codes.push({ tenant_id: T, boutique_id: 'master', code: '9999' });
      const page = await preparePage(ctx, { db: d });
      await page.addInitScript(() => { try { localStorage.setItem('fabUnlockCode', '9999'); } catch (e) {} });
      await page.goto('http://127.0.0.1:8787/fabrication.html');
      await page.waitForFunction(() => typeof ingredients !== 'undefined' && ingredients.length > 0);
      const ids = await page.evaluate(() => ingredients.map((i) => i.id).sort().join(','));
      assert(!ids.includes('ft_noisette') && ids.includes('ing_t80'), ids);
      await page.goto('http://127.0.0.1:8787/index-cloud-test.html');
      await page.waitForFunction(() => typeof setVue === 'function');
      const ok = await page.evaluate(() => document.documentElement.innerHTML.includes("id: 'fiches_admin'") && document.documentElement.innerHTML.includes("location.href=\\'fiches.html\\'"));
      assert(ok, 'onglet Fiches + bouton vers fiches.html');
      await page.close();
    },
  },
];
