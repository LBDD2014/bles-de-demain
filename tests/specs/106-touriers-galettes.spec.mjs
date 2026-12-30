/* v20.444 (Phil, 28/12/2026)
   - St-Avertin : tout lendemain de fermeture (26/12, 2/1) = un mardi, Veigné voit ses petits gâteaux + bandeau
   - bouchées à la reine et galettes spéciales : toujours au Local, dans Prod. Touriers
   - bandeau rouge des lignes sans fiche, « ✓ Vu » enregistré par équipe
   - onglet 👑 Galettes : par boutique, avec les restes de la veille */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID as T } from '../helpers/fixtures.mjs';
const J = '2027-01-02', V = '2027-01-01', NOW = Date.parse('2027-01-02T07:00:00+01:00');
const assertEq = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m} : attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
const p = (id, name, category, usage, sup) => ({ id, tenant_id: T, name, category, usage, actif: true, pros_only_id: null, supply_by_boutique: sup, unit: 'pièce', marches: [], tourier_actif: true });
const L3 = { veigne: 'local', tours: 'local', 'saint-avertin': 'local' }, SP = { veigne: 'on_site', tours: 'on_site', 'saint-avertin': 'local' };
const CT = { conditioning_unit: 'carton', conditioning_qty: 30 };
function db() {
  const d = makeDB();
  d.products.push(p('gal_hollandaise_6', 'Galette hollandaise 6 parts', 'viennoiserie', 'both', L3), p('gal_frangipane_6', 'Galette frangipane 6 parts', 'viennoiserie', 'ventes', SP),
    Object.assign(p('gal_frangipane_6_cru', 'Galette frangipane 6 parts crue', 'viennoiserie', 'reappro', { veigne: 'local', tours: 'local' }), CT),
    p('bouchee_reine_marche', 'Bouchée à la reine', 'traiteur', 'ventes', {}),
    p('ecl_t', 'Eclair test', 'patisserie_petits', 'ventes', { veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }), p('forn_t', 'Forêt noire test', 'patisserie_petits', 'ventes', {}));
  const pv = (b, pid, qty) => ({ id: 'pv' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, service_date: J, qty });
  d.previs = [pv('saint-avertin', 'ecl_t', 8), pv('saint-avertin', 'forn_t', 3), pv('veigne', 'gal_hollandaise_6', 5), pv('saint-avertin', 'gal_hollandaise_6', 4)];
  const re = (b, pid, c) => ({ id: 're' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, service_date: J, commander: String(c), sent_at: V + 'T10:00:00Z', supplier: 'local' });
  d.reappros = [re('tours', 'gal_hollandaise_6', 2), re('veigne', 'gal_frangipane_6_cru', 2), re('tours', 'gal_frangipane_6_cru', 1)];   // crues : en cartons
  const pj = (b, j, qty) => ({ tenant_id: T, boutique_id: b, product_id: 'gal_frangipane_6', service_date: j, qty });
  d.previs.push(pj('veigne', '2027-01-03', 10), pj('veigne', '2027-01-04', 6), pj('veigne', '2027-01-05', 4), pj('tours', '2027-01-04', 7), pj('tours', '2027-01-05', 3));
  const sa = (b, pid, r) => ({ id: 'sa' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, date: V, matin: 5, aprem: null, reste_j1: r, reste_j2: null, perte: null });
  d.sales = [sa('veigne', 'gal_hollandaise_6', 2), sa('saint-avertin', 'gal_hollandaise_6', 1), sa('tours', 'gal_frangipane_6', 0)];
  const o = (id, shop, nom) => ({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: nom, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J, pickup_time: '10:30', status: 'confirmee', notes: '' });
  d.special_orders = [Object.assign(o('e', 'veigne', 'Mme Mardi'), { pickup_date: '2027-01-05' }), o('a', 'tours', 'Mme Bouchees'), o('b', 'veigne', 'M. Galette'), o('c', 'local', 'M. Libre')];
  d.special_order_items = [
    { id: 'a0', order_id: 'a', product_id: 'bouchee_reine_marche', fete_product_id: 59, qty: 8, position: 0, product_name_custom: 'Bouchées à la reine' },
    { id: 'b0', order_id: 'b', product_id: 'gal_hollandaise_6', qty: 1, position: 0, product_name_custom: null },
    { id: 'b1', order_id: 'b', product_id: 'gal_frangipane_6', qty: 2, position: 1, product_name_custom: null },
    { id: 'e0', order_id: 'e', product_id: 'gal_frangipane_6', qty: 1, position: 0, product_name_custom: null },
    { id: 'c0', order_id: 'c', product_id: null, qty: 2, position: 0, product_name_custom: 'Pièce montée choux' }];
  d.production_done = [];
  return d;
}
const ouvrir = async (ctx, b, vue) => {
  const page = await preparePage(ctx, { db: db(), nowMs: NOW });
  await gotoApp(page); await enterBoutique(page, b);
  await page.evaluate(async ([v, j]) => { currentReapproDate = j; await setVue(v); }, [vue, J]);
  return page;
};
// chiffres du Local, lus sur la feuille A4 (mêmes calculs que la page)
const lignes = (page) => page.evaluate(() => { const o = {}, w = document.createElement('div'); w.style.position = 'absolute'; w.innerHTML = galFaireHtml(galState.data, galState.iso); document.body.appendChild(w); w.querySelectorAll('.gal-t tr[data-g], .gal-c tr[data-g]').forEach((tr) => { const k = (tr.closest('.gal-c') ? 'cartons ' : '') + tr.dataset.g; o[k] = [...tr.querySelectorAll('td')].slice(1).map((c) => c.innerText.replace(/\s+/g, ' ').trim()); }); w.remove(); return o; });
export const tests = [{
  name: 'v20.444 St-Avertin — le 2 janvier (fermé le 1er) = un mardi : gâteaux comptés à Veigné, bandeau ; le 3 : non',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'veigne', 'production');
    const t = await page.evaluate(() => document.getElementById('main-content').innerText);
    assert(/St-Avertin était fermé la veille/.test(t), 'bandeau');
    assert(/Eclair test/.test(t) && /Forêt noire test/.test(t), 'petits gâteaux de St-Av à Veigné');
    assert(!/hollandaise/i.test(t.split('Total à produire').pop()), 'galette spéciale : pas à Veigné');
    const r = await page.evaluate(() => { const f = (id, d) => veigneFaitPrevisStAv(products.find((x) => x.id === id), d); return [f('ecl_t', '2026-12-26'), f('ecl_t', '2027-01-02'), f('ecl_t', '2027-01-05'), f('ecl_t', '2027-01-03'), f('forn_t', '2027-01-03'), stAvReouvertureHtml('2027-01-03')]; });
    assertEq(r, [true, true, true, false, false, ''], 'jours');
    assertEq(await page.evaluate(() => [getProductionShopForProduct('ecl_t', 'saint-avertin', '2027-01-02'), getProductionShopForProduct('ecl_t', 'saint-avertin', '2027-01-03')]), ['veigne', 'saint-avertin'], 'commande client du lendemain de fermeture');
  }
}, {
  name: 'v20.444 Prod. Touriers — bouchées de Tours, galettes de Veigné / Tours comptées, bandeau rouge et « ✓ Vu » par équipe',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'prod_tour');
    const tot = (nom) => page.evaluate((n) => { const r = [...document.querySelectorAll('.prod-row')].find((x) => x.querySelector('.prod-name').textContent === n); return r ? r.querySelector('.cell.total').innerText.trim() : null; }, nom);
    assertEq(await tot('Bouchée à la reine'), '8', 'bouchées de Tours');
    assertEq(await tot('Galette hollandaise 6 parts'), '9', 'Veigné 5−2, Tours 2, St-Av 4−1, client 1');
    assertEq(await tot('Galette frangipane 6 parts crue'), '90', '3 cartons de 30');
    assertEq(await tot('Galette frangipane 6 parts'), null, 'frangipane du client de Veigné : cuite à Veigné');
    await page.evaluate(() => changeProductionDate(1)); assertEq(await tot('Galette frangipane 6 parts crue'), null, 'dimanche, pas de tournée : rien'); await page.evaluate(() => changeProductionDate(-1)); assertEq(await tot('Galette frangipane 6 parts crue'), '90', 'retour au 2');
    const box = () => page.evaluate(() => { const b = document.querySelector('.sf-box'); return b ? b.innerText : ''; });
    assert(/2 × Pièce montée choux/.test(await box()) && /M\. Libre/.test(await box()), 'bandeau : ' + await box());
    await page.evaluate(() => document.querySelector('.sf-box button').click());
    await page.waitForFunction(() => !document.querySelector('.sf-box') && document.querySelector('.sf-vus'));
    assert(await page.evaluate(() => window.__mockDB.production_done.some((r) => r.product_id === 'vu_tour_c0' && r.done_at && Number(r.qty_total) === 2)), 'vu enregistré');
    await page.evaluate(() => setVue('prod_boul'));
    await page.waitForSelector('.sf-box', { timeout: 5000 });   // les boulangers doivent le voir aussi
    await page.evaluate(() => setVue('prod_tour'));
    assert(await page.evaluate(() => !document.querySelector('.sf-box')), 'reste vu chez les touriers');
  }
}, {
  name: 'v20.451 👑 Galettes au Local — à cuire / cartons commandés, détail d\'un appui, 📦 Envoyer, trois boutons',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'galettes');
    await page.waitForSelector('.gal-v tr[data-g]', { timeout: 5000 });
    // hollandaise : Veigné 5 − 2 de reste + 1 client = 4, Tours 2, St-Av 4 − 1 = 3 ; frangipane crue : les cartons commandés, jamais le voulu
    assertEq(await lignes(page), { gal_hollandaise_6: ['9', '4', '2', '3'], 'cartons gal_frangipane_6': ['2 60 galettes', '1 30 galettes'] }, 'tableaux');
    await page.evaluate(() => document.querySelector('.gal-v tr[data-g="gal_hollandaise_6"] .gal-loc').click());
    const det = await page.evaluate(() => document.querySelector('.gal-det').innerText);
    assert(/Veigné · vitrine 5 − 2 de reste/.test(det) && /10:30 M\. Galette ×1 · Veigné/.test(det), 'détail : ' + det);
    assertEq(await page.evaluate(() => [galJoursCouverts('veigne', '2026-12-31'), galJoursCouverts('tours', '2027-01-02'), galJoursCouverts('veigne', '2027-01-02'), galJoursCouverts('veigne', '2027-01-03')]),
      [['2026-12-31'], ['2027-01-02', '2027-01-04'], ['2027-01-02', '2027-01-03', '2027-01-04'], []], 'jours couverts par un envoi cuit');
    // le Local n'a qu'1 carton : il corrige l'envoi
    await page.evaluate(() => { galEnvoiOuvrir('veigne'); galEnvoiQ(galEnvoi.L.findIndex((x) => x.pid === 'gal_frangipane_6_cru'), 0, '1'); document.getElementById('gal-env-ok').click(); });
    await page.waitForFunction(() => { const f = (p) => window.__mockDB.reappros.find((x) => x.product_id === p && x.boutique_id === 'veigne'); return f('gal_frangipane_6_cru').commander === '1' && f('gal_hollandaise_6') && f('gal_hollandaise_6').commander === '3'; });
    await page.waitForFunction(() => /Veigné ✓/.test((document.querySelector('.gal-v thead') || {}).textContent || ''));
    assertEq((await lignes(page))['cartons gal_frangipane_6'][0], '1 30 galettes', 'carton corrigé');
    for (const o of ['stock', 'magasins']) { await page.evaluate((o) => galOngletVoir(o), o); assertEq(await page.evaluate(() => ['.gal-k', '.gal-v', '.gal-c'].map((x) => !!document.querySelector(x))), [o === 'stock', o === 'magasins', o === 'magasins'], 'bouton ' + o); }
    await page.evaluate(() => setVue('prod_tour'));
    const rl = await page.evaluate(async (j) => { openRecapLocal('tour', j); for (let i = 0; i < 80 && !(rlState && rlState.data); i++) await new Promise((k) => setTimeout(k, 50)); return rlLignes().find((x) => x.key === 'gal_frangipane_6_cru').total; }, J);
    assertEq(rl, 60, 'récap touriers : 2 cartons');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.451 31/12 — tout est cuit au Local, clients compris, rien à cuire à Veigné et Tours',
  fn: async (ctx) => {
    const D = db(), N31 = '2026-12-31';
    D.products.find((x) => x.id === 'gal_hollandaise_6').supply_by_boutique = { veigne: 'on_site', tours: 'local', 'saint-avertin': 'local' };
    ['veigne', 'tours', 'saint-avertin'].forEach((b) => D.previs.push({ tenant_id: T, boutique_id: b, product_id: 'gal_frangipane_6', service_date: N31, qty: 6 }));
    D.market_entries = [{ id: 'm1', tenant_id: T, market_id: 'amboise', service_date: N31, product_id: 'gal_frangipane_6', marche: 6 }];
    const o = (id, shop, pid, q) => { D.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: 'Client ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: N31, status: 'confirmee' }); D.special_order_items.push({ id: id + '0', order_id: id, product_id: pid, qty: q, position: 0, product_name_custom: null }); };
    o('x', 'tours', 'gal_frangipane_6', 1); o('y', 'veigne', 'gal_hollandaise_6', 1);
    const go = async (b, vue, now, iso) => { const page = await preparePage(ctx, { db: JSON.parse(JSON.stringify(D)), nowMs: Date.parse(now) }); await gotoApp(page); await enterBoutique(page, b); await page.evaluate(async ([v, j]) => { currentReapproDate = j; await setVue(v); }, [vue, iso]); return page; };
    let page = await go('local', 'galettes', '2026-12-31T06:00:00+01:00', N31);
    await page.waitForSelector('.gal-v tr[data-g]', { timeout: 5000 });
    assertEq(await lignes(page), { gal_frangipane_6: ['25', '6', '7', '6', '6'], gal_hollandaise_6: ['1', '1', '·', '·', '·'] }, 'le 31');
    assertEq(await page.evaluate(() => [...document.querySelectorAll('.gal-v thead .gal-nb')].map((x) => x.innerText)), ['26', '7', '7', '6', '6'], 'totaux au-dessus de chaque boutique');
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });
    page = await go('veigne', 'galettes', '2026-12-30T19:00:00+01:00', '2026-12-30');
    await page.waitForSelector('.gal-b tr[data-g]', { timeout: 5000 });
    assert(!(await page.evaluate(() => document.querySelector('.gal-cuire'))) && /tout arrive cuit du Local/.test(await page.evaluate(() => document.getElementById('main-content').innerText)), 'le 30 au soir, rien à cuire pour le 31');
    await page.evaluate(() => { currentReapproDate = '2026-12-31'; return setVue('production'); });
    assert(!/frangipane/i.test((await page.evaluate(() => document.getElementById('main-content').innerText))), 'À produire de Veigné le 31');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.451 👑 Galettes en boutique — cuites, à cuire, voulu ; cartons de crues dans Cmd Local',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'veigne', 'galettes');
    await page.waitForSelector('.gal-b tr[data-g="gal_frangipane_6"]', { timeout: 5000 });
    const cuire = () => page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_frangipane_6"] .gal-cuire b').innerText);
    assertEq(await cuire(), '10', 'à cuire pour dimanche, avant comptage');
    const saisir = (k, v) => page.evaluate(([k, v]) => galSaisir(k, 'gal_frangipane_6', v), [k, v]);
    await saisir('reste', '4'); assertEq(await cuire(), '6', '10 voulues − 4 cuites');
    assertEq(await page.evaluate(() => [...document.querySelector('.gal-resume').children].map((x) => x.innerText)), ['Pour dim 3 : 10 galettes', '6 à cuire ici', '4 déjà en boutique'], 'résumé boutique');
    if (process.env.CAPTURE6) await page.screenshot({ path: process.env.CAPTURE6 });
    await saisir('voulu', '12'); assertEq(await cuire(), '8', '12 − 4');
    assert(!/Crues au froid/.test(await page.evaluate(() => document.getElementById('main-content').innerText)), 'plus de comptage des crues');
    assert(!(await page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire'))), 'spéciale : reçue cuite');
    await page.evaluate(() => setVue('reappro'));
    const c = await page.evaluate(() => [document.getElementById('main-content').innerText, [...document.querySelectorAll('select[data-pid="gal_frangipane_6_cru"] option')].slice(0, 5).map((o) => [o.value, o.textContent])]);
    assert(/commande tes cartons ici/.test(c[0]) && !/hollandaise 6/.test(c[0]), 'Cmd Local');
    assert(c[1].some((o) => o[0] === '1' && /1 carton \(30/.test(o[1])), 'menu en cartons : ' + JSON.stringify(c[1]));
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.447 hollandaise à Veigné — cartons de crues ; Tours et St-Av cuite ; retour d\'Amboise déduit',
  fn: async (ctx) => {
    const D = db();
    D.products.find((x) => x.id === 'gal_hollandaise_6').supply_by_boutique = { veigne: 'on_site', tours: 'local', 'saint-avertin': 'local' };
    D.products.push(Object.assign(p('gal_hollandaise_6_cru', 'Galette hollandaise 6 parts crue', 'viennoiserie', 'reappro', { veigne: 'local' }), CT));
    D.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_hollandaise_6', service_date: '2027-01-03', qty: 6 });
    D.reappros.push({ id: 'hc', tenant_id: T, boutique_id: 'veigne', product_id: 'gal_hollandaise_6_cru', service_date: J, commander: '1', sent_at: V + 'T10:00:00Z', supplier: 'local' });
    const mk = (m, j, o) => Object.assign({ id: 'mk' + m, tenant_id: T, market_id: m, service_date: j, product_id: 'gal_hollandaise_6' }, o);
    D.market_entries = [mk('amboise', V, { marche: 18, retour: 5, retour_dest: 'beaujardin' }), mk('beaujardin', J, { marche: 24 })];
    const go = async (b, vue) => { const page = await preparePage(ctx, { db: JSON.parse(JSON.stringify(D)), nowMs: NOW }); await gotoApp(page); await enterBoutique(page, b); await page.evaluate(async ([v, j]) => { currentReapproDate = j; await setVue(v); }, [vue, J]); return page; };
    let page = await go('local', 'galettes');
    await page.waitForSelector('.gal-v tr[data-g]', { timeout: 5000 });
    const L = await lignes(page);
    assertEq([L.gal_hollandaise_6, L['cartons gal_hollandaise_6']], [['24', '·', '2', '3', '19'], ['1 30 galettes', '·']], 'Tours 2, St-Av 3, Beaujardin 24 − 5');
    await page.evaluate(() => setVue('prod_tour'));
    const tot = (nom) => page.evaluate((n) => { const r = [...document.querySelectorAll('.prod-row')].find((x) => x.querySelector('.prod-name').textContent === n); return r ? r.querySelector('.cell.total').innerText.trim() : null; }, nom);
    assertEq([await tot('Galette hollandaise 6 parts crue'), await tot('Galette hollandaise 6 parts')], ['30', '24'], 'Prod. Touriers');
    page = await go('veigne', 'galettes');
    await page.waitForSelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire', { timeout: 5000 });
    assertEq(await page.evaluate(async () => { await galSaisir('reste', 'gal_hollandaise_6', '2'); return document.querySelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire b').innerText; }), '4', 'à cuire : 6 − 2 restes');
    assertEq(await page.evaluate(() => [['veigne', '2027-01-02'], ['tours', '2027-01-02'], ['saint-avertin', '2027-01-02'], ['veigne', '2026-12-31']].map((x) => getProductionShopForProduct('gal_hollandaise_6', x[0], x[1]))), ['veigne', 'local', 'local', 'local'], 'commandes clients');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.456 dimanche et lundi — déjà dans l\'envoi du samedi : gris, rien à refaire, clients comptés le samedi',
  fn: async (ctx) => {
    const D = db(), H = 'gal_hollandaise_6';
    D.previs = [['veigne', '2027-01-02', 5], ['veigne', '2027-01-03', 6], ['veigne', '2027-01-04', 7], ['tours', '2027-01-04', 3], ['saint-avertin', '2027-01-03', 8]].map((x) => ({ tenant_id: T, boutique_id: x[0], product_id: H, service_date: x[1], qty: x[2] }));
    D.special_orders = [{ id: 'dl', tenant_id: T, origin_shop: 'veigne', production_shop: 'local', customer_name: 'Dimanche', customer_phone: '0600000000', paiement: 'non_regle', pickup_date: '2027-01-03', status: 'confirmee' }];
    D.special_order_items = [{ id: 'dl0', order_id: 'dl', product_id: H, qty: 1, position: 0, product_name_custom: null }];
    D.reappros = []; D.sales = []; D.market_entries = [];
    const page = await preparePage(ctx, { db: D, nowMs: NOW }); await gotoApp(page); await enterBoutique(page, 'local');
    await page.evaluate(async (j) => { currentReapproDate = j; await setVue('galettes'); }, J);
    const lu = async (j) => { await page.waitForFunction((j) => galState.data && galState.iso === j && document.querySelector('.gal-v'), j); return page.evaluate((h) => { const r = document.querySelector('.gal-v tr[data-g="' + h + '"]'); return { loc: parseInt(r.querySelector('.gal-loc').innerText, 10) || 0, cl: ['veigne', 'tours', 'saint-avertin'].map((s) => r.querySelector('td[data-s="' + s + '"]').className), txt: r.innerText, stop: (document.querySelector('.gal-stop') || {}).innerText || '' }; }, H); };
    let x = await lu(J); assertEq([x.loc, x.cl[0], x.stop], [22, 'cu-local', ''], 'samedi : 5 + 6 + 1 client + 7 + 3');
    await page.evaluate(() => galJour(1)); x = await lu('2027-01-03');
    assertEq([x.loc, x.cl[0], x.cl[2]], [8, 'cu-la', 'cu-local'], 'dimanche : St-Avertin seulement'); assert(/ne rien refaire/.test(x.stop) && /envoi de sam 2/.test(x.txt), x.stop + x.txt);
    if (process.env.CAPTURE7) await page.screenshot({ path: process.env.CAPTURE7 });
    await page.evaluate(() => galJour(1)); x = await lu('2027-01-04');
    assertEq([x.loc, x.cl[0], x.cl[1]], [0, 'cu-la', 'cu-la'], 'lundi'); assert(/Rien à cuire au Local/.test(x.stop), x.stop);
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.447 👑 Galettes au Local — Magasins : voulu, à cuire sur place, modifiable ici',
  fn: async (ctx) => {
    const D = db();
    D.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_frangipane_6', service_date: J, qty: 12 });
    D.sales.push({ id: 'rx', tenant_id: T, boutique_id: 'veigne', product_id: 'gal_frangipane_6', date: '2026-12-31', reste_j1: 3 });
    const page = await preparePage(ctx, { db: D, nowMs: NOW });
    await gotoApp(page); await enterBoutique(page, 'local');
    await page.evaluate(async (j) => { currentReapproDate = j; galOnglet = 'magasins'; await setVue('galettes'); }, J);
    await page.waitForSelector('.gal-v tr[data-g="gal_frangipane_6"]', { timeout: 5000 });
    const cell = (g, s) => page.evaluate(([g, s]) => { const c = document.querySelector('.gal-v tr[data-g="' + g + '"] td[data-s="' + s + '"]'), i = c.querySelector('input'); return [i ? i.value : null, c.innerText.replace(/\s+/g, ' ').trim()]; }, [g, s]);
    let c = await cell('gal_frangipane_6', 'veigne');
    assertEq(c[0], '12', 'voulu'); assert(/\+ 2 clients/.test(c[1]) && /cuire 11 \(− 3 de reste\)/.test(c[1]), c[1]);
    c = await cell('gal_hollandaise_6', 'saint-avertin'); assertEq(c[0], '4', 'St-Av'); assert(!/cuire/.test(c[1]), 'reçue cuite');
    // v20.454 — fond = lieu de cuisson, totaux par boutique (clients compris), résumé qui tombe juste
    const cu = await page.evaluate(() => ({ ve: document.querySelector('.gal-v tr[data-g="gal_frangipane_6"] td[data-s="veigne"]').className, sa: document.querySelector('.gal-v tr[data-g="gal_hollandaise_6"] td[data-s="saint-avertin"]').className,
      loc: document.querySelector('.gal-v tr[data-g="gal_hollandaise_6"] .gal-loc').innerText.replace(/\s+/g, ' '), col: [...document.querySelectorAll('.gal-v thead .gal-nb')].slice(1).map((x) => Number(x.innerText)), tot: parseInt(document.querySelector('.gal-resume b').innerText, 10), pu: [...document.querySelectorAll('.gal-resume .gal-pu')].map((x) => parseInt(x.innerText, 10)) }));
    assertEq([cu.ve, cu.sa], ['cu-veigne', 'cu-local'], 'couleurs'); const som = (L) => L.reduce((a, b) => a + b, 0);
    assert(cu.col[0] >= 14 && som(cu.col) === cu.tot && som(cu.pu) === cu.tot, 'totaux : ' + JSON.stringify(cu));
    if (process.env.CAPTURE5) await page.screenshot({ path: process.env.CAPTURE5 });
    const set = (g, s, v) => page.evaluate(([g, s, v]) => { const i = document.querySelector('.gal-in[data-s="' + s + '"][data-p="' + g + '"]'); i.value = v; i.dispatchEvent(new Event('change')); }, [g, s, v]);
    await set('gal_hollandaise_6', 'saint-avertin', '9');
    await page.waitForFunction(() => window.__mockDB.previs.some((x) => x.boutique_id === 'saint-avertin' && x.product_id === 'gal_hollandaise_6' && x.service_date === '2027-01-02' && Number(x.qty) === 9 && x.updated_by === 'chef_tour'));
    await set('gal_frangipane_6', 'veigne', '20');
    await page.waitForFunction(() => /cuire 19/.test(document.querySelector('.gal-v tr[data-g="gal_frangipane_6"]').innerText));
    assertEq((await lignes(page)).gal_hollandaise_6[3], '8', 'À faire recalculé : 9 − 1');
    await page.evaluate(() => { galOngletVoir('magasins'); galJour(1); });
    await page.waitForFunction(() => galState.data && galState.iso === '2027-01-03' && document.querySelector('.gal-v'));
    assertEq((await cell('gal_frangipane_6', 'tours')), [null, 'fermé'], 'Tours fermé le dimanche');
    await set('gal_hollandaise_6', 'veigne', '3');   // dimanche : livré samedi 2, aujourd'hui → pas encore parti
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.448 🧊 Stock de crues du Local — compter, fabriqué, cuit, cartons partis retirés, à fabriquer',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'galettes');
    await page.waitForSelector('.gal-v', { timeout: 5000 }); await page.evaluate(() => galOngletVoir('stock'));
    await page.waitForSelector('.gal-k tr[data-g]', { timeout: 5000 });
    const etat = (g) => page.evaluate((g) => { const t = document.querySelectorAll('.gal-k tr[data-g="' + g + '"] td'); return [t[1], t[4]].map((x) => x.innerText.replace(/\s+/g, ' ').trim()); }, g);
    const F = 'gal_frangipane_6', H = 'gal_hollandaise_6', att = (g, i, v) => page.waitForFunction(([g, i, v]) => { const t = document.querySelectorAll('.gal-k tr[data-g="' + g + '"] td')[i]; return t && t.innerText.replace(/\s+/g, ' ').trim() === v; }, [g, i, v]);
    assertEq(await etat(F), ['pas compté', "90 pour aujourd'hui"], 'rien compté = rien déduit ; 3 cartons de 30');
    const compter = (o) => page.evaluate((o) => { galStkCompter(); const I = [...document.querySelectorAll('#gal-stk-modal input')]; Object.keys(o).forEach((k) => { I[galStkModal.L.findIndex((x) => x.pid === k)].value = o[k]; }); document.getElementById('gal-stk-ok').click(); }, o);
    await compter({ [F]: '70', [H]: '0' });
    await att(F, 1, '70'); await att(F, 4, "20 pour aujourd'hui"); await att(H, 1, '0');
    await page.evaluate(() => galStkFabrique('gal_frangipane_6', '40'));
    assertEq(await etat(F), ['110', '✓ 7 jours couverts'], '70 + 40');
    const envoyer = async (q) => { await page.evaluate((q) => { galEnvoiOuvrir('veigne'); galEnvoiQ(galEnvoi.L.findIndex((x) => x.pid === 'gal_frangipane_6_cru'), 0, q); document.getElementById('gal-env-ok').click(); }, q); await page.waitForFunction(() => !document.getElementById('gal-modal')); };
    await envoyer('2'); await att(F, 1, '50'); await att(F, 4, '✓ 7 jours couverts');
    await envoyer('1'); await att(F, 1, '80');   // corrigé : 1 carton revient
    // le livreur a déjà coché Tours : le carton sort quand même du stock, sa ligne ne bouge pas
    await page.evaluate(async () => { window.__mockDB.reappros.forEach((r) => { if (r.boutique_id === 'tours') { r.livre_at = '2027-01-02T08:00:00Z'; } }); await galCharger(galState.iso); galEnvoiOuvrir('tours'); document.getElementById('gal-env-ok').click(); });
    await att(F, 1, '50');
    assertEq(await page.evaluate(() => window.__mockDB.reappros.filter((r) => r.boutique_id === 'tours').map((r) => r.updated_by === 'touriers')), [false, false], 'livré : ligne intacte');
    await page.evaluate(() => { galStkFabrique('gal_hollandaise_6', '12'); }); await att(H, 1, '12');
    await page.evaluate(() => { const b = document.querySelector('.gal-k tr[data-g="gal_hollandaise_6"] .gal-cuit'); b.click(); b.click(); });
    await att(H, 1, '3');
    if (process.env.CAPTURE2) await page.screenshot({ path: process.env.CAPTURE2 });
    await page.evaluate(() => [...document.querySelectorAll('.gal-k tr[data-g="gal_hollandaise_6"] .gal-ann')].find((x) => /Annuler$/.test(x.innerText)).click()); await att(H, 1, '12');
    await page.evaluate(() => galStkCuit('gal_hollandaise_6', 15)); await att(H, 1, '-3');
    assert(await page.evaluate(() => /sous zéro/.test(document.getElementById('main-content').innerText)), 'alerte');
    await compter({ [H]: '4' }); await att(H, 1, '4');
    const mv = await page.evaluate(() => window.__mockDB.galettes_stock_mvt.map((m) => [m.product_id.slice(4, 8), m.kind, m.qty, m.theo]));
    assertEq(mv.slice(-1)[0], ['holl', 'compte', 4, -3], 'écart gardé');
    assertEq(mv.filter((m) => m[1] === 'envoi').map((m) => m[2]), [-60, 30, -30], 'envois en galettes');
    assert(!(await page.evaluate(() => [...document.querySelectorAll('.gal-k tr[data-g="gal_hollandaise_6"] .gal-ann')].some((x) => /Annuler$/.test(x.innerText)))), 'cuisson d\'avant le comptage : plus annulable');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.453 👑 Galettes — appui long sur une colonne : on la glisse, on la cache, retenu par site',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'veigne', 'galettes');
    await page.waitForSelector('.gal-b th[data-galcol]', { timeout: 5000 });
    const cols = () => page.evaluate(() => [...document.querySelector('.gal-b thead tr').cells].filter((c) => c.style.display !== 'none').map(galColNom));
    const tete = (nom) => page.locator('.gal-b th[data-galcol="' + nom + '"]').first();
    const prendre = async (nom) => { const b = await tete(nom).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + 8); await page.mouse.down(); await page.waitForSelector('.gal-tenue', { timeout: 2000 }); return b; };
    const long = async (nom) => { await prendre(nom); await page.mouse.up(); await page.waitForSelector('#gal-cols-modal', { timeout: 2000 }); };
    const glisser = async (nom, vers) => { const v = await tete(vers).boundingBox(), b = await prendre(nom); const x = v.x > b.x ? v.x + v.width - 5 : v.x + 5; await page.mouse.move(x, b.y + 8, { steps: 8 }); await page.mouse.up(); };
    const choix = (txt) => page.locator('#gal-cols-modal button', { hasText: txt }).click();
    assertEq(await cols(), ['Galette', '① Cuites qui restent', '② À cuire', 'Voulu'], 'départ');
    await glisser('① Cuites qui restent', 'Voulu');
    assertEq(await cols(), ['Galette', '② À cuire', 'Voulu', '① Cuites qui restent'], 'glissée au bout');
    assert(!(await page.evaluate(() => document.querySelector('#gal-cols-modal'))), 'glisser n\'ouvre pas la fenêtre');
    await glisser('Voulu', '② À cuire');
    assertEq(await cols(), ['Galette', 'Voulu', '② À cuire', '① Cuites qui restent'], 'glissée à gauche');
    assert(await page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_frangipane_6"]').cells[1].querySelector('[data-k="voulu"]')), 'les cases suivent');
    await glisser('② À cuire', 'Voulu');
    assertEq((await cols())[1], '② À cuire', 'en premier');
    assert(await page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_frangipane_6"]').cells[1].classList.contains('gal-cuire')), 'les lignes suivent');
    await long('① Cuites qui restent'); await choix('Cacher');
    assertEq(await cols(), ['Galette', '② À cuire', 'Voulu'], 'cachée');
    if (process.env.CAPTURE3) await page.screenshot({ path: process.env.CAPTURE3 });
    await page.evaluate(() => galCharger(galState.iso)); await page.waitForSelector('.gal-cachees');
    assertEq((await cols()).length, 3, 'retenu après rechargement');
    assertEq(await page.evaluate(() => Object.keys(localStorage).filter((k) => /gal_cols/.test(k))), ['lbdd_gal_cols_veigne_gal-b'], 'un réglage par site');
    await page.locator('.gal-cachees').first().click();
    assertEq((await cols()).length, 4, 'réaffichée');
    // au doigt (tablette) : la page ne défile pas pendant le glissement, même un peu de travers
    const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await page.evaluate(() => { document.body.style.minHeight = '3000px'; scrollTo(0, 0); });
    const doigt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const b1 = await tete('② À cuire').boundingBox(), b2 = await tete('Voulu').boundingBox(), y = b1.y + 8;
    await doigt('touchStart', b1.x + 30, y); await page.waitForSelector('.gal-tenue', { timeout: 2000 });
    for (let k = 1; k <= 10; k++) await doigt('touchMove', b1.x + 30 + (b2.x + b2.width - 40 - b1.x) * k / 10, y + k * 4);
    if (process.env.CAPTURE4) await page.screenshot({ path: process.env.CAPTURE4 });
    await doigt('touchEnd'); await page.waitForFunction(() => !document.querySelector('.gal-tenue'));
    const c4 = await cols(); assert(c4.indexOf('Voulu') < c4.indexOf('② À cuire'), 'au doigt : ' + c4);
    assertEq(await page.evaluate(() => scrollY), 0, 'pas de défilement');
    // Local : colonnes des boutiques, détail à la bonne largeur
    const p2 = await ouvrir(ctx, 'local', 'galettes');
    await p2.waitForSelector('.gal-v th[data-galcol]', { timeout: 5000 });
    await p2.evaluate(() => { galColsEcrire('gal-v', { ordre: ['Tours'], cache: ['Veigné'] }); galDetailVoir('gal_hollandaise_6'); });
    assertEq(await p2.evaluate(() => [[...document.querySelector('.gal-v thead tr').cells].filter((c) => c.style.display !== 'none').map(galColNom), document.querySelector('.gal-det td').colSpan]), [['Galette', 'Tours', '🔥 Local', 'St-Av.'], 4], 'Local');
    assert(page.__pageErrors.length === 0 && p2.__pageErrors.length === 0, String(page.__pageErrors) + String(p2.__pageErrors));
  }
}];
