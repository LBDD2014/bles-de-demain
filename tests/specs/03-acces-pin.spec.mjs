/* ============================================================
   TESTS 03 — Contrôles d'accès
   PIN BackOffice et codes boutique.
   ============================================================ */
import { preparePage, gotoApp, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';

// v20.373 — le BackOffice a le même pavé que les boutiques ; plus aucun code écrit dans l'app
const BO = '908172';
function dbBO() { const db = makeDB(); db.boutique_codes = [{ tenant_id: TENANT_ID, boutique_id: 'backoffice', code: BO }, { tenant_id: TENANT_ID, boutique_id: 'master', code: '531864' }]; return db; }
async function tapPin(page, code) {
  for (const digit of code) await page.evaluate((d) => codeKey(d), digit);
  await page.evaluate(() => codeSubmit());
  await page.waitForTimeout(300);
}

export const tests = [
  {
    name: 'BackOffice : le bon code (réglé en base, plus écrit dans l\'app) ouvre le back office et sa session',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbBO() });
      await gotoApp(page);
      await page.evaluate(() => { openBackOfficePin(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await tapPin(page, BO);
      await page.waitForFunction(() => currentBoutique === 'backoffice', null, { timeout: 5000 });
      const header = await page.locator('#header-boutique').innerText();
      assert(header.toLowerCase().includes('back'), `header BackOffice attendu : "${header}"`);
    },
  },
  {
    name: 'BackOffice : un mauvais PIN est refusé',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbBO() });
      await gotoApp(page);
      await page.evaluate(() => { openBackOfficePin(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await tapPin(page, '2412');   // l'ancien code public ne passe plus
      const entered = await page.evaluate(() => currentBoutique);
      assert(entered !== 'backoffice', 'un mauvais PIN ne doit PAS ouvrir le back office');
      const errVisible = await page.locator('#code-error').isVisible();
      assert(errVisible, 'le message d\'erreur PIN doit s\'afficher');
    },
  },
  {
    name: 'Code boutique : si un code est configuré pour Veigné, l\'entrée directe est bloquée',
    fn: async (ctx) => {
      const db = makeDB();
      db.boutique_codes = [{ tenant_id: TENANT_ID, boutique_id: 'veigne', code: '1111' }];
      const page = await preparePage(ctx, { db });
      await gotoApp(page);
      await page.evaluate(() => { enterBoutique('veigne'); });
      await page.waitForSelector('#code-overlay', { state: 'visible', timeout: 5000 });
      const entered = await page.evaluate(() => currentBoutique);
      assert(entered !== 'veigne', 'sans code saisi, on ne doit pas être entré dans Veigné');
    },
  },
  {
    name: 'Code boutique : le code maître débloque aussi la boutique',
    fn: async (ctx) => {
      const db = makeDB();
      db.boutique_codes = [{ tenant_id: TENANT_ID, boutique_id: 'veigne', code: '1111' }, { tenant_id: TENANT_ID, boutique_id: 'master', code: '531864' }];
      const page = await preparePage(ctx, { db });
      await gotoApp(page);
      await page.evaluate(() => { enterBoutique('veigne'); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      for (const d of '531864') await page.evaluate((x) => codeKey(x), d);
      await page.evaluate(() => codeSubmit());
      await page.waitForFunction(() => currentBoutique === 'veigne', null, { timeout: 5000 });
      assert(true);
    },
  },
  {
    name: 'Sans aucun code configuré, les boutiques restent en accès libre',
    fn: async (ctx) => {
      const page = await preparePage(ctx); // fixtures : boutique_codes vide
      await gotoApp(page);
      await page.evaluate(() => enterBoutique('tours'));
      await page.waitForFunction(() => currentBoutique === 'tours', null, { timeout: 5000 });
      assert(true);
    },
  },
];
