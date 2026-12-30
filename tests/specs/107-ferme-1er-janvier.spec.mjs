/* v20.457 — Fermé le 1er janvier (Phil, 30/12/2026) : ni pros, ni clients, ni livraisons, ni marchés,
   + mot de bonne année sur la page des pros. Base factice, rien vers Supabase. */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const JOURS = {}; ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].forEach((j) => { JOURS[j] = { actif: true, butoir_decalage: -1, butoir_heure: '23:59' }; });
function db() {
  const d = makeDB();
  d.pros = [{ id: 'x', tenant_id: TENANT_ID, nom: 'Café Test', actif: true, boutique_principale: 'local', boutique_secours: 'veigne', magic_token: 'tk', contacts: [], jours_livraison: JOURS, catalogue_restreint: null }];
  d.pro_orders = []; d.pro_order_items = [];
  return d;
}
const le = (s) => new Date(s).getTime();
async function pro(ctx, quand) {
  const page = await preparePage(ctx, { db: db(), nowMs: le(quand) });
  await page.goto('http://127.0.0.1:8787/pro.html?t=tk');
  await page.waitForFunction(() => document.querySelector('.hello')); await page.waitForTimeout(200);
  return page;
}
export const tests = [
  { name: '1er mai — pareil : jour fermé, message « Bon 1er mai », rendez-vous le premier jour ouvert de la boutique, équipe refusée, Local et marchés fermés', fn: async (ctx) => {
    const page = await pro(ctx, '2027-04-28T12:00:00');
    const r = await page.evaluate(async () => {
      const lire = () => (document.querySelector('.voeux') || {}).textContent || '';
      const out = { v: lire(), st: Object.fromEntries(dateStates().map((x) => [x.iso, x.state])) };
      etabs[0].boutique_principale = 'tours'; etabs[0].boutique_secours = null; joursOff = { tours: [6] }; render(); out.tours = lire();
      etabs[0].boutique_principale = 'local'; joursOff = {};
      go('order'); draft.date = '2027-05-01'; draft.qty.x = { vt_trad: 5 }; await saveOrder(); out.n = window.__mockDB.pro_orders.length;
      return out;
    });
    assert(/Bon 1er mai/.test(r.v) && /samedi 1er mai/.test(r.v) && /dimanche 2 mai/.test(r.v) && !/année/.test(r.v), 'message : ' + r.v);
    assert(/lundi 3 mai/.test(r.tours), 'client de Tours (fermé le dimanche) : ' + r.tours);
    assert(r.st['2027-05-01'] === 'ferme' && r.st['2027-04-30'] === 'open' && r.st['2027-05-02'] === 'open' && r.n === 0, 'jours : ' + JSON.stringify(r));
    await page.close();
    const p2 = await preparePage(ctx, { db: db(), nowMs: le('2027-04-28T10:00:00') });
    await gotoApp(p2); await enterBoutique(p2, 'veigne');
    const e = await p2.evaluate(async () => ({
      pro: (await saveProOrderSplit({ pro: window.__mockDB.pros[0], date: '2027-05-01', statut: 'confirme', items: [{ product_id: 'vt_trad', qty: 5 }], editingId: null, forceSource: 'veigne' })).error,
      ouvert: ['local', 'veigne', 'tours', 'saint-avertin', 'amboise', 'beaujardin'].filter((b) => boutiqueOuverte(b, '2027-05-01').ouvert), refuse: refuseJourFerme('2027-05-01'), passe: refuseJourFerme('2027-05-02'),
    }));
    assert(/1er mai/.test(e.pro) && !e.ouvert.length && e.refuse === true && e.passe === false, 'équipe : ' + JSON.stringify(e));
    await p2.close();
  } },
  { name: 'Page pro — le 1er janvier est « fermé », impossible à valider, mot de bonne année et rendez-vous le samedi 2', fn: async (ctx) => {
    const page = await pro(ctx, '2026-12-30T12:00:00');
    const v = await page.evaluate(() => (document.querySelector('.voeux') || {}).textContent || '');
    assert(/Bonne année 2027/.test(v) && /vendredi 1er janvier/.test(v) && /samedi 2 janvier/.test(v), 'message : ' + v);
    const r = await page.evaluate(async () => {
      const st = Object.fromEntries(dateStates().map((x) => [x.iso, x.state]));
      go('order'); const parDefaut = draft.date; const voeux = !!document.querySelector('.voeux');
      const c = Array.from(document.querySelectorAll('.dt')).find((x) => x.querySelector('b').textContent === '1'); const txt = c.textContent; c.click();
      const apres = draft.date;
      draft.date = '2027-01-01'; draft.qty.x = { vt_trad: 5 }; await saveOrder();
      const n = window.__mockDB.pro_orders.length;
      draft.date = '2027-01-02'; draft.qty.x = { vt_trad: 5 }; await saveOrder();
      return { st, parDefaut, voeux, txt, apres, n, fin: window.__mockDB.pro_orders.map((o) => o.date_livraison) };
    });
    assert(r.st['2027-01-01'] === 'ferme' && r.st['2026-12-31'] === 'open' && r.st['2027-01-02'] === 'open', 'jours : ' + JSON.stringify(r.st));
    assert(/fermé/.test(r.txt) && r.apres === r.parDefaut && r.voeux, 'case fermée, pas sélectionnable : ' + JSON.stringify(r));
    assert(r.n === 0 && r.fin.join() === '2027-01-02', 'le 1er refusé, le 2 accepté : ' + JSON.stringify(r));
    await page.close();
  } },
  { name: 'Page pro — le 1er janvier même le message reste, le 2 il a disparu', fn: async (ctx) => {
    let page = await pro(ctx, '2027-01-01T10:00:00');
    const v = await page.evaluate(() => (document.querySelector('.voeux') || {}).textContent || '');
    assert(/Bonne année 2027/.test(v) && /samedi 2 janvier/.test(v), 'le 1er : ' + v); await page.close();
    page = await pro(ctx, '2027-01-02T10:00:00');
    assert(await page.evaluate(() => !document.querySelector('.voeux')), 'le 2 : plus de message'); await page.close();
  } },
  { name: 'Équipe — commande pro, dépannage, commande client, livraison et marché refusés le 1er janvier ; le 2 passe', fn: async (ctx) => {
    const page = await preparePage(ctx, { db: db(), nowMs: le('2026-12-31T10:00:00') });
    await gotoApp(page); await enterBoutique(page, 'veigne');
    const r = await page.evaluate(async () => {
      const out = {}, p = window.__mockDB.pros[0], it = [{ product_id: 'vt_trad', qty: 5 }];
      const base = { pro: p, statut: 'confirme', items: it, editingId: null, created_by: 'veigne' };
      out.pro = (await saveProOrderSplit(Object.assign({ date: '2027-01-01' }, base))).error;
      out.force = (await saveProOrderSplit(Object.assign({ date: '2027-01-01', forceSource: 'veigne' }, base))).error;
      out.pro2 = (await saveProOrderSplit(Object.assign({ date: '2027-01-02' }, base))).error || 'ok';
      out.suivant = await proNextFreeDate(p, 'matin');
      selectedSpecialDay = '2027-01-01'; openNewSpecialOrder(); out.defaut = specialFormDraft.pickup_date;
      const n0 = window.__mockDB.special_orders.length;
      Object.assign(specialFormDraft, { customer_name: 'Test', customer_phone: '0600000000', taken_by: 'Phil', pickup_date: '2027-01-01', items: [{ product_id: 'vt_trad', qty: 1 }] });
      await upsertSpecialOrder(); out.client = window.__mockDB.special_orders.length - n0;
      specialFormDraft.pickup_date = '2027-01-02'; await upsertSpecialOrder(); out.client2 = window.__mockDB.special_orders.length - n0;
      currentMarketId = 'amboise'; currentMarketDate = '2027-01-01'; marketEntriesData.vt_trad = { marche: '5' };
      const m0 = (window.__mockDB.market_entries || []).length; await upsertMarketEntry('vt_trad'); out.marche = (window.__mockDB.market_entries || []).length - m0;
      return out;
    });
    assert(/1er janvier/.test(r.pro) && /1er janvier/.test(r.force) && r.pro2 === 'ok', 'pros : ' + JSON.stringify(r));
    assert(r.suivant !== '2027-01-01' && r.defaut === '2027-01-02', 'jours proposés : ' + JSON.stringify(r));
    assert(r.client === 0 && r.client2 === 1 && r.marche === 0, 'clients et marché : ' + JSON.stringify(r));
    await page.close();
  } },
];
