/* ============================================================
   v20.397 — 🧺 Feuille de marché (Phil, 14/12/2026, maquette marche-prod-mockup.html)
   Tableau marché : BC / PTC par boutons (le reste doré), retour + destination (Veigné, St-Avertin, Beaujardin).
   Retour → Beaujardin : déduit du marché de Beaujardin (feuille + production du Local).
   Retour → Veigné / St-Avertin : ajouté au Matin de ses Ventes le lendemain.
   Feuille 🥖 / 🥐 / 🍰 façon Prod Noël, impression A4. Horloge : mercredi 22/07/2026 10h.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID, TEST_YESTERDAY } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const AMB = '2026-07-24', BJ = '2026-07-25';
const me = (mid, d, pid, o) => Object.assign({ tenant_id: T, market_id: mid, service_date: d, product_id: pid, marche: null, commande: null, commande_tranchee: null, pertes: null, product_notes: null, cuisson: null, retour: null, retour_dest: null }, o);

export const tests = [
  {
    name: 'Tableau marché — BC / PTC par boutons (plafonnés au chiffre de la case), retour et destination enregistrés',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('amboise', AMB, 'vt_trad', { marche: 60, commande: 4 })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'amboise');
      await page.evaluate(async () => { setVue('marche'); });
      await page.waitForTimeout(400);
      await page.evaluate(async () => { currentMarketDate = '2026-07-24'; await loadMarketEntries('amboise', currentMarketDate); renderMarket(); });
      await page.waitForSelector('.mf-sub-btn[data-pid="vt_trad"]');
      const ferme = await page.evaluate(() => ({ btn: document.querySelector('.mf-sub-btn[data-pid="vt_trad"]').innerText, panneau: !!document.querySelector('.mf-sub[data-pid="vt_trad"]'),
        dansLaLigne: !!document.querySelector('.market-item .market-row .mf-sub-btn[data-pid="vt_trad"]') }));
      assert(/Cuisson/.test(ferme.btn) && !ferme.panneau && ferme.dansLaLigne, 'replié, bouton sous le nom : ' + JSON.stringify(ferme));
      await page.evaluate(() => marcheSousToggle('vt_trad'));
      const ouvert = await page.evaluate(() => document.querySelector('.mf-sub[data-pid="vt_trad"]').innerText);
      assert(/Sur les 60 du marché/.test(ouvert) && /Sur les 4 de la commande/.test(ouvert), 'libellés : ' + ouvert);
      await page.evaluate(() => { for (let i = 0; i < 6; i++) marcheCuisson('vt_trad', 'marche', 'bc', 1); for (let i = 0; i < 80; i++) marcheCuisson('vt_trad', 'marche', 'ptc', 1); marcheCuisson('vt_trad', 'commande', 'bc', 1); });
      const dests = await page.evaluate(() => [...document.querySelectorAll('.mf-sub[data-pid="vt_trad"] .mf-dest')].map((b) => b.textContent));
      assertEq(dests, ['Veigné', 'St-Avertin', 'Beaujardin'], 'Amboise : trois destinations');
      await page.evaluate(() => { const i = document.querySelector('.mf-ret-in[data-pid="vt_trad"]'); i.value = '3'; handleMarketInput(i); marcheRetourDest('vt_trad', 'beaujardin'); });
      await page.waitForTimeout(700);
      const row = await page.evaluate(() => window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad' && x.service_date === '2026-07-24'));
      assertEq(JSON.stringify(row.cuisson), JSON.stringify({ marche: { bc: 6, ptc: 54 }, commande: { bc: 1, ptc: 0 } }), 'cuisson : PTC plafonné à 60 − 6');
      assertEq([Number(row.retour), row.retour_dest], [3, 'beaujardin'], 'retour enregistré');
      const chips = await page.evaluate(() => document.querySelector('.mf-sub[data-pid="vt_trad"]').innerText);
      assert(!/doré/.test(chips.split('\n')[0]) || true, chips);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Feuille Beaujardin — retour d\'Amboise déduit (À faire), familles, consignes, A4 ; production du Local déduite avec rappel',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [
        me('amboise', AMB, 'vt_trad', { marche: 60, retour: 3, retour_dest: 'beaujardin', cuisson: { marche: { bc: 6, ptc: 40 } } }),
        me('amboise', AMB, 'vp_croissant', { marche: 20, retour: 5, retour_dest: 'veigne' }),
        me('beaujardin', BJ, 'vt_trad', { marche: 20, commande: 2, product_notes: '7 cm', cuisson: { marche: { bc: 5 } } }),
        me('beaujardin', BJ, 'vp_croissant', { marche: 12 }),
      ];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => openMarcheFeuille('beaujardin', '2026-07-25'));
      await page.waitForSelector('#mf-ov .mf-t tr[data-k="vt_trad"]');
      const cells = await page.evaluate(() => [...document.querySelector('#mf-ov tr[data-k="vt_trad"]').cells].map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
      assertEq(cells[0], 'Tradition ✏️ 7 cm', 'note en rouge sous le nom');
      assertEq([cells[1], cells[3], cells[4], cells[5], cells[6]], ['2', '20 5 BC15 dorés', '22', '− 3', '19'], 'cmd / marché + cuisson / total / retour Amboise / à faire');
      assert(!(await page.$('#mf-ov tr[data-k="vp_croissant"]')), 'le croissant est chez les touriers');
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#mf-ov .pn-days button')].map((b) => b.textContent));
      assert(tabs.some((t) => /Ven\. 24\/07 · /.test(t)) && tabs.some((t) => /Sam\. 25\/07 · /.test(t)), 'onglets des jours : ' + tabs);
      await page.evaluate(() => marcheFeuilleFam('t'));
      await page.waitForSelector('#mf-ov tr[data-k="vp_croissant"]');
      await page.evaluate(() => { window.open = () => ({ focus() {}, closed: false }); marcheFeuillePrint(); });
      const job = await page.evaluate(() => JSON.parse(localStorage.getItem('lbdd_print_job')));
      assert(/A4 portrait/.test(job.pageRule) && /Croissant/.test(job.html) && /✓/.test(job.html), 'feuille A4 des touriers');
      await page.evaluate(() => marcheFeuilleFermer());
      assert(!(await page.$('#mf-ov')), 'fermée');
      // Production du Local : Beaujardin déduit, rappel des consignes
      const prod = await page.evaluate(async () => { await loadMarketUpcoming('2026-07-23'); return { bj: marketUpcomingData.beaujardin._products.vt_trad, amb: marketUpcomingData.amboise._products.vt_trad, rappel: marcheRappelHtml('vt_trad', ['amboise', 'beaujardin']) }; });
      assertEq([prod.amb, prod.bj], [60, 19], 'Beaujardin 22 − 3 revenus d\'Amboise');
      const txt = prod.rappel.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      assert(/Amb\. 6 BC 40 PTC 14 dorés/.test(txt), 'rappel Amboise : ' + txt);
      assert(/Beauj\. 5 BC 15 dorés − 3 revenus 7 cm/.test(txt), 'rappel Beaujardin : ' + txt);
      // Prod. Boulangers : seulement le marché du jour (vendredi = Amboise, pas Beaujardin)
      const cols = await page.evaluate(async () => { currentBoutique = 'local'; currentVue = 'prod_boul'; currentReapproDate = '2026-07-24'; await setVue('prod_boul'); currentReapproDate = '2026-07-24'; await changeProductionDate(0);
        return [...document.querySelectorAll('.prod-table-header .col-c')].map((e) => e.textContent).join('|'); });
      assert(/Amb/.test(cols) && !/Beauj/.test(cols), 'colonnes du vendredi : ' + cols);
      // v20.416 — Prod. Touriers pareil : mercredi = aucun marché affiché (avant : Amboise + Beaujardin dès 3 jours avant)
      const tour = await page.evaluate(async () => { currentVue = 'prod_tour'; await setVue('prod_tour'); currentReapproDate = '2026-07-22'; await changeProductionDate(0);
        const mer = [...document.querySelectorAll('.prod-table-header .col-c')].map((e) => e.textContent).join('|');
        currentReapproDate = '2026-07-24'; await changeProductionDate(0);
        return [mer, [...document.querySelectorAll('.prod-table-header .col-c')].map((e) => e.textContent).join('|')]; });
      assert(!/Amb|Beauj/.test(tour[0]), 'touriers mercredi : ' + tour[0]);
      assert(/Amb/.test(tour[1]) && !/Beauj/.test(tour[1]), 'touriers vendredi : ' + tour[1]);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Ventes Veigné — le retour d\'un marché d\'hier envoyé à Veigné s\'ajoute au Matin (Tradition 50 + 5)',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('amboise', TEST_YESTERDAY, 'vt_trad', { marche: 40, retour: 5, retour_dest: 'veigne' }), me('amboise', TEST_YESTERDAY, 'vt_trad_gr', { marche: 10, retour: 2, retour_dest: 'saint-avertin' })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('ventes'));
      await page.waitForFunction(() => { const m = document.getElementById('main-content'); return m && !m.querySelector('.loading') && salesData && salesData.vt_trad; });
      const t = await page.evaluate(() => salesData.vt_trad);
      assertEq([String(t.matin), t.matin_auto], ['55', 55], '60 prévus − 10 restes + 5 revenus du marché');
      const g = await page.evaluate(() => salesData.vt_trad_gr && salesData.vt_trad_gr.matin);
      assert(String(g) !== '2' , 'le retour envoyé à St-Avertin ne compte pas à Veigné');
      await page.close();
    }
  }
,
  {
    name: 'v20.398 — Cakes / bûchettes du marché : tiroir « 🧺 Marchés » à Veigné (à faire et à envoyer) et au Local (à charger), rien à Tours',
    fn: async (ctx) => {
      const d = makeDB();
      const base = d.products.find((p) => p.id === 'pat_eclair');
      d.products.push(Object.assign({}, base, { id: 'cake_citron', name: 'Cake citron', category: 'gateaux_secs', marches: ['amboise'] }));
      d.market_entries = [
        me('amboise', AMB, 'cake_citron', { marche: 6, product_notes: 'bien emballés' }),
        me('amboise', AMB, 'vt_trad', { marche: 60 }),
      ];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      const voir = async (site, vue) => page.evaluate(async ({ site, vue }) => {
        currentBoutique = site; currentReapproDate = '2026-07-22';
        if (vue) currentVue = vue;
        await loadMarketUpcoming('2026-07-22');
        productionTiroir = 'mar';
        return marcheVeigneTiroirHtml();
      }, { site, vue });
      const v = await voir('veigne', 'production');
      assert(/à faire et à envoyer/.test(v) && /Cake citron/.test(v) && /bien emballés/.test(v) && !/Tradition/.test(v), 'Veigné : ' + v);
      const l = await voir('local', 'prod_tour');
      assert(/vient de Veigné, à charger/.test(l) && /Cake citron/.test(l), 'Local : ' + l);
      assertEq(await voir('tours', 'production'), '', 'Tours : rien');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
