/* ============================================================
   v20.363 — Flyer Noël 2026 dans l'app (02/12/2026) :
   · menu des dates de retrait : boutique fermée ce jour-là grisée « — fermé » (25/12 Tours et St-Avertin, 1er janvier partout),
     heures plafonnées les jours de fête (24 et 31/12 → 15h, 25/12 Veigné → 12h)
   · clôture des commandes PAR JOURS DE RETRAIT ET PAR BOUTIQUE (fete_events.butoirs) : carte close pour ce retrait
     dans cette boutique, hors carte possible ; boutique absente de la fenêtre → la plus tardive ; hors fenêtre → butoir commun
   · BackOffice → Fêtes : fenêtres réglables, enregistrées dans `butoirs`
   Base factice. Horloge : mercredi 22/07/2026 10h00.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db(butoirs) {
  const d = makeDB();
  d.fete_events = [{ id: 'noel', tenant_id: T, label: '🎄 Noël', actif: true, date_debut: '2026-07-20', date_fin: '2027-01-01', butoir: null, butoirs: butoirs || null }];
  d.fete_products = [
    { id: 101, event_id: 'noel', groupe: 'BÛCHES', nom: 'Bûche Tourangelle', taille: 'Grande', prix: 36, prod_site: 'veigne', product_id: null, ordre: 10, actif: true },
  ];
  d.fete_orders = [];
  return d;
}
async function ouvrir(ctx, site, d) {
  const page = await preparePage(ctx, { db: d });
  await gotoApp(page);
  await enterBoutique(page, site);
  return page;
}
// Fenêtre « Noël » de test : retraits 30-31/07, St-Avertin clôturé le 21/07 (passé), Tours le 23/07 (encore ouvert)
const FENETRES = [{ label: 'Noël', retrait_de: '2026-07-30', retrait_a: '2026-07-31',
  par_boutique: { 'saint-avertin': '2026-07-21T23:59', tours: '2026-07-23T23:59' } }];

async function etatForm(page, iso) {
  return page.evaluate(async (iso) => {
    await setVue('fetes'); openNewSpecialOrder();
    specialFormDraft.pickup_date = iso; renderSpecials();
    const dates = Array.from(document.querySelectorAll('select.sp-input option')).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.value));
    const heures = Array.from(document.querySelectorAll('select.sp-input option')).filter((o) => /^\d{2}:\d{2}$/.test(o.value));
    const opt = (v) => { const o = dates.find((x) => x.value === v); return o ? { off: o.disabled, l: o.textContent } : null; };
    const h = (v) => { const o = heures.find((x) => x.value === v); return o ? o.disabled : null; };
    return { d1225: opt('2026-12-25'), d0101: opt('2027-01-01'), d1224: opt('2026-12-24'),
      h1200: h('12:00'), h1215: h('12:15'), h1500: h('15:00'), h1515: h('15:15'),
      carte: document.querySelectorAll('#sp-carte .sp-carte-row').length, close: (document.querySelector('#sp-carte') || {}).textContent || '',
      hint: (document.querySelector('.sp-form .npf-hint') || {}).textContent || '' };
  }, iso);
}

export const tests = [
  {
    name: 'Menu des dates — 25/12 grisé « fermé » à Tours et St-Avertin, ouvert à Veigné ; 1er janvier grisé partout ; heures plafonnées (Veigné 25/12 12h, 24/12 15h)',
    fn: async (ctx) => {
      const sa = await ouvrir(ctx, 'saint-avertin', db());
      const a = await etatForm(sa, '2026-12-24');
      assert(a.d1225 && a.d1225.off && /fermé/.test(a.d1225.l), 'St-Avertin : 25/12 grisé « fermé » : ' + JSON.stringify(a.d1225));
      assert(a.d0101 && a.d0101.off, 'St-Avertin : 1er janvier grisé : ' + JSON.stringify(a.d0101));
      assert(a.d1224 && !a.d1224.off, 'St-Avertin : 24/12 ouvert : ' + JSON.stringify(a.d1224));
      assert(a.h1500 === false && a.h1515 === true && /15h/.test(a.hint), '24/12 : 15h ok, 15h15 grisé, rappel « jusqu\'à 15h » : ' + JSON.stringify(a));
      await sa.close();
      const to = await ouvrir(ctx, 'tours', db());
      const b = await etatForm(to, '2026-12-24');
      assert(b.d1225 && b.d1225.off, 'Tours : 25/12 grisé : ' + JSON.stringify(b.d1225));
      await to.close();
      const ve = await ouvrir(ctx, 'veigne', db());
      const c = await etatForm(ve, '2026-12-25');
      assert(c.d1225 && !c.d1225.off, 'Veigné : 25/12 ouvert : ' + JSON.stringify(c.d1225));
      assert(c.d0101 && c.d0101.off, 'Veigné : 1er janvier grisé : ' + JSON.stringify(c.d0101));
      assert(c.h1200 === false && c.h1215 === true, 'Veigné 25/12 : 12h ok, 12h15 grisé : ' + JSON.stringify(c));
      const c2 = await etatForm(ve, '2026-12-26');
      assert(c2.h1515 === false && !c2.hint, '26/12 : aucune heure grisée, pas de rappel : ' + JSON.stringify(c2));
      await ve.close();
    },
  },
  {
    name: 'Clôtures par retrait × boutique — St-Avertin clos pour le 30/07 (carte fermée, message), ouvert pour le 25/07 ; Tours ouvert ; marché sans réglage = la plus tardive',
    fn: async (ctx) => {
      const sa = await ouvrir(ctx, 'saint-avertin', db(FENETRES));
      const a = await etatForm(sa, '2026-07-30');
      assert(a.carte === 0 && /Carte close pour un retrait le/.test(a.close) && /21 juillet/.test(a.close) && /hors carte/i.test(a.close), 'St-Avertin 30/07 : carte close + message : ' + a.close);
      const a2 = await etatForm(sa, '2026-07-25');
      assert(a2.carte === 1, 'St-Avertin 25/07 (hors fenêtre, pas de butoir commun) : carte ouverte : ' + JSON.stringify(a2));
      const bandeau = await sa.evaluate(() => { cancelSpecialForm(); return document.querySelector('.fete-banner').textContent; });
      assert(/Noël \(/.test(bandeau) && /jusqu'au/.test(bandeau) && /clos/.test(bandeau), 'bandeau : fenêtre, heure limite de la boutique, « clos » : ' + bandeau);
      await sa.close();
      const to = await ouvrir(ctx, 'tours', db(FENETRES));
      const b = await etatForm(to, '2026-07-30');
      assert(b.carte === 1 && !/Carte close/.test(b.close), 'Tours 30/07 : carte ouverte (clôture le 23/07) : ' + JSON.stringify(b));
      const bb = await to.evaluate(() => { cancelSpecialForm(); return document.querySelector('.fete-banner').textContent; });
      assert(/jusqu'au jeu\. 23 juil/.test(bb) && !/clos/.test(bb), 'bandeau Tours : jeu. 23 juil., pas clos : ' + bb);
      await to.close();
      const am = await ouvrir(ctx, 'amboise', db(FENETRES));
      const c = await am.evaluate(() => ({ passe: feteButoirPasse('2026-07-30', 'amboise'), bu: feteButoirPour('2026-07-30', 'amboise').toISOString().slice(0, 10) }));
      assert(!c.passe && c.bu === '2026-07-23', 'marché absent de la fenêtre : suit Tours (23/07) : ' + JSON.stringify(c));
      await am.close();
    },
  },
  {
    name: 'BackOffice → Fêtes — fenêtres de clôture affichées, une heure modifiée enregistrée dans fete_events.butoirs, + fenêtre, 🗑',
    fn: async (ctx) => {
      const page = await ouvrir(ctx, 'veigne', db(FENETRES));
      const r = await page.evaluate(async () => {
        currentBoutique = 'backoffice'; feteAdminEvent = 'noel'; await renderAdminFetes();
        const n0 = document.querySelectorAll('.fete-butoir-w').length;
        const inp = document.querySelector('.fete-butoir-w .fbw-sh[data-shop="veigne"]');
        inp.value = '2026-07-24T18:00'; await feteAdminButoirs('noel');
        const apres = window.__mockDB.fete_events[0].butoirs;
        await feteAdminButoirAjoute('noel'); await new Promise((res) => setTimeout(res, 100));
        const n1 = document.querySelectorAll('.fete-butoir-w').length;
        await feteAdminButoirRetire('noel', 1); await new Promise((res) => setTimeout(res, 100));
        return { n0, apres, n1, n2: document.querySelectorAll('.fete-butoir-w').length, enBase: window.__mockDB.fete_events[0].butoirs.length };
      });
      assert(r.n0 === 1, 'une fenêtre affichée : ' + r.n0);
      assert(r.apres[0].par_boutique.veigne === '2026-07-24T18:00' && r.apres[0].par_boutique.tours === '2026-07-23T23:59' && r.apres[0].label === 'Noël', 'Veigné enregistré, Tours gardé : ' + JSON.stringify(r.apres));
      assert(r.n1 === 2 && r.n2 === 1 && r.enBase === 1, 'ajout puis retrait : ' + JSON.stringify(r));
      await page.close();
    },
  },
];
