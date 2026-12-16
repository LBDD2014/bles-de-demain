/* ============================================================
   v20.409 — 🧼 Hygiène : ❄️ Surgélateur (Phil, 16/12/2026 : « un bouton mise au surgélateur et un autre sortie,
   les contrôleurs me demandent à quelle heure j'ai mis et à quelle heure j'ai enlevé le produit »).
   Option B : Le Local, Veigné, Tours ; alerte au bout de 2 h ; température à cœur à la sortie, facultative ;
   l'étiquette « Congelé le » s'imprime à la mise (« on colle avant »).
   Date des tests : mercredi 22/07/2026 10h.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const iso = (s) => new Date(s).toISOString();

function db() {
  const d = makeDB();
  d.shop_people = [{ id: 1, site: 'veigne', prenom: 'Zora', ordre: 1 }];
  d.hy_appareils = []; d.hy_taches = []; d.hy_releves = []; d.hy_faits = []; d.hy_ouverts = [];
  d.hy_produits = [
    { id: 'p_eclair', site: 'veigne', nom: 'Éclair', jours: 2, famille: 'patisserie', ordre: 1, actif: true,
      etats: [{ action: 'fabrique', duree: 2, unite: 'j' }, { action: 'congele', duree: 60, unite: 'j' }] },
  ];
  d.hy_surgel = [
    { id: 901, site: 'veigne', nom: 'Fonds de tarte', quantite: '2 plaques', entree_le: iso('2026-07-22T07:30:00'), entree_par: 'Zora', sortie_le: null, annule: false },
    { id: 902, site: 'tours', nom: 'Autre site', entree_le: iso('2026-07-22T09:00:00'), sortie_le: null, annule: false },
  ];
  return d;
}

export const tests = [
  {
    name: 'Surgélateur — mise avec étiquette « Congelé le », heure notée, plus de 2 h en rouge, sortie (durée, −18 °C, hors norme = action), registre',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      await page.evaluate(() => { window.__printed = []; window.printLabels = (h) => window.__printed.push(h); hy.prenom = 'Zora'; hy.onglet = 'surg'; renderHygiene(); });
      let txt = await page.locator('#main-content').innerText();
      // en cours depuis 7h30 → 2 h 30 > 2 h : rouge, compté dans la pastille ; l'autre site n'apparaît pas
      assert(txt.includes('❄️ Surgélateur') && txt.includes('Fonds de tarte · 2 plaques') && txt.includes('depuis 2 h 30') && !txt.includes('Autre site'), txt);
      assert(await page.evaluate(() => hyCompte(hy, new Date()).s === 1), 'pastille');
      // mise : Éclair, 3 plaques, étiquette « Congelé le » 60 jours
      await page.evaluate(() => { hySurgOuvrir('p_eclair'); hySurgSet('quantite', '3 plaques'); });
      let m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Congelé le 22/07/2026 à 10h00') && m.includes('DIMANCHE 20/09/2026') && m.includes('avant'), m);
      await page.evaluate(async () => { await hySurgMettre(true); });
      const sg = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.produit_id === 'p_eclair'));
      const ou = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.produit_id === 'p_eclair'));
      assert(sg && sg.entree_par === 'Zora' && sg.quantite === '3 plaques' && sg.entree_le.startsWith('2026-07-22') && sg.ouvert_id === ou.id && ou.action === 'congele' && ou.limite === '2026-09-20', JSON.stringify({ sg, ou }));
      const pr = await page.evaluate(() => window.__printed[0] || '');
      assert(pr.includes('Congelé le 22/07/2026') && pr.includes('Éclair (3 plaques)'), pr);
      // autre produit tapé, sans étiquette
      await page.evaluate(async () => { hySurgOuvrir(null); hySurgSet('nom', 'Pâte à choux'); await hySurgMettre(false); });
      assert(await page.evaluate(() => window.__mockDB.hy_surgel.some((x) => x.nom === 'Pâte à choux' && !x.ouvert_id) && window.__printed.length === 1), 'sans étiquette');
      // sortie à −12 °C : hors norme, action obligatoire
      await page.evaluate(() => { hySurgSortir('901'); hySortieSet('t', '12'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('2 h 30') && m.includes('−12 °C') && m.includes('Qu\'avez-vous fait'), m);
      await page.evaluate(async () => { await hySurgSortie(); });
      assert(await page.evaluate(() => !window.__mockDB.hy_surgel.find((x) => x.id === 901).sortie_le), 'bloqué sans action');
      await page.evaluate(async () => { hySortieSet('action', 'Remis au surgélateur'); await hySurgSortie(); });
      const s1 = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.id === 901));
      assert(s1.sortie_le && s1.sortie_par === 'Zora' && s1.temp_coeur === -12 && s1.hors_norme === true && s1.action === 'Remis au surgélateur', JSON.stringify(s1));
      // sortie de l'éclair à −20 °C : ok, sans action
      await page.evaluate(async () => { const x = hy.surg.find((y) => y.produit_id === 'p_eclair'); hySurgSortir(String(x.id)); hySortieSet('t', '20'); await hySurgSortie(); });
      const s2 = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.produit_id === 'p_eclair'));
      assert(s2.temp_coeur === -20 && s2.hors_norme === false && !s2.action, JSON.stringify(s2));
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Sortis aujourd\'hui (2)') && txt.includes('07h30 → 10h00 (2 h 30)') && txt.includes('hors norme'), txt);
      // registre du BackOffice + feuille A4
      await page.evaluate(async () => { hyA = { vue: 'reg', site: 'veigne', semaine: '2026-07-20', jour: { site: 'veigne', date: '2026-07-22' }, err: null, data: null }; await openHygieneAdmin(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('❄️ Surgélateur') && txt.includes('Fonds de tarte') && txt.includes('HORS NORME → Remis au surgélateur') && txt.includes('plus de 2 h'), txt);
      const a4 = await page.evaluate(() => hyAdminRegistreHtml());
      assert(a4.includes('<h2 style="font-size:11pt;margin:3mm 0 1mm">Surgélateur</h2>') && a4.includes('Pâte à choux'), a4.slice(0, 400));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Surgélateur — pas d\'onglet à St-Avertin ; sans la migration : message clair',
    fn: async (ctx) => {
      const d = db(); delete d.hy_surgel;
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      const ok = await page.evaluate(() => [hySurgelOk('saint-avertin'), hySurgelOk('local'), hySurgelOk('tours')]);
      assert(ok.join() === 'false,true,true', ok.join());
      await page.evaluate(() => { hy.surgManque = true; hy.onglet = 'surg'; renderHygiene(); });
      const txt = await page.locator('#main-content').innerText();
      assert(txt.includes('migration v20.409'), txt);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
