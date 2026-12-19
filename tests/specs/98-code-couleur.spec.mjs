/* ============================================================
   v20.425 — Un seul code couleur (Phil, 19/12/2026 : « je n'ai pas le même code couleur partout, je souhaite les mêmes »).
   🧺 marchés orange · ⭐ commandes doré · 🔪 rouge · 💼 pros bleu · Veigné violet · Tours vert · St-Avertin turquoise · gris.
   Prod. Boulangers : Amb. et 🔪 en pastilles cliquables (→ ligne de la feuille 🧺), zéros gris.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const JEU = '2026-07-23';
const me = (d, pid, o) => Object.assign({ tenant_id: T, market_id: 'amboise', service_date: d, product_id: pid, marche: null, commande: null, commande_tranchee: null, pertes: null, product_notes: null, cuisson: null, retour: null, retour_dest: null }, o);

export const tests = [
  {
    name: 'Prod. Boulangers — Amb. et 🔪 en pastilles (orange / rouge), zéros gris, Matin SA turquoise ; un appui ouvre la ligne de la feuille 🧺',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me(JEU, 'vt_trad', { marche: 60, commande_tranchee: 2 })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      const r = await page.evaluate(async (date) => {
        currentVue = 'prod_boul'; await setVue('prod_boul'); currentReapproDate = date; await changeProductionDate(0);
        const mk = document.querySelector('.cell-mk.has'), tr = document.querySelector('.cell-tr.has');
        const cs = (el) => el ? getComputedStyle(el).color : null;
        const hdr = [...document.querySelectorAll('.prod-table-header .col-c')].find((x) => /Matin SA/.test(x.textContent));
        const zeros = [...document.querySelectorAll('.prod-row .cell.zero')].map((x) => getComputedStyle(x).color);
        return { mk: mk && mk.textContent, tr: tr && tr.textContent, mkC: cs(mk), trC: cs(tr), sa: cs(hdr), zeros: [...new Set(zeros)] };
      }, JEU);
      assertEq([r.mk, r.tr], ['🧺 60', '🔪 2'], 'pastilles marché');
      assertEq([r.mkC, r.trC, r.sa], ['rgb(212, 112, 26)', 'rgb(184, 50, 50)', 'rgb(30, 138, 138)'], 'couleurs');
      assertEq(r.zeros, ['rgb(204, 204, 204)'], 'tous les zéros gris');
      await page.evaluate(() => document.querySelector('.cell-mk.has').click());
      await page.waitForSelector('#mfe-ov', { timeout: 5000 });
      const ed = await page.evaluate(() => ({ pid: mfEd && mfEd.pid, mid: marcheFeuille.mid, date: marcheFeuille.date }));
      assertEq([ed.pid, ed.mid, ed.date], ['vt_trad', 'amboise', JEU], 'ligne ouverte dans la feuille');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Même palette ailleurs : Semaine (pros bleu, spéciales doré, St-Av turquoise), Récap « Les 3 » (Veigné violet, Tours vert), Tableau marché (Marché orange)',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: makeDB() });
      await gotoApp(page); await enterBoutique(page, 'local');
      const r = await page.evaluate(() => {
        const t = document.createElement('div'); document.body.appendChild(t);
        const col = (cls) => { t.className = cls; return getComputedStyle(t).backgroundColor; };
        return { ps: PS_SRC_COL, ve: col('rj-shop rj-shop-veigne'), to: col('rj-shop rj-shop-tours'), sa: col('rj-shop rj-shop-saint-avertin'), mk: (t.className = 'market-input has-marche', getComputedStyle(t).color) };
      });
      assertEq([r.ps.pr, r.ps.sp, r.ps.sa, r.ps.ma], ['var(--blue)', 'var(--gold-dark)', 'var(--c-sa)', 'var(--orange)'], 'Semaine');
      assertEq([r.ve, r.to, r.sa], ['rgb(107, 79, 160)', 'rgb(74, 124, 89)', 'rgb(30, 138, 138)'], 'Récap Les 3');
      assertEq(r.mk, 'rgb(212, 112, 26)', 'Tableau marché : Marché orange');
      await page.close();
    }
  }
];
