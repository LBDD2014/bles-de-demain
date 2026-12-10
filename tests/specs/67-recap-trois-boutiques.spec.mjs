/* ============================================================
   v20.367 — Récap du jour pour les 3 boutiques (Phil, 10/12/2026) : « le récap du jour est seulement pour la boutique de
   Veigné ». Boutons Veigné / Tours / St-Avertin / Les 3 en haut ; « Les 3 » = les retraits des trois boutiques, pastille de la
   boutique sur chaque ligne. Mis de côté et tickets retrait restent à la boutique de retrait (Veigné ne coche pas pour Tours).
   Horloge : mercredi 22/07/2026 10h00. Rien vers Supabase.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID, TEST_TODAY } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  const o = (id, shop, nom, h, status) => ({ id, tenant_id: T, origin_shop: shop, production_shop: 'veigne', customer_name: nom, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: h, status: status || 'confirmee', notes: null });
  d.special_orders = [
    o('v1', 'veigne', 'Mme Veigné', '09:00'),
    o('t1', 'tours', 'M. Tours', '10:00'),
    o('a1', 'saint-avertin', 'Mme Avertin', '11:00'),
    o('l1', 'local', 'M. Local', '08:00'),
    o('x1', 'tours', 'Annulé', '10:30', 'annulee'),
  ];
  d.special_order_items = ['v1', 't1', 'a1', 'l1', 'x1'].map((id, i) => ({ id: 'i' + i, order_id: id, product_id: 'pat_eclair', qty: 2, notes: null, tranche: false, position: 0 }));
  return d;
}
const lignes = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).map((x) => x.querySelector('.rj-client').textContent.replace(/\s*0600000000/, '').trim() + ' / ' + x.querySelector('.rj-act').textContent.replace(/\s+/g, ' ').trim()));

export const tests = [
  {
    name: 'Récap du jour — Veigné seule par défaut ; « Les 3 » = Veigné + Tours + St-Av avec la pastille de la boutique (ni le Local, ni les annulées) ; Tours affichée seule',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      await page.evaluate(async () => { await openRecapJour('special'); await new Promise((r) => setTimeout(r, 200)); });
      const boutons = await page.evaluate(() => Array.from(document.querySelectorAll('#recap-jour-modal .rj-seg')[0].querySelectorAll('button')).map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'));
      assert(boutons === 'Veigné*|Tours|St-Avertin|Les 3', 'boutons : ' + boutons);
      let l = await lignes(page);
      assert(l.length === 1 && /^Mme Veigné/.test(l[0]), 'Veigné seule : ' + JSON.stringify(l));
      await page.evaluate(async () => { recapSet('site', 'trois'); await new Promise((r) => setTimeout(r, 200)); });
      l = await lignes(page);
      assert(l.length === 3 && /^Veigné Mme Veigné/.test(l[0]) && /^Tours M\. Tours/.test(l[1]) && /^St-Avertin Mme Avertin/.test(l[2]), 'Les 3 : ' + JSON.stringify(l));
      await page.evaluate(async () => { recapSet('site', 'tours'); await new Promise((r) => setTimeout(r, 200)); });
      l = await lignes(page);
      assert(l.length === 1 && /^M\. Tours/.test(l[0]), 'Tours : ' + JSON.stringify(l));
      await page.close();
    },
  },
  {
    name: 'Récap du jour « Les 3 » vu de Veigné — Mis de côté et ticket retrait seulement sur ses commandes ; « Tous les tickets retrait » ne compte que les siennes ; le BackOffice garde la main partout',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      await page.evaluate(() => { window.__printed = []; _printDocument = (html) => { window.__printed.push(html); }; printWindowOpen = () => null; });
      await page.evaluate(async () => { await openRecapJour('special'); recapSet('site', 'trois'); await new Promise((r) => setTimeout(r, 200)); });
      const l = await lignes(page);
      assert(/Mis de côté ✓/.test(l[0]) && /🏷️ Retrait/.test(l[0]), 'Veigné : boutons sur sa commande : ' + l[0]);
      assert(/🏪 Retrait Tours$/.test(l[1]) && !/Mis de côté/.test(l[1]), 'Tours : pas de bouton à Veigné : ' + l[1]);
      const tous = await page.evaluate(() => Array.from(document.querySelectorAll('#recap-jour-modal button')).map((b) => b.textContent).find((t) => /Tous les tickets retrait/.test(t)));
      assert(/\(1\)/.test(tous), 'tickets retrait : seulement Veigné : ' + tous);
      // même appelée directement, la mise de côté d'une commande de Tours ne fait rien
      const st = await page.evaluate(async () => { await recapMisDeCote('t1'); return window.__mockDB.special_orders.find((x) => x.id === 't1').status; });
      assert(st === 'confirmee', 'commande de Tours pas touchée : ' + st);
      await page.close();
      const p2 = await preparePage(ctx, { db: db() });
      await gotoApp(p2); await enterBoutique(p2, 'backoffice');
      await p2.evaluate(async () => { await openRecapJour('special'); recapSet('site', 'trois'); await new Promise((r) => setTimeout(r, 200)); });
      const l2 = await lignes(p2);
      assert(l2.length === 3 && l2.every((x) => /Mis de côté ✓/.test(x)), 'BackOffice : boutons partout : ' + JSON.stringify(l2));
      await p2.close();
    },
  },
];
