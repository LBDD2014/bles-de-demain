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
  d.reappros = [re('tours', 'gal_hollandaise_6', 2), re('veigne', 'gal_frangipane_6_cru', 3)];
  const sa = (b, pid, r) => ({ id: 'sa' + b + pid, tenant_id: T, boutique_id: b, product_id: pid, date: V, matin: 5, aprem: null, reste_j1: r, reste_j2: null, perte: null });
  d.sales = [sa('veigne', 'gal_hollandaise_6', 2), sa('saint-avertin', 'gal_hollandaise_6', 1), sa('tours', 'gal_frangipane_6', 0)];
  const o = (id, shop, nom) => ({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: nom, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J, pickup_time: '10:30', status: 'confirmee', notes: '' });
  d.special_orders = [o('a', 'tours', 'Mme Bouchees'), o('b', 'veigne', 'M. Galette'), o('c', 'local', 'M. Libre')];
  d.special_order_items = [
    { id: 'a0', order_id: 'a', product_id: 'bouchee_reine_marche', fete_product_id: 59, qty: 8, position: 0, product_name_custom: 'Bouchées à la reine' },
    { id: 'b0', order_id: 'b', product_id: 'gal_hollandaise_6', qty: 1, position: 0, product_name_custom: null },
    { id: 'b1', order_id: 'b', product_id: 'gal_frangipane_6', qty: 2, position: 1, product_name_custom: null },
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
    assertEq(await tot('Galette frangipane 6 parts crue'), '3', 'crues pour Veigné');
    assertEq(await tot('Galette frangipane 6 parts'), null, 'frangipane du client de Veigné : cuite à Veigné');
    await page.evaluate(() => changeProductionDate(1)); assertEq(await tot('Galette frangipane 6 parts crue'), null, 'lendemain : rien'); await page.evaluate(() => changeProductionDate(-1)); assertEq(await tot('Galette frangipane 6 parts crue'), '3', 'retour au 2');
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
  name: 'v20.444 👑 Galettes — mêmes totaux que Prod. Touriers, restes de la veille par boutique, 7 jours',
  fn: async (ctx) => {
    const page = await ouvrir(ctx, 'local', 'galettes');
    await page.waitForSelector('.gal-t tr[data-g]', { timeout: 5000 });
    const r = await page.evaluate(() => { const o = {}; document.querySelectorAll('.gal-t tr[data-g]').forEach((tr) => { o[tr.dataset.g] = [...tr.querySelectorAll('td[data-s]')].map((c) => c.querySelector('b').innerText.trim()).concat(tr.querySelector('.pw-tot').innerText.trim()); }); return o; });
    assertEq(r.gal_hollandaise_6, ['3', '2', '3', '9'], 'hollandaise');
    assertEq(r.gal_frangipane_6, ['3 crues', '0', '0', '3'], 'frangipane');
    const re = await page.evaluate(() => document.querySelector('.gal-restes').innerText);
    assert(/Veigné hollandaise 6 p\. ×2/.test(re) && /Tours rien/.test(re) && /Avertin hollandaise 6 p\. ×1/.test(re), 'restes : ' + re);
    assert(/2 clients/.test(await page.evaluate(() => document.querySelector('.gal-t tr[data-g="gal_frangipane_6"]').innerText)), 'clients cuits à Veigné signalés');
    assert(await page.evaluate(() => /hollandaise 6 parts/.test(document.querySelector('.gal-s').innerText)), '7 jours');
    await page.evaluate(() => galJour(1));
    await page.waitForFunction(() => galState.data && galState.iso === '2027-01-03');
    assert(/restes pas saisis/.test(await page.evaluate(() => document.querySelector('.gal-restes').innerText)), 'veille pas encore saisie ≠ zéro');
  }
}];
