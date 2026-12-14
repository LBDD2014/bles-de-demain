/* ============================================================
   v20.388-389 — Fabrication → Calculette (Phil, 14/12/2026) : « 1 bac de pain de mie, recette viennoise,
   1 bac = 8 kg de pâte » puis « le pain de mie se pétrit avec les burgers » : pain de mie, burger et hotdog
   (pâte viennoise) = une ligne, pétrin choisi sur le total.
   ============================================================ */
import { preparePage, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';

export const tests = [
  {
    name: 'Calculette — 1 bac de pain de mie = 8 kg de pâte viennoise, pétri avec les burgers sur une seule ligne',
    fn: async (ctx) => {
      const db = makeDB();
      db.boutique_codes = [{ tenant_id: TENANT_ID, boutique_id: 'master', code: '9999' }];
      const page = await preparePage(ctx, { db });
      await page.addInitScript(() => { try { localStorage.setItem('fabUnlockCode', '9999'); } catch (e) {} });
      await page.goto('http://127.0.0.1:8787/fabrication.html');
      await page.waitForFunction(() => typeof calcInit === 'function');
      await page.waitForTimeout(800);
      await page.evaluate(() => { show('calc'); calcInit(); });
      const rows = () => page.evaluate(() => [...document.querySelectorAll('#calcResults .calc-rr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
      await page.evaluate(() => calcBump('paindemie', 1));
      let r = await rows();
      assertEq(r.length, 1, 'une ligne');
      assert(/Pain de mie/.test(r[0]) && /1 bac · 8 kg de pâte/.test(r[0]) && /4,5|4\.5/.test(r[0]) && /au moins 5 kg/.test(r[0]), r[0]);
      // + 40 burgers (3,6 kg de pâte) : une seule ligne « Pâte viennoise »
      for (let i = 0; i < 40; i++) await page.evaluate(() => calcBump('burger', 1));
      r = await rows();
      assertEq(r.length, 1, 'pain de mie + burgers = une ligne : ' + JSON.stringify(r));
      assert(/Pâte viennoise/.test(r[0]) && /1 bac pain de mie \+ 40 pièces pain burger/.test(r[0]) && /11\.5|11,5/.test(r[0]) && /6,5|6\.5/.test(r[0]) && /Petit pétrin/.test(r[0]), r[0]);
      // un autre pain reste à part
      await page.evaluate(() => calcBump('tradition', 1));
      r = await rows();
      assertEq(r.length, 2, 'Tradition à part');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
