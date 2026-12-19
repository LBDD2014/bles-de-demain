/* ============================================================
   v20.418 — Planning (Fabrication) : déplacer une ligne (Phil, 19/12/2026 :
   « le fruité, je ne peux pas le mettre où je veux avec les petites flèches »).
   · deux lignes à la même place (Fruité = Sarrasin = 12) : la flèche bouge quand même
   · appui long sur le nom = fenêtre : place dans le bandeau, bandeau, pâte, nom
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';

function lignes() {
  const L = (id, nom, unite, ordre, section, pate) => ({ id, nom, unite, ordre, section, pate, actif: true, site: 'local' });
  return [
    L(1, 'Tradition', 'kg', 1, 'pains', 'Tradition'),
    L(2, 'Maïs', 'bacs', 11, 'pains', 'Tradition'),
    L(3, 'Sarrazin', 'bacs', 12, 'pains', 'Tradition'),
    L(4, 'Fruité', 'bacs', 12, 'pains', 'Tradition'),
    L(5, 'Noix', 'bacs', 15, 'pains', 'Tradition'),
    L(6, 'Châtaigne', 'bacs', 16, 'speciaux', 'Châtaigne'),
    L(7, 'Baguette épeautre', 'bacs', 17, 'speciaux', 'Épeautre'),
  ];
}
async function ouvrir(ctx) {
  const db = makeDB();
  db.boutique_codes = [{ tenant_id: TENANT_ID, boutique_id: 'master', code: '9999' }];
  db.fab_planning_lignes = lignes();
  db.fab_planning_valeurs = [];
  const page = await preparePage(ctx, { db });
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.addInitScript(() => { try { localStorage.setItem('fabUnlockCode', '9999'); localStorage.removeItem('planHideEmpty'); } catch (e) {} });
  await page.goto('http://127.0.0.1:8787/fabrication.html');
  await page.waitForFunction(() => typeof planLoad === 'function');
  await page.waitForTimeout(800);
  await page.evaluate(async () => { planSite = 'local'; planWeekStart = '2026-07-20'; planHideEmpty = false; show('plan'); await planLoad(); planRender(); });
  await page.waitForFunction(() => document.querySelectorAll('#planTblWrap td.pname[data-plid]').length >= 7);
  return page;
}
const ordre = (page) => page.evaluate(() => [...document.querySelectorAll('#planTblWrap td.pname[data-plid]')].map((td) => td.textContent.replace(/↳|bacs|kg|sort de.*$/g, '').trim()));

export const tests = [
  {
    name: 'Planning — flèches : le Fruité monte et descend même à la même place que le Sarrasin',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const avant = await ordre(page);
      const iF = avant.indexOf('Fruité'), iS = avant.indexOf('Sarrazin');
      await page.evaluate(() => planMove(4, -1));
      await page.waitForTimeout(200);
      let o = await ordre(page);
      assert(o.indexOf('Fruité') === Math.min(iF, iS) - (iF < iS ? 1 : 0), 'Fruité doit monter : ' + o.join(', '));
      await page.evaluate(() => planMove(4, -1)); await page.evaluate(() => planMove(4, -1));
      await page.waitForTimeout(200);
      o = await ordre(page);
      assert(o[1] === 'Fruité', 'Fruité en tête des déclinaisons : ' + o.join(', '));
      await page.evaluate(() => planMove(4, 1));
      await page.waitForTimeout(200);
      o = await ordre(page);
      assert(o[2] === 'Fruité', 'Fruité redescend d\'une place : ' + o.join(', '));
    },
  },
  {
    name: 'Planning — appui long : fenêtre, « après Noix », puis changement de bandeau',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const td = page.locator('#planTblWrap td.pname[data-plid="4"]');
      const b = await td.boundingBox();
      await page.mouse.move(b.x + 20, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
      await page.waitForFunction(() => document.getElementById('ple_pos'));
      const h = await page.evaluate(() => ({ opts: [...document.getElementById('ple_pos').options].map((o) => o.textContent), hint: document.getElementById('ple_pos_hint').textContent }));
      assert(h.opts.some((t) => /après ↳ Noix/.test(t)), 'menu des places : ' + h.opts.join(' | '));
      assert(/sous la pâte « Tradition »/.test(h.hint), 'rappel de la pâte : ' + h.hint);
      await page.selectOption('#ple_pos', '5');
      await page.evaluate(() => planSaveLine(4));
      await page.waitForTimeout(300);
      let o = await ordre(page);
      assert(o.indexOf('Fruité') === o.indexOf('Noix') + 1, 'Fruité après Noix : ' + o.join(', '));
      // changer de bandeau : Spéciaux, sans pâte, en premier
      await page.evaluate(() => planEditLine(4));
      await page.selectOption('#ple_section', 'speciaux');
      await page.fill('#ple_pate', '');
      await page.dispatchEvent('#ple_pate', 'input');
      const sel = await page.evaluate(() => document.getElementById('ple_pos').value);
      assert(sel === 'first', 'nouveau bandeau : « En premier » par défaut, vu ' + sel);
      await page.selectOption('#ple_pos', '6');
      await page.evaluate(() => planSaveLine(4));
      await page.waitForTimeout(300);
      o = await ordre(page);
      assert(o.indexOf('Fruité') === o.indexOf('Châtaigne') + 1 && o.indexOf('Fruité') < o.indexOf('Baguette épeautre'), 'Fruité dans Spéciaux après Châtaigne : ' + o.join(', '));
    },
  },
];
