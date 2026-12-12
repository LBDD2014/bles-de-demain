/* ============================================================
   v20.368 — Garde-fou (Phil, 10/12/2026) : « pour sortir de sa page boutique on met le même code que pour accéder
   à sa boutique ». « Changer » (retour à l'accueil) et, dans le Récap du jour, regarder une autre boutique que la sienne
   demandent le code de la boutique (ou le code maître), à chaque fois / une fois par ouverture du récap.
   ============================================================ */
import { preparePage, gotoApp, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID, TEST_TODAY } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [
    { tenant_id: T, boutique_id: 'veigne', code: '1111' },
    { tenant_id: T, boutique_id: 'tours', code: '4444' },
    { tenant_id: T, boutique_id: 'master', code: '908172' },
    { tenant_id: T, boutique_id: 'backoffice', code: '908172' },
  ];
  d.special_orders = [
    { id: 't1', tenant_id: T, origin_shop: 'tours', production_shop: 'tours', customer_name: 'M. Tours', customer_phone: '0600000000', paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: '10:00', status: 'confirmee', notes: null },
  ];
  d.special_order_items = [{ id: 'i1', order_id: 't1', product_id: 'vt_trad', qty: 2, notes: null, tranche: false, position: 0 }];
  return d;
}
const taper = async (page, code) => { for (const d of code) await page.evaluate((x) => codeKey(x), d); await page.evaluate(() => codeSubmit()); };
const overlay = (page) => page.evaluate(() => document.getElementById('code-overlay').classList.contains('show'));
async function entrerVeigne(ctx) {
  const page = await preparePage(ctx, { db: db() });
  await gotoApp(page);
  await page.evaluate(() => { enterBoutique('veigne'); });
  await page.waitForSelector('#code-overlay', { state: 'visible' });
  await taper(page, '1111');
  await page.waitForFunction(() => currentBoutique === 'veigne', null, { timeout: 5000 });
  return page;
}

export const tests = [
  {
    name: 'Garde-fou — « Changer » demande le code de Veigné : Annuler = on reste, code d\'une autre boutique refusé, bon code (ou code maître) = accueil',
    fn: async (ctx) => {
      const page = await entrerVeigne(ctx);
      await page.evaluate(() => { changerBoutique(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      const titre = await page.evaluate(() => document.querySelector('#code-overlay .np-head').textContent);
      assert(/Quitter Veigné — code Veigné/.test(titre), 'titre : ' + titre);
      await page.evaluate(() => codeCancel());
      await page.waitForTimeout(150);
      assert((await page.evaluate(() => currentBoutique)) === 'veigne', 'Annuler : on reste à Veigné');
      await page.evaluate(() => { changerBoutique(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '4444');
      await page.waitForFunction(() => document.getElementById('code-error').style.display === 'block');
      assert((await page.evaluate(() => currentBoutique)) === 'veigne', 'code de Tours refusé');
      await taper(page, '1111');
      await page.waitForFunction(() => currentBoutique === null, null, { timeout: 5000 });
      // code maître
      await page.evaluate(() => { enterBoutique('veigne'); });
      await page.waitForFunction(() => currentBoutique === 'veigne', null, { timeout: 5000 });
      await page.evaluate(() => { changerBoutique(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '908172');
      await page.waitForFunction(() => currentBoutique === null, null, { timeout: 5000 });
      await page.close();
    },
  },
  {
    name: 'Garde-fou — Récap du jour : Tours / Les 3 demandent le code de Veigné une fois par ouverture ; Annuler = on reste sur Veigné ; sans code réglé, rien n\'est demandé',
    fn: async (ctx) => {
      const page = await entrerVeigne(ctx);
      await page.evaluate(async () => { await openRecapJour('special'); await new Promise((r) => setTimeout(r, 200)); recapSet('site', 'tours'); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await page.evaluate(() => codeCancel());
      await page.waitForTimeout(150);
      assert((await page.evaluate(() => recapJour.site)) === 'veigne', 'Annuler : récap de Veigné');
      await page.evaluate(() => recapSet('site', 'tours'));
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '1111');
      await page.waitForFunction(() => recapJour.site === 'tours' && document.querySelectorAll('#recap-jour-modal .rj-row').length === 1, null, { timeout: 5000 });
      await page.evaluate(async () => { recapSet('site', 'trois'); await new Promise((r) => setTimeout(r, 200)); });
      assert(!(await overlay(page)) && (await page.evaluate(() => recapJour.site)) === 'trois', 'une fois par ouverture : pas de second code');
      // revenir sur sa boutique : jamais de code ; rouvrir le récap : le code est redemandé
      await page.evaluate(async () => { closeRecapJour(); await openRecapJour('special'); recapSet('site', 'trois'); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await page.evaluate(() => codeCancel());
      await page.close();
      // sans code réglé (base de test par défaut) : rien demandé
      const d = db(); d.boutique_codes = [];
      const p2 = await preparePage(ctx, { db: d });
      await gotoApp(p2);
      await p2.evaluate(() => window.enterBoutique('veigne'));
      await p2.waitForFunction(() => currentBoutique === 'veigne', null, { timeout: 5000 });
      await p2.evaluate(async () => { await openRecapJour('special'); recapSet('site', 'tours'); await new Promise((r) => setTimeout(r, 200)); });
      assert(!(await overlay(p2)) && (await p2.evaluate(() => recapJour.site)) === 'tours', 'sans code : libre');
      await p2.close();
    },
  },
];
