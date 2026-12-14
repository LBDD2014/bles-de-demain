/* ============================================================
   v20.391 — BackOffice rangé en 4 familles + accueil « 🏠 À regarder » (Phil, 14/12/2026 : « trop d'onglets »,
   « ne pas savoir ce qui est en retard » ; maquette backoffice-accueil-mockup.html validée).
   Horloge des tests : mercredi 22/07/2026 10h00 (hier = 21/07).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const pro = (id, nom, src, extra) => Object.assign({ id, tenant_id: T, nom, actif: true, boutique_principale: src, contacts: [], jours_livraison: {}, catalogue_restreint: null, prix_speciaux: {}, template_items: [], sources_par_categorie: {} }, extra || {});

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }, { tenant_id: T, boutique_id: 'master', code: '2412' }];
  d.pros = [pro('lodge', 'Loire Valley Lodge', 'local'), pro('philippe', 'Philippe', 'local', { groupe: 'interne' })];
  d.pro_orders = [
    { id: 'a', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-20', boutique_source: 'local', statut: 'livre' },
    { id: 'b', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-21', boutique_source: 'local', statut: 'livre' },
    { id: 'c', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-21', boutique_source: 'local', statut: 'livre', mise_en_compte_at: '2026-07-21T12:00:00Z' },
    { id: 'd', tenant_id: T, pro_id: 'philippe', date_livraison: '2026-07-21', boutique_source: 'local', statut: 'livre' },   // interne : ignorée
    { id: 'e', tenant_id: T, pro_id: 'lodge', date_livraison: '2026-07-22', boutique_source: 'local', statut: 'confirme' },   // aujourd'hui avant 17h : ignorée
  ];
  d.ach_documents = [
    { id: 1, type: 'facture', societe: 'societe_1', statut: 'a_verifier', fournisseur_nom: 'Metro', saisi_le: '2026-07-21T09:00:00Z' },
    { id: 2, type: 'facture', societe: 'societe_1', statut: 'valide', fournisseur_nom: 'Metro', saisi_le: '2026-07-20T09:00:00Z' },
  ];
  d.hy_appareils = [{ id: 'fv', site: 'tours', nom: 'Frigo vitrine', t_min: 0, t_max: 4, actif: true }];
  d.hy_releves = [{ id: 1, site: 'tours', appareil_id: 'fv', temp: 7.2, pris_le: '2026-07-22T06:10:00Z', hors_norme: true, action: null }];
  d.db_backups = [{ id: 1, created_at: '2026-07-22T01:30:00Z', table_name: 'products', row_count: 1, data: [] }];
  d.ft_produits = []; d.ft_compositions = []; d.stock_comptages = [];
  return d;
}

export const tests = [
  {
    name: 'BackOffice — accueil « À regarder » : hygiène, mises en compte (interne et aujourd\'hui ignorés), facture, codes ; pastille ; une tuile ouvre le bon écran',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'backoffice');
      await page.waitForSelector('.bo-acc');
      const nav = await page.locator('#bottom-nav').innerText();
      assert(/À regarder/.test(nav) && /Pilotage/.test(nav) && /Pros & clients/.test(nav) && /Produits & achats/.test(nav) && /Réglages/.test(nav), nav);
      const t = await page.evaluate(() => Object.fromEntries(boAccueilData.tuiles.map((x) => [x.cle, { n: x.n, d: x.d, afaire: x.afaire }])));
      assert(t.hyg && t.hyg.n === 1 && /Tours · Frigo vitrine 7,2 °C/.test(t.hyg.d), JSON.stringify(t.hyg));
      assert(t.mec && t.mec.n === 2 && /Le Local 2/.test(t.mec.d) && /depuis le 20\/07/.test(t.mec.d), JSON.stringify(t.mec));
      assert(t.fac && t.fac.n === 1 && /Metro/.test(t.fac.d), JSON.stringify(t.fac));
      assert(t.codes && t.codes.afaire, 'codes à 4 chiffres');
      assert(!t.sauv, 'sauvegarde faite');
      const txt = await page.locator('#main-content').innerText();
      assert(txt.includes('Sauvegarde de la nuit faite'), 'chip sauvegarde');
      const badge = await page.locator('#bottom-nav .bnav-badge').innerText();
      assert(Number(badge) === (await page.evaluate(() => boAccueilData.tuiles.filter((x) => x.afaire).length)), 'pastille = À faire');
      // tuile mises en compte → écran Mises en compte, famille Pros & clients, sous-onglets visibles
      await page.evaluate(() => boTuile('mec'));
      await page.waitForSelector('.mec-cal');
      const sub = await page.locator('#bo-subnav').innerText();
      assert(/Pros/.test(sub) && /Mises en compte/.test(sub) && /Clients/.test(sub) && !/Catégories/.test(sub), sub);
      assert(await page.evaluate(() => mecYM === '2026-07' && mecEtat === 'ko'), 'filtre mises en compte');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'BackOffice — familles : un appui ouvre le premier onglet, puis le dernier ouvert ; tous les onglets rangés',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'backoffice');
      await page.waitForSelector('.bo-acc');
      await page.evaluate(() => setVue('bo_fam_produits'));
      await page.waitForFunction(() => currentVue === 'produits');
      await page.evaluate(() => setVue('valorisation'));
      await page.waitForFunction(() => currentVue === 'valorisation');
      await page.evaluate(() => setVue('bo_fam_reglages'));
      await page.waitForFunction(() => currentVue === 'equipe');
      await page.evaluate(() => setVue('bo_fam_produits'));
      await page.waitForFunction(() => currentVue === 'valorisation');
      // aucun onglet du BackOffice hors famille
      const orph = await page.evaluate(() => NAV_ITEMS.backoffice.filter((it) => !boFamilleDe(it.id)).map((it) => it.id));
      assert(orph.length === 0, 'onglets sans famille : ' + orph);
      await page.evaluate(() => setVue('bo_accueil'));
      await page.waitForSelector('.bo-acc');
      assert(await page.evaluate(() => document.getElementById('bo-subnav').style.display === 'none'), 'pas de sous-onglets sur l\'accueil');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
];
