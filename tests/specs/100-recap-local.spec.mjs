/* ============================================================
   v20.429 — ✏️ Récap du jour du Local (Phil, 21/12/2026, approche A) : chef boulanger / chef tourier voient et corrigent,
   pour un jour, le prévis et le réassort de St-Avertin, les réassorts de Veigné / Tours ; marché du jour → feuille 🧺 avec
   « 👤 + Ajouter un client » (nom tapé à la main) ; pros / clients en lecture ; « ✏️ chef » côté boutique.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const J = '2026-12-18';   // un vendredi : marché d'Amboise
const NOW = new Date(J + 'T07:00:00').getTime();
const sup = (o) => JSON.stringify(o);

function db() {
  const d = makeDB();
  d.products.push({ id: 'pdm', tenant_id: T, name: 'Pain de mie', category: 'pains', actif: true, usage: 'reappro', supply_by_boutique: sup({ veigne: 'local', tours: 'local', 'saint-avertin': 'local' }) });
  const cr = d.products.find((p) => p.id === 'vp_croissant'); cr.conditioning_unit = 'caisse'; cr.conditioning_qty = 70;
  d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', service_date: J, qty: 30 },
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_croissant', service_date: J, qty: 40 });
  d.sales.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', date: '2026-12-17', reste_j1: 5, reste_j2: 0 },
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', date: J, aprem: 10 });
  d.reappros = [
    { id: 'r1', tenant_id: T, boutique_id: 'veigne', product_id: 'pdm', service_date: J, commander: '6', sent_at: J + 'T05:00:00' },
    { id: 'r2', tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_croissant', service_date: J, commander: '1', sent_at: J + 'T05:00:00' },
    { id: 'r3', tenant_id: T, boutique_id: 'veigne', product_id: 'vp_croissant', service_date: J, commander: '2', sent_at: J + 'T05:00:00' }];
  d.market_entries = [{ tenant_id: T, market_id: 'amboise', service_date: J, product_id: 'vt_trad', marche: 20, commande: 4, commande_tranchee: null }];
  d.marche_commandes = [];
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'local_boul_chef', code: '112233' }, { tenant_id: T, boutique_id: 'local_tour_chef', code: '445566' }];
  return d;
}
const ligne = (page, k) => page.evaluate((kk) => {
  const tr = document.querySelector('#rl-modal tr[data-k="' + kk + '"]'); if (!tr) return null;
  return [...tr.cells].map((c) => { const i = c.querySelector('input'); return i ? i.value : c.innerText.replace(/\s+/g, ' ').trim(); });
}, k);
const saisir = (page, k, kind, shop, v) => page.evaluate(([kk, kd, sh, vv]) => { const i = document.querySelector('#rl-modal tr[data-k="' + kk + '"] input[data-kind="' + kd + '"][data-shop="' + sh + '"]'); i.value = vv; i.dispatchEvent(new Event('change')); }, [k, kind, shop, v]);
const code = async (page, fn, c) => {
  await page.evaluate((f) => { window[f](); }, fn);
  await page.waitForSelector('#code-overlay .np-key');
  for (const x of c) await page.evaluate((y) => codeKey(y), x);
  await page.evaluate(() => codeSubmit());
};

export const tests = [
  {
    name: 'Récap du Local (v20.429) — boulangers : marché, St-Av prévis + après-midi − reste, réassort Veigné ; code chef boulanger ; + client au marché',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'local');
      await page.evaluate(() => openProdSemaine());
      await page.waitForFunction(() => psState && psState.data);
      assert(await page.evaluate(() => [...document.querySelectorAll('#ps-modal button')].some((b) => /Récap boulangers du jour/.test(b.textContent))), 'bouton dans Semaine');
      await page.evaluate((j) => { closeProdSemaine(); openRecapLocal('boul', j); }, J);
      await page.waitForSelector('#rl-modal tr[data-k="vt_trad"]', { timeout: 8000 });
      let r = await ligne(page, 'vt_trad');
      // Produit | 🧺 | St-Av | Veigné | Tours | Pros | Clients | Total
      assert(/🧺 24/.test(r[1]), 'marché 24 : ' + r[1]);
      assertEq(r[2], '30', 'prévis St-Av');
      assertEq(r[7], '59', 'total 24 + 30 + 10 − 5');
      const sous = await page.evaluate(() => document.querySelector('#rl-modal tr[data-k="vt_trad"] td:nth-child(3) .rp-sous').innerText);
      assert(/après-midi 10/.test(sous) && /reste 5/.test(sous), 'détail St-Av : ' + sous);
      r = await ligne(page, 'pdm');
      assertEq([r[3], r[7]], ['6', '6'], 'pain de mie Veigné 6');
      assert(await page.evaluate(() => document.querySelector('#rl-modal tr[data-k="vt_trad"] input').readOnly), 'lecture seule avant le code');
      await code(page, 'rlDeverrouiller', '112233');
      await page.waitForFunction(() => rlState && rlState.unlocked);
      await saisir(page, 'vt_trad', 'pv', 'saint-avertin', '40');
      await page.waitForFunction(() => window.__mockDB.previs.some((p) => p.boutique_id === 'saint-avertin' && p.product_id === 'vt_trad' && Number(p.qty) === 40 && p.updated_by === 'chef_boul'));
      r = await ligne(page, 'vt_trad');
      assertEq(r[7], '69', 'total après correction');
      await saisir(page, 'pdm', 'reap', 'tours', '3');
      await page.waitForFunction(() => window.__mockDB.reappros.some((p) => p.boutique_id === 'tours' && p.product_id === 'pdm' && String(p.commander) === '3' && p.sent_at && p.supplier === 'local' && p.updated_by === 'chef_boul'));
      // marché : feuille 🧺 sur la ligne, + client à la main (la Cmd tapée devient « Sans nom »)
      await page.evaluate(() => rlMarche('vt_trad'));
      await page.waitForSelector('#mfe-ov .mfe-addcl');
      await page.evaluate(() => mfEdAjouterClient());
      await page.evaluate(() => { const i = [...document.querySelectorAll('#mfe-ov .mfe-cn-in')].pop(); i.value = 'Dupont'; i.dispatchEvent(new Event('input')); mfEd.lignes[mfEd.lignes.length - 1].qty = 2; });
      await page.evaluate(() => mfEdEnregistrer());
      await page.waitForFunction(() => window.__mockDB.marche_commandes.length === 2);
      const mc = await page.evaluate(() => window.__mockDB.marche_commandes.map((l) => l.client + ':' + l.qty).sort().join(','));
      assertEq(mc, 'Dupont:2,Sans nom:4', 'clients du marché');
      await page.waitForFunction(() => window.__mockDB.market_entries.some((e) => e.product_id === 'vt_trad' && Number(e.commande) === 6));
      await page.evaluate(() => marcheFeuilleFermer());
      await page.waitForFunction(() => { const tr = document.querySelector('#rl-modal tr[data-k="vt_trad"]'); return tr && /🧺 26/.test(tr.cells[1].innerText); }, null, { timeout: 8000 });
      await page.evaluate(() => rlImprimer());
      await page.evaluate(() => closeRecapLocal());
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Récap du Local (v20.429) — touriers : St-Av le plus grand prévis / réassort (caisses), congélo caché d\'office, code chef tourier ; « ✏️ chef » à St-Av',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'local');
      await page.evaluate((j) => openRecapLocal('tour', j), J);
      await page.waitForSelector('#rl-modal tr[data-k="vp_croissant"]', { timeout: 8000 });
      let r = await ligne(page, 'vp_croissant');
      // Produit | 🧺 | St-Av prévis | St-Av réassort | Pros | Clients | Total (congélo caché)
      assertEq([r[2], r[3], r[6]], ['40', '1', '70'], 'prévis 40, réassort 1 caisse = 70 → le plus grand');
      await page.evaluate(() => rlSet('vt', true));
      r = await ligne(page, 'vp_croissant');
      assertEq([r[4], r[8]], ['2', '210'], 'congélo affiché : Veigné 2 caisses = 140');
      await code(page, 'rlDeverrouiller', '445566');
      await page.waitForFunction(() => rlState && rlState.unlocked);
      await saisir(page, 'vp_croissant', 'reap', 'saint-avertin', '2');
      await page.waitForFunction(() => window.__mockDB.reappros.some((p) => p.boutique_id === 'saint-avertin' && p.product_id === 'vp_croissant' && String(p.commander) === '2' && p.updated_by === 'chef_tour'));
      await page.evaluate(() => rlSet('vt', false));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
      const d = db(); d.reappros[1].updated_by = 'chef_tour';
      const p2 = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(p2);
      await enterBoutique(p2, 'saint-avertin');
      await p2.evaluate((j) => { currentReapproDate = j; setVue('reappro_vienn'); }, J);
      await p2.waitForTimeout(700);
      const txt = await p2.evaluate(() => document.getElementById('main-content').innerText);
      assert(/Croissant\s*✏️ chef/.test(txt), 'St-Av voit « ✏️ chef »');
      assert(p2.__pageErrors.length === 0, String(p2.__pageErrors));
      await p2.close();
    }
  }
];
