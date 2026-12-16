/* ============================================================
   v20.382 — 🧼 Hygiène (Phil, 13/12/2026 : « Remplacer Octopus », maquette hygiene-mockup.html validée).
   Boutique : températures matin / soir (hors norme → ce qu'on a fait), nettoyage coché / décoché, étiquettes « entamé ».
   BackOffice : registre semaine × site, détail, hors normes, feuille A4, réglages + modèle de départ.
   Date des tests : mercredi 22/07/2026 10h (lundi = 20/07).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const iso = (s) => new Date(s).toISOString();

function db() {
  const d = makeDB();
  d.shop_people = [{ id: 1, site: 'veigne', prenom: 'Zora', ordre: 1 }, { id: 2, site: 'veigne', prenom: 'Lucas', ordre: 2 }];
  d.hy_appareils = [
    { id: 'a_frigo', site: 'veigne', nom: 'Frigo traiteur', t_min: 0, t_max: 4, mode: 'main', ordre: 1, actif: true },
    { id: 'a_cong', site: 'veigne', nom: 'Congélateur', t_min: null, t_max: -18, mode: 'main', ordre: 2, actif: true },
    { id: 'a_tours', site: 'tours', nom: 'Vitrine Tours', t_min: 0, t_max: 4, mode: 'main', ordre: 1, actif: true },
  ];
  d.hy_taches = [
    { id: 't_sols', site: 'veigne', nom: 'Sols', consigne: 'Le soir', frequence: 'jour', ordre: 1, actif: true },
    { id: 't_cf', site: 'veigne', nom: 'Chambre froide', frequence: 'semaine', jour: 0, ordre: 2, actif: true },
    { id: 't_four', site: 'veigne', nom: 'Fours', frequence: 'semaine', jour: 4, ordre: 3, actif: true },
    { id: 't_hotte', site: 'veigne', nom: 'Hotte', frequence: 'mois', ordre: 4, actif: true },
  ];
  d.hy_produits = [
    { id: 'p_creme', site: null, nom: 'Crème liquide', jours: 3, ordre: 1, actif: true },
    { id: 'p_jambon', site: 'tours', nom: 'Jambon Tours', jours: 3, ordre: 2, actif: true },
  ];
  d.hy_ouverts = [{ id: 501, site: 'veigne', produit_id: null, nom: 'Coulis framboise', jours: 2, ouvert_le: iso('2026-07-19T09:00:00'), limite: '2026-07-21', par: 'Lucas', clos_le: null }];
  d.hy_releves = []; d.hy_faits = [];
  return d;
}

export const tests = [
  {
    name: 'Hygiène boutique — pastille, température hors norme + action, congélateur en négatif, nettoyage coché / annulé, étiquette « entamé », jeté',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.waitForFunction(() => { const b = document.querySelector('#bottom-nav [data-vue="hygiene"] .bnav-badge'); return b && b.textContent === '3'; }, null, { timeout: 5000 });
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-tabs'));
      let txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Frigo traiteur') && txt.includes('À noter ce matin') && !txt.includes('Vitrine Tours'), txt);
      // pas de prénom → rien n'est noté
      await page.evaluate(() => { hy.prenom = ''; rememberPerson(''); hyOuvrirReleve('a_frigo'); });
      assert(!(await page.locator('#hy-modal.show').count()), 'prénom demandé d\'abord');
      await page.evaluate(() => hyChoisirPrenom('Zora'));
      // frigo à +6 → hors norme → action
      await page.evaluate(async () => { hyOuvrirReleve('a_frigo'); hyTouche('6'); await hyEnregistrerReleve(); });
      let r = await page.evaluate(() => window.__mockDB.hy_releves[0]);
      assert(r.temp === 6 && r.hors_norme === true && r.par === 'Zora' && r.site === 'veigne', JSON.stringify(r));
      txt = await page.locator('#hy-modal').innerText();
      assert(txt.includes('Qu\'avez-vous fait'), txt);
      await page.evaluate(async () => { hyChoixAction(document.querySelector('#hy-acts .hy-chip')); document.getElementById('hy-act-autre').value = 'produits vérifiés'; await hyEnregistrerAction(window.__mockDB.hy_releves[0].id); });
      r = await page.evaluate(() => window.__mockDB.hy_releves[0]);
      assert(r.action === 'Porte mal fermée, refermée · produits vérifiés' && r.action_par === 'Zora', JSON.stringify(r));
      // congélateur : 21 tapé = −21 °C, dans la norme
      await page.evaluate(async () => { hyOuvrirReleve('a_cong'); hyTouche('2'); hyTouche('1'); await hyEnregistrerReleve(); });
      r = await page.evaluate(() => window.__mockDB.hy_releves[1]);
      assert(r.temp === -21 && r.hors_norme === false, JSON.stringify(r));
      // nettoyage
      await page.evaluate(() => { hy.onglet = 'net'; renderHygiene(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('En retard : c\'était lundi') && txt.includes('Le vendredi') && txt.includes('Avant le 31/07'), txt);
      await page.evaluate(async () => { await hyCocher('t_sols'); await hyCocher('t_cf'); });
      let f = await page.evaluate(() => window.__mockDB.hy_faits);
      assert(f.length === 2 && f[0].periode === '2026-07-22' && f[1].periode === 'S:2026-07-20' && f[0].par === 'Zora', JSON.stringify(f));
      await page.evaluate(async () => { await hyCocher('t_sols'); });
      f = await page.evaluate(() => window.__mockDB.hy_faits);
      assert(f.length === 1 && f[0].tache_id === 't_cf', 'décoché : ' + JSON.stringify(f));
      // étiquettes
      await page.evaluate(() => { window.__printed = []; window.printLabels = (h) => window.__printed.push(h); hy.onglet = 'etq'; renderHygiene(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Crème liquide') && !txt.includes('Jambon Tours') && txt.includes('dépassé → à jeter'), txt);
      await page.evaluate(async () => { await hyEnregistrerOuvert('p_creme', true); });
      const o = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.produit_id === 'p_creme'));
      assert(o && o.limite === '2026-07-25' && o.par === 'Zora', JSON.stringify(o));
      const pr = await page.evaluate(() => window.__printed[0] || '');
      assert(pr.includes('Crème liquide') && pr.includes('25/07/2026') && pr.includes('Ouvert le 22/07/2026') && pr.includes('SAMEDI'), pr);
      await page.evaluate(async () => { await hyClore(501, 'jete'); });
      const c = await page.evaluate(() => window.__mockDB.hy_ouverts.find((x) => x.id === 501));
      assert(c.clos === 'jete' && c.clos_par === 'Zora', JSON.stringify(c));
      // températures notées, coulis jeté → pastille 0 (le nettoyage ne compte plus dans la pastille, v20.383)
      const badge = await page.evaluate(() => hyBadgeCount);
      assert(badge === 0, 'pastille ' + badge);
      // v20.412 — appui long sur un frigo / un secteur = changer le nom (fonction hy_renommer)
      await page.evaluate(() => { hy.onglet = 'temp'; renderHygiene(); });
      const fr = page.locator('[data-hylong="a:a_frigo"] .n');
      const bb = await fr.boundingBox();
      await page.mouse.move(bb.x + 10, bb.y + 5); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
      await page.waitForSelector('#hy-ren-nom');
      await page.fill('#hy-ren-nom', 'Frigo sandwichs');
      await page.evaluate(async () => { await hyRenommerOk('appareil', 'a_frigo'); });
      assert(await page.evaluate(() => window.__mockDB.hy_appareils.find((x) => x.id === 'a_frigo').nom) === 'Frigo sandwichs', 'frigo renommé');
      assert((await page.locator('#main-content').innerText()).includes('Frigo sandwichs'), 'affiché');
      await page.evaluate(async () => { hy.onglet = 'net'; renderHygiene(); hyRenommer('tache', 't_sols'); document.getElementById('hy-ren-nom').value = 'Sols du labo'; await hyRenommerOk('tache', 't_sols'); });
      assert(await page.evaluate(() => window.__mockDB.hy_taches.find((x) => x.id === 't_sols').nom) === 'Sols du labo', 'secteur renommé');
      // v20.413 — 👥 ajouter / retirer un prénom depuis l'Hygiène
      await page.evaluate(() => { renderHygiene(); });
      assert((await page.locator('#main-content').innerText()).includes('👥'), 'bouton prénoms');
      await page.evaluate(async () => { openPeopleModal(); peopleNewName = 'Inès'; await addPerson(); });
      assert(await page.evaluate(() => window.__mockDB.shop_people.some((x) => x.prenom === 'Inès' && x.site === 'veigne')), 'ajouté');
      await page.evaluate(() => closePeopleModal());
      assert((await page.locator('.hy-qui').innerText()).includes('Inès'), 'visible dans l\'hygiène');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Hygiène BackOffice — registre (% par jour), détail, hors normes, feuille A4, modèle de départ ; pas d\'onglet au livreur',
    fn: async (ctx) => {
      const d = db();
      d.hy_releves = [
        { id: 1, site: 'veigne', appareil_id: 'a_frigo', temp: 3, pris_le: iso('2026-07-21T07:30:00'), par: 'Zora', hors_norme: false },
        { id: 2, site: 'veigne', appareil_id: 'a_frigo', temp: 7.5, pris_le: iso('2026-07-21T16:00:00'), par: 'Lucas', hors_norme: true, action: 'Thermostat réglé', action_par: 'Lucas' },
        { id: 3, site: 'veigne', appareil_id: 'a_cong', temp: -20, pris_le: iso('2026-07-21T07:31:00'), par: 'Zora', hors_norme: false },
      ];
      d.hy_faits = [{ id: 9, site: 'veigne', tache_id: 't_sols', periode: '2026-07-21', fait_le: iso('2026-07-21T19:00:00'), par: 'Lucas' }];
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page);
      await enterBoutique(page, 'backoffice');
      await page.evaluate(() => setVue('hygiene_admin'));
      await page.waitForFunction(() => document.querySelector('.hy-tbl'));
      let txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Semaine du 20/07 au 26/07') && txt.includes('80 %') && txt.includes('Thermostat réglé') && txt.includes('+7,5 °C'), txt);
      await page.evaluate(() => hyAdminJour('veigne', '2026-07-21'));
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Congélateur · soir') && txt.includes('pas noté') && txt.includes('hors norme'), txt);
      const a4 = await page.evaluate(() => hyAdminRegistreHtml());
      assert(a4.includes('Registre d\'hygiène') && a4.includes('Frigo traiteur') && a4.includes('Coulis framboise') === false && a4.includes('non fait'), 'feuille A4');
      // réglages : Le Local vide → modèle
      await page.evaluate(() => { hyA.vue = 'regl'; hyA.site = 'local'; renderHygieneAdmin(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Charger le modèle de départ'), txt);
      await page.evaluate(async () => { await hyAdminModele(); });
      const n = await page.evaluate(() => ({ a: window.__mockDB.hy_appareils.filter((x) => x.site === 'local').length, t: window.__mockDB.hy_taches.filter((x) => x.site === 'local').length, p: window.__mockDB.hy_produits.length }));
      assert(n.a === 3 && n.t === 8 && n.p === 2, 'modèle : ' + JSON.stringify(n) + ' (produits communs déjà là : pas de doublon)');
      const id = await page.evaluate(() => window.__mockDB.hy_appareils.find((x) => x.site === 'local').id);
      await page.evaluate(async (i) => { await hyAdminMaj('hy_appareils', i, { nom: 'Chambre froide pâtisserie' }); await hyAdminRetirer('hy_taches', 't_sols'); }, id);
      const v = await page.evaluate((i) => ({ n: window.__mockDB.hy_appareils.find((x) => x.id === i).nom, s: window.__mockDB.hy_taches.find((x) => x.id === 't_sols').actif }), id);
      assert(v.n === 'Chambre froide pâtisserie' && v.s === false, JSON.stringify(v));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
      const p2 = await preparePage(ctx, { db: db() });
      await gotoApp(p2); await enterBoutique(p2, 'livreur');
      assert(!(await p2.locator('#bottom-nav [data-vue="hygiene"]').count()), 'pas d\'onglet Hygiène au livreur');
      await p2.close();
    },
  },
];
