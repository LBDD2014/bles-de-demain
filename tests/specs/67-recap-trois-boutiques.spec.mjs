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
// v20.369 — en « Les 3 » : pastille + « pour <client> » ; boutique seule : la ligne habituelle
const lignes = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).map((x) => {
  const qui = x.querySelector('.rj3-qui') ? x.querySelector('.rj-shop').textContent + ' ' + x.querySelector('.rj3-qui').textContent.replace(/^pour /, '') : x.querySelector('.rj-client').textContent.replace(/\s*0600000000/, '');
  const act = x.querySelector('.rj-act');
  return qui.trim() + ' / ' + (act ? act.textContent.replace(/\s+/g, ' ').trim() : (x.querySelector('.rj3-fait') || {}).textContent || '');
}));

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
      assert(/^Tours M\. Tours \/ $/.test(l[1]), 'Tours : pas de bouton à Veigné : ' + l[1]);
      // v20.369 — lisible en production : produit en gros d'abord, n° avec la boutique, séparateurs par heure, pas de téléphone
      const v = await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('#recap-jour-modal .rj3'));
        return { prod: rows.map((r) => r.querySelector('.rj3-prod').textContent.trim()), num: rows.map((r) => r.querySelector('.rj3-n').textContent),
          seps: Array.from(document.querySelectorAll('#recap-jour-modal .rj-hsep')).map((x) => x.textContent).join('|'),
          tel: /0600000000/.test(document.getElementById('recap-jour-modal').textContent), bande: rows[1].classList.contains('rj3-tours') };
      });
      assert(v.prod[0] === '2 Éclair Chocolat indiv.' && v.num.join('|') === 'pas de n°|pas de n°|pas de n°' && v.bande, 'lignes « Les 3 » : ' + JSON.stringify(v));
      assert(v.seps === '09h|10h|11h' && !v.tel, 'séparateurs + pas de téléphone : ' + JSON.stringify(v));
      const n = await page.evaluate(() => { recapJour.rows.forEach((o, i) => { o.num_jour = i + 2; }); renderRecapJour(); return Array.from(document.querySelectorAll('#recap-jour-modal .rj3-n')).map((x) => x.textContent).join('|'); });
      assert(n === 'V-02|T-03|SA-04', 'numéros avec la boutique : ' + n);
      const loupe = await page.evaluate(() => { recapFilter('avertin'); return Array.from(document.querySelectorAll('#recap-jour-modal .rj-hsep')).filter((x) => x.style.display !== 'none').map((x) => x.textContent).join('|'); });
      assert(loupe === '11h', 'loupe : séparateurs vides cachés : ' + loupe);
      await page.evaluate(() => recapFilter(''));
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
