/* ============================================================
   v20.423 — Feuille de marché modifiable + « Reprendre » = dernier marché tenu
   (Phil, 19/12/2026 : « je vois mes marchés mais je n'arrive pas à les modifier » ; Beaujardin déplacé au mercredi 23/12).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const AMB = '2026-07-24';
const me = (mid, d, pid, o) => Object.assign({ tenant_id: T, market_id: mid, service_date: d, product_id: pid, marche: null, commande: null, commande_tranchee: null, pertes: null, product_notes: null, cuisson: null, retour: null, retour_dest: null }, o);
const mc = (id, client, pid, qty, o) => Object.assign({ id, tenant_id: T, market_id: 'amboise', service_date: AMB, client, product_id: pid, libelle: null, qty, tranche: false, cuisson: null, note: null, position: 0, lot: 'l1' }, o);

export const tests = [
  {
    name: 'Feuille 🧺 — un appui sur une ligne : Marché, BC, consigne, commande du carnet corrigée / retirée ; + Ajouter un produit',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('amboise', AMB, 'vt_trad', { marche: 60, commande: 5 }), me('amboise', AMB, 'vt_trad_gr', { marche: 10, commande: 2 })];
      d.marche_commandes = [mc('m1', 'Le Fortier', 'vt_trad', 3), mc('m2', 'Donnio', 'vt_trad', 2)];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => openMarcheFeuille('amboise', '2026-07-24'));
      await page.waitForSelector('#mf-ov tr.mf-edit-row[data-k="vt_trad_gr"]');
      // Produit sans carnet : Marché + Cmd à la main, BC, consigne
      await page.click('#mf-ov tr[data-k="vt_trad_gr"]');
      await page.waitForSelector('#mfe-ov .mfe');
      await page.evaluate(() => { mfEdStep('marche', 1); mfEdStep('marche', 1); mfEdSet('commande', '4'); mfEdCu('marche', 'bc', 1); mfEdCu('marche', 'bc', 1); mfEd.note = '7 cm'; });
      await page.evaluate(() => mfEdEnregistrer());
      await page.waitForFunction(() => !document.getElementById('mfe-ov'));
      const gr = await page.evaluate(() => window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad_gr' && x.service_date === '2026-07-24'));
      assertEq([Number(gr.marche), Number(gr.commande), gr.product_notes, JSON.stringify(gr.cuisson && gr.cuisson.marche)], [12, 4, '7 cm', '{"bc":2,"ptc":0}'], 'graines enregistré');
      // Produit du carnet : Donnio à 0 (retiré), Le Fortier tranché → Cmd 0, Cmd 🔪 3
      await page.waitForSelector('#mf-ov tr[data-k="vt_trad"]');
      await page.click('#mf-ov tr[data-k="vt_trad"]');
      await page.waitForSelector('#mfe-ov .mfe-cl');
      const cl = await page.evaluate(() => mfEd.lignes.map((l) => l.client).join(','));
      assertEq(cl, 'Donnio,Le Fortier', 'lignes du carnet');
      await page.evaluate(() => { const i = mfEd.lignes.findIndex((l) => l.client === 'Donnio'); mfEdLigne(i, -1); mfEdLigne(i, -1); mfEdLigneTr(mfEd.lignes.findIndex((l) => l.client === 'Le Fortier')); });
      await page.evaluate(() => mfEdEnregistrer());
      await page.waitForFunction(() => !document.getElementById('mfe-ov'));
      const apres = await page.evaluate(() => ({ mc: window.__mockDB.marche_commandes.map((x) => x.client + ':' + x.qty + ':' + x.tranche),
        e: window.__mockDB.market_entries.find((x) => x.product_id === 'vt_trad' && x.service_date === '2026-07-24') }));
      assertEq(apres.mc, ['Le Fortier:3:true'], 'Donnio retiré, Le Fortier tranché');
      assertEq([apres.e.commande, Number(apres.e.commande_tranchee), Number(apres.e.marche)], [null, 3, 60], 'Cmd recalculée');
      // + Ajouter un produit (le croissant n'a rien ce jour-là) → onglet Touriers
      await page.evaluate(() => { marcheFeuilleFam('t'); marcheFeuilleAjouter(); });
      await page.waitForSelector('#mfe-ov .mfe-pick');
      const choix = await page.evaluate(() => [...document.querySelectorAll('#mfe-ov .mfe-pick')].map((b) => b.textContent));
      assert(choix.includes('Croissant'), 'croissant proposé : ' + choix);
      await page.evaluate(() => { marcheFeuilleEditer('vp_croissant'); mfEdSet('marche', '30'); });
      await page.evaluate(() => mfEdEnregistrer());
      await page.waitForSelector('#mf-ov tr[data-k="vp_croissant"]');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Tableau marché — « Reprendre la semaine d\'avant » un mercredi (marché déplacé) reprend le samedi d\'avant',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('beaujardin', '2026-07-18', 'vt_trad', { marche: 40, product_notes: 'bien cuit' }), me('beaujardin', '2026-07-11', 'vt_trad', { marche: 99 })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'beaujardin');
      await page.evaluate(async () => { setVue('marche'); });
      await page.waitForTimeout(400);
      await page.evaluate(async () => { currentMarketDate = '2026-07-22'; await loadMarketEntries('beaujardin', currentMarketDate); renderMarket(); await copyFromLastMarket(); });
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => window.__mockDB.market_entries.find((x) => x.market_id === 'beaujardin' && x.service_date === '2026-07-22' && x.product_id === 'vt_trad'));
      assert(r && Number(r.marche) === 40 && r.product_notes === 'bien cuit', 'repris du samedi 18 : ' + JSON.stringify(r));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
  ,{
    name: 'Prod Noël (v20.424) — la fiche « Petit pain tradition » tombe sur la ligne « Petits pains trad » (commandes + marché), pas de 2e ligne',
    fn: async (ctx) => {
      const d = makeDB();
      d.market_entries = [me('amboise', '2026-07-24', 'petit_pain_blanc_pxsmqg', { commande: 20 }), me('amboise', '2026-07-24', 'petit_pain_graines_pj58p1', { commande: 5 })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      const r = await page.evaluate(async () => {
        const m = await noelChargeMarche(['2026-07-24']);
        return { cle: noelCleItem({ product_id: 'petit_pain_blanc_pxsmqg' }), cleG: noelCleItem({ product_id: 'petit_pain_graines_pj58p1' }),
          trad: m['2026-07-24'].noel_pp_trad, gr: m['2026-07-24'].noel_pp_graines, brut: m['2026-07-24'].petit_pain_blanc_pxsmqg || null };
      });
      assertEq([r.cle, r.cleG], ['noel_pp_trad', 'noel_pp_graines'], 'commandes rattachées');
      assertEq([JSON.stringify(r.trad), JSON.stringify(r.gr), r.brut], ['[0,20,0]', '[0,5,0]', null], 'marché rattaché, pas de ligne en plus');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
