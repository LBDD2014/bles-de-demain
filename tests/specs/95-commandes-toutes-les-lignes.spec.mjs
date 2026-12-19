/* ============================================================
   v20.420 — Lignes des commandes clients : toutes, même au-delà de 1 000 (Phil, 19/12/2026 : commande Goin de St-Avertin,
   « le total était bon sur le ticket client, mais on ne voyait pas tous les produits »). La base ne renvoie que 1 000 lignes
   par lecture ; la semaine de Noël en compte plus de 1 100.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const NOW = new Date('2026-12-19T10:00:00').getTime();

export const tests = [
  {
    name: 'Commandes (v20.420) — 1 200 lignes sur la semaine : toutes chargées, la dernière commande garde ses 40 produits',
    fn: async (ctx) => {
      const d = makeDB();
      d.special_order_items = d.special_order_items || [];
      for (let n = 0; n < 30; n++) {
        const id = 'c' + String(n).padStart(2, '0');
        d.special_orders.push({ id, tenant_id: T, origin_shop: 'saint-avertin', production_shop: 'saint-avertin', customer_name: 'Client ' + n, customer_phone: '0600000000',
          paiement: 'non_regle', pickup_date: '2026-12-24', pickup_time: '10:00', status: 'confirmee', notes: null, num_jour: n + 1 });
        for (let k = 0; k < 40; k++) d.special_order_items.push({ id: id + '-' + k, order_id: id, product_id: null, product_name_custom: 'Produit ' + k, qty: 1, tranche: false, position: k, notes: null });
      }
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'saint-avertin');
      const r = await page.evaluate(async () => {
        window.__mockMaxRows = 1000;
        const brut = await supa.from('special_order_items').select('*').in('order_id', window.__mockDB.special_orders.map((o) => o.id));
        const tout = await specialItemsDe(window.__mockDB.special_orders.map((o) => o.id));
        await loadSpecialOrders('saint-avertin', '2026-12-21');
        const der = specialOrdersData.find((o) => o.id === 'c29');
        return [brut.data.length, tout.data.length, der ? der.items.length : -1];
      });
      assertEq(r, [1000, 1200, 40], 'lecture d\'un coup = 1 000 (plafond) ; par paquets = 1 200 ; la dernière commande a ses 40 lignes');
    },
  },
];
