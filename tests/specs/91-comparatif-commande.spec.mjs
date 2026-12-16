/* ============================================================
   v20.407 — ⚖️ Comparatif des prix fournisseurs + 🛒 Commande de la semaine (Phil, 16/12/2026, « Oui, code les deux »).
   Comparatif : prix ramenés au kg, vert = le moins cher, ▲ / ▼ par rapport au prix d'avant du même fournisseur, 🔒 prix bloqué.
   Commande : liste habituelle du site, le moins cher proposé, raison demandée sinon, récap par fournisseur avec franco, ✓ Commandé.
   Responsable achats : son site seulement, pas les marges.
   ============================================================ */
import { preparePage, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.boutique_codes = [{ tenant_id: T, boutique_id: 'backoffice', code: '908172' }, { tenant_id: T, boutique_id: 'achats_local', code: '472913' }];
  d.ft_sites = [
    { site: 'local', nom: 'Le Local', societe: 'societe_1' }, { site: 'veigne', nom: 'Veigné', societe: 'societe_1' },
    { site: 'saint-avertin', nom: 'St-Avertin', societe: 'societe_1' }, { site: 'tours', nom: 'Tours Grand Marché', societe: 'societe_2' },
  ];
  d.fab_ingredients = [
    { id: 'ing_beurre', nom: 'Beurre AOP', categorie: 'cremerie', unite: 'kg', actif: true },
    { id: 'ing_creme', nom: 'Crème 35 %', categorie: 'cremerie', unite: 'L', actif: true },
    { id: 'ing_sucre', nom: 'Sucre semoule', categorie: 'epicerie', unite: 'kg', actif: true },
  ];
  d.ft_recettes = []; d.ft_lignes = []; d.ft_compositions = []; d.ft_produits = []; d.ft_tva = [];
  d.ft_prix_achat = [
    // beurre : Metro 11 → 11,60 € / kg (hausse), Fuseau 10,60 (le moins cher), Crèmerie 11,10
    { id: 1, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 110, qte: 10, unite: 'kg', fournisseur: 'Metro', date_effet: '2026-03-01' },
    { id: 2, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 116, qte: 10, unite: 'kg', fournisseur: 'Metro', date_effet: '2026-07-01' },
    { id: 3, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 106, qte: 10, unite: 'kg', fournisseur: 'Fuseau', date_effet: '2026-06-01' },
    { id: 4, societe: 'societe_1', ingredient_id: 'ing_beurre', prix: 111, qte: 10, unite: 'kg', fournisseur: 'Crèmerie Touraine', date_effet: '2026-06-01' },
    // crème : Crèmerie 4 € / L bloqué, Metro 4,54
    { id: 5, societe: 'societe_1', ingredient_id: 'ing_creme', prix: 24, qte: 6, unite: 'L', fournisseur: 'Crèmerie Touraine', date_effet: '2026-05-01', bloque_jusquau: '2026-12-31' },
    { id: 6, societe: 'societe_1', ingredient_id: 'ing_creme', prix: 27.24, qte: 6, unite: 'L', fournisseur: 'Metro', date_effet: '2026-05-01' },
    // sucre : Metro seul
    { id: 7, societe: 'societe_1', ingredient_id: 'ing_sucre', prix: 30, qte: 25, unite: 'kg', fournisseur: 'Metro', date_effet: '2026-02-01' },
  ];
  d.ic_clients = []; d.ic_familles = []; d.ic_prix = [];
  d.ach_fournisseurs = [{ id: 'f_fuseau', nom: 'Fuseau', alias: [], actif: true, franco: 180, canal: 'mail', email: 'cde@fuseau.test', livraison: 'livre le jeudi' },
    { id: 'f_metro', nom: 'Metro', alias: [], actif: true, canal: 'sur_place' }];
  d.ach_documents = []; d.ach_lignes = []; d.ach_articles = [];
  d.ach_listes = [
    { id: 'L1', site: 'local', ingredient_id: 'ing_beurre', qte: 60, fournisseur: 'Metro', position: 1 },   // 60 kg d'habitude chez Metro
    { id: 'L2', site: 'local', ingredient_id: 'ing_sucre', qte: 50, fournisseur: null, position: 2 },
    { id: 'L3', site: 'veigne', ingredient_id: 'ing_creme', qte: 24, fournisseur: null, position: 1 },
  ];
  d.ach_commandes = [];
  return d;
}
async function ouvrir(ctx, url, code) {
  const page = await preparePage(ctx, { db: db() });
  await page.goto('http://127.0.0.1:8787/' + url);
  await page.waitForSelector('#code');
  await page.fill('#code', code || '908172');
  await page.evaluate(() => ftLoginGo());
  await page.waitForFunction(() => document.getElementById('tabs').style.display === 'flex');
  return page;
}

