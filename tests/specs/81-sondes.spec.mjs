/* ============================================================
   v20.385 — 🧼 Hygiène, étape 3 : sondes connectées (Phil, 14/12/2026 : Shelly filaires, alertes ntfy,
   un appareil sondé n'est plus noté à la main, essai à St-Avertin).
   Boutique : appareil relié = mesure en direct (📡), pas « à noter », rouge si hors norme ou muette ; pastille sans lui.
   BackOffice : sondes vues → reliées à un appareil, programme du boîtier avec la clé du site, alerte d'essai ntfy,
   alertes de la semaine au registre et sur la feuille A4.
   Date des tests : mercredi 22/07/2026 10h.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';
const iso = (s) => new Date(s).toISOString();

function db() {
  const d = makeDB();
  d.shop_people = [{ id: 1, site: 'saint-avertin', prenom: 'Inès', ordre: 1 }];
  d.hy_appareils = [
    { id: 'a_vit', site: 'saint-avertin', nom: 'Vitrines magasin', t_min: 0, t_max: 4, ordre: 1, actif: true, sonde_boitier: 'shellyplus1-abc', sonde_capteur: 100 },
    { id: 'a_cf', site: 'saint-avertin', nom: 'Grande chambre froide', t_min: 0, t_max: 4, ordre: 2, actif: true, sonde_boitier: 'shellyplus1-abc', sonde_capteur: 101 },
    { id: 'a_cong', site: 'saint-avertin', nom: 'Congélateur Liebherr', t_min: null, t_max: -18, ordre: 3, actif: true, sonde_boitier: null, sonde_capteur: null },
  ];
  d.hy_sondes = [
    { boitier: 'shellyplus1-abc', capteur: 100, site: 'saint-avertin', temp: 3.2, vu_le: iso('2026-07-22T09:57:00'), hors_depuis: null },
    { boitier: 'shellyplus1-abc', capteur: 101, site: 'saint-avertin', temp: 7.5, vu_le: iso('2026-07-22T09:58:00'), hors_depuis: iso('2026-07-22T09:10:00') },
    { boitier: 'shellyplus1-abc', capteur: 102, site: 'saint-avertin', temp: -19.4, vu_le: iso('2026-07-22T09:58:00'), hors_depuis: null },
  ];
  d.hy_alertes = [{ id: 7, site: 'saint-avertin', appareil_id: 'a_cf', type: 'hors', debut: iso('2026-07-22T09:10:00'), fin: null, temp: 6.8, temp_extreme: 7.9, notifie_le: iso('2026-07-22T09:40:00') }];
  d.hy_config = [
    { cle: 'sonde_cle_saint-avertin', valeur: 'cle-stav-123' }, { cle: 'sonde_cle_veigne', valeur: 'cle-veigne-456' },
    { cle: 'ntfy_topic', valeur: 'lbdd-test-topic' }, { cle: 'alerte_delai_min', valeur: '30' }, { cle: 'muette_delai_min', valeur: '30' },
  ];
  d.hy_taches = []; d.hy_produits = []; d.hy_ouverts = []; d.hy_releves = []; d.hy_faits = [];
  return d;
}

export const tests = [
  {
    name: 'Sondes — boutique : mesure en direct, pas « à noter », hors norme en rouge ; seul l\'appareil sans sonde compte dans la pastille',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'saint-avertin');
      await page.evaluate(() => setVue('hygiene'));
      await page.waitForFunction(() => document.querySelector('.hy-grid'));
      const txt = await page.locator('#main-content').innerText();
      assert(txt.includes('+3,2 °C') && txt.includes('📡 il y a 3 min') && txt.includes('hors norme depuis 09h10') && txt.includes('rien à noter'), txt);
      const cartes = await page.evaluate(() => Array.from(document.querySelectorAll('.hy-ap')).map((x) => ({ c: x.className, t: x.innerText })));
      assert(cartes[0].c.includes('ok') && !cartes[0].t.includes('Noter'), 'vitrine sondée : pas de bouton noter ' + JSON.stringify(cartes[0]));
      assert(cartes[1].c.includes('ko'), 'chambre froide hors norme en rouge');
      assert(cartes[2].t.includes('À noter ce matin') && cartes[2].t.includes('Noter la température'), 'congélateur sans sonde : à noter');
      assert((await page.evaluate(() => hyBadgeCount)) === 1, 'pastille = le congélateur seulement');
      // sonde muette
      await page.evaluate(() => { hy.sondes[0].vu_le = new Date(Date.now() - 45 * 60e3).toISOString(); renderHygiene(); });
      const t2 = await page.locator('#main-content').innerText();
      assert(t2.includes('📡 muette depuis'), t2);
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Sondes — BackOffice : relier une sonde, programme du boîtier, alerte d\'essai ntfy, alertes au registre et sur l\'A4',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'backoffice');
      await page.evaluate(() => setVue('hygiene_admin'));
      await page.waitForFunction(() => document.querySelector('.hy-tbl'));
      let txt = await page.locator('#main-content').innerText();
      assert(txt.includes('📡 Alertes des sondes (1)') && txt.includes('Grande chambre froide') && txt.includes('Hors norme à +6,8 °C, pire +7,9 °C') && txt.includes('en cours'), txt);
      const a4 = await page.evaluate(() => hyAdminRegistreHtml());
      assert(a4.includes('Alertes des sondes') && a4.includes('pire +7,9 °C'), 'A4');
      await page.evaluate(() => { hyA.vue = 'regl'; hyA.site = 'saint-avertin'; renderHygieneAdmin(); });
      txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Sondes connectées · St-Avertin') && txt.includes('−19,4 °C · sonde 102') && txt.includes('lbdd-test-topic') && txt.includes('Alerter après'), txt);
      // programme : clé du site, adresse de la fonction, sondes 100 à 104
      const prog = await page.evaluate(() => hySondeProgramme('saint-avertin', hyA.data.cfg['sonde_cle_saint-avertin']));
      assert(prog.includes('cle-stav-123') && prog.includes('functions/v1/sonde-releve') && prog.includes('"saint-avertin"') && prog.includes('id <= 104') && prog.includes('Timer.set(300000'), prog);
      assert(!prog.includes('cle-veigne-456'), 'pas la clé d\'un autre site');
      // relier la sonde 102 au congélateur
      await page.evaluate(async () => { await hyAdminLierSonde('shellyplus1-abc', 102, 'a_cong'); });
      let ap = await page.evaluate(() => window.__mockDB.hy_appareils.find((x) => x.id === 'a_cong'));
      assert(ap.sonde_boitier === 'shellyplus1-abc' && ap.sonde_capteur === 102, JSON.stringify(ap));
      // la même sonde sur un autre appareil : l'ancien lien est retiré
      await page.evaluate(async () => { await hyAdminLierSonde('shellyplus1-abc', 102, 'a_vit'); });
      const L = await page.evaluate(() => window.__mockDB.hy_appareils.map((x) => [x.id, x.sonde_capteur]));
      assert(JSON.stringify(L) === JSON.stringify([['a_vit', 102], ['a_cf', 101], ['a_cong', null]]), JSON.stringify(L));
      // délai d'alerte
      await page.evaluate(async () => { await hyAdminCfg('alerte_delai_min', '45'); });
      assert((await page.evaluate(() => window.__mockDB.hy_config.find((x) => x.cle === 'alerte_delai_min').valeur)) === '45', 'délai');
      // alerte d'essai : un envoi à ntfy.sh avec le sujet
      const envoi = await page.evaluate(async () => { let o = null; window.fetch = async (u, init) => { o = { u, b: JSON.parse(init.body) }; return { ok: true, status: 200 }; }; await hyAdminEssaiNtfy(); return o; });
      assert(envoi.u === 'https://ntfy.sh/' && envoi.b.topic === 'lbdd-test-topic' && /essai/.test(envoi.b.title), JSON.stringify(envoi));
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
