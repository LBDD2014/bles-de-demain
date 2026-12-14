/* ============================================================
   v20.393 — Page « Allergènes » d'Élodie (allergenes.html). Phil, 14/12/2026 : « si je veux lui donner un accès pour
   les allergènes », « Oui, fais A ». Son code (ligne 'allergenes' de boutique_codes) n'ouvre que cette page ; la page
   ne parle à la base que par allergenes_page_liste / allergenes_page_enregistrer.
   ============================================================ */
import { preparePage, gotoApp, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID as T } from '../helpers/fixtures.mjs';

const CODE = '482915';

function db() {
  const d = makeDB();
  d.boutique_codes.push({ tenant_id: T, boutique_id: 'allergenes', code: CODE });
  d.products.push(
    { id: 'al_eclair', tenant_id: T, name: 'Éclair Café', category: 'patisserie_petits', actif: true, usage: 'both', supply_by_boutique: '{}' },
    { id: 'al_pain', tenant_id: T, name: 'Pain Sarrasin', category: 'pains', actif: true, usage: 'ventes', supply_by_boutique: '{}' },
    { id: 'al_reassort', tenant_id: T, name: 'Fond de tarte (réassort)', category: 'patisserie_petits', actif: true, usage: 'reappro', supply_by_boutique: '{}' },
  );
  d.ft_produits = [{ product_id: 'al_eclair', allergenes: ['gluten', 'oeufs', 'lait'], allergenes_source: 'catalogue' }];
  return d;
}

async function ouvrir(ctx, base) {
  const page = await preparePage(ctx, { db: base || db() });
  await page.goto('http://127.0.0.1:8787/allergenes.html');
  return page;
}
async function entrer(page, code) {
  await page.waitForSelector('#code');
  await page.fill('#code', code);
  await page.click('#b-entrer');
}

export const tests = [
  {
    name: 'Allergènes — mauvais code refusé, bon code = produits vendus seulement',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await entrer(page, '111111');
      await page.waitForFunction(() => (document.getElementById('err') || {}).textContent === 'Code refusé.');
      await entrer(page, CODE);
      await page.waitForSelector('.ligne');
      const r = await page.evaluate(() => ({
        noms: Array.from(document.querySelectorAll('.ligne .nom')).map((e) => e.textContent),
        eclair: Array.from(document.querySelectorAll('.ligne')).find((e) => e.textContent.includes('Éclair')).textContent,
        pain: Array.from(document.querySelectorAll('.ligne')).find((e) => e.textContent.includes('Sarrasin')).textContent,
        memo: localStorage.getItem('lbdd_allergenes_code'),
      }));
      assert(!r.noms.some((n) => n.includes('réassort')), `une fiche réassort ne doit pas apparaître : ${r.noms}`);
      assert(r.eclair.includes('Gluten') && r.eclair.includes('Œufs') && r.eclair.includes('Lait'), `éclair : ${r.eclair}`);
      assert(r.pain.includes('pas renseigné'), `pain sans allergènes : ${r.pain}`);
      assert(r.memo === CODE, 'le code doit être retenu sur le téléphone');
      await page.close();
    },
  },
  {
    name: 'Allergènes — cocher puis enregistrer écrit le produit (et rien d\'autre), journal gardé, code retenu',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await entrer(page, CODE);
      await page.waitForSelector('.ligne');
      await page.click('.puce.orange');   // « Pas renseignés »
      await page.click('.ligne[data-id="al_pain"]');
      await page.waitForSelector('.feuille');
      for (const nom of ['Gluten', 'Sésame']) await page.click(`.al:text-is("${nom}")`);
      await page.click('#b-enr');
      await page.waitForFunction(() => !document.getElementById('voile'));
      const r = await page.evaluate(() => ({
        fp: window.__mockDB.ft_produits.find((x) => x.product_id === 'al_pain'),
        journal: window.__mockDB.ft_allergenes_journal,
        ecritures: window.__mockLog.filter((l) => l.action === 'insert' || l.action === 'update' || l.action === 'upsert').map((l) => l.table),
        ligne: document.querySelector('.ligne') ? document.body.textContent : '',
      }));
      assert(JSON.stringify(r.fp.allergenes) === '["gluten","sesame"]', `allergènes enregistrés : ${JSON.stringify(r.fp)}`);
      assert(r.fp.allergenes_source === 'page_allergenes', `source : ${r.fp.allergenes_source}`);
      assert(r.journal && r.journal.length === 1 && r.journal[0].avant === null, `journal : ${JSON.stringify(r.journal)}`);
      assert(r.ecritures.length === 0, `la page ne doit écrire dans aucune table directement : ${r.ecritures}`);
      // la liste se met à jour tout de suite (filtre « Tous » : le pain n'est plus « pas renseigné »)
      await page.click('.puce:text-is("Tous")');
      const pain = await page.evaluate(() => Array.from(document.querySelectorAll('.ligne')).find((e) => e.textContent.includes('Sarrasin')).textContent);
      assert(pain.includes('Gluten') && pain.includes('Sésame'), `liste après enregistrement : ${pain}`);
      assert(await page.evaluate(() => localStorage.getItem('lbdd_allergenes_code')) === CODE, 'code retenu');
      await page.close();
    },
  },
  {
    name: 'Allergènes — code changé par Phil : la page redemande le code',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await entrer(page, CODE);
      await page.waitForSelector('.ligne');
      await page.evaluate(() => { window.__mockDB.boutique_codes.find((r) => r.boutique_id === 'allergenes').code = '739204'; });
      await page.click('.ligne[data-id="al_eclair"]');
      await page.click('.al:text-is("Soja")');
      await page.click('#b-enr');
      await page.waitForFunction(() => ((document.getElementById('err') || {}).textContent || '').includes('retape'));
      const r = await page.evaluate(() => ({ memo: localStorage.getItem('lbdd_allergenes_code'), fp: window.__mockDB.ft_produits.find((x) => x.product_id === 'al_eclair') }));
      assert(r.memo === null, 'le code oublié sur le téléphone');
      assert(!r.fp.allergenes.includes('soja'), 'rien enregistré avec l\'ancien code');
      await page.close();
    },
  },
  {
    name: 'BackOffice → Codes : ligne « Page Allergènes » avec le lien à envoyer',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      const r = await page.evaluate(() => { currentBoutique = 'backoffice'; renderAccessCodes(); return document.getElementById('main-content').textContent; });
      assert(r.includes('Page Allergènes') && r.includes('allergenes.html'), 'ligne et lien attendus');
      await page.close();
    },
  },
];
