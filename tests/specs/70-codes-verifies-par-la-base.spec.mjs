/* ============================================================
   v20.373 — Codes vérifiés par la base (Phil, 12/12/2026 : « Oui, 6 chiffres », « code-la »).
   Le code maître / BackOffice était écrit en clair dans l'app (fichier public) : plus aucun code dans le
   code source ; les lignes master / backoffice de boutique_codes ne se lisent que depuis les comptes
   master / backoffice ; le code maître se vérifie par la base (lbdd_code_ok) ; BackOffice → Codes impose
   6 chiffres, pas évidents, pas déjà pris ; Fabrication accepte 6 chiffres et le code maître caché.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparePage, gotoApp, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const T = TENANT_ID;
const MAITRE = '531864';

function dbCodes() {
  const db = makeDB();
  db.boutique_codes = [
    { tenant_id: T, boutique_id: 'veigne', code: '1111' },
    { tenant_id: T, boutique_id: 'local', code: '7777' },
    { tenant_id: T, boutique_id: 'master', code: MAITRE },
    { tenant_id: T, boutique_id: 'backoffice', code: '908172' },
  ];
  return db;
}
const taper = async (page, code) => { for (const d of code) await page.evaluate((x) => codeKey(x), d); await page.evaluate(() => codeSubmit()); };

export const tests = [
  {
    name: 'Codes — aucun code écrit dans l\'app ni dans Fabrication (l\'ancien code public a disparu du source)',
    fn: async () => {
      for (const f of ['index-cloud-test.html', 'fabrication.html', 'pro.html']) {
        const src = fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
        assert(!src.includes('2412'), f + ' ne doit plus contenir l\'ancien code');
        assert(!src.includes('BACKOFFICE_PIN'), f + ' : plus de constante BACKOFFICE_PIN');
      }
    },
  },
  {
    name: 'Codes — connectée à Veigné, la tablette ne lit pas le code maître ; il ouvre quand même Stock Pât. (vérifié par la base), un mauvais code est refusé',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbCodes() });
      await gotoApp(page);
      await page.evaluate(() => { enterBoutique('veigne'); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '1111');
      await page.waitForFunction(() => currentBoutique === 'veigne', null, { timeout: 5000 });
      await page.evaluate(() => loadBoutiqueCodes());
      const lus = await page.evaluate(() => Object.keys(boutiqueCodes).sort().join(','));
      assert(!lus.includes('master') && !lus.includes('backoffice'), 'master / backoffice invisibles depuis Veigné : ' + lus);
      await page.evaluate(() => { setVue('stock_pat'); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '123456');
      await page.waitForFunction(() => document.getElementById('code-error').style.display === 'block');
      assert(!(await page.evaluate(() => stockPatUnlocked)), 'mauvais code refusé');
      await taper(page, MAITRE);
      await page.waitForFunction(() => stockPatUnlocked === true, null, { timeout: 5000 });
      await page.close();
    },
  },
  {
    name: 'Codes — BackOffice → Codes : ligne BackOffice, 6 chiffres obligatoires, codes évidents et doublons refusés, un bon code enregistré',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbCodes() });
      await gotoApp(page);
      await page.evaluate(() => { openBackOfficePin(); });
      await page.waitForSelector('#code-overlay', { state: 'visible' });
      await taper(page, '908172');
      await page.waitForFunction(() => currentBoutique === 'backoffice', null, { timeout: 5000 });
      const vus = await page.evaluate(() => Object.keys(boutiqueCodes).sort().join(','));
      assert(vus.includes('master') && vus.includes('backoffice'), 'le BackOffice lit tous les codes : ' + vus);
      const r = await page.evaluate(() => ({
        quatre: codeTropFaible('4821', 'veigne'), memes: codeTropFaible('111111', 'veigne'), suite: codeTropFaible('123456', 'veigne'),
        envers: codeTropFaible('987654', 'veigne'), motif: codeTropFaible('121212', 'veigne'), doublon: codeTropFaible('908172', 'veigne'),
        bon: codeTropFaible('604917', 'veigne'),
      }));
      assert(r.quatre && r.memes && r.suite && r.envers && r.motif && r.doublon, 'codes faibles refusés : ' + JSON.stringify(r));
      assert(r.bon === null, 'un bon code passe');
      // v20.394 — même code permis entre boutiques ; jamais entre une boutique et le BackOffice / maître ; BackOffice = maître permis
      const r2 = await page.evaluate(() => { boutiqueCodes.tours = '604917'; return {
        deuxBoutiques: codeTropFaible('604917', 'veigne'), boEgalBoutique: codeTropFaible('604917', 'backoffice'),
        maitreEgalBoutique: codeTropFaible('604917', 'master'), boEgalMaitre: codeTropFaible(boutiqueCodes.master, 'backoffice') }; });
      assert(r2.deuxBoutiques === null, 'Veigné peut avoir le code de Tours');
      assert(r2.boEgalBoutique && r2.maitreEgalBoutique, 'BackOffice / maître = code boutique refusé : ' + JSON.stringify(r2));
      assert(r2.boEgalMaitre === null, 'BackOffice = code maître permis');
      await page.evaluate(() => { delete boutiqueCodes.tours; });
      await page.evaluate(() => { renderAccessCodes(); });
      assert(await page.locator('input[data-code-bid="backoffice"]').count() === 1, 'ligne BackOffice présente');
      await page.evaluate(() => { const el = document.querySelector('input[data-code-bid="veigne"]'); el.value = '123456'; saveAccessCode(el); });
      await page.waitForTimeout(200);
      let code = await page.evaluate(() => window.__mockDB.boutique_codes.find((c) => c.boutique_id === 'veigne').code);
      assert(code === '1111', 'code évident pas enregistré');
      await page.evaluate(async () => { const el = document.querySelector('input[data-code-bid="veigne"]'); el.value = '604917'; await saveAccessCode(el); });
      code = await page.evaluate(() => window.__mockDB.boutique_codes.find((c) => c.boutique_id === 'veigne').code);
      assert(code === '604917', 'bon code enregistré');
      await page.close();
    },
  },
  {
    name: 'Codes — Fabrication : le code maître (caché de la liste) déverrouille au 6e chiffre, un mauvais code à 6 chiffres est refusé, ✓ valide un code à 4 chiffres',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbCodes() });
      await page.goto('http://127.0.0.1:8787/fabrication.html');
      await page.waitForFunction(() => typeof pinKey === 'function' && typeof fabCodeBoutique === 'function');
      await page.waitForTimeout(500);
      const liste = await page.evaluate(() => _pinCodes.slice().sort().join(','));
      assert(!liste.includes(MAITRE), 'le code maître n\'est pas dans la liste lue : ' + liste);
      for (const d of '123457') await page.evaluate((x) => pinKey(x), d);
      await page.waitForFunction(() => document.getElementById('pinErr').textContent === 'Code incorrect', null, { timeout: 5000 });
      assert(!(await page.evaluate(() => document.getElementById('pinov').classList.contains('hidden'))), 'mauvais code : toujours verrouillé');
      for (const d of MAITRE) await page.evaluate((x) => pinKey(x), d);
      await page.waitForFunction(() => document.getElementById('pinov').classList.contains('hidden'), null, { timeout: 5000 });
      assert((await page.evaluate((m) => _codeToBoutique[m], MAITRE)) === 'master', 'code reconnu comme maître');
      await page.close();
      // ✓ : un ancien code maître à 4 chiffres (transition) se valide avec la touche ✓
      const db = dbCodes(); db.boutique_codes.find((c) => c.boutique_id === 'master').code = '4826';
      const p2 = await preparePage(ctx, { db });
      await p2.goto('http://127.0.0.1:8787/fabrication.html');
      await p2.waitForFunction(() => typeof pinKey === 'function');
      await p2.waitForTimeout(500);
      for (const d of '4826') await p2.evaluate((x) => pinKey(x), d);
      await p2.waitForTimeout(200);
      assert(!(await p2.evaluate(() => document.getElementById('pinov').classList.contains('hidden'))), 'pas de validation avant ✓');
      await p2.evaluate(() => pinKey('ok'));
      await p2.waitForFunction(() => document.getElementById('pinov').classList.contains('hidden'), null, { timeout: 5000 });
      await p2.close();
    },
  },
  {
    name: 'Codes — v20.394 : un même code pour Veigné et Tours → Fabrication demande « Quel site ? », le site choisi est gardé',
    fn: async (ctx) => {
      const db = dbCodes();
      db.boutique_codes.find((c) => c.boutique_id === 'veigne').code = '604917';
      db.boutique_codes.push({ tenant_id: T, boutique_id: 'tours', code: '604917' });
      const page = await preparePage(ctx, { db });
      await page.goto('http://127.0.0.1:8787/fabrication.html');
      await page.waitForFunction(() => typeof pinKey === 'function' && typeof fabCodeSites === 'function');
      await page.waitForTimeout(500);
      for (const d of '604917') await page.evaluate((x) => pinKey(x), d);
      await page.waitForSelector('.pin-site', { timeout: 5000 });
      const choix = await page.evaluate(() => [...document.querySelectorAll('.pin-site')].map((b) => b.textContent).join(','));
      assert(choix === 'Veigné,Tours', 'les deux sites proposés : ' + choix);
      assert(!(await page.evaluate(() => document.getElementById('pinov').classList.contains('hidden'))), 'pas encore ouvert');
      await page.evaluate(() => pinSiteChoisi('tours'));
      await page.waitForFunction(() => document.getElementById('pinov').classList.contains('hidden'), null, { timeout: 5000 });
      assert((await page.evaluate(() => _lockedSite)) === 'tours', 'verrouillé sur Tours');
      assert((await page.evaluate(() => localStorage.getItem('fabUnlockBoutique'))) === 'tours', 'site retenu sur la tablette');
      // un code propre à un seul site s'ouvre sans question
      await page.evaluate(() => pinLogout());
      for (const d of '7777') await page.evaluate((x) => pinKey(x), d);
      await page.waitForFunction(() => document.getElementById('pinov').classList.contains('hidden'), null, { timeout: 5000 });
      assert((await page.evaluate(() => _lockedSite)) === 'local', 'code du Local : ouvert directement');
      await page.close();
    },
  },
];
