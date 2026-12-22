/* ============================================================
   v20.432 — 🍡 Petits fours dans le récap pâtisserie (Phil, 22/12/2026, option A) : sucrés et salés, magasins et marché
   modifiables, clients (fiche + carte de Noël) en lecture ; tout est fait à Veigné, marchés compris.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID as T } from '../helpers/fixtures.mjs';
const J = '2026-12-24', NOW = new Date('2026-12-22T08:00:00').getTime();
const X16 = 'plateau_mini_sucres_16_p_t9iz', SAL = 'plateau_minis_sales_x25_oo4t';
function db() {
  const d = makeDB();
  d.products.push(
    { id: X16, tenant_id: T, name: 'Plateau mini sucrés 16 pièces', category: 'patisserie_gros', actif: true, usage: 'ventes', supply_by_boutique: '{}', marches: ['amboise'] },
    { id: SAL, tenant_id: T, name: 'Plateau minis salés x25', category: 'traiteur', actif: true, usage: 'ventes', supply_by_boutique: '{}', marches: ['amboise'] });
  d.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: X16, service_date: J, qty: 10 }, { tenant_id: T, boutique_id: 'saint-avertin', product_id: X16, service_date: J, qty: 6 });
  d.market_entries = [
    { id: 'me1', tenant_id: T, market_id: 'amboise', service_date: J, product_id: X16, marche: 2, commande: 3, commande_tranchee: null },
    { id: 'me2', tenant_id: T, market_id: 'amboise', service_date: J, product_id: SAL, marche: 2, commande: 3, commande_tranchee: null }];
  const o = (id, shop, nom) => d.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: nom, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J, pickup_time: '10:00', status: 'confirmee', notes: nom === 'M. Carte' ? 'Baguettes bien blanches' : null });
  o('a', 'saint-avertin', 'Mme Fiche'); o('b', 'tours', 'M. Carte');
  d.special_order_items = (d.special_order_items || []).concat([
    { id: 'a0', order_id: 'a', product_id: SAL, qty: 3, position: 0, product_name_custom: null },
    { id: 'a1', order_id: 'a', product_id: X16, qty: 1, position: 1, product_name_custom: null },
    { id: 'b0', order_id: 'b', product_id: null, fete_product_id: 58, prod_site: 'veigne', qty: 4, position: 0, product_name_custom: 'Mini feuilletés x25' },
    { id: 'b1', order_id: 'b', product_id: null, fete_product_id: 18, prod_site: 'veigne', qty: 6, position: 1, product_name_custom: 'Mignardises sucrées x16' },
    { id: 'b2', order_id: 'b', product_id: null, fete_product_id: 60, prod_site: 'veigne', qty: 2, position: 2, product_name_custom: 'Mignardises sucrées x9' },
    { id: 'b3', order_id: 'b', product_id: null, fete_product_id: 59, prod_site: 'veigne', qty: 8, position: 3, product_name_custom: 'Bouchées à la reine — pièce' }]);
  return d;
}
const tot = (page, k) => page.evaluate((x) => { const c = document.querySelector('#rp-modal .rp-pf tr[data-k="' + x + '"] .pw-tot'); return c && c.innerText.trim(); }, k);
export const tests = [{
  name: 'Petits fours (v20.432) — sucrés / salés dans le récap, prévis et marché modifiables, tout à Veigné',
  fn: async (ctx) => {
    const page = await preparePage(ctx, { db: db(), nowMs: NOW });
    await gotoApp(page);
    await enterBoutique(page, 'veigne');
    await page.evaluate((j) => openRecapPat(j), J);
    await page.waitForSelector('#rp-modal .rp-pf tr[data-k]', { timeout: 8000 });
    assertEq(await tot(page, X16), '28', 'x16 : 10 + 6 + marché 5 + clients 7 (fiche 1 + carte 6)');
    assertEq(await tot(page, 'plateau_mini_sucres_9_pi_i3sk'), '2', 'x9 : la carte seule, pas mélangée au x16');
    assertEq(await tot(page, SAL), '12', 'salés : marché 5 + clients 7 (fiche 3 + carte 4)');
    assertEq(await tot(page, 'pf_bouchees'), '8', 'bouchées de la carte');
    assert(!(await page.evaluate((k) => rpLignes().some((r) => r.key === k), X16)), 'pas compté deux fois dans les gâteaux');
    let det = '';
    for (const m of ['sa', 'to']) { await page.evaluate((k) => rpDetail(k), SAL + '|' + m); det += await page.evaluate(() => document.querySelector('#rp-modal .rp-det').innerText); }
    assert(/Mme Fiche/.test(det) && /M\. Carte/.test(det), 'détail des clients : ' + det);
    // prévis des salés, Veigné puis St-Avertin
    for (const [kind, shop, v] of [['ve', 'veigne', '5'], ['saPv', 'saint-avertin', '3']]) {
      await page.evaluate(([k, kd, vv]) => { const i = document.querySelector('#rp-modal .rp-pf tr[data-k="' + k + '"] input[data-kind="' + kd + '"]'); i.value = vv; i.dispatchEvent(new Event('change')); }, [SAL, kind, v]);
      await page.waitForFunction(([k, s, vv]) => window.__mockDB.previs.some((p) => p.boutique_id === s && p.product_id === k && Number(p.qty) === Number(vv) && p.updated_by === 'chef_pat'), [SAL, shop, v]);
    }
    assertEq(await tot(page, SAL), '20', 'total après les prévis');
    assert(/note de toute la commande : « Baguettes bien blanches »/.test(det), 'la note de la commande est annoncée comme telle');
    // v20.433 — Tours : commande à Veigné, comptée comme envoyée
    await page.evaluate((k) => { const i = document.querySelector('#rp-modal .rp-pf tr[data-k="' + k + '"] input[data-kind="to"]'); i.value = '2'; i.dispatchEvent(new Event('change')); }, SAL);
    await page.waitForFunction((k) => (window.__mockDB.reappros || []).some((r) => r.boutique_id === 'tours' && r.product_id === k && String(r.commander) === '2' && r.sent_at && r.supplier === 'veigne'), SAL);
    assertEq(await tot(page, SAL), '22', 'Tours compte dans le total');
    // marché : la feuille 🧺 par-dessus, puis chiffres relus
    await page.evaluate((k) => rpMarche('amboise', k), SAL);
    await page.waitForFunction(() => mfEd && marcheFeuille && marcheFeuille.fam === 'p');
    await page.evaluate(async () => { mfEd.marche = 6; await mfEdEnregistrer(); });
    await page.waitForFunction((k) => window.__mockDB.market_entries.some((e) => e.product_id === k && Number(e.marche) === 6), SAL);
    await page.evaluate(() => marcheFeuilleFermer());
    await page.waitForFunction((k) => { const c = document.querySelector('#rp-modal .rp-pf tr[data-k="' + k + '"] .pw-tot'); return c && c.innerText.trim() === '26'; }, SAL);
    // routage : à Veigné partout, plus chez les touriers ; Prod Noël : même ligne que la carte
    const r = await page.evaluate(([s, x]) => [getProductionShopForProduct(s, 'saint-avertin'), getProductionShopForProduct(x, 'tours'), marcheFamille(products.find((p) => p.id === s), s), noelCleItem({ product_id: s })], [SAL, X16]);
    assertEq(r, ['veigne', 'veigne', 'p', 'noel_mini_feuilletes'], 'routage');
    await page.evaluate(() => rpImprimer());
    await page.waitForTimeout(200);
    const job = await page.evaluate(() => JSON.parse(localStorage.getItem('lbdd_print_job') || 'null'));
    if (job) assert(/Petits fours/.test(job.html) && /Mme Fiche/.test(job.html), 'feuille A4');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    await page.close();
  }
}, {
  name: 'Petits fours (v20.434) — Tours les commande sur Cmd Veigné Pât., Stock Pât. et le récap les voient',
  fn: async (ctx) => {
    const d = db();
    d.category_settings = (d.category_settings || []).filter((c) => c.category !== 'traiteur').concat([{ tenant_id: T, category: 'traiteur', a_previs: true }]);
    d.products.filter((p) => p.id === X16 || p.id === SAL).forEach((p) => { p.usage = 'both'; p.supply_by_boutique = JSON.stringify({ tours: 'veigne' }); });
    d.veigne_pat_stock = [X16, SAL].map((id) => ({ tenant_id: T, product_id: id, stock: 0, stock_unit: 'piece', unit_pieces: 1, actif: true, shops: ['tours'] }));
    d.reappros = [];
    const page = await preparePage(ctx, { db: d, nowMs: NOW });
    await gotoApp(page);
    await enterBoutique(page, 'tours');
    await page.evaluate(() => setVue('reappro_pat'));
    await page.waitForFunction(() => /Plateau minis salés x25/.test(document.getElementById('main-content').innerText), null, { timeout: 8000 });
    assert(/Plateau mini sucrés 16/.test(await page.evaluate(() => document.getElementById('main-content').innerText)), 'sucrés aussi');
    page.on('dialog', (x) => x.accept().catch(() => {}));
    await page.evaluate(async ([k, j]) => { window.confirm = () => true; currentReapproDate = j; reapprosData = { [k]: { avoir: '', commander: '3' } }; await upsertReappro(k); await sendReapproToSupplier('veigne'); }, [SAL, J]);
    await page.waitForFunction((k) => window.__mockDB.reappros.some((r) => r.boutique_id === 'tours' && r.product_id === k && String(r.commander) === '3' && r.sent_at), SAL);
    const st = await page.evaluate(async (j) => { veignePatDate = j; await loadVeignePatStock(); return [veignePatReassort.tours.map((r) => r.product_id), veignePatOrphelins.length]; }, J);
    assertEq(st, [[SAL], 0], 'Stock Pât. : à préparer pour Tours');
    await page.evaluate((j) => openRecapPat(j), J);
    await page.waitForSelector('#rp-modal .rp-pf tr[data-k]', { timeout: 8000 });
    assertEq(await tot(page, SAL), '15', 'récap : 12 + 3 de Tours');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    await page.close();
  }
}, {
  name: 'Répartition pâtisserie par boutique (v20.439) — magasin et clients séparés, client par client, marché à part',
  fn: async (ctx) => {
    const d = db();
    d.marche_commandes = [{ id: 'mc1', tenant_id: T, market_id: 'amboise', service_date: J, product_id: X16, client: 'Mme Marché', qty: 2 }];
    const page = await preparePage(ctx, { db: d, nowMs: NOW });
    await gotoApp(page);
    await enterBoutique(page, 'veigne');
    await page.evaluate((j) => openRecapPat(j), J);
    await page.waitForSelector('#rp-modal .rp-pf tr[data-k]', { timeout: 8000 });
    assert(await page.evaluate(() => [...document.querySelectorAll('#rp-modal button')].some((b) => /Répartition pâtisserie par boutique/.test(b.textContent))), 'bouton');
    const B = await page.evaluate(() => Object.fromEntries(rpRepartitionData().map((b) => [b.k, { mag: b.mag.map((x) => x.n + '=' + x.q), cli: b.cli.map((x) => x.n + '=' + x.q), det: b.det.map((o) => o.nom + ':' + o.l.map((l) => l.q).join('+')) }])));
    assertEq(B.sa.mag, ['Mignardises sucrées x16=6'], 'St-Av magasin = prévis, sans le client');
    assertEq(B.sa.cli, ['Mignardises sucrées x16=1', 'Minis salés / feuilletés x25=3'], 'St-Av clients à part');
    assertEq(B.sa.det, ['Mme Fiche:1+3'], 'client par client');
    assertEq(B.to.mag, [], 'Tours : rien au magasin');
    assertEq(B.to.det, ['M. Carte:6+2+4+8'], 'Tours : la commande de la carte');
    assertEq(B.amboise.mag, ['Mignardises sucrées x16=2', 'Minis salés / feuilletés x25=2'], 'marché : stand');
    assertEq(B.amboise.cli, ['Mignardises sucrées x16=3', 'Minis salés / feuilletés x25=3'], 'marché : commandes');
    assertEq(B.amboise.det, ['Mme Marché:2', 'Sans nom:1+3'], 'marché : clients, reste sans nom');
    const html = await page.evaluate(() => { let h; window._printDocument = (x) => { h = x; }; rpRepartition(); return h; });
    assert(/SORTIE MAGASIN/.test(html) && /COMMANDES CLIENTS/.test(html) && /SORTIE MARCHÉ/.test(html), 'feuille');
    assert(page.__pageErrors.length === 0, String(page.__pageErrors));
    await page.close();
  }
}];
