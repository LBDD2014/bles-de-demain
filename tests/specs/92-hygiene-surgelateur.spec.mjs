/* ============================================================
   v20.409 / v20.410 — 🧼 Hygiène : ❄️ Surgélateur (Phil, 16/12/2026 : « un bouton mise au surgélateur et un autre sortie »,
   puis « beaucoup à scroller », « un bouton entrée et sortie », « un minuteur qui sonne pour rappeler aux équipes »,
   maquette surgelateur-mockup.html validée). Le Local, Veigné, Tours ; minuteur 2 h ; sonnerie plein écran dans toute l'app ;
   « Encore 10 min » ; sans réponse 15 min → sortie notée à 2 h (« auto ») ; T° à cœur facultative ; étiquette « Congelé le » à l'entrée.
   Date des tests : mercredi 22/07/2026 10h (horloge figée, avancée à la main).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const iso = (s) => new Date(s).toISOString();

function db() {
  const d = makeDB();
  d.shop_people = [{ id: 1, site: 'veigne', prenom: 'Zora', ordre: 1 }];
  d.hy_appareils = []; d.hy_taches = []; d.hy_releves = []; d.hy_faits = []; d.hy_ouverts = [];
  d.hy_produits = [
    { id: 'p_eclair', site: 'veigne', nom: 'Éclair', jours: 2, famille: 'patisserie', metier: 'patissier', ordre: 1, actif: true,
      etats: [{ action: 'fabrique', duree: 2, unite: 'j' }, { action: 'congele', duree: 60, unite: 'j' }] },
    { id: 'p_fond', site: 'veigne', nom: 'Fonds de tarte', jours: 3, famille: 'pates', ordre: 2, actif: true },
    { id: 'p_mousse', site: 'veigne', nom: 'Mousses', jours: 2, famille: 'pates', ordre: 3, actif: true },
    { id: 'p_cac', site: 'veigne', nom: 'Crème à chaud', jours: 2, famille: 'pates', ordre: 4, actif: true },
    { id: 'p_ppg', site: 'veigne', nom: 'Petits pains graines', jours: 2, famille: 'pates', metier: 'boulanger', ordre: 5, actif: true },
  ];
  d.hy_surgel = [
    { id: 901, site: 'veigne', produit_id: 'p_fond', nom: 'Fonds de tarte', quantite: '2 plaques', entree_le: iso('2026-07-22T09:00:00'), entree_par: 'Zora', sortie_le: null, annule: false },
    { id: 902, site: 'tours', nom: 'Autre site', entree_le: iso('2026-07-22T07:00:00'), sortie_le: null, annule: false },
  ];
  return d;
}

export const tests = [
  {
    name: 'Surgélateur — ENTRÉE (recherche, étiquette « Congelé le »), minuteur, SORTIE (choix, durée, −18 °C, hors norme = action), registre',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      await page.evaluate(() => { window.__printed = []; window.printLabels = (h) => window.__printed.push(h); hy.prenom = 'Zora'; hy.onglet = 'surg'; renderHygiene(); });
      let txt = await page.locator('#main-content').innerText();
      if (process.env.LBDD_SHOT) { await page.setViewportSize({ width: 820, height: 1000 }); await page.screenshot({ path: process.env.LBDD_SHOT + '-ecran.png' }); }
      assert(txt.includes('ENTRÉE') && txt.includes('SORTIE') && txt.includes('Dedans maintenant (1)') && txt.includes('Fonds de tarte · 2 plaques') && txt.includes('⏱ 1:00:00') && txt.includes('sonne à 11h00') && !txt.includes('Autre site'), txt);
      // ENTRÉE : recherche « ecl » (sans accent), étiquette 60 jours
      await page.evaluate(() => { hySurgOuvrir(); hySurgChercher('ecl'); });
      let m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Éclair') && !m.includes('Fonds de tarte'), m);
      await page.evaluate(() => { hySurgChoisir('p_eclair'); hySurgSet('quantite', '3 plaques'); });
      if (process.env.LBDD_SHOT) { await page.screenshot({ path: process.env.LBDD_SHOT + '-entree.png' }); }
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Congelé le 22/07/2026 à 10h00') && m.includes('DIMANCHE 20/09/2026') && m.includes('sonne à 11h00'), m);   // 1 h par défaut
      await page.evaluate(async () => { await hySurgMettre(true); });
      const sg = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.produit_id === 'p_eclair'));
      const ou = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.produit_id === 'p_eclair'));
      assert(sg && sg.entree_par === 'Zora' && sg.quantite === '3 plaques' && sg.ouvert_id === ou.id && ou.action === 'congele' && ou.limite === '2026-09-20' && sg.duree_min === 60, JSON.stringify({ sg, ou }));
      assert((await page.evaluate(() => window.__printed[0] || '')).includes('Éclair (3 plaques)'), 'étiquette');
      // minuteur : 2 h par défaut pour les mousses et la crème à chaud, modifiable
      assert(await page.evaluate(() => [hySurgDefautMin('Mousses'), hySurgDefautMin('Crème à chaud'), hySurgDefautMin('creme a chaud'), hySurgDefautMin('Crème au beurre'), hySurgDefautMin('Éclair')].join()) === '120,120,120,60,60', 'défauts');
      await page.evaluate(async () => { hySurgOuvrir(); hySurgChoisir('p_mousse'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('sonne à 12h00'), m);
      await page.evaluate(async () => { hySurgSet('minutes', 90); await hySurgMettre(false); });
      assert(await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.produit_id === 'p_mousse').duree_min) === 90, 'modifiable');
      await page.evaluate(() => { const x = hy.surg.find((y) => y.produit_id === 'p_mousse'); hy.surg = hy.surg.filter((y) => y !== x); window.__mockDB.hy_surgel = window.__mockDB.hy_surgel.filter((y) => y.produit_id !== 'p_mousse'); });
      // v20.411 — métier 🥖 Boulanger : seulement ses produits, retenu par la tablette, proposé d'office la fois suivante
      await page.evaluate(() => { hySurgOuvrir(); hySurgFiltre('boulanger'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('🥖 Boulanger') && m.includes('🍰 Pâtissier') && m.includes('Petits pains graines') && !m.includes('Éclair'), m);
      await page.evaluate(() => { hyFermer(); hySurgOuvrir(); });
      assert(await page.evaluate(() => hySg.filtre) === 'boulanger', 'métier retenu');
      await page.evaluate(() => { hySg = null; hyFermer(); });
      // ✏️ Autre, sans étiquette
      await page.evaluate(async () => { hySurgOuvrir(); hySurgFiltre('libre'); hySurgSet('nom', 'Pâte à choux'); await hySurgMettre(false); });
      assert(await page.evaluate(() => window.__mockDB.hy_surgel.some((x) => x.nom === 'Pâte à choux' && !x.ouvert_id) && window.__printed.length === 1), 'sans étiquette');
      // SORTIE : choisir le produit, −12 °C → action obligatoire
      await page.evaluate(() => { hySurgSortir(); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('Qu\'est-ce qu\'on sort') && m.includes('Pâte à choux'), m);
      await page.evaluate(() => { hySortieSet('id', '901'); hySortieSet('t', '12'); });
      m = await page.locator('#hy-modal').innerText();
      assert(m.includes('1 h 00') && m.includes('−12 °C') && m.includes('Qu\'avez-vous fait'), m);
      await page.evaluate(async () => { await hySurgSortie(); });
      assert(await page.evaluate(() => !window.__mockDB.hy_surgel.find((x) => x.id === 901).sortie_le), 'bloqué sans action');
      await page.evaluate(async () => { hySortieSet('action', 'Remis au surgélateur'); await hySurgSortie(); });
      const s1 = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.id === 901));
      assert(s1.sortie_par === 'Zora' && s1.temp_coeur === -12 && s1.hors_norme === true && s1.action === 'Remis au surgélateur', JSON.stringify(s1));
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Dedans maintenant (2)') && txt.includes('Sortis aujourd\'hui (1)'), txt);
      // registre du BackOffice + feuille A4
      await page.evaluate(async () => { hyA = { vue: 'reg', site: 'veigne', semaine: '2026-07-20', jour: { site: 'veigne', date: '2026-07-22' }, err: null, data: null }; await openHygieneAdmin(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('❄️ Surgélateur') && txt.includes('HORS NORME → Remis au surgélateur'), txt);
      const a4 = await page.evaluate(() => hyAdminRegistreHtml());
      assert(a4.includes('>Surgélateur</h2>') && a4.includes('Pâte à choux'), a4.slice(0, 300));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Surgélateur — à 2 h la sonnerie couvre toute l\'app, « Encore 10 min », « C\'est sorti », sans réponse 15 min = sortie auto à 2 h',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => { const r = window.__mockDB.hy_surgel; r.push({ id: 903, site: 'veigne', nom: 'Croissants', entree_le: new Date('2026-07-22T08:20:00').toISOString(), entree_par: 'Lucas', sortie_le: null, annule: false }); hyAlarme.maj = 0; });
      // 10h : rien ne sonne (Fonds 11h00, Croissants 10h20)
      await page.clock.runFor(2000);
      assert(await page.locator('#hy-alarme').count() === 0, 'pas encore');
      // 10h21 : les croissants sonnent, sur l'écran Ventes (pas l'onglet Hygiène)
      await page.clock.runFor(21 * 60 * 1000);
      await page.waitForSelector('#hy-alarme');
      let a = await page.locator('#hy-alarme').innerText();
      if (process.env.LBDD_SHOT) { await page.setViewportSize({ width: 820, height: 1000 }); await page.screenshot({ path: process.env.LBDD_SHOT + '-alarme.png' }); }
      assert(a.includes('À sortir du surgélateur') && a.includes('minuteur 2 h') && a.includes('Sortez : Croissants') && a.includes('entré à 08h20 par Lucas') && !a.includes('Fonds'), a);
      await page.evaluate(() => hyAlarmeEncore('903'));
      assert(await page.locator('#hy-alarme').count() === 0, 'encore 10 min');
      await page.clock.runFor(11 * 60 * 1000);   // 10h32 : ça resonne
      await page.waitForSelector('#hy-alarme');
      // 10h37 : 17 min après 10h20, personne → sortie notée à 10h20, « auto »
      await page.clock.runFor(5 * 60 * 1000);
      await page.waitForFunction(() => window.__mockDB.hy_surgel.find((x) => x.id === 903).sortie_le);
      const c = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.id === 903));
      assert(c.sortie_par === 'auto' && new Date(c.sortie_le).getHours() === 10 && new Date(c.sortie_le).getMinutes() === 20, JSON.stringify(c));
      assert(await page.locator('#hy-alarme').count() === 0, 'plus de sonnerie');
      // 11h01 : les fonds sonnent → « C'est sorti »
      await page.clock.runFor(24 * 60 * 1000 + 90000);
      await page.waitForSelector('#hy-alarme');
      await page.evaluate(async () => { await hyAlarmeSorti('901'); });
      const f = await page.evaluate(() => window.__mockDB.hy_surgel.find((x) => x.id === 901));
      assert(f.sortie_le && f.sortie_par !== 'auto', JSON.stringify(f));
      assert(await page.locator('#hy-alarme').count() === 0, 'coupé');
      // St-Avertin : jamais de sonnerie
      assert(await page.evaluate(() => [hySurgelOk('saint-avertin'), hySurgelOk('local'), hySurgelOk('tours')].join()) === 'false,true,true', 'sites');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
