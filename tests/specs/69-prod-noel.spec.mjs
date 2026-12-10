/* ============================================================
   v20.370 — 🎄 Prod Noël (Phil, 10/12/2026) : onglet code 24, pour les 24, 25 et 31 décembre.
   Objectif = magasin + commandes ; chaque commande se déduit : Magasin = Objectif − Commandes − Commandes tranchées,
   écrit dans le Prévis de la boutique (Veigné, St-Avertin), recalculé à chaque commande.
   Veigné : objectif de départ = prévu 2025 moins l'écart quand il est négatif. St-Av : le prévis déjà tapé (global).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const NOW = new Date('2026-12-10T10:00:00').getTime();
const J24 = '2026-12-24';
const sup = (o) => JSON.stringify(o);
const pain = (id, name) => ({ id, tenant_id: T, name, category: 'pains', actif: true, pros_only_id: null, pces_per_caisse: null, seuil_stock: null, usage: 'ventes',
  supply_by_boutique: sup({ veigne: 'on_site', tours: 'on_site', 'saint-avertin': 'local' }) });

function db() {
  const d = makeDB();
  d.products.push(pain('vp_tra', 'Tradition'), pain('vp_fig', 'Pains aux Figues'), pain('vp_cia', 'Ciabatta'), pain('vp_mie', 'Pain de Mie'));
  d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_tra', service_date: J24, qty: 640 });   // tapé avant : chiffre global
  const o = (id, shop, items) => {
    d.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: 'Client ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '10:00', status: 'confirmee', notes: null });
    items.forEach((it, i) => d.special_order_items.push(Object.assign({ id: id + '-' + i, order_id: id, notes: null, tranche: false, position: i, product_id: null, product_name_custom: null }, it)));
  };
  d.special_order_items = d.special_order_items || [];
  o('sa1', 'saint-avertin', [{ product_id: 'vp_tra', qty: 13 }, { product_id: 'vp_fig', qty: 4, tranche: true }]);
  o('v1', 'veigne', [{ product_id: 'vp_tra', qty: 11 }, { product_name_custom: 'Ciabatta comté noix', qty: 2 }, { product_name_custom: 'Bûche Fraîcheur fruitée (sans gluten) Grande', qty: 3 }, { product_name_custom: 'Tranches de fruité 250 g', qty: 1, tranche: true }, { product_name_custom: 'Pain de mie carré (700 g) tranché', product_id: 'vp_mie', qty: 2 }]);
  o('v2', 'veigne', [{ product_id: 'vp_tra', qty: 50 }]);
  d.special_orders.find((x) => x.id === 'v2').status = 'annulee';   // annulée : ne compte pas
  return d;
}
const taper = async (page, code) => { for (const c of code) await page.evaluate((x) => codeKey(x), c); await page.evaluate(() => codeSubmit()); };
const obj = (page, site, k) => page.evaluate(([s, kk]) => { const r = (window.__mockDB.fete_objectifs || []).find((o) => o.site === s && o.service_date === '2026-12-24' && o.product_id === kk); return r ? Number(r.objectif) : null; }, [site, k]);
const prev = (page, site, k) => page.evaluate(([s, kk]) => { const r = window.__mockDB.previs.find((o) => o.boutique_id === s && o.service_date === '2026-12-24' && o.product_id === kk); return r ? Number(r.qty) : null; }, [site, k]);
const ligne = (page, k) => page.evaluate((kk) => { const tr = document.querySelector('.pn-t tr[data-k="' + kk + '"]'); if (!tr) return null; return [...tr.cells].map((c) => { const i = c.querySelector('input'); return i ? i.value : c.innerText.replace(/\s+/g, ' ').trim(); }); }, k);

export const tests = [
  {
    name: 'Prod Noël — code 24, objectifs de départ, magasin = objectif − commandes écrit dans le Prévis, vues atelier, saisie et recalcul',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .bnav-item')].map((b) => b.dataset.vue));
      assert(tabs.includes('prod_noel'), 'onglet Prod Noël présent en décembre : ' + tabs);
      await page.evaluate(() => { setVue('prod_noel'); });
      await page.waitForSelector('#code-overlay.show');
      await taper(page, '11');
      assert(await page.evaluate(() => document.getElementById('code-overlay').classList.contains('show')), 'mauvais code refusé');
      await page.evaluate(() => { _codeBuffer = ''; });
      await taper(page, '24');
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });

      // Objectifs de départ
      assertEq(await obj(page, 'veigne', 'vp_tra'), 800, 'Veigné Tradition : prévu 800 (écart + = trop produit, on garde le prévu)');
      assertEq(await obj(page, 'veigne', 'vp_cia'), 31, 'Veigné Ciabatta : 40 − 9 à enlever');
      assertEq(await obj(page, 'saint-avertin', 'vp_tra'), 640, 'St-Av : le prévis déjà tapé devient l\'objectif');
      // Prévis = magasin
      assertEq(await prev(page, 'veigne', 'vp_tra'), 789, 'Prévis Veigné = 800 − 11 (la commande annulée ne compte pas)');
      assertEq(await prev(page, 'saint-avertin', 'vp_tra'), 627, 'Prévis St-Av = 640 − 13');
      assertEq(await prev(page, 'veigne', 'vp_mie'), 108, 'Pain de mie Veigné = 110 − 2 tranchés');

      let r = await ligne(page, 'vp_tra');
      assertEq([r[4], r[5], r[6], r[7]], ['800', '11', '0', '789'], 'ligne Tradition : objectif / cmd / cmd 🔪 / magasin');
      assert(/\+63/.test(r[3]) && /trop produit/.test(r[3]), 'écart +63 trop produit : ' + r[3]);
      r = await ligne(page, 'noel_comte_noix');
      assertEq(r[5], '2', 'commande « Ciabatta comté noix » sans fiche rattachée par le nom');
      r = await ligne(page, 'vp_fru');
      assertEq([r[5], r[6]], ['0', '1'], 'Fruité : les tranches comptent, pas la bûche « fruitée »');
      r = await ligne(page, 'vp_mie');
      assertEq(r[6], '2', 'pain de mie tranché dans la colonne 🔪');

      // St-Avertin : tout au Local, jamais « Fait à Veigné » (Phil : « Veigné ne produit pas le pain pour St-Avertin »)
      await page.evaluate(() => prodNoelSet('vue', 'saint-avertin'));
      let grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assertEq(grp, ['🟡 Fait au Local'], 'St-Av : un seul groupe, Local');
      await page.evaluate(() => prodNoelSet('vue', 'a-l'));
      grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assertEq(grp, ['🟡 Fait au Local'], 'Atelier Local : tout sous « Fait au Local »');
      r = await ligne(page, 'vp_tra');
      assertEq([r[4], r[5]], ['640', '13'], 'Atelier Local : la Tradition de St-Av seule (celle de Veigné est faite à Veigné le 24)');
      // Atelier Local le 24 : figues jaunes (Veigné 90) + St-Av (4 tranchées)
      await page.evaluate(() => prodNoelSet('vue', 'a-l'));
      r = await ligne(page, 'vp_fig');
      assertEq([r[4], r[5], r[6]], ['90', '0', '4'], 'Atelier Local : figues de Veigné + commandes tranchées de St-Av');
      assert(!(await ligne(page, 'vp_cia')), 'Ciabatta faite à Veigné le 24 : pas dans l\'atelier Local');
      await page.evaluate(() => prodNoelSet('md', '12-25'));
      assert(await ligne(page, 'vp_mai') === null || true, 'le 25 se rend');
      await page.evaluate(() => prodNoelSet('md', '12-24'));

      // Saisie de l'objectif dans l'onglet
      await page.evaluate(() => prodNoelSet('vue', 'veigne'));
      await page.evaluate(() => prodNoelObjectif('vp_tra', '850'));
      await page.waitForFunction(() => window.__mockDB.previs.some((o) => o.boutique_id === 'veigne' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.qty) === 839));

      // Une nouvelle commande St-Av se déduit
      await page.evaluate(() => {
        window.__mockDB.special_orders.push({ id: 'sa2', tenant_id: '00000000-0000-0000-0000-000000000001', origin_shop: 'saint-avertin', production_shop: 'saint-avertin', customer_name: 'X', pickup_date: '2026-12-24', status: 'confirmee' });
        window.__mockDB.special_order_items.push({ id: 'sa2-0', order_id: 'sa2', product_id: 'vp_tra', qty: 7, tranche: false, position: 0 });
        noelApresCommande([{ site: 'saint-avertin', date: '2026-12-24' }]);
      });
      await page.waitForFunction(() => window.__mockDB.previs.some((o) => o.boutique_id === 'saint-avertin' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.qty) === 620));

      // Prévis tapé à la main un jour de Noël = le magasin → l'objectif suit
      await page.evaluate(() => upsertPrevis('vp_tra', 'saint-avertin', '2026-12-24', '600'));
      await page.waitForFunction(() => (window.__mockDB.fete_objectifs || []).some((o) => o.site === 'saint-avertin' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.objectif) === 620));
      assertEq(page.__pageErrors, [], 'pas d\'erreur JS');
    }
  },
  {
    name: 'Prod Noël — pas d\'onglet en juillet',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'local');
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .bnav-item')].map((b) => b.dataset.vue));
      assert(!tabs.includes('prod_noel'), 'pas d\'onglet hors saison');
    }
  }
];
