/* v20.441 — 📋 Récap du marché : par heure ou par client, loupe, mis de côté, heure, tickets retrait, feuille A4 */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const mc = (id, client, pid, qty, o) => Object.assign({ id, tenant_id: TENANT_ID, market_id: 'amboise', service_date: '2026-07-24', client, product_id: pid, libelle: null, qty, tranche: false, cuisson: null, note: null, position: 0 }, o);
export const tests = [{
  name: 'Récap du marché — tri heure / client, loupe, heure écrite, mis de côté, contenants, tickets et A4',
  fn: async (ctx) => {
    const d = makeDB();
    d.marche_commandes = [mc('a', 'Zoé', 'vt_trad', 2, { note: '6 pers. · réglé · retrait 9h' }), mc('b', 'Zoé', 'vt_trad_gr', 1, { tranche: true, position: 1 }),
      mc('c', 'Mme Alban', 'vt_trad', 3, { cuisson: 'bc', note: 'fruité 7 cm' }), mc('e', 'Bruno', 'vt_trad', 1, { note: 'vers 11h30' })];
    const page = await preparePage(ctx, { db: d });
    await gotoApp(page); await enterBoutique(page, 'amboise');
    await page.evaluate(async () => { setVue('marche'); });
    await page.waitForTimeout(400);
    await page.evaluate(async () => { currentMarketDate = '2026-07-24'; await loadMarketEntries('amboise', currentMarketDate); renderMarket(); });
    await page.click('.mc-bloc button:has-text("Récap")');
    const noms = () => page.$$eval('#mr-liste .rj-client', (l) => l.map((x) => x.textContent.replace(' ✓ réglé', '')));
    assertEq(await noms(), ['Zoé', 'Bruno', 'Mme Alban'], 'par heure, sans heure à la fin');
    await page.click('#mr-ov button:has-text("Par client")');
    assertEq(await noms(), ['Mme Alban', 'Bruno', 'Zoé'], 'par client');
    await page.fill('#mr-ov input[type=search]', 'zoe');
    assertEq(await noms(), ['Zoé'], 'loupe sans accent');
    await page.fill('#mr-ov input[type=search]', '');
    await page.evaluate(() => { mrCont('zoe', 1); window.__t = []; printLabels = (h) => window.__t.push(h); _printDocument = (h) => window.__t.push(h); printWindowOpen = () => null; mrPrint(); mrPrintA4(); });
    const [t, a4] = await page.evaluate(() => window.__t);
    assertEq((t.match(/class="lb lb-sac"/g) || []).length, 4, 'un ticket par client, deux pour Zoé');
    assert(/1\/2/.test(t) && /2\/2/.test(t) && /À TRANCHER/.test(t) && /Réglé ✓/.test(t) && /BC · fruité 7 cm/.test(t) && /11h30/.test(t), 'ticket : ' + t);
    assert(!/retrait 9h/.test(t) && /6 pers\./.test(t), 'l’heure sort de la précision, le reste y reste');
    assert(/par client · 3 clients/.test(a4) && /Mme Alban/.test(a4), 'A4');
    await page.evaluate(() => mrHeure('mme alban', '08:30'));
    assertEq(await page.evaluate(() => window.__mockDB.marche_commandes.find((x) => x.id === 'c').note), 'fruité 7 cm · retrait 8h30', 'heure enregistrée, précision gardée');
    await page.evaluate(() => mrHeure('zoe', ''));
    assertEq(await page.evaluate(() => window.__mockDB.marche_commandes.find((x) => x.id === 'a').note), '6 pers. · réglé', 'heure retirée');
    await page.evaluate(() => { mrFait('bruno'); mrSet('sort', 'nom'); });
    assertEq(await noms(), ['Mme Alban', 'Zoé'], 'mis de côté : cachée');
    await page.evaluate(async () => { closeMarcheRecap(); await openMarcheRecap(); mrSet('showDone', true); });
    assertEq((await noms()).length, 3, 'gardé sur la tablette, visible avec « Voir les faites »');
  },
}, {
  name: 'Récap du marché — « à découper » : chaque morceau sur le ticket de son client',
  fn: async (ctx) => {
    const d = makeDB();
    d.marche_commandes = [mc('a', 'Fougeron', 'vt_trad', 2), mc('b', 'Fruité à découper au marché', 'vt_trad_gr', 1, { note: 'Fougeron ≈ 4 cm · J-F 7 cm · Conan 1/3 (≈ 2,3 kg en tout)' })];
    const page = await preparePage(ctx, { db: d });
    await gotoApp(page); await enterBoutique(page, 'amboise');
    const r = await page.evaluate(async () => { currentMarketId = 'amboise'; await marcheCmdCharger('amboise', '2026-07-24'); await openMarcheRecap(); mrSet('sort', 'nom');
      return mrVisibles().map((c) => [c.client, c.items.map((i) => mrQ(i) + ' ' + i.note).join('|')]); });
    assertEq(r, [['Conan', '• 1/3'], ['Fougeron', '2 |• ≈ 4 cm'], ['J-F', '• 7 cm']], 'répartition');
  },
}, {
  name: 'Récap du marché — prix : carte de la fête, puis fiche à la pièce, sinon « ? »',
  fn: async (ctx) => {
    const page = await preparePage(ctx, { db: makeDB() });
    await gotoApp(page); await enterBoutique(page, 'amboise');
    const r = await page.evaluate(async () => {
      products.push({ id: 'mat', name: 'Mathis', prix_vente: 7, prix_vente_unite: 'kg' }, { id: 'mie', name: 'Pain de Mie', prix_vente: 11, prix_vente_unite: 'kg' },
        { id: 'rai', name: 'Pain aux Raisins', prix_vente: 1.7, prix_vente_unite: 'piece' }, { id: 'ppt', name: 'Petit pain tradition' }, { id: 'fru', name: 'Fruité', prix_vente: 16, prix_vente_unite: 'kg' });
      feteProducts = [{ nom: 'Mathis', prix: 5.7, product_id: 'mat', actif: true }, { nom: 'Pain de mie rond', prix: 3.3, product_id: 'mie', actif: false },
        { nom: 'Pain de mie carré (700 g)', prix: 7.7, product_id: 'mie', actif: true }, { nom: 'Petit pain de table', taille: '', prix: 0.6, actif: true }];
      const l = (id, client, product_id, qty, note) => ({ id, client, product_id, qty, note, position: +id });
      marcheCmd = Object.assign(marcheCmd, { market: 'amboise', date: '2026-07-24', list: [l('1', 'Ana', 'mat', 2, null), l('2', 'Ana', 'mie', 1, 'carré 700 g'), l('3', 'Ana', 'rai', 8, null), l('4', 'Ana', 'ppt', 10, 'réglé'),
        l('5', 'Bob', 'mat', 1, '1,1 kg'), l('6', 'Bob', 'rai', 1, null), l('7', 'Cid', 'mat', 1, '½ Mathis'), l('8', 'Cid', 'fru', 1, 'entier')] });
      await openMarcheRecap(); mrSet('sort', 'nom');
      return { L: mrVisibles().map((c) => [c.client, c.items.map(mrPrixTxt).join('|'), mrTotalTxt(c)]), t: mrTicketHtml(mrVisibles()[1], 1), a: mrA4Html(), e: document.getElementById('mr-liste').textContent };
    });
    assertEq(r.L, [['Ana', '11,40 €|7,70 €|13,60 €|6,00 €', '38,70 €'], ['Bob', '?|1,70 €', '1,70 € + ?'], ['Cid', '?|?', '?']], 'prix');
    assert(/Total : 1,70 € \+ \?/.test(r.t) && /7,00 € \/ kg/.test(r.t), 'ticket : ' + r.t);
    assert(/38,70 €/.test(r.a) && /16,00 € \/ kg/.test(r.a) && /Total : 38,70 €/.test(r.e), 'A4 et écran');
  },
}];
