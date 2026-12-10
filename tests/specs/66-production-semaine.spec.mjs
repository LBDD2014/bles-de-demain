/* ============================================================
   v20.366 — 🗓️ Production de la semaine (Phil, 10/12/2026) : une grille produit × jour par atelier, chaque case = tout
   ce que l'atelier fabrique ce jour-là pour tous ceux qu'il sert (barre de couleurs = pour qui), un appui = le détail.
   Le Local : marchés + St-Avertin + pros du Local + spéciales (+ réassorts V/T ; touriers : cachés d'office, congélo).
   Veigné : magasin + Tours / St-Av (commandes à Veigné) + pros + spéciales, Boulangerie / Pâtisserie / Tout.
   Magasin pas encore saisi (aujourd'hui et après) → « ≈ » même jour J-7.
   Base factice, rien vers Supabase. Horloge : mercredi 22/07/2026 10h00 → semaine du 20 au 26/07.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  const cro = d.products.find((p) => p.id === 'vp_croissant');
  cro.conditioning_unit = 'caisse'; cro.conditioning_qty = 70;
  d.previs.push(
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', service_date: '2026-07-22', qty: 40 },
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', service_date: '2026-07-16', qty: 50 },   // J-7 du jeudi
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_croissant', service_date: '2026-07-22', qty: 30 },
    { tenant_id: T, boutique_id: 'veigne', product_id: 'pat_eclair', service_date: '2026-07-22', qty: 10 },
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'pat_eclair', service_date: '2026-07-22', qty: 5 },
  );
  d.sales.push(
    { tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vt_trad', date: '2026-07-21', matin: 40, aprem: null, reste_j1: 5, reste_j2: null, perte: null },
    { tenant_id: T, boutique_id: 'veigne', product_id: 'pat_eclair', date: '2026-07-21', matin: 10, aprem: null, reste_j1: 2, reste_j2: null, perte: null },
  );
  d.reappros.push(
    { id: 'r_sa_cro', tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_croissant', service_date: '2026-07-22', commander: '40', sent_at: null },
    { id: 'r_to_ecl', tenant_id: T, boutique_id: 'tours', product_id: 'pat_eclair', service_date: '2026-07-22', commander: '2', sent_at: '2026-07-21T10:00:00' },   // 2 grilles de 6
    { id: 'r_to_ecl7', tenant_id: T, boutique_id: 'tours', product_id: 'pat_eclair', service_date: '2026-07-16', commander: '1', sent_at: '2026-07-15T10:00:00' },
    { id: 'r_sa_ecl', tenant_id: T, boutique_id: 'saint-avertin', product_id: 'pat_eclair', service_date: '2026-07-22', commander: '2', sent_at: '2026-07-21T10:00:00' },
  );
  // même gâteau sur deux fiches : St-Av prévoit sur la fiche vendue (4) et commande sur la fiche réassort (50) → 50, pas 54
  d.products.push({ id: 'gs_brookie', tenant_id: T, name: 'Brookie', category: 'gateaux_secs', actif: true, usage: 'ventes', supply_by_boutique: JSON.stringify({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }) },
                  { id: 'gs_brookie_r', tenant_id: T, name: 'Brookie', category: 'gateaux_secs', actif: true, usage: 'reappro', supply_by_boutique: JSON.stringify({ tours: 'veigne', 'saint-avertin': 'veigne' }) });
  d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'gs_brookie', service_date: '2026-07-22', qty: 4 });
  d.reappros.push({ id: 'r_sa_brk', tenant_id: T, boutique_id: 'saint-avertin', product_id: 'gs_brookie_r', service_date: '2026-07-22', commander: '50', sent_at: '2026-07-21T10:00:00' });
  d.veigne_pat_stock.push({ tenant_id: T, product_id: 'pat_eclair', stock: 0, stock_unit: 'grille', unit_pieces: 6, actif: true });
  d.market_entries.push({ tenant_id: T, market_id: 'amboise', product_id: 'vt_trad', service_date: '2026-07-24', marche: 30, commande: 0, commande_tranchee: 0 });
  d.pros.push({ id: 'pro_dak', tenant_id: T, nom: 'Dakota Tours', actif: true, boutique_principale: 'local' },
              { id: 'pro_str', tenant_id: T, nom: 'Le Strapontin', actif: true, boutique_principale: 'veigne' });
  d.pro_orders.push({ id: 'po1', tenant_id: T, pro_id: 'pro_dak', boutique_source: 'local', date_livraison: '2026-07-23', statut: 'confirme', creneau: 'matin' },
                    { id: 'po2', tenant_id: T, pro_id: 'pro_str', boutique_source: 'veigne', date_livraison: '2026-07-22', statut: 'confirme', creneau: 'matin' });
  d.pro_order_items.push({ id: 'poi1', pro_order_id: 'po1', product_id: 'vt_trad', qty: 20 },
                         { id: 'poi2', pro_order_id: 'po2', product_id: 'pat_eclair', qty: 4 });
  d.special_orders.push({ id: 'so1', tenant_id: T, origin_shop: 'saint-avertin', production_shop: 'local', pickup_date: '2026-07-25', pickup_time: '09:30', customer_name: 'Mme Lefèvre', status: 'a_preparer' });
  d.special_order_items.push({ id: 'soi1', order_id: 'so1', product_id: 'vt_trad', qty: 3, position: 0 });
  return d;
}
const ligne = (page, nom) => page.evaluate((n) => {
  const tr = Array.from(document.querySelectorAll('.ps-grid tbody tr')).find((x) => x.querySelector('.pw-name') && x.querySelector('.pw-name').textContent.trim() === n);
  return tr ? Array.from(tr.querySelectorAll('td')).slice(1).map((td) => td.textContent.replace(/\s+/g, ' ').trim()) : null;
}, nom);

export const tests = [
  {
    name: 'Le Local · Boulangers — Tradition : mer 35 (St-Av 40 − reste 5), jeu ≈ 70 (St-Av ≈ 50 + Dakota 20), ven 30 (marché), sam 3 (spéciale) ; détail du jeudi',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => setVue('prod_boul'));
      await page.waitForSelector('.ps-week-btn button');
      await page.evaluate(() => openProdSemaine());
      await page.waitForSelector('.ps-grid');
      const l = await ligne(page, 'Tradition');
      assert(l && l.join('|') === '—|—|35|≈ 70|30|3|—|138', 'Tradition : ' + JSON.stringify(l));
      const legende = await page.evaluate(() => Array.from(document.querySelectorAll('.ps-legend label')).map((x) => x.textContent.trim()).join(', '));
      assert(/Marchés, Magasin St-Avertin, Réassorts Veigné \/ Tours, Pros du Local, Spéciales clients/.test(legende), 'sources : ' + legende);
      await page.evaluate(() => psDetail('vt_trad', '2026-07-23'));
      const det = await page.evaluate(() => document.getElementById('ps-detail').innerText.replace(/\s+/g, ' '));
      assert(/Magasin St-Avertin ≈ 50/.test(det) && /≈ comme la semaine dernière/.test(det) && /Dakota Tours 20/.test(det), 'détail : ' + det);
      // une source décochée sort de la grille
      await page.evaluate(() => psToggleSrc('pr', false));
      const l2 = await ligne(page, 'Tradition');
      assert(l2 && l2[3] === '≈ 50', 'sans les pros : ' + JSON.stringify(l2));
      await page.close();
    },
  },
  {
    name: 'Le Local · Touriers — Croissant St-Av = le plus grand de prévis 30 / réassort 40 ; réassorts surgelés V/T cachés d\'office, cochés = 2 caisses × 70',
    fn: async (ctx) => {
      const d = db();
      d.reappros.push({ id: 'r_ve_cro', tenant_id: T, boutique_id: 'veigne', product_id: 'vp_croissant', service_date: '2026-07-23', commander: '2', sent_at: null });
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'local');
      await page.evaluate(() => setVue('prod_tour'));
      await page.waitForSelector('.ps-week-btn button');
      await page.evaluate(() => { try { localStorage.removeItem('lbdd_ps_off_local_tour'); } catch (e) {} openProdSemaine(); });
      await page.waitForSelector('.ps-grid');
      const ateliers = await page.evaluate(() => Array.from(document.querySelectorAll('.ps-box .rj-seg')[0].querySelectorAll('button')).map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'));
      assert(ateliers === '🥖 Boulangers|🥐 Touriers*', 'atelier choisi d\'après l\'écran : ' + ateliers);
      const l = await ligne(page, 'Croissant');
      assert(l && l[2] === '40' && l[3] === '—', 'Croissant sans réassorts : ' + JSON.stringify(l));
      await page.evaluate(() => psToggleSrc('vt', true));
      const l2 = await ligne(page, 'Croissant');
      assert(l2 && l2[3] === '140', 'avec réassorts surgelés : ' + JSON.stringify(l2));
      assert(!(await ligne(page, 'Tradition')), 'pas de pain chez les touriers');
      await page.close();
    },
  },
  {
    name: 'Veigné · Pâtisserie — Éclair mer 36 (magasin 10 − reste 2, Tours 2 grilles, St-Av 2 grilles × 6, Strapontin 4), jeu ≈ 6 (Tours J-7) ; Boulangerie sans éclair',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('production'));
      await page.waitForSelector('.ps-week-btn button');
      await page.evaluate(() => { try { localStorage.removeItem('lbdd_ps_atelier_veigne'); } catch (e) {} openProdSemaine(); });
      await page.waitForSelector('.ps-grid');
      const l = await ligne(page, 'Éclair Chocolat');
      assert(l && l[2] === '36' && l[3] === '≈ 6', 'Éclair : ' + JSON.stringify(l));
      await page.evaluate(() => psDetail('pat_eclair', '2026-07-22'));
      const det = await page.evaluate(() => document.getElementById('ps-detail').innerText.replace(/\s+/g, ' '));
      assert(/Magasin Veigné 8/.test(det) && /Tours \(commande à Veigné\) 12/.test(det) && /St-Avertin 12/.test(det) && /Le Strapontin 4/.test(det), 'détail : ' + det);
      const brk = await page.evaluate(() => Array.from(document.querySelectorAll('.ps-grid .pw-name')).filter((x) => x.textContent.trim() === 'Brookie').length);
      const lb = await ligne(page, 'Brookie');
      assert(brk === 1 && lb[2] === '50', 'Brookie : une ligne, le plus grand de prévis 4 / commande 50 : ' + brk + ' ' + JSON.stringify(lb));
      await page.evaluate(() => psSet('vue', 'source'));
      const titres = await page.evaluate(() => Array.from(document.querySelectorAll('.ps-grid tr.pw-site')).map((x) => x.textContent.trim()).join('|'));
      assert(/Magasin Veigné\|Tours \(commande à Veigné\)\|St-Avertin\|Pros de Veigné/.test(titres), 'vue Pour qui : ' + titres);
      await page.evaluate(() => { psSet('vue', 'produit'); psSet('atelier', 'boul'); });
      assert(!(await ligne(page, 'Éclair Chocolat')), 'pas d\'éclair en boulangerie');
      await page.close();
    },
  },
  {
    name: 'Tours — Boulangerie : Tradition 25 + Croissant 15 (prévision) ; Traiteur : Wrap 7, sans pain ; l\'éclair livré par Veigné n\'est nulle part',
    fn: async (ctx) => {
      const d = db();
      d.previs.push({ tenant_id: T, boutique_id: 'tours', product_id: 'vt_trad', service_date: '2026-07-22', qty: 25 },
                    { tenant_id: T, boutique_id: 'tours', product_id: 'vp_croissant', service_date: '2026-07-22', qty: 15 },
                    { tenant_id: T, boutique_id: 'tours', product_id: 'pat_eclair', service_date: '2026-07-22', qty: 9 },
                    { tenant_id: T, boutique_id: 'tours', product_id: 'tr_wrap', service_date: '2026-07-22', qty: 7 });
      d.products.push({ id: 'tr_wrap', tenant_id: T, name: 'Wrap Poulet', category: 'traiteur', actif: true, usage: 'ventes', supply_by_boutique: JSON.stringify({ tours: 'on_site' }) });
      const page = await preparePage(ctx, { db: d });
      await gotoApp(page); await enterBoutique(page, 'tours');
      await page.evaluate(() => setVue('production'));
      await page.waitForSelector('.ps-week-btn button');
      await page.evaluate(() => { try { localStorage.removeItem('lbdd_ps_atelier_tours'); } catch (e) {} openProdSemaine(); });
      await page.waitForSelector('.ps-grid');
      const l = await ligne(page, 'Tradition');
      assert(l && l[2] === '25', 'Tradition : ' + JSON.stringify(l));
      const c = await ligne(page, 'Croissant');
      assert(c && c[2] === '15', 'Croissant en boulangerie : ' + JSON.stringify(c));
      assert(!(await ligne(page, 'Wrap Poulet')), 'pas de traiteur en boulangerie');
      assert(!(await ligne(page, 'Éclair Chocolat')), 'éclair livré par Veigné : pas produit à Tours');
      const onglets = await page.evaluate(() => Array.from(document.querySelectorAll('.ps-box .rj-seg')[0].querySelectorAll('button')).map((b) => b.textContent).join('|'));
      assert(onglets === '🥖 Boulangerie|🥪 Traiteur|Tout', 'onglets de Tours : ' + onglets);
      await page.evaluate(() => psSet('atelier', 'trait'));
      const w = await ligne(page, 'Wrap Poulet');
      assert(w && w[2] === '7' && !(await ligne(page, 'Tradition')), 'Traiteur : ' + JSON.stringify(w));
      await page.close();
    },
  },
];
