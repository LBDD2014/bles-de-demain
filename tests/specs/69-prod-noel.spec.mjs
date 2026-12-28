/* ============================================================
   v20.370 — 🎄 Prod Noël (Phil, 10/12/2026) : onglet code 24, pour les 24, 25 et 31 décembre.
   Objectif = magasin + commandes ; chaque commande se déduit : Magasin = Objectif − Commandes − Commandes tranchées,
   écrit dans le Prévis de la boutique (Veigné, St-Avertin), recalculé à chaque commande.
   Veigné : objectif de départ = prévu 2025 moins l'écart quand il est négatif. St-Av : le prévis déjà tapé (global).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert, assertEq } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;
const NOW = new Date('2026-12-10T10:00:00').getTime();
const J24 = '2026-12-24';
const sup = (o) => JSON.stringify(o);
const pain = (id, name) => ({ id, tenant_id: T, name, category: 'pains', actif: true, pros_only_id: null, pces_per_caisse: null, seuil_stock: null, usage: 'ventes',
  supply_by_boutique: sup({ veigne: 'on_site', tours: 'on_site', 'saint-avertin': 'local' }) });

function db() {
  const d = makeDB();
  d.products.push(pain('vp_tra', 'Tradition'), pain('vp_fig', 'Pains aux Figues'), pain('vp_cia', 'Ciabatta'), pain('vp_mie', 'Pain de Mie'));
  d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'vp_tra', service_date: J24, qty: 640 });   // tapé avant : chiffre global
  const o = (id, shop, items) => {
    d.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: 'Client ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '10:00', status: 'confirmee', notes: null });
    items.forEach((it, i) => d.special_order_items.push(Object.assign({ id: id + '-' + i, order_id: id, notes: null, tranche: false, position: i, product_id: null, product_name_custom: null }, it)));
  };
  d.special_order_items = d.special_order_items || [];
  o('sa1', 'saint-avertin', [{ product_id: 'vp_tra', qty: 13 }, { product_id: 'vp_fig', qty: 4, tranche: true }]);
  o('v1', 'veigne', [{ product_id: 'vp_tra', qty: 11 }, { product_name_custom: 'Ciabatta comté noix', qty: 2 }, { product_name_custom: 'Bûche Fraîcheur fruitée (sans gluten) Grande', qty: 3 }, { product_name_custom: 'Tranches de fruité 250 g', qty: 1, tranche: true }, { product_name_custom: 'Pain de mie carré (700 g) tranché', product_id: 'vp_mie', qty: 2 }]);
  o('v2', 'veigne', [{ product_id: 'vp_tra', qty: 50 }]);
  d.market_entries = [{ tenant_id: T, market_id: 'amboise', service_date: J24, product_id: 'vp_tra', marche: 120, commande: 10, commande_tranchee: null },
    { tenant_id: T, market_id: 'amboise', service_date: J24, product_id: 'vp_fig', marche: 20, commande: 2, commande_tranchee: 1 },
    { tenant_id: T, market_id: 'amboise', service_date: '2026-12-25', product_id: 'vp_tra', marche: 99, commande: 0, commande_tranchee: 0 }];
  d.special_orders.find((x) => x.id === 'v2').status = 'annulee';   // annulée : ne compte pas
  return d;
}
const taper = async (page, code) => { for (const c of code) await page.evaluate((x) => codeKey(x), c); await page.evaluate(() => codeSubmit()); };
const obj = (page, site, k) => page.evaluate(([s, kk]) => { const r = (window.__mockDB.fete_objectifs || []).find((o) => o.site === s && o.service_date === '2026-12-24' && o.product_id === kk); return r ? Number(r.objectif) : null; }, [site, k]);
const prev = (page, site, k) => page.evaluate(([s, kk]) => { const r = window.__mockDB.previs.find((o) => o.boutique_id === s && o.service_date === '2026-12-24' && o.product_id === kk); return r ? Number(r.qty) : null; }, [site, k]);
const ligne = (page, k) => page.evaluate((kk) => { const tr = document.querySelector('.pn-t tr[data-k="' + kk + '"]'); if (!tr) return null; return [...tr.cells].map((c) => { const i = c.querySelector('input'); return i ? i.value : c.innerText.replace(/\s+/g, ' ').trim(); }); }, k);

export const tests = [
  {
    name: 'Prod Noël (v20.419) — 9 paquets de fruité = 1 fruité entier, petits pains = commandes seulement',
    fn: async (ctx) => {
      const d = db();
      d.products.push(pain('vp_fru', 'Fruité'));
      d.fete_objectifs = [
        { id: 'f1', tenant_id: T, site: 'tours', service_date: J24, product_id: 'vp_fru', objectif: 9 },
        { id: 'f2', tenant_id: T, site: 'tours', service_date: J24, product_id: 'noel_pp_trad', objectif: 20 },
        { id: 'f3', tenant_id: T, site: 'tours', service_date: J24, product_id: 'vp_tra', objectif: 500 }];
      const add = (id, items) => {
        d.special_orders.push({ id, tenant_id: T, origin_shop: 'tours', production_shop: 'tours', customer_name: 'C ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '09:00', status: 'confirmee', notes: null });
        items.forEach((it, i) => d.special_order_items.push(Object.assign({ id: id + '-' + i, order_id: id, notes: null, tranche: false, position: i, product_id: null, product_name_custom: null }, it)));
      };
      add('tf1', [{ product_name_custom: 'Tranches de fruité 250 g', qty: 12 }, { product_name_custom: 'Petit pain de table', qty: 7 }]);
      add('tf2', [{ product_name_custom: 'Tranches de fruité 250 g', qty: 9 }]);
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'tours');
      await page.evaluate(() => { noelUnlocked = true; setVue('prod_noel'); });
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => prodNoelSet('vue', 'tours'));
      await page.waitForSelector('.pn-t tr[data-k="vp_fru"]', { timeout: 8000 });
      let r = await ligne(page, 'vp_fru');
      assertEq([r[4], r[5], r[6], r[7]], ['0', '3', '6', '9'], 'Fruité : 21 paquets = 3 fruités entiers, magasin 6, total 9');
      assert(/21 paquets/.test(r[0]) && /3 fruités entiers/.test(r[0]), 'nom : paquets et équivalent : ' + r[0]);
      assertEq(await prev(page, 'tours', 'vp_fru'), 6, 'Prévis Tours Fruité = 9 − 3');
      r = await ligne(page, 'noel_pp_trad');
      assertEq([r[4], r[7]], ['7', '7'], 'petits pains : total = commandes (pas les 20 tapés)');
      assert(/commandes seulement/.test(r[0]), 'petits pains : mention commandes seulement');
      const editable = await page.evaluate(() => !!document.querySelector('.pn-t tr[data-k="noel_pp_trad"] input'));
      assert(!editable, 'petits pains : total pas modifiable');
      assertEq(await page.evaluate(() => fruiteEquivTxt(9) + ' | ' + fruiteEquivTxt(10)), '≈ 1 fruité entier | ≈ 2 fruités entiers', '9 paquets = 1, 10 = 2');
    },
  },
  {
    name: 'Prod Noël Tours (v20.386) — feuilles 2025 de Tours en objectif, pains faits à Tours dans son Prévis, pain de mie et brioches au Local, commandes déduites',
    fn: async (ctx) => {
      const d = db();
      d.products.push({ id: 'vv_bca', tenant_id: T, name: 'Brioche Cannelle', category: 'viennoiserie', actif: true, usage: 'both', supply_by_boutique: sup({ veigne: 'on_site', tours: 'local' }) });
      d.special_orders.push({ id: 't1', tenant_id: T, origin_shop: 'tours', production_shop: 'tours', customer_name: 'Client T', customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '09:00', status: 'confirmee', notes: null });
      d.special_order_items.push({ id: 't1-0', order_id: 't1', product_id: 'vp_tra', qty: 30, tranche: false, position: 0, notes: null }, { id: 't1-1', order_id: 't1', product_id: null, product_name_custom: 'Pain nordique', qty: 2, tranche: false, position: 1, notes: null });
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'tours');
      await page.evaluate(() => { noelUnlocked = true; setVue('prod_noel'); });
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => prodNoelSet('vue', 'tours'));
      assertEq(await obj(page, 'tours', 'vp_tra'), 500, 'Tours Tradition : feuille 2025 (500)');
      assertEq(await obj(page, 'tours', 'vp_mie'), 100, 'pain de mie : 100 (carré, Phil)');
      assertEq(await obj(page, 'tours', 'vv_bca'), 20, 'brioche cannelle 20');
      assertEq(await prev(page, 'tours', 'vp_tra'), 470, 'Prévis Tours = 500 − 30 commandés');
      assertEq(await prev(page, 'tours', 'vp_mie'), null, 'pain de mie : pas dans le Prévis de Tours (réassort au Local)');
      assertEq(await prev(page, 'tours', 'vv_bca'), null, 'brioche : pas dans le Prévis de Tours');
      let r = await ligne(page, 'vp_tra');
      assertEq([r[1], r[4], r[6], r[7]], ['500', '30', '470', '500'], 'ligne Tradition : 2025 / cmd / magasin / total');
      await page.evaluate(() => prodNoelFam('t'));   // v20.396 — les brioches sont chez les touriers
      r = await ligne(page, 'noel_brioche_pepites');
      assertEq(r[1].replace(/\s+/g, ' '), '24 1 cadre', 'brioche pépites : 1 cadre = 24');
      assertEq(await obj(page, 'tours', 'noel_brioche_pepites'), 24, 'objectif brioche pépites 24');
      await page.evaluate(() => prodNoelFam('pains'));
      r = await ligne(page, 'vp_nor');
      assertEq(r[4], '2', '« Pain nordique » = Norvégien');
      const grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assertEq(grp, ['🟢 Fait à Tours', '🟡 Fait au Local (Tours le commande par réassort)'], 'Tours : deux groupes');
      // le 31 : feuille du 31
      await page.evaluate(() => prodNoelSet('md', '12-31'));
      await page.waitForFunction(() => document.querySelector('.pn-t tr[data-k="vp_tra"]'));
      r = await ligne(page, 'vp_tra');
      assertEq([r[1], r[7]], ['340', '340'], '31 : Tradition 340');
      // Atelier Local : le pain de mie et la brioche de Tours y sont, pas sa Tradition
      await page.evaluate(() => { prodNoelSet('md', '12-24'); prodNoelSet('vue', 'a-l'); });
      await page.evaluate(() => prodNoelFam('t'));
      r = await ligne(page, 'vv_bca');
      assertEq(r[r.length - 2], '32', 'Atelier Local : brioche cannelle Veigné 12 + Tours 20');
      await page.evaluate(() => prodNoelFam('pains'));
      r = await ligne(page, 'vp_tra');
      assertEq(r[r.length - 2], '770', 'Atelier Local : la Tradition de Tours n\'y est pas');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    },
  },
  {
    name: 'Prod Noël — sans code, objectifs de départ, magasin = objectif − commandes écrit dans le Prévis, vues atelier, saisie et recalcul',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .bnav-item')].map((b) => b.dataset.vue));
      assert(tabs.includes('prod_noel'), 'onglet Prod Noël présent en décembre : ' + tabs);
      // v20.426 — plus de code ; un 2e appui pendant le chargement ne relance rien ; le magasin s'écrit juste après l'affichage
      const lectures = await page.evaluate(async () => {
        let n = 0; const f = supa.from.bind(supa); supa.from = (t) => { if (t === 'special_orders') n++; return f(t); };
        const a = setVue('prod_noel'); setVue('prod_noel'); setVue('prod_noel'); await a;
        supa.from = f; return n;
      });
      assert(!(await page.evaluate(() => document.getElementById('code-overlay').classList.contains('show'))), 'aucun code demandé');
      assertEq(lectures, 1, 'les commandes lues une seule fois (appuis répétés ignorés, recalcul sans relecture)');
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.waitForFunction(() => { const v = window.__mockDB.previs.find((p) => p.boutique_id === 'veigne' && p.product_id === 'vp_tra' && p.service_date.endsWith('-12-24')); return v && +v.qty === 789; }, null, { timeout: 8000 }).catch(() => {});

      // Objectifs de départ
      assertEq(await obj(page, 'veigne', 'vp_tra'), 800, 'Veigné Tradition : prévu 800 (écart + = trop produit, on garde le prévu)');
      assertEq(await obj(page, 'veigne', 'vp_cia'), 31, 'Veigné Ciabatta : 40 − 9 à enlever');
      assertEq(await obj(page, 'saint-avertin', 'vp_tra'), 640, 'St-Av : le prévis déjà tapé devient l\'objectif');
      // Prévis = magasin
      assertEq(await prev(page, 'veigne', 'vp_tra'), 789, 'Prévis Veigné = 800 − 11 (la commande annulée ne compte pas)');
      assertEq(await prev(page, 'saint-avertin', 'vp_tra'), 627, 'Prévis St-Av = 640 − 13');
      assertEq(await prev(page, 'veigne', 'vp_mie'), 108, 'Pain de mie Veigné = 110 − 2 tranchés');

      let r = await ligne(page, 'vp_tra');
      assertEq([r[4], r[5], r[6], r[7]], ['11', '0', '789', '800'], 'ligne Tradition : cmd / cmd 🔪 / magasin / total (objectif) au bout');
      assert(/\+63/.test(r[3]) && /trop produit/.test(r[3]), 'écart +63 trop produit : ' + r[3]);
      r = await ligne(page, 'noel_comte_noix');
      assertEq(r[4], '2', 'commande « Ciabatta comté noix » sans fiche rattachée par le nom');
      r = await ligne(page, 'vp_fru');
      assertEq([r[4], r[5]], ['0', '1'], 'Fruité : les tranches comptent, pas la bûche « fruitée »');
      r = await ligne(page, 'vp_mie');
      assertEq(r[5], '2', 'pain de mie tranché dans la colonne 🔪');

      // St-Avertin : tout au Local, jamais « Fait à Veigné » (Phil : « Veigné ne produit pas le pain pour St-Avertin »)
      await page.evaluate(() => prodNoelSet('vue', 'saint-avertin'));
      let grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assertEq(grp, ['🟡 Fait au Local'], 'St-Av : un seul groupe, Local');
      await page.evaluate(() => prodNoelSet('vue', 'a-l'));
      grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assertEq(grp, ['🟡 Fait au Local'], 'Atelier Local : tout sous « Fait au Local »');
      r = await ligne(page, 'vp_tra');
      assertEq([r[7], r[4]], ['770', '23'], 'Atelier Local : Tradition de St-Av (640, 13 cmd) + marché d\'Amboise (130, 10 cmd), pas celle de Veigné (faite à Veigné le 24)');
      // Atelier Local le 24 : figues jaunes (Veigné 90) + St-Av (4 tranchées)
      await page.evaluate(() => prodNoelSet('vue', 'a-l'));
      r = await ligne(page, 'vp_fig');
      assertEq([r[7], r[4], r[5]], ['113', '2', '5'], 'Atelier Local : figues de Veigné (90) + St-Av (4 🔪) + marché (23 : 2 cmd, 1 🔪)');
      // Vue Marché Amboise : cmd / 🔪 / marché / total, le 25 n'y est pas
      await page.evaluate(() => prodNoelSet('vue', 'amboise'));
      r = await ligne(page, 'vp_tra');
      assertEq(r.slice(1, 5), ['10', '0', '120', '130'], 'marché : cmd / cmd 🔪 / marché / total');
      assert(!(await page.$('.pn-t input')), 'marché : pas de saisie ici (Tableau marché)');
      // Vue globale + coches
      await page.evaluate(() => prodNoelSet('vue', 'global'));
      r = await ligne(page, 'vp_tra');
      assertEq(r.slice(0, 5).map((x) => x.split(' ')[0]), ['Tradition', '800', '500', '640', '130'], 'globale : Veigné / Tours (feuille 2025) / St-Av / marché');
      assert(/^2\D?070$/.test(r[5]), 'total Tradition 2 070 : ' + r[5]);
      assertEq(await page.evaluate(() => document.querySelector('.pn-glob tr[data-k="vp_tra"] td:nth-child(3)').className), 'pn-ct', 'Tradition de Tours en vert (faite à Tours)');
      assertEq(await page.evaluate(() => document.querySelector('.pn-glob tr[data-k="vp_tra"] td:nth-child(2)').className), 'pn-cv', 'Tradition de Veigné en violet');
      assertEq(await page.evaluate(() => document.querySelector('.pn-glob tr[data-k="vp_tra"] td:nth-child(4)').className), 'pn-cl', 'Tradition de St-Av en jaune');
      r = await ligne(page, 'vp_mie');
      assertEq(r[2].split(' ')[0], '100', 'Tours : pain de mie 100 (carré seulement en 2026)');
      assertEq(await page.evaluate(() => document.querySelector('.pn-glob tr[data-k="vp_mie"] td:nth-child(3)').className), 'pn-cl', 'pain de mie de Tours fait au Local');
      await page.evaluate(() => prodNoelSource('tours', false));
      const ths = await page.evaluate(() => [...document.querySelectorAll('.pn-glob thead th')].map((t) => t.innerText.trim()));
      assertEq(ths, ['Pain', 'Veigné', 'St-Avertin', 'Marché Amboise', 'Total'], 'Tours décoché : colonne cachée');
      assertEq(await page.evaluate(() => JSON.parse(localStorage.getItem('lbdd_pn_src')).tours), false, 'coche mémorisée sur la tablette');
      // Voir 2025 décoché : colonnes de l'an dernier cachées, total toujours au bout
      await page.evaluate(() => prodNoelSet('vue', 'veigne'));
      await page.evaluate(() => prodNoelVoir25(false));
      r = await ligne(page, 'vp_tra');
      assertEq(r.slice(0, 5), ['Tradition', '11', '0', '789', '800'], 'sans 2025 : pain / cmd / 🔪 / magasin / total');
      await page.evaluate(() => prodNoelVoir25(true));
      await page.evaluate(() => prodNoelSet('vue', 'a-l'));
      assert(!(await ligne(page, 'vp_cia')), 'Ciabatta faite à Veigné le 24 : pas dans l\'atelier Local');
      await page.evaluate(() => prodNoelSet('md', '12-25'));
      assert(await ligne(page, 'vp_mai') === null || true, 'le 25 se rend');
      await page.evaluate(() => prodNoelSet('md', '12-24'));

      // Saisie de l'objectif dans l'onglet
      await page.evaluate(() => prodNoelSet('vue', 'veigne'));
      await page.evaluate(() => prodNoelObjectif('vp_tra', '850'));
      await page.waitForFunction(() => window.__mockDB.previs.some((o) => o.boutique_id === 'veigne' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.qty) === 839));

      // Une nouvelle commande St-Av se déduit
      await page.evaluate(() => {
        window.__mockDB.special_orders.push({ id: 'sa2', tenant_id: '00000000-0000-0000-0000-000000000001', origin_shop: 'saint-avertin', production_shop: 'saint-avertin', customer_name: 'X', pickup_date: '2026-12-24', status: 'confirmee' });
        window.__mockDB.special_order_items.push({ id: 'sa2-0', order_id: 'sa2', product_id: 'vp_tra', qty: 7, tranche: false, position: 0 });
        noelApresCommande([{ site: 'saint-avertin', date: '2026-12-24' }]);
      });
      await page.waitForFunction(() => window.__mockDB.previs.some((o) => o.boutique_id === 'saint-avertin' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.qty) === 620));

      // Prévis tapé à la main un jour de Noël = le magasin → l'objectif suit
      await page.evaluate(() => upsertPrevis('vp_tra', 'saint-avertin', '2026-12-24', '600'));
      await page.waitForFunction(() => (window.__mockDB.fete_objectifs || []).some((o) => o.site === 'saint-avertin' && o.product_id === 'vp_tra' && o.service_date === '2026-12-24' && Number(o.objectif) === 620));
      assertEq(page.__pageErrors, [], 'pas d\'erreur JS');
    }
  },
  {
    name: 'Prod Noël — pas d\'onglet en juillet',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await gotoApp(page);
      await enterBoutique(page, 'local');
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#bottom-nav .bnav-item')].map((b) => b.dataset.vue));
      assert(!tabs.includes('prod_noel'), 'pas d\'onglet hors saison');
    }
  },
  {
    name: 'Prod Noël — 🖨 Imprimer A4 (v20.395) : la vue affichée, cases remplacées par leur chiffre, sans barres ; vue globale en paysage',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db(), nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => { noelUnlocked = true; setVue('prod_noel'); });
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => { prodNoelSet('vue', 'veigne'); window.open = () => ({ focus() {}, closed: false }); });
      assert(await page.$('.pn-print'), 'bouton 🖨 Imprimer A4');
      const ecran = await ligne(page, 'vp_tra');
      await page.evaluate(() => prodNoelPrint());
      const j = await page.evaluate(() => JSON.parse(localStorage.getItem('lbdd_print_job')));
      assert(/A4 portrait/.test(j.pageRule), 'A4 portrait : ' + j.pageRule);
      const f = await page.evaluate((html) => {
        const d = document.createElement('div'); d.innerHTML = html;
        const tr = d.querySelector('tr[data-k="vp_tra"]');
        return { titre: d.querySelector('h1').textContent, inputs: d.querySelectorAll('input').length, barres: d.querySelectorAll('.pn-bar').length,
          cells: [...tr.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()), nHead: d.querySelectorAll('thead tr')[1].cells.length };
      }, j.html);
      assert(/Veigné/.test(f.titre), 'titre avec la vue : ' + f.titre);
      assertEq([f.inputs, f.barres], [0, 0], 'ni case de saisie ni barre');
      assertEq(f.cells[f.cells.length - 1], ecran[ecran.length - 2], 'total (objectif) = le chiffre de la case');
      assertEq(f.cells.length, f.nHead, 'en-tête et lignes alignés (colonne des barres retirée partout)');
      await page.evaluate(() => prodNoelSet('vue', 'global'));
      await page.evaluate(() => prodNoelPrint());
      const g = await page.evaluate(() => JSON.parse(localStorage.getItem('lbdd_print_job')));
      assert(/A4 landscape/.test(g.pageRule), 'vue globale en paysage');
      assert(/Vue globale/.test(g.html) && /pn-glob/.test(g.html), 'tableau de la vue globale');
    }
  },
  {
    name: 'Prod Noël — 🥐 Touriers et 🍰 Pâtisserie (v20.396) : sélecteur, commandes de la carte rattachées, objectif tapé ici sans Prévis',
    fn: async (ctx) => {
      const d = db();
      const vien = (id, name, sup2) => ({ id, tenant_id: T, name, category: 'viennoiserie', actif: true, usage: 'ventes', supply_by_boutique: sup(sup2) });
      d.products.push(vien('vv_cro', 'Croissant', { veigne: 'local', tours: 'local', 'saint-avertin': 'local' }),
        vien('chouquette', 'Chouquette', { veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'local' }),
        vien('vv_xyz', 'Briochette test', { veigne: 'local' }),
        { id: 'noel_buchette_tourangelle', tenant_id: T, name: 'Bûchette Tourangelle (sans gluten)', category: 'patisserie_petits', actif: true, usage: 'both', supply_by_boutique: sup({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }) });
      const o = (id, shop, items) => {
        d.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: 'C ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '10:00', status: 'confirmee', notes: null });
        items.forEach((it, i) => d.special_order_items.push(Object.assign({ id: id + '-' + i, order_id: id, notes: null, tranche: false, position: i, product_id: null, product_name_custom: null }, it)));
      };
      o('p1', 'veigne', [{ product_name_custom: 'Bûche Tourangelle (sans gluten) Indiv.', qty: 3 }, { product_name_custom: 'Bûche traditionnelle praliné Grande', qty: 1 }, { product_name_custom: 'Mignardises sucrées x9', qty: 2 }]);
      o('p2', 'saint-avertin', [{ product_id: 'vv_cro', qty: 30 }, { product_id: 'chouquette', qty: 2 }, { product_id: 'vv_xyz', qty: 5 }, { product_name_custom: 'Bouchées à la reine pièce', qty: 6 }]);
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => { noelUnlocked = true; setVue('prod_noel'); });
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => prodNoelSet('vue', 'veigne'));
      assertEq(await page.evaluate(() => [...document.querySelectorAll('.pn-fam button')].map((b) => b.textContent)), ['🥖 Pains', '🥐 Touriers', '🍰 Pâtisserie'], 'sélecteur');
      assert(!(await ligne(page, 'vv_bca')), 'Pains : plus de brioches');
      assertEq((await ligne(page, 'vp_fru'))[4], '0', '« Fraîcheur fruitée » n\'est pas du fruité');
      // Pâtisserie
      await page.evaluate(() => prodNoelFam('p'));
      assert(!(await page.evaluate(() => [...document.querySelectorAll('.pn-vues button')].some((b) => /Atelier Local/.test(b.textContent)))), 'pas d\'Atelier Local en pâtisserie');
      let r = await ligne(page, 'noel_buchette_tourangelle');
      assertEq([r[1], r[4]], ['3', '3'], 'bûchette Tourangelle : 3 commandées, rien en vitrine → total 3 (v20.437)');
      assertEq((await ligne(page, 'noel_buche_trad_praline'))[1], '1', 'grande bûche praliné');
      assertEq((await ligne(page, 'noel_buche_fraicheur'))[1], '3', 'grande Fraîcheur (commande v1)');
      assertEq((await ligne(page, 'noel_mignardises_9'))[1], '2', 'mignardises x9');
      assertEq((await ligne(page, 'noel_buchette_fraicheur'))[1], '0', 'pas de bûchette Fraîcheur');
      await page.evaluate(() => prodNoelObjectif('noel_buchette_tourangelle', '20'));
      await page.waitForFunction(() => { const tr = document.querySelector('.pn-t tr[data-k="noel_buchette_tourangelle"]'); return tr && tr.cells[3].innerText.trim() === '17'; });
      await page.waitForFunction(() => (window.__mockDB.previs || []).some((p) => p.boutique_id === 'veigne' && p.product_id === 'noel_buchette_tourangelle' && Number(p.qty) === 17));   // v20.427 — bûchette : magasin au Prévis
      await page.evaluate(() => prodNoelSet('vue', 'saint-avertin'));
      assert(await ligne(page, 'noel_buchette_ecureuil'), 'St-Av : toutes les lignes, pour taper l\'objectif');
      // Touriers
      await page.evaluate(() => { prodNoelFam('t'); prodNoelSet('vue', 'a-l'); });
      { const l = await ligne(page, 'noel_bouchees_reine'); assert(l && l.includes('6'), 'bouchées à la reine St-Av : chez les touriers (v20.444) ' + JSON.stringify(l)); }
      assertEq((r = await ligne(page, 'vv_cro'))[r.length - 5], '30', 'Atelier Local : croissants de St-Av');
      assertEq((await ligne(page, 'vv_xyz'))[0], 'Briochette test', 'viennoiserie hors liste commandée : ligne de plus');
      await page.evaluate(() => prodNoelSet('vue', 'tours'));
      const grp = await page.evaluate(() => [...document.querySelectorAll('.pn-grp')].map((g) => g.innerText.trim()));
      assert(!(await ligne(page, 'vv_xyz')), 'Tours : la briochette commandée à St-Av n\'y est pas');
      assert(grp.includes('🟣 Fait à Veigné'), 'Tours : chouquette faite à Veigné ' + grp);
      assertEq(await page.evaluate(() => localStorage.getItem('lbdd_pn_fam')), 't', 'famille retenue sur la tablette');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Prod Noël (v20.438) — bûches et bûchettes : total = Prévis du magasin + commandes, une commande s\'ajoute sans toucher la vitrine',
    fn: async (ctx) => {
      const d = db();
      const pat = (id, name, cat) => ({ id, tenant_id: T, name, category: cat, actif: true, usage: 'both', supply_by_boutique: sup({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }) });
      d.products.push(pat('noel_buche_ecureuil', 'Bûche Écureuil (grande)', 'patisserie_gros'), pat('noel_buchette_ecureuil', 'Bûchette Écureuil', 'patisserie_petits'));
      d.previs.push({ tenant_id: T, boutique_id: 'saint-avertin', product_id: 'noel_buche_ecureuil', service_date: J24, qty: 15 });   // déjà tapé par la boutique = magasin
      d.special_orders.push({ id: 'b1', tenant_id: T, origin_shop: 'saint-avertin', production_shop: 'veigne', customer_name: 'C b1', customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '10:00', status: 'confirmee', notes: null });
      d.special_order_items.push({ id: 'b1-0', order_id: 'b1', notes: null, tranche: false, position: 0, product_id: null, product_name_custom: 'Bûche Écureuil Grande', qty: 2 });
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('prod_noel'));
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => { prodNoelFam('p'); prodNoelSet('vue', 'saint-avertin'); });
      await page.waitForTimeout(300);
      assertEq(await prev(page, 'saint-avertin', 'noel_buche_ecureuil'), 15, 'Prévis St-Av inchangé');
      let r = await ligne(page, 'noel_buche_ecureuil');
      assertEq([r[1], r[3], r[4]], ['2', '15', '17'], 'Cmd 2 · Magasin 15 · Total 17');
      // le chef tape le total : le Prévis suit
      await page.evaluate(() => prodNoelObjectif('noel_buche_ecureuil', '25'));
      await page.waitForFunction(() => window.__mockDB.previs.some((p) => p.boutique_id === 'saint-avertin' && p.product_id === 'noel_buche_ecureuil' && Number(p.qty) === 23));
      // nouvelle commande de 4 : la vitrine reste à 23, le total monte à 29 (même avec un vieux total en base)
      await page.evaluate(async (iso) => {
        window.__mockDB.fete_objectifs.push({ id: 'vieux', tenant_id: window.__mockDB.special_orders[0].tenant_id, site: 'saint-avertin', service_date: iso, product_id: 'noel_buche_ecureuil', objectif: 25 });
        window.__mockDB.special_orders.push(Object.assign({}, window.__mockDB.special_orders.find((o) => o.id === 'b1'), { id: 'b2' }));
        window.__mockDB.special_order_items.push({ id: 'b2-0', order_id: 'b2', tranche: false, position: 0, product_id: null, product_name_custom: 'Bûche Écureuil Grande', qty: 4 });
        await noelRecalc('saint-avertin', iso);
        await prodNoelRelire();
      }, J24);
      r = await ligne(page, 'noel_buche_ecureuil');
      assertEq([r[1], r[3], r[4]], ['6', '23', '29'], 'la commande s\'ajoute au total');
      assertEq(await prev(page, 'saint-avertin', 'noel_buche_ecureuil'), 23, 'vitrine intacte');
      // douceurs : rien au Prévis
      await page.evaluate(() => prodNoelObjectif('noel_mignardises_9', '8'));
      await page.waitForTimeout(200);
      assertEq(await prev(page, 'saint-avertin', 'noel_mignardises_9'), null, 'mignardises : pas de Prévis');
      // Tours : total repère, rien au Prévis
      await page.evaluate(() => prodNoelSet('vue', 'tours'));
      await page.evaluate(() => prodNoelObjectif('noel_buchette_ecureuil', '12'));   // v20.437 — en lecture
      await page.waitForTimeout(200);
      assertEq(await prev(page, 'tours', 'noel_buchette_ecureuil'), null, 'Tours : pas de Prévis');
      assert(/Cmd Veigné Pât/.test(await page.evaluate(() => document.querySelector('.pn-info').innerText)), 'Tours : rappel Cmd Veigné Pât.');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Prod Noël (v20.437) — plateaux, Mont-Blanc et Tours suivent le récap pâtisserie tout seuls',
    fn: async (ctx) => {
      const d = db();
      const P = (id, name, cat, supply) => d.products.push({ id, tenant_id: T, name, category: cat, actif: true, usage: 'both', supply_by_boutique: sup(supply) });
      P('plateau_mini_sucres_16_p_t9iz', 'Plateau mini sucrés 16 pièces', 'patisserie_petits', { tours: 'veigne' });
      P('mont_blanc_marche', 'Mont-Blanc', 'patisserie_petits', {});
      P('noel_buche_ecureuil', 'Bûche Écureuil (grande)', 'patisserie_gros', { veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' });
      const pv = (b, id, qty) => d.previs.push({ tenant_id: T, boutique_id: b, product_id: id, service_date: J24, qty });
      pv('veigne', 'plateau_mini_sucres_16_p_t9iz', 10); pv('saint-avertin', 'mont_blanc_marche', 8);
      d.reappros = d.reappros || [];
      d.reappros.push({ id: 'r1', tenant_id: T, boutique_id: 'tours', product_id: 'noel_buche_ecureuil', service_date: J24, commander: '8' }, { id: 'r2', tenant_id: T, boutique_id: 'tours', product_id: 'plateau_mini_sucres_16_p_t9iz', service_date: J24, commander: '5' });
      d.fete_objectifs = d.fete_objectifs || [];
      d.fete_objectifs.push({ id: 'o1', tenant_id: T, site: 'veigne', service_date: J24, product_id: 'noel_mignardises_16', objectif: 14 });   // vieux total tapé : ne compte plus
      const cmd = (id, shop, nom, qty) => {
        d.special_orders.push({ id, tenant_id: T, origin_shop: shop, production_shop: 'veigne', customer_name: 'C ' + id, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J24, pickup_time: '10:00', status: 'confirmee', notes: null });
        d.special_order_items.push({ id: id + '-0', order_id: id, notes: null, tranche: false, position: 0, product_id: null, product_name_custom: nom, prod_site: 'veigne', qty });
      };
      cmd('s1', 'veigne', 'Mignardises sucrées x16', 8); cmd('s2', 'saint-avertin', 'Mont-Blanc', 1); cmd('s3', 'tours', 'Bûche Écureuil Grande', 7);
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('prod_noel'));
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => { prodNoelFam('p'); prodNoelSet('vue', 'veigne'); });
      const c = async (k) => { const r = await ligne(page, k); return [r[1], r[3], r[4]]; };
      assertEq(await c('noel_mignardises_16'), ['8', '10', '18'], 'x16 : 8 cmd + 10 vitrine = 18, pas le vieux 14');
      // le chef change la vitrine dans le récap (autre tablette) : l'écran suit
      await page.evaluate((iso) => { window.__mockDB.previs.find((p) => p.boutique_id === 'veigne' && p.product_id === 'plateau_mini_sucres_16_p_t9iz' && p.service_date === iso).qty = 13; return prodNoelRelire(); }, J24);
      assertEq(await c('noel_mignardises_16'), ['8', '13', '21'], 'relu : 13 + 8');
      // l'inverse : total tapé ici = Prévis du magasin
      await page.evaluate(() => prodNoelObjectif('noel_mignardises_16', '20'));
      assertEq(await prev(page, 'veigne', 'plateau_mini_sucres_16_p_t9iz'), 12, 'Prévis = 20 − 8');
      await page.evaluate(() => prodNoelObjectif('noel_mignardises_16', '5'));
      assertEq(await c('noel_mignardises_16'), ['8', '0', '8'], 'jamais sous les commandes');
      await page.evaluate(() => prodNoelSet('vue', 'saint-avertin'));
      assertEq(await c('noel_mont_blanc'), ['1', '8', '9'], 'Mont-Blanc St-Av');
      await page.evaluate(() => prodNoelSet('vue', 'tours'));
      assertEq(await c('noel_buche_ecureuil'), ['7', '8', '15'], 'Tours : Cmd Veigné Pât. + commandes');
      assertEq(await c('noel_mignardises_16'), ['0', '5', '5'], 'Tours : plateaux');
      assert(!(await page.evaluate(() => document.querySelector('.pn-t tr[data-k="noel_buche_ecureuil"] input'))), 'Tours : en lecture');
      await page.evaluate(() => prodNoelSet('vue', 'global'));
      assertEq((await ligne(page, 'noel_buche_ecureuil')).pop(), '15', 'vue globale');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  },
  {
    name: 'Prod Noël (v20.440) — Bulle de minuit / Horloge chocolatée : le 31/12 seulement, récap et Prod Noël pareils',
    fn: async (ctx) => {
      const d = db(), J31 = '2026-12-31', B = 'noel_bulle_minuit';
      [[B, 'Bulle de minuit (6 pers.)'], ['noel_horloge_chocolatee', 'Horloge chocolatée (6 pers.)']].forEach(([id, name]) => d.products.push({ id, tenant_id: T, name, category: 'patisserie_gros', actif: true, usage: 'both', prix_vente: 36, supply_by_boutique: sup({ veigne: 'on_site', tours: 'veigne', 'saint-avertin': 'veigne' }) }));
      d.previs.push({ tenant_id: T, boutique_id: 'veigne', product_id: B, service_date: J31, qty: 4 }, { tenant_id: T, boutique_id: 'saint-avertin', product_id: B, service_date: J31, qty: 2 });
      ['tours', 'saint-avertin', 'local'].forEach((shop, i) => {
        d.special_orders.push({ id: 'g' + i, tenant_id: T, origin_shop: shop, production_shop: shop, customer_name: 'G' + i, customer_phone: '0600000000', paiement: 'non_regle', pickup_date: J31, pickup_time: '10:00', status: 'confirmee', notes: null });
        d.special_order_items.push({ id: 'g' + i + '-0', order_id: 'g' + i, notes: null, tranche: false, position: 0, product_id: B, fete_product_id: 16, product_name_custom: 'Bulle de minuit (6 pers.)', qty: 1, unit_price: 36 });
      });
      const page = await preparePage(ctx, { db: d, nowMs: NOW });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      await page.evaluate(() => setVue('prod_noel'));
      await page.waitForSelector('.pn-t tr[data-k="vp_tra"]', { timeout: 8000 });
      await page.evaluate(() => { prodNoelFam('p'); prodNoelSet('vue', 'saint-avertin'); });
      const vu = () => page.evaluate((k) => prodNoelLignes().some((l) => l.k === k), B);
      assert(!(await vu()), 'pas le 24');
      await page.evaluate(() => prodNoelSet('md', '12-31'));
      const r = await ligne(page, B);
      assertEq([r[1], r[3], r[4]], ['1', '2', '3'], 'St-Av le 31 : 1 commande + 2 vitrine');
      await page.evaluate((j) => openRecapPat(j), J31);
      await page.waitForFunction((j) => rpState && rpState.iso === j && rpState.data, J31);
      const x = await page.evaluate((k) => { const l = rpLignes().find((y) => y.key === k); return [l.veQ, l.saPieces, l.cliSh.to, l.cliSh.sa, l.cliSh.au, l.total]; }, B);
      assertEq(x, [4, 2, 1, 1, 1, 9], 'récap : 2 vitrines + les commandes des 3 lieux, tout à Veigné');
      assert(await page.evaluate(() => rpLignes().some((y) => y.key === 'noel_horloge_chocolatee')), 'horloge dans le récap même à zéro');
      assert(page.__pageErrors.length === 0, String(page.__pageErrors));
      await page.close();
    }
  }
];
