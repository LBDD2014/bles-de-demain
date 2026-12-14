/* ============================================================
   v20.392 — Veigné « À produire » : prévis de St-Avertin pour les petits gâteaux
   le MARDI (St-Av fermée le lundi, l'atelier sort ses gâteaux d'après son prévis)
   et pour les BÛCHETTES tous les jours (envoyées au jour le jour). Phil, 14/12/2026.
   Une commande Cmd Veigné Pât. de St-Av pour le même gâteau est retirée du prévis
   (le plus grand des deux, jamais la somme).
   Horloge des tests : mercredi 22/07/2026 → mardi = TEST_YESTERDAY.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID as T, TEST_TODAY, TEST_YESTERDAY } from '../helpers/fixtures.mjs';

const ECL = 'pt_eclair_test', BCH = 'noel_buchette_test';

function db() {
  const d = makeDB();
  const sup = JSON.stringify({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' });
  d.products.push(
    { id: ECL, tenant_id: T, name: 'Éclair Test', category: 'patisserie_petits', actif: true, usage: 'both', supply_by_boutique: sup },
    { id: BCH, tenant_id: T, name: 'Bûchette Test', category: 'patisserie_petits', actif: true, usage: 'both', supply_by_boutique: sup },
  );
  const pv = (p, date, q) => d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: p, service_date: date, qty: q });
  pv(ECL, TEST_YESTERDAY, 7); pv(ECL, TEST_TODAY, 5); pv(BCH, TEST_TODAY, 4);
  // le mardi, St-Av avait quand même commandé 3 éclairs dans Cmd Veigné Pât.
  d.reappros.push({ id: 'rp_ecl', tenant_id: T, boutique_id: 'saint-avertin', product_id: ECL, service_date: TEST_YESTERDAY, previs: null, commander: 3, sent_at: TEST_YESTERDAY + 'T06:00:00Z' });
  return d;
}

const ligne = (page, nom) => page.evaluate((nom) => {
  const r = Array.from(document.querySelectorAll('.prod-row'))
    .find((x) => ((x.querySelector('.prod-name') || {}).textContent || '').includes(nom));
  if (!r) return null;
  const i = r.querySelector('.matin-sa-input');
  const nets = i ? Array.from(i.parentElement.querySelectorAll('.prod-shop-net')).map((n) => n.textContent.trim()) : [];
  return { sa: i ? i.value : null, nets, total: r.querySelector('.cell.total').textContent.trim() };
}, nom);

async function ouvrir(ctx) {
  const page = await preparePage(ctx, { db: db() });
  await gotoApp(page);
  await enterBoutique(page, 'veigne');
  await page.evaluate(() => { productionFilterEmpty = false; setVue('production'); });
  await page.waitForSelector('.prod-row');
  return page;
}

export const tests = [
  {
    name: 'Veigné À produire — mercredi : bûchette de St-Av comptée, éclair non',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const b = await ligne(page, 'Bûchette Test');
      assert(b && b.sa === '4', `bûchette : case St-Av = 4 attendue, obtenu ${JSON.stringify(b)}`);
      assert(b.total === '4', `bûchette : total 4 attendu, obtenu ${b.total}`);
      const e = await ligne(page, 'Éclair Test');
      assert(e && e.sa === null, `éclair un mercredi : pas de case St-Av, obtenu ${JSON.stringify(e)}`);
      assert(e.total === '0', `éclair un mercredi : total 0 attendu, obtenu ${e.total}`);
      await page.close();
    },
  },
  {
    name: 'Veigné À produire — mardi : éclair de St-Av = prévis 7 − commande 3',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      await page.evaluate(() => changeProductionDate(-1));
      await page.waitForFunction((d) => currentReapproDate === d, TEST_YESTERDAY);
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.prod-row')).some((x) => x.textContent.includes('Éclair Test') && x.querySelector('.matin-sa-input')));
      const e = await ligne(page, 'Éclair Test');
      assert(e.sa === '7', `case St-Av = prévis 7 attendue, obtenu ${e.sa}`);
      assert(e.total === '4', `total = 7 − 3 déjà commandés = 4 attendu, obtenu ${e.total}`);
      assert(e.nets.some((t) => t.includes('📦') && t.includes('3')), `repère « 📦 −3 » attendu, obtenu ${JSON.stringify(e.nets)}`);
      await page.close();
    },
  },
  {
    name: 'Veigné semaine — mardi éclair = le plus grand (7), mercredi rien ; bûchette comptée',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate((a) => {
        const p = (id) => products.find((x) => x.id === id);
        return { mardi: veigneFaitPrevisStAv(p(a.ECL), a.mar), mercredi: veigneFaitPrevisStAv(p(a.ECL), a.mer), buchette: veigneFaitPrevisStAv(p(a.BCH), a.mer) };
      }, { ECL, BCH, mar: TEST_YESTERDAY, mer: TEST_TODAY });
      assert(r.mardi === true && r.mercredi === false && r.buchette === true, `règle attendue mardi/mercredi/bûchette, obtenu ${JSON.stringify(r)}`);
      await page.close();
    },
  },
];
