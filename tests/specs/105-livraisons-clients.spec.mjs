/* v20.443 — 🚚 Livraisons aux clients de passage + commandes pros au-delà de la semaine (Phil, 28/12/2026).
   Base factice, rien vers Supabase. Horloge : mercredi 22/07/2026 10h00. */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID as T } from '../helpers/fixtures.mjs';

function dbLiv(extra = {}) {
  const d = makeDB();
  d.shop_people = [{ id: 1, tenant_id: T, site: 'veigne', prenom: 'Marc-Antoine', ordre: 1 }, { id: 2, tenant_id: T, site: 'tours', prenom: 'Marc-Antoine', ordre: 1 }];
  d.products.push({ id: 'gal8', tenant_id: T, name: 'Galette frangipane 8 parts', category: 'viennoiserie', actif: true, usage: 'ventes', prix_vente: 32, supply_by_boutique: { veigne: 'on_site', tours: 'on_site', 'saint-avertin': 'local' } });
  d.products.push({ id: 'eclair', tenant_id: T, name: 'Eclair test', category: 'patisserie_petits', actif: true, usage: 'ventes', prix_vente: 3, supply_by_boutique: { veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' } });
  d.special_orders = []; d.special_order_items = [];
  return Object.assign(d, extra);
}
const LIV = { id: 'l1', tenant_id: T, origin_shop: 'local', production_shop: 'local', customer_name: 'Mairie Test', customer_phone: '02 47 00 00 00', pickup_date: '2026-07-22', pickup_time: '11:00', status: 'confirmee', paiement: 'facture', total: 335, livraison: true, livraison_adresse: 'Salle des fêtes, 37320 Esvres', livraison_contact: 'Accueil', livraison_frais: 15 };
const LIGNES = [{ id: 'i1', order_id: 'l1', product_id: 'gal8', qty: 10, unit_price: 32, position: 0 }, { id: 'i2', order_id: 'l1', product_id: 'eclair', qty: 4, unit_price: null, position: 1 }];

export const tests = [
  {
    name: 'BackOffice — 🚚 Nouvelle livraison : adresse obligatoire, frais compris dans le total, à facturer par Le Local, éclairs à Veigné',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbLiv() });
      const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message));
      await gotoApp(page); await enterBoutique(page, 'backoffice');
      await page.evaluate(() => setVue('livraisons'));
      await page.waitForFunction(() => /Nouvelle livraison/.test(document.getElementById('main-content').textContent));
      await page.evaluate(() => { lvNouvelle(); specialSearchPick('gal8'); specialItemQtyStep(0, 9); specialSearchPick('eclair');
        Object.assign(specialFormDraft, { customer_name: 'Asso Test', customer_phone: '0600000000', pickup_date: '2026-07-27', pickup_time: '11:00', taken_by: 'Marc-Antoine' }); renderSpecials(); });
      const f = await page.evaluate(() => ({ txt: document.getElementById('main-content').textContent, gens: lvGens().length }));
      assert(/Où livrer/.test(f.txt) && /Livrer avant/.test(f.txt) && /À facturer/.test(f.txt) && !/À régler/.test(f.txt) && !/Commande régulière/.test(f.txt), 'formulaire livraison');
      assert(/pas de tournée le lundi/.test(f.txt) && f.gens === 1, 'avertissement lundi + prénom sans doublon');
      await page.evaluate(() => upsertSpecialOrder());
      assert(await page.evaluate(() => window.__mockDB.special_orders.length) === 0, 'sans adresse : refusé');
      await page.click('#lv-adr'); await page.keyboard.type('Salle des fêtes, 37320 Esvres');
      await page.click('#lv-frais'); await page.keyboard.type('15');
      const bar = await page.textContent('#sp-bar-net');
      assert(/338,00/.test(bar), '10 × 32 + 3 + 15 = 338 : ' + bar);
      await page.evaluate(() => upsertSpecialOrder()); await page.waitForTimeout(300);
      const r = await page.evaluate(() => { const o = window.__mockDB.special_orders[0]; o.items = window.__mockDB.special_order_items; return { o, ate: o.items.map((i) => getItemProductionShop(i, o)).join(), ecran: document.getElementById('main-content').textContent, tk: ticketLabelHtml(o, 'special', 'client') }; });
      assert(r.o.origin_shop === 'local' && r.o.livraison === true && r.o.total === 338 && r.o.livraison_frais === 15 && r.o.paiement === 'facture', 'en base : ' + JSON.stringify(r.o));
      assert(r.ate === 'local,veigne', 'ateliers : ' + r.ate);
      assert(/À venir \(1\)/.test(r.ecran) && /Asso Test/.test(r.ecran) && /Salle des fêtes/.test(r.ecran), 'liste');
      assert(/LIVRAISON/.test(r.tk) && /Livraison : 15,00/.test(r.tk) && /Facture à venir/.test(r.tk) && !/au retrait/.test(r.tk), 'ticket : ' + r.tk);
      // une commande de boutique n'écrit aucune colonne de livraison
      assert(await page.evaluate(() => JSON.stringify(lvRow({ customer_name: 'x' }))) === '{}', 'commande ordinaire inchangée');
      assert(!erreurs.length, erreurs.join());
      await page.close();
    },
  },
  {
    name: 'Livreur — la livraison du jour est dans Ma journée et Tournée (adresse, téléphone, où charger, aucun prix) ; ✓ Livré puis 🧾 Facturé au Local',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbLiv({ special_orders: [{ ...LIV }], special_order_items: LIGNES }) });
      await gotoApp(page); await enterBoutique(page, 'livreur');
      await page.evaluate(() => setVue('ma_journee'));
      await page.waitForFunction(() => /Mairie Test/.test(document.getElementById('main-content').textContent));
      const j = await page.evaluate(() => ({ t: document.querySelector('.lv-bloc').textContent, liens: Array.from(document.querySelectorAll('.lv-bloc a')).map((a) => a.getAttribute('href')).join(' ') }));
      assert(/1 à livrer/.test(j.t) && /11h00/.test(j.t) && /Charger au Local/.test(j.t) && /Prendre à Veigné/.test(j.t) && /rien à encaisser/.test(j.t) && !/€/.test(j.t), 'carte : ' + j.t);
      assert(/google\.com\/maps/.test(j.liens) && /tel:0247000000/.test(j.liens), 'liens : ' + j.liens);
      await page.click('.lv-bloc .livreur-check'); await page.waitForTimeout(200);
      const o = await page.evaluate(() => window.__mockDB.special_orders[0]);
      assert(o.status === 'livree' && o.livre_at, 'livrée : ' + JSON.stringify(o));
      await page.evaluate(() => setVue('tournee'));
      await page.waitForFunction(() => /tout est livré/.test(document.getElementById('main-content').textContent));
      await enterBoutique(page, 'local');
      await page.evaluate(() => { lvFiltre = 'facturer'; return setVue('livraisons'); });
      await page.waitForFunction(() => /À facturer \(1\)/.test(document.getElementById('main-content').textContent));
      await page.evaluate(() => lvFacture('l1', true));
      const f = await page.evaluate(() => ({ t: document.getElementById('main-content').textContent, o: window.__mockDB.special_orders[0] }));
      assert(/À facturer \(0\)/.test(f.t) && f.o.facture_at && f.o.facture_par === 'local', 'facturée');
      await page.close();
    },
  },
  {
    name: 'Le Local — la livraison compte dans la production du jour (10 galettes chez les touriers, pas les éclairs)',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: dbLiv({ special_orders: [{ ...LIV }], special_order_items: LIGNES }) });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => setVue('prod_tour')); await page.waitForTimeout(400);
      const r = await page.evaluate(() => { productionTiroir = 'spe'; renderProduction(); return { q: productionSpecialByProduct, t: document.getElementById('main-content').textContent }; });
      assert(r.q.gal8 === 10 && !r.q.eclair, 'production : ' + JSON.stringify(r.q));
      assert(/Galette frangipane 8 parts/.test(r.t), 'ligne galette affichée');
      await page.close();
    },
  },
  {
    name: 'Commandes pros — « Plus tard », « Passées » et 📋 Commandes au BackOffice : une commande du 14 se retrouve et passe au 11, date tapée au clavier',
    fn: async (ctx) => {
      const d = makeDB();
      d.pros = [{ id: 'ma', tenant_id: T, nom: 'Client Loin', actif: true, boutique_principale: 'local', contacts: [], jours_livraison: {}, catalogue_restreint: null }];
      d.pro_orders = [
        { id: 'p1', tenant_id: T, pro_id: 'ma', date_livraison: '2026-08-14', boutique_source: 'local', statut: 'confirme', creneau: 'matin', created_by: 'local' },
        { id: 'p2', tenant_id: T, pro_id: 'ma', date_livraison: '2026-07-01', boutique_source: 'local', statut: 'livre', creneau: 'matin', created_by: 'local' }];
      d.pro_order_items = [{ id: 'x1', pro_order_id: 'p1', product_id: 'vp_croissant', qty: 15 }, { id: 'x2', pro_order_id: 'p2', product_id: 'vp_croissant', qty: 3 }];
      const page = await preparePage(ctx, { db: d });
      const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message));
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => setVue('pros_orders'));
      await page.waitForFunction(() => /Plus tard \(1\)/.test(document.getElementById('main-content').textContent));
      const v = await page.evaluate(() => { const o = {}; ['week', 'later', 'past', '2026-08-14'].forEach((k) => { handleProOrderFilterPeriod(k); o[k] = document.querySelectorAll('.pro-order-card').length; }); return o; });
      assert(v.week === 0 && v.later === 1 && v.past === 1 && v['2026-08-14'] === 1, 'filtres : ' + JSON.stringify(v));
      await enterBoutique(page, 'backoffice');
      await page.evaluate(async () => { await setVue('pros'); await setAdminProsView('orders'); handleProOrderFilterPeriod('later'); });
      await page.click('.pro-order-card'); await page.waitForSelector('.pro-form input[type=date]');
      await page.click('.pro-form input[type=date]', { position: { x: 14, y: 12 } });
      const avant = await page.evaluate(() => { window.__champ = document.querySelector('.pro-form input[type=date]'); window.__champ.focus(); return navigator.language; });
      await page.keyboard.type('08'); await page.keyboard.type('11');
      const c = await page.evaluate(() => ({ meme: document.contains(window.__champ) && document.activeElement === window.__champ, val: window.__champ.value, draft: proOrderDraft.date_livraison }));
      assert(c.meme && c.draft === c.val, 'le champ garde le curseur (' + avant + ') : ' + JSON.stringify(c));
      await page.evaluate(async () => { handleProOrderField('date_livraison', '2026-08-11'); await saveProOrder(); });
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => ({ o: window.__mockDB.pro_orders.filter((o) => o.statut !== 'annule').map((o) => o.date_livraison + o.boutique_source).sort().join(), t: document.getElementById('main-content').textContent }));
      assert(r.o === '2026-07-01local,2026-08-11local', 'déplacée sans doublon : ' + r.o);
      assert(/Plus tard \(1\)/.test(r.t) && /11 août/.test(r.t), 'retour à 📋 Commandes');
      assert(!erreurs.length, erreurs.join());
      await page.close();
    },
  },
];
