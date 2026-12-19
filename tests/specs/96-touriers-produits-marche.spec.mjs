/* ============================================================
   v20.421 — Prod. Touriers : tout produit du marché du jour fait au Local
   (Phil, 19/12/2026 : bouchées à la reine du carnet du 31/12, « vérifie que ça arrive bien chez les touriers »).
   Avant : seulement viennoiserie / brioches / pâtisserie St-Av ; basque, focaccia, pâte feuilletée, plateaux… absents.
   Marché déplacé : Amboise un jeudi (Noël).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const JEU = '2026-07-23', VEN = '2026-07-24';
const me = (d, pid, o) => Object.assign({ tenant_id: T, market_id: 'amboise', service_date: d, product_id: pid, marche: null, commande: null, commande_tranchee: null, pertes: null, product_notes: null, cuisson: null, retour: null, retour_dest: null }, o);
const p = (id, name, category) => ({ id, tenant_id: T, name, category, actif: true, pros_only_id: null, supply_by_boutique: {}, usage: 'ventes', unit: 'pièce', marches: ['amboise'] });

export const tests = [
  {
    name: 'Prod. Touriers — le jour du marché (déplacé au jeudi) : bouchées et basque affichés, bûche (Veigné) et pain (boulangers) non ; le lendemain : rien',
    fn: async (ctx) => {
      const d = makeDB();
      d.products.push(p('bouchee_test', 'Bouchée à la reine', 'traiteur'), p('basque_test', 'Gâteau Basque', 'gateaux_secs'), p('noel_buche_test', 'Bûche Écureuil', 'patisserie_gros'), p('mign_test', 'Plateau mini sucrés 16 pièces', 'patisserie_gros'));
      d.market_entries = [me(JEU, 'bouchee_test', { commande: 12 }), me(JEU, 'basque_test', { marche: 20 }), me(JEU, 'noel_buche_test', { commande: 2 }), me(JEU, 'mign_test', { commande: 3 }), me(JEU, 'vt_trad', { marche: 60 })];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      const voir = (date) => page.evaluate(async (date) => {
        currentVue = 'prod_tour'; await setVue('prod_tour'); currentReapproDate = date; await changeProductionDate(0);
        return document.getElementById('main-content').innerText;
      }, date);
      const jeu = await voir(JEU);
      assert(/Bouchée à la reine/.test(jeu) && /Gâteau Basque/.test(jeu), 'jeudi : bouchées + basque\n' + jeu.slice(0, 1500));
      assert(!/Bûche Écureuil/.test(jeu), 'la bûche reste à Veigné');
      assert(!/Plateau mini sucrés/.test(jeu), 'v20.422 — les mignardises sont faites à Veigné');
      assertEq(await page.evaluate(() => marcheFamille(products.find((x) => x.id === 'mign_test'))), 'p', 'feuille 🧺 : Pâtisserie (Veigné)');
      assert(!/\bTradition\b/.test(jeu.replace(/Bouchée à la reine|Gâteau Basque/g, '')), 'le pain reste aux boulangers');
      const ven = await voir(VEN);
      assert(!/Bouchée à la reine/.test(ven) && !/Gâteau Basque/.test(ven), 'vendredi (pas de marché ce jour-là pour eux) : rien');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