export const tests = [
  {
    name: 'Comparatif — prix au kg / L, le moins cher en vert, hausse ▲, prix bloqué 🔒, courbe au clic, 🔒 noté sur un prix',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=cmp');
      await page.waitForSelector('#cmpT tr.ach-m');
      const r = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#cmpT tr.ach-m')].map(tr => tr.innerText.replace(/\s+/g, ' '));
        return { rows, heads: document.querySelector('#cmpT tr').innerText.replace(/\s+/g, ' '), alerts: document.querySelector('.ach-alerts').innerText.replace(/\s+/g, ' '),
          best: [...document.querySelectorAll('#cmpT tr.ach-m')].map(tr => { const b = tr.querySelector('.ach-px.best .v'); return b ? b.textContent : null; }) };
      });
      const beurre = r.rows.find(x => /Beurre/.test(x)), creme = r.rows.find(x => /Crème/.test(x)), sucre = r.rows.find(x => /Sucre/.test(x));
      assert(/Metro/.test(r.heads) && /Fuseau/.test(r.heads) && /Crèmerie/.test(r.heads), 'une colonne par fournisseur : ' + r.heads);
      assert(/10,60/.test(beurre) && /11,60/.test(beurre) && /▲ \+5,5 %/.test(beurre), 'beurre : Fuseau 10,60, Metro 11,60 en hausse de 5,5 % : ' + beurre);
      assert(r.best[r.rows.indexOf(beurre)] === '10,60 €', 'le vert = Fuseau 10,60 : ' + r.best);
      assert(/🔒 jusqu'au 31\/12/.test(creme) || /🔒 fin le 31\/12/.test(creme), 'crème bloquée jusqu\'au 31/12 : ' + creme);
      assert(/4,00/.test(creme) && /4,54/.test(creme), 'crème au litre : ' + creme);
      assert(/un seul fournisseur/.test(sucre) && /1,20/.test(sucre), 'sucre : un seul fournisseur, 1,20 € / kg : ' + sucre);
      assert(/Dernière hausse/i.test(r.alerts) && /Beurre AOP · Metro/.test(r.alerts), 'carte « dernière hausse » : ' + r.alerts);
      assert(/Meilleure affaire/i.test(r.alerts) && /Fuseau/.test(r.alerts), 'carte « meilleure affaire » (liste habituelle du Local) : ' + r.alerts);
      // courbe
      await page.evaluate(() => cmpBasculer('ing_beurre'));
      await page.waitForSelector('#cmpSvg');
      const det = await page.evaluate(() => document.querySelector('tr.ach-detail').innerText.replace(/\s+/g, ' '));
      assert(/Fuseau est le moins cher/.test(det) && /Metro : ▲ \+5,5 %/.test(det), 'ce qu\'il faut retenir : ' + det);
      const traits = await page.evaluate(() => document.querySelectorAll('#cmpSvg path').length);
      assert(traits >= 3, 'une courbe par fournisseur : ' + traits);
      // 🔒 noter un prix bloqué sur le prix en cours de Fuseau (id 3)
      await page.evaluate(() => { window.prompt = () => '30/06/2027'; return cmpBloquer('3'); });
      const st = await page.evaluate(() => window.__mockDB.ft_prix_achat.find(x => x.id === 3).bloque_jusquau);
      assert(st === '2027-06-30', 'prix bloqué enregistré : ' + st);
    }
  },
  {
    name: 'Commande — liste habituelle en colis, vert proposé, raison demandée hors vert, franco, ✓ Commandé enregistré ; responsable achats = son site, pas de marges',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'fiches.html?onglet=cde', '472913');   // responsable achats du Local
      await page.waitForSelector('#cdeListe .ach-row');
      const onglets = await page.evaluate(() => [...document.querySelectorAll('#tabs button')].filter(b => b.style.display !== 'none').map(b => b.dataset.t).join(','));
      assert(onglets === 'cmp,cde', 'responsable achats : comparatif + commande seulement : ' + onglets);
      assert(!(await page.$('.ach-titre select')), 'pas de choix du site pour le responsable achats');
      let t = await page.evaluate(() => ({ liste: document.getElementById('cdeListe').innerText.replace(/\s+/g, ' '), recap: document.getElementById('cdeRecap').innerText.replace(/\s+/g, ' '),
        gain: document.getElementById('cdeGain').innerText.replace(/\s+/g, ' ') }));
      assert(/Beurre AOP/.test(t.liste) && /Sucre/.test(t.liste) && !/Crème 35/.test(t.liste), 'la liste du Local seulement : ' + t.liste);
      assert(/60 kg/.test(t.liste), 'beurre : 6 colis de 10 kg = 60 kg : ' + t.liste);
      assert(/Pourquoi \?/.test(t.liste) && /\+60,00 €/.test(t.liste), 'beurre chez Metro (habitude) : +60 € et raison demandée : ' + t.liste);
      assert(/1 ligne\(s\) pas chez le moins cher/.test(t.gain) && /60,00 € de moins/.test(t.gain), 'bandeau orange : ' + t.gain);
      // ✓ Commandé chez Metro sans raison → refusé
      await page.evaluate(() => { window.prompt = () => 'Marc'; return cdeCommande('metro'); });
      assert((await page.evaluate(() => window.__mockDB.ach_commandes.length)) === 0, 'pas de commande sans raison');
      // on passe le beurre chez Fuseau (le vert) → franco 180 non atteint (6 × 106 = 636 > 180 : atteint)
      await page.evaluate(() => cdeChoisir('ing_beurre', 'fuseau'));
      t = await page.evaluate(() => ({ recap: document.getElementById('cdeRecap').innerText.replace(/\s+/g, ' '), gain: document.getElementById('cdeGain').innerText.replace(/\s+/g, ' ') }));
      assert(/Tout est commandé chez le moins cher/.test(t.gain), 'bandeau vert : ' + t.gain);
      assert(/Fuseau 636,00 €/.test(t.recap) && /6 × colis de 10 kg · Beurre AOP/.test(t.recap) && /Franco de port atteint/.test(t.recap), 'récap Fuseau : ' + t.recap);
      assert(/📧 Mail/.test(t.recap) && /livre le jeudi/.test(t.recap), 'Fuseau se commande par mail : ' + t.recap);
      // moins de beurre : 1 colis → franco pas atteint
      await page.evaluate(() => cdeQte('ing_beurre', '1'));
      t = await page.evaluate(() => document.getElementById('cdeRecap').innerText.replace(/\s+/g, ' '));
      assert(/il manque 74,00 €/.test(t), 'franco 180 : il manque 74 € : ' + t);
      // ✓ Commandé Fuseau
      await page.evaluate(() => cdeCommande('fuseau'));
      const c = await page.evaluate(() => window.__mockDB.ach_commandes);
      assert(c.length === 1 && c[0].site === 'local' && c[0].fournisseur === 'Fuseau' && c[0].total_ht === 106 && c[0].commande_par === 'Marc' && c[0].lignes[0].colis === 1, 'commande enregistrée : ' + JSON.stringify(c));
      t = await page.evaluate(() => document.getElementById('cdeRecap').innerText.replace(/\s+/g, ' '));
      assert(!/Fuseau/.test(t) && /Metro/.test(t), 'la ligne commandée sort du récap, le sucre reste chez Metro : ' + t);
      // 💾 habitude
      await page.evaluate(() => { window.confirm = () => true; cdeQte('ing_sucre', '3'); return cdeGarderHabitude(); });
      const l = await page.evaluate(() => window.__mockDB.ach_listes.find(x => x.site === 'local' && x.ingredient_id === 'ing_sucre'));
      assert(l && l.qte === 75, 'habitude : 3 sacs de 25 kg = 75 kg : ' + JSON.stringify(l));
    }
  },
];
