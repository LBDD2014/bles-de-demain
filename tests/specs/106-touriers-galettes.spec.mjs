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
function db() {
  const d = makeDB();
  d.products.push(p('gal_hollandaise_6', 'Galette hollandaise 6 parts', 'viennoiserie', 'both', L3), p('gal_frangipane_6', 'Galette frangipane 6 parts', 'viennoiserie', 'ventes', SP),
    p('gal_frangipane_6_cru', 'Galette frangipane 6 parts crue', 'viennoiserie', 'reappro', { veigne: 'local', tours: 'local' }),
    p('bouchee_reine_marche', 'Bouchée à la reine', 'traiteur', 'ventes', {}),
    p('ecl_t', 'Eclair test', 'patisserie_petits', 'ventes', { veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }), p('forn_t', 'Forêt noire test', 'patisserie_petits', 'ventes', {}));
  const pv = (b, pid, qty) => ({ id: 'pv' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, service_date: J, qty });
  d.previs = [pv('saint-avertin', 'ecl_t', 8), pv('saint-avertin', 'forn_t', 3), pv('veigne', 'gal_hollandaise_6', 5), pv('saint-avertin', 'gal_hollandaise_6', 4)];
  const re = (b, pid, c) => ({ id: 're' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, service_date: J, commander: String(c), sent_at: V + 'T10:00:00Z', supplier: 'local' });
  d.reappros = [re('tours', 'gal_hollandaise_6', 2)];
  const pj = (b, j, qty) => ({ tenant_id: T, boutique_id: b, product_id: 'gal_frangipane_6', service_date: j, qty });
  d.previs.push(pj('veigne', '2027-01-03', 10), pj('veigne', '2027-01-04', 6), pj('veigne', '2027-01-05', 4), pj('tours', '2027-01-04', 7), pj('tours', '2027-01-05', 3));
  d.galettes_crues = [{ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_frangipane_6', date: '2026-12-31', qty: 5 }];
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
const lignes = (page) => page.evaluate(() => { const o = {}; document.querySelectorAll('.gal-t tr[data-g]').forEach((tr) => { o[tr.dataset.g] = [...tr.querySelectorAll('td[data-s]')].map((c) => c.querySelector('b').innerText.trim()).concat(tr.querySelector('.pw-tot').innerText.trim()); }); return o; });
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
    assertEq(await tot('Galette frangipane 6 parts crue'), '26', 'crues pour Veigné et Tours');
    assertEq(await tot('Galette frangipane 6 parts'), null, 'frangipane du client de Veigné : cuite à Veigné');
    await page.evaluate(() => changeProductionDate(1)); assertEq(await tot('Galette frangipane 6 parts crue'), null, 'dimanche, pas de tournée : rien'); await page.evaluate(() => changeProductionDate(-1)); assertEq(await tot('Galette frangipane 6 parts crue'), '26', 'retour au 2');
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
  name: 'v20.445 👑 Galettes au Local — voulu / cuites / crues séparés, envoi du samedi = dim + lun + mar, 📦 Envoyer',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'galettes');
    await page.waitForSelector('.gal-t tr[data-g]', { timeout: 5000 });
    const r = await lignes(page);
    assertEq(r.gal_hollandaise_6, ['3', '2', '3', '9'], 'hollandaise');
    // v20.446 — Châtaigne-Cassis (et toute nouvelle galette hors frangipane) : spéciale, cuite au Local ; frangipane et part : non
    assertEq(await page.evaluate(() => ['gal_chataigne_cassis_6', 'gal_pomme_6', 'gal_frangipane_6', 'gal_frangipane_part', 'gal_pomme_6_cru'].map((x) => galetteSpeciale(x))), [true, true, false, false, false], 'spéciales');
    // Veigné : dim 10 + lun 6 + mar 4 (+ 1 client mardi) − 5 crues au froid jeudi soir = 16 ; Tours : fermé dimanche, lun 7 + mar 3 = 10, crues pas comptées
    assertEq(r.gal_frangipane_6, ['16 crues', '10 crues', '0', '26'], 'frangipane : crues seulement, les cuites restées ne se déduisent pas');
    const re = await page.evaluate(() => document.querySelector('.gal-restes').innerText);
    assert(/Veigné \(jeu 31 au soir\) · cuites : pas compté · crues au froid : frangipane 6 p\. ×5/.test(re), 'restes : ' + re);
    // jeudi 31 : le 1er est fermé, l'envoi couvre le samedi 2
    assertEq(await page.evaluate(() => [galJoursCouverts('veigne', '2026-12-31', true), galJoursCouverts('tours', '2027-01-02', true), galJoursCouverts('veigne', '2027-01-02', false), galJoursCouverts('veigne', '2027-01-03', true)]),
      [['2027-01-02'], ['2027-01-04', '2027-01-05'], ['2027-01-02', '2027-01-03', '2027-01-04'], []], 'jours couverts');
    await page.evaluate(() => { galEnvoiOuvrir('veigne'); const i = galEnvoi.L.findIndex((x) => x.pid === 'gal_frangipane_6_cru'); galEnvoiQ(i, 0, '14'); });
    await page.evaluate(() => document.getElementById('gal-env-ok').click());
    await page.waitForFunction(() => window.__mockDB.reappros.some((x) => x.product_id === 'gal_frangipane_6_cru' && x.boutique_id === 'veigne' && x.commander === '14' && x.sent_at && x.updated_by === 'touriers'));
    await page.waitForFunction(() => /envoyé 14/.test((document.querySelector('.gal-t') || {}).innerText || ''));
    assertEq((await lignes(page)).gal_frangipane_6[0], '16 crues', 'le besoin ne s\'additionne pas à l\'envoi');
    // Prod. Touriers et ✏️ Récap : mêmes chiffres
    await page.evaluate(() => setVue('prod_tour'));
    const t = await page.evaluate(() => { const x = [...document.querySelectorAll('.prod-row')].find((e) => e.querySelector('.prod-name').textContent === 'Galette frangipane 6 parts crue'); return x && x.querySelector('.cell.total').innerText.trim(); });
    assertEq(t, '26', 'Prod. Touriers');
    const rl = await page.evaluate(async (j) => { openRecapLocal('tour', j); for (let i = 0; i < 80 && !(rlState && rlState.data); i++) await new Promise((k) => setTimeout(k, 50)); return rlLignes().find((x) => x.key === 'gal_frangipane_6_cru').total; }, J);
    assertEq(rl, 26, 'récap touriers');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.445 👑 Galettes en boutique — le soir : cuites, à cuire, crues ; rien à commander dans Cmd Local',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'veigne', 'galettes');
    await page.waitForSelector('.gal-b tr[data-g="gal_frangipane_6"]', { timeout: 5000 });
    const cuire = () => page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_frangipane_6"] .gal-cuire b').innerText);
    assertEq(await cuire(), '10', 'à cuire pour dimanche, avant comptage');
    const saisir = (k, v) => page.evaluate(([k, v]) => { const i = document.querySelector('.gal-in[data-k="' + k + '"][data-p="gal_frangipane_6"]'); i.value = v; return galSaisir(k, 'gal_frangipane_6', v); }, [k, v]);
    await saisir('reste', '4');
    assertEq(await cuire(), '6', '10 voulues − 4 cuites');
    await saisir('crue', '3'); await saisir('voulu', '12');
    assertEq(await cuire(), '8', '12 − 4');
    const b = await page.evaluate(() => { const d = window.__mockDB, f = (t, k) => d[t].filter((x) => x.boutique_id === 'veigne' && x.product_id === 'gal_frangipane_6' && (x.date || x.service_date) === k); return [f('sales', '2027-01-02')[0].reste_j1, f('galettes_crues', '2027-01-02')[0].qty, f('previs', '2027-01-03').map((x) => x.qty)]; });
    assertEq(b, [4, 3, [12]], 'trois cases différentes en base');
    assert(!(await page.evaluate(() => document.querySelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire'))), 'spéciale : reçue cuite, rien à cuire');
    await page.evaluate(() => setVue('reappro'));
    const c = await page.evaluate(() => document.getElementById('main-content').innerText);
    assert(/rien à commander ici/.test(c) && !/frangipane 6 parts/.test(c) && !/hollandaise 6/.test(c), 'Cmd Local sans galettes');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.447 hollandaise à Veigné — envoyée crue, cuite sur place, commandes clients comprises ; Tours et St-Av cuite ; retour d\'Amboise déduit',
  fn: async (ctx) => {
    const D = db();
    D.products.find((x) => x.id === 'gal_hollandaise_6').supply_by_boutique = { veigne: 'on_site', tours: 'local', 'saint-avertin': 'local' };
    D.products.push(p('gal_hollandaise_6_cru', 'Galette hollandaise 6 parts crue', 'viennoiserie', 'reappro', { veigne: 'local', tours: 'local' }));
    const pv = (j, qty) => ({ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_hollandaise_6', service_date: j, qty });
    D.previs.push(pv('2027-01-03', 6), pv('2027-01-04', 9), pv('2027-01-05', 3));
    D.galettes_crues.push({ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_hollandaise_6', date: '2026-12-31', qty: 4 });
    D.special_order_items.push({ id: 'e1', order_id: 'e', product_id: 'gal_hollandaise_6', qty: 2, position: 1, product_name_custom: null });
    const mk = (m, j, o) => Object.assign({ id: 'mk' + m, tenant_id: T, market_id: m, service_date: j, product_id: 'gal_hollandaise_6' }, o);
    D.market_entries = [mk('amboise', V, { marche: 18, retour: 5, retour_dest: 'beaujardin' }), mk('beaujardin', J, { marche: 24 })];
    const go = async (b, vue) => { const page = await preparePage(ctx, { db: JSON.parse(JSON.stringify(D)), nowMs: NOW }); await gotoApp(page); await enterBoutique(page, b); await page.evaluate(async ([v, j]) => { currentReapproDate = j; await setVue(v); }, [vue, J]); return page; };
    let page = await go('local', 'galettes');
    await page.waitForSelector('.gal-t tr[data-g]', { timeout: 5000 });
    // Veigné crue : 6 + 9 + 3 + 2 (client du mardi) − 4 au froid = 16 ; Tours 2 cuites ; St-Av 4 − 1 ; Beaujardin 24 − 5 ; le client de Veigné du 2 se cuit à Veigné
    assertEq((await lignes(page)).gal_hollandaise_6.slice(0, 3), ['16 crues', '2', '3'], 'hollandaise');
    const tr = await page.evaluate(() => document.querySelector('.gal-t tr[data-g="gal_hollandaise_6"]').innerText);
    assert(/16 crues \+ 24 cuites/.test(tr) && /19/.test(tr) && /− 5 revenues d'Amboise/.test(tr), 'total et retour : ' + tr);
    assert(/sauf hollandaise : CRUE à Veigné/.test(await page.evaluate(() => document.querySelector('.gal-t').innerText)), 'titre');
    await page.evaluate(() => galEnvoiOuvrir('veigne'));
    assertEq(await page.evaluate(() => galEnvoi.L.filter((x) => /hollandaise/.test(x.pid)).map((x) => [x.pid, x.q])), [['gal_hollandaise_6_cru', 16]], 'envoi Veigné');
    await page.evaluate(() => { galEnvoi = null; galEnvoiRendre(); galEnvoiOuvrir('tours'); });
    assertEq(await page.evaluate(() => galEnvoi.L.filter((x) => /hollandaise/.test(x.pid)).map((x) => [x.pid, x.q])), [['gal_hollandaise_6', 2]], 'envoi Tours');
    await page.evaluate(() => { galEnvoi = null; galEnvoiRendre(); });
    await page.evaluate(() => setVue('prod_tour'));
    const tot = (nom) => page.evaluate((n) => { const r = [...document.querySelectorAll('.prod-row')].find((x) => x.querySelector('.prod-name').textContent === n); return r ? r.querySelector('.cell.total').innerText.trim() : null; }, nom);
    assertEq([await tot('Galette hollandaise 6 parts crue'), await tot('Galette hollandaise 6 parts')], ['16', '24'], 'Prod. Touriers : crues Veigné, cuites Tours 2 + St-Av 3 + Beaujardin 19');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    page = await go('veigne', 'galettes');
    await page.waitForSelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire', { timeout: 5000 });
    assertEq(await page.evaluate(async () => { await galSaisir('reste', 'gal_hollandaise_6', '2'); return document.querySelector('.gal-b tr[data-g="gal_hollandaise_6"] .gal-cuire b').innerText; }), '4', 'à cuire : 6 − 2 restes');
    assertEq(await page.evaluate(() => [getProductionShopForProduct('gal_hollandaise_6', 'veigne', '2027-01-02'), getProductionShopForProduct('gal_hollandaise_6', 'tours', '2027-01-02'), getProductionShopForProduct('gal_hollandaise_6', 'saint-avertin', '2027-01-02'), getProductionShopForProduct('gal_hollandaise_6', 'local', '2027-01-02')]), ['veigne', 'local', 'local', 'local'], 'commandes clients');
    await page.evaluate(() => setVue('production'));
    assert(/hollandaise 6 parts/.test(await page.evaluate(() => document.getElementById('main-content').innerText)), 'À produire de Veigné');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.447 👑 Galettes au Local — tableau par magasin : voulu, cuisson de la veille, modifiable ici',
  fn: async (ctx) => {
    const D = db();
    D.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: 'gal_frangipane_6', service_date: J, qty: 12 });
    D.sales.push({ id: 'rx', tenant_id: T, boutique_id: 'veigne', product_id: 'gal_frangipane_6', date: '2026-12-31', reste_j1: 3 });
    const page = await preparePage(ctx, { db: D, nowMs: NOW });
    await gotoApp(page); await enterBoutique(page, 'local');
    await page.evaluate(async (j) => { currentReapproDate = j; await setVue('galettes'); }, J);
    await page.waitForSelector('.gal-v tr[data-g="gal_frangipane_6"]', { timeout: 5000 });
    const cell = (g, s) => page.evaluate(([g, s]) => { const c = document.querySelector('.gal-v tr[data-g="' + g + '"] td[data-s="' + s + '"]'), i = c.querySelector('input'); return [i ? i.value : null, c.innerText.replace(/\s+/g, ' ').trim()]; }, [g, s]);
    // samedi 2 : 12 en vitrine + 2 clients − 3 cuites restées jeudi soir (fermé le 1er) = 11 à cuire
    let c = await cell('gal_frangipane_6', 'veigne');
    assertEq(c[0], '12', 'voulu'); assert(/\+ 2 clients/.test(c[1]) && /cuire 11 jeu 31 au soir \(− 3 de reste\)/.test(c[1]), c[1]);
    c = await cell('gal_hollandaise_6', 'saint-avertin'); assertEq(c[0], '4', 'St-Av'); assert(!/cuire/.test(c[1]), 'reçue cuite');
    const set = (g, s, v) => page.evaluate(([g, s, v]) => { const i = document.querySelector('.gal-in[data-s="' + s + '"][data-p="' + g + '"]'); i.value = v; i.dispatchEvent(new Event('change')); }, [g, s, v]);
    await set('gal_hollandaise_6', 'saint-avertin', '9');
    await page.waitForFunction(() => window.__mockDB.previs.some((x) => x.boutique_id === 'saint-avertin' && x.product_id === 'gal_hollandaise_6' && x.service_date === '2027-01-02' && Number(x.qty) === 9 && x.updated_by === 'chef_tour'));
    await page.waitForFunction(() => document.querySelector('.gal-t tr[data-g="gal_hollandaise_6"] td[data-s="saint-avertin"] b').innerText === '8');   // 9 − 1 de reste : À faire recalculé
    await set('gal_frangipane_6', 'veigne', '20');   // l'envoi du samedi 2 est parti jeudi 31
    await page.waitForFunction(() => /déjà parti \(jeu 31\)/.test(document.body.innerText));
    assert(/cuire 19/.test((await cell('gal_frangipane_6', 'veigne'))[1]), 'à cuire recalculé');
    await page.evaluate(() => galJour(1));
    await page.waitForFunction(() => galState.data && galState.iso === '2027-01-03');
    assertEq((await cell('gal_frangipane_6', 'tours')), [null, 'fermé'], 'Tours fermé le dimanche');
    assertEq((await cell('gal_frangipane_6', 'veigne'))[0], '10', 'dimanche');
    await page.setViewportSize({ width: 1024, height: 1400 });
    await page.evaluate(() => document.querySelector('.gal-v').scrollIntoView({ block: 'center' }));
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}, {
  name: 'v20.448 🧊 Stock de crues du Local — compter, fabriqué, cuit, envoi retiré tout seul, à fabriquer',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'galettes');
    await page.waitForSelector('.gal-k tr[data-g]', { timeout: 5000 });
    const etat = (g) => page.evaluate((g) => { const t = document.querySelectorAll('.gal-k tr[data-g="' + g + '"] td'); return [t[1], t[4]].map((x) => x.innerText.replace(/\s+/g, ' ').trim()); }, g);
    const F = 'gal_frangipane_6', H = 'gal_hollandaise_6', att = (g, i, v) => page.waitForFunction(([g, i, v]) => { const t = document.querySelectorAll('.gal-k tr[data-g="' + g + '"] td')[i]; return t && t.innerText.replace(/\s+/g, ' ').trim() === v; }, [g, i, v]);
    assertEq(await etat(F), ['pas compté', "26 pour aujourd'hui"], 'rien compté = rien déduit');
    await page.evaluate(() => { galStkCompter(); const I = [...document.querySelectorAll('#gal-stk-modal input')]; I[galStkModal.L.findIndex((x) => x.pid === 'gal_frangipane_6')].value = '20'; I[galStkModal.L.findIndex((x) => x.pid === 'gal_hollandaise_6')].value = '0'; document.getElementById('gal-stk-ok').click(); });
    await att(F, 1, '20'); await att(F, 4, "6 pour aujourd'hui"); await att(H, 1, '0');
    await page.evaluate(() => galStkFabrique('gal_frangipane_6', '10'));
    assertEq(await etat(F), ['30', '✓ 7 jours couverts'], '20 + 10');
    // envoi à Veigné : 16 crues retirées ; corrigé à 14 : + 2 seulement
    const envoyer = async (q) => { await page.evaluate((q) => { galEnvoiOuvrir('veigne'); galEnvoiQ(galEnvoi.L.findIndex((x) => x.pid === 'gal_frangipane_6_cru'), 0, q); document.getElementById('gal-env-ok').click(); }, q); await page.waitForFunction(() => !document.getElementById('gal-modal')); };
    await envoyer('16'); await att(F, 1, '14'); await att(F, 4, '✓ 7 jours couverts');
    await envoyer('14'); await att(F, 1, '16');
    // cuit au Local : 9 hollandaises prévues (Veigné 3, Tours 2, St-Av 3, client 1), un appui ; double appui = une seule fois
    await page.evaluate(() => { galStkFabrique('gal_hollandaise_6', '12'); }); await att(H, 1, '12');
    await page.evaluate(() => { const b = document.querySelector('.gal-k tr[data-g="gal_hollandaise_6"] .gal-cuit'); b.click(); b.click(); });
    await att(H, 1, '3');
    assertEq((await etat(H))[1], '✓ 7 jours couverts', 'cuites : plus à fabriquer');
    await page.evaluate(() => [...document.querySelectorAll('.gal-k tr[data-g="gal_hollandaise_6"] .gal-ann')].find((x) => /Annuler$/.test(x.innerText)).click()); await att(H, 1, '12');
    if (process.env.CAPTURE2) { await page.setViewportSize({ width: 1024, height: 1700 }); await page.screenshot({ path: process.env.CAPTURE2 }); }
    // sous zéro = rouge ; un comptage recale et garde l'écart
    await page.evaluate(() => galStkCuit('gal_hollandaise_6', 15)); await att(H, 1, '-3');
    assert(await page.evaluate(() => /sous zéro/.test(document.getElementById('main-content').innerText)), 'alerte');
    await page.evaluate(() => { galStkCompter(); document.querySelectorAll('#gal-stk-modal input')[galStkModal.L.findIndex((x) => x.pid === 'gal_hollandaise_6')].value = '4'; document.getElementById('gal-stk-ok').click(); }); await att(H, 1, '4');
    const mv = await page.evaluate(() => window.__mockDB.galettes_stock_mvt.map((m) => [m.product_id.slice(4, 8), m.kind, m.qty, m.theo]));
    assertEq(mv.slice(-1)[0], ['holl', 'compte', 4, -3], 'écart gardé');
    assertEq(mv.filter((m) => m[1] === 'envoi').map((m) => m[2]), [-16, 2], 'envoi puis correction');
    assert(!(await page.evaluate(() => [...document.querySelectorAll('.gal-k tr[data-g="gal_hollandaise_6"] .gal-ann')].some((x) => /Annuler$/.test(x.innerText)))), 'cuisson d\'avant le comptage : plus annulable');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
  }
}];
