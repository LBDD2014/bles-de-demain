/* ============================================================
   v20.428 — ✏️ Récap pâtisserie du jour (Phil, 21/12/2026, option A2) : le chef pâtissier voit et corrige, pour un jour,
   le prévis de Veigné, la commande Cmd Veigné Pât. de Tours, le prévis (ou la commande) de St-Avertin ; commandes clients
   et pros en lecture ; code chef pour modifier ; « ✏️ chef » côté boutique.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const J = '2026-12-22';   // un mardi : Veigné fait les petits gâteaux de St-Av d'après son prévis
const NOW = new Date(J + 'T08:00:00').getTime();
const sup = (o) => JSON.stringify(o);

function db() {
  const d = makeDB();
  const sp = sup({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' });
  d.products.push(
    { id: 'pat_ecl', tenant_id: T, name: 'Tartelette citron', category: 'patisserie_petits', actif: true, usage: 'ventes', supply_by_boutique: sp },
    { id: 'pat_ecl_r', tenant_id: T, name: 'Tartelette Citron', category: 'patisserie_petits', actif: true, usage: 'reappro', supply_by_boutique: sp },
    { id: 'pat_fra', tenant_id: T, name: 'Fraisier', category: 'patisserie_gros', actif: true, usage: 'both', supply_by_boutique: sp });
  d.veigne_pat_stock = [
    { tenant_id: T, product_id: 'pat_ecl_r', stock: 100, stock_unit: 'grille', unit_pieces: 28, actif: true, shops: null },
    { tenant_id: T, product_id: 'pat_fra', stock: 10, stock_unit: 'piece', unit_pieces: null, actif: true, shops: null }];
  d.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: 'pat_ecl', service_date: J, qty: 10 });
  d.reappros = [{ id: 'rt1', tenant_id: T, boutique_id: 'tours', product_id: 'pat_ecl_r', service_date: J, commander: '2', sent_at: J + 'T06:00:00', prepared_at: null, qty_livree: null, livre_at: null }];
  d.special_orders.push({ id: 'so1', tenant_id: T, origin_shop: 'veigne', production_shop: 'veigne', customer_name: 'Mme Test', customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J, pickup_time: '11:00', status: 'confirmee', notes: 'Joyeux Noël' });
  d.special_order_items = d.special_order_items || [];
  d.special_order_items.push({ id: 'so1-0', order_id: 'so1', product_id: 'pat_ecl', qty: 3, notes: null, tranche: false, position: 0, product_name_custom: null });
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'veigne_pat_chef', code: '654321' }];
  return d;
}
const ligne = (page, k) => page.evaluate((kk) => {
  const tr = document.querySelector('#rp-modal tr[data-k="' + kk + '"]'); if (!tr) return null;
  return [...tr.cells].map((c) => { const i = c.querySelector('input'); return i ? i.value : c.innerText.replace(/\s+/g, ' ').trim(); });
}, k);
const saisir = (page, k, kind, v) => page.evaluate(([kk, kd, vv]) => { const i = document.querySelector('#rp-modal tr[data-k="' + kk + '"] input[data-kind="' + kd + '"]'); i.value = vv; i.dispatchEvent(new Event('change')); }, [k, kind, v]);

export const tests = [
  {
    name: 'Récap pâtisserie (v20.428) — trois boutiques, code chef, prévis et commandes écrits, « ✏️ chef » côté boutique',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      // entrée : grille Semaine, vue pâtisserie
      await page.evaluate(() => openProdSemaine());
      await page.waitForFunction(() => psState && psState.data);
      await page.evaluate(() => psSet('atelier', 'pat'));
      await page.waitForFunction(() => [...document.querySelectorAll('#ps-modal button')].some((b) => /Récap pâtisserie/.test(b.textContent)));
      await page.evaluate(() => openRecapPat('2026-12-22'));
      await page.waitForSelector('#rp-modal tr[data-k="pat_ecl"]', { timeout: 8000 });
      let r = await ligne(page, 'pat_ecl');
      assertEq(r[0], 'Tartelette citron', 'une seule ligne (fiche réassort rattachée à la fiche vendue)');
      assertEq([r[1], r[2], r[4], r[6]], ['10', '2', '⭐ 3', '69'], 'Veigné 10 · Tours 2 grilles (56) · clients 3 · total 69');
      const sous = await page.evaluate(() => document.querySelector('#rp-modal tr[data-k="pat_ecl"] td:nth-child(3) .rp-sous').innerText);
      assert(/gr\. = 56/.test(sous), 'Tours en grilles : ' + sous);
      assert(await page.evaluate(() => document.querySelector('#rp-modal tr[data-k="pat_ecl"] input').readOnly), 'lecture seule avant le code');
      // détail clients
      await page.evaluate(() => rpDetail('pat_ecl'));
      assert(/Mme Test/.test(await page.evaluate(() => document.querySelector('#rp-modal .rp-det').innerText)), 'détail : client');
      // code chef
      await page.evaluate(() => { rpDeverrouiller(); });
      await page.waitForSelector('#code-overlay .np-key');
      for (const c of '654321') await page.evaluate((x) => codeKey(x), c);
      await page.evaluate(() => codeSubmit());
      await page.waitForFunction(() => rpState && rpState.unlocked);
      // Veigné prévis 12
      await saisir(page, 'pat_ecl', 've', '12');
      await page.waitForFunction(() => window.__mockDB.previs.some((p) => p.boutique_id === 'veigne' && p.product_id === 'pat_ecl' && Number(p.qty) === 12 && p.updated_by === 'chef_pat'));
      // Tours commande 3 grilles (ligne existante, déjà envoyée)
      await saisir(page, 'pat_ecl', 'to', '3');
      await page.waitForFunction(() => window.__mockDB.reappros.some((p) => p.boutique_id === 'tours' && p.product_id === 'pat_ecl_r' && String(p.commander) === '3' && p.updated_by === 'chef_pat'));
      // St-Av : mardi → prévis des petits gâteaux
      await saisir(page, 'pat_ecl', 'saPv', '4');
      await page.waitForFunction(() => window.__mockDB.previs.some((p) => p.boutique_id === 'saint-avertin' && p.product_id === 'pat_ecl' && Number(p.qty) === 4));
      r = await ligne(page, 'pat_ecl');
      assertEq(r[6], '103', 'total 12 + 84 + 4 + 3');
      // Fraisier : Tours sans commande ce jour-là → ligne créée, comptée comme envoyée
      await saisir(page, 'pat_fra', 'to', '2');
      await page.waitForFunction(() => window.__mockDB.reappros.some((p) => p.boutique_id === 'tours' && p.product_id === 'pat_fra' && String(p.commander) === '2' && p.sent_at && p.supplier === 'veigne'));
      assert(await page.evaluate(() => document.querySelector('#rp-modal tr[data-k="pat_fra"] input[data-kind="saPv"]')), 'Fraisier (gros gâteau) : prévis St-Av');
      // A4
      await page.evaluate(() => rpImprimer());
      await page.waitForTimeout(200);
      const job = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('lbdd_print_job') || 'null'); } catch (e) { return null; } });
      if (job) assert(/Récap pâtisserie/.test(job.html) && /Tartelette citron/.test(job.html), 'feuille A4');
      await page.evaluate(() => closeRecapPat());
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
      // côté Tours : « ✏️ chef » sur la ligne de Cmd Veigné Pât.
      const p2 = await preparePage(ctx, { db: (() => { const d = db(); d.reappros[0].updated_by = 'chef_pat'; return d; })(), nowMs: NOW });
      await gotoApp(p2);
      await enterBoutique(p2, 'tours');
      await p2.evaluate(() => setVue('reappro_pat'));
      await p2.waitForTimeout(600);
      const txt = await p2.evaluate(() => document.getElementById('main-content').innerText);
      assert(/Tartelette Citron\s*✏️ chef/.test(txt), 'Tours voit « ✏️ chef »');
      assert(p2.__pageErrors.length === 0, String(p2.__pageErrors));
      await p2.close();
    }
  }
];
