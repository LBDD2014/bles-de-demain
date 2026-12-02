/* ============================================================
   v20.305 — Tickets Brother QL-820NWB (62 mm), numéro de commande du jour, récap du jour
   (Phil, 29/10/2026 : « imprimer un ticket pour les clients et pour nous à mettre sur les sacs »,
   « numéro du jour, jour, heure », « récap par heure / par nom, matin et/ou après-midi »,
   « les commandes faites cachées au fur et à mesure », « une loupe »).
   Horloge des tests : mercredi 22/07/2026 10h00. Rien vers Supabase (faux next_order_num).
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB, TENANT_ID, TEST_TODAY } from '../helpers/fixtures.mjs';
const T = TENANT_ID;

function db() {
  const d = makeDB();
  d.special_orders = [
    { id: 's1', tenant_id: T, origin_shop: 'veigne', production_shop: 'veigne', customer_name: 'Mme Barbier', customer_phone: '0612345678', paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: '11:15', status: 'confirmee', notes: null, taken_by: 'Noé' },
    { id: 's2', tenant_id: T, origin_shop: 'veigne', production_shop: 'local', customer_name: 'Dupont Claire', customer_phone: null, paiement: 'regle', pickup_date: TEST_TODAY, pickup_time: '09:30', status: 'confirmee', notes: 'sans graines' },
    { id: 's3', tenant_id: T, origin_shop: 'veigne', production_shop: 'veigne', customer_name: 'M. Aubry', customer_phone: null, paiement: 'acompte', acompte_montant: 10, pickup_date: TEST_TODAY, pickup_time: '15:00', status: 'prete', notes: null },
    { id: 's4', tenant_id: T, origin_shop: 'veigne', production_shop: 'veigne', customer_name: 'Sans Heure', customer_phone: null, paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: null, status: 'confirmee', notes: null },
    { id: 'tours', tenant_id: T, origin_shop: 'tours', production_shop: 'tours', customer_name: 'Client Tours', customer_phone: null, paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: '10:00', status: 'confirmee', notes: null },
    { id: 'annulee', tenant_id: T, origin_shop: 'veigne', production_shop: 'veigne', customer_name: 'Annulée', customer_phone: null, paiement: 'non_regle', pickup_date: TEST_TODAY, pickup_time: '10:00', status: 'annulee', notes: null },
  ];
  d.special_order_items = [
    { id: 'i1', order_id: 's1', product_id: 'vt_trad', qty: 2, notes: null, tranche: false, position: 0 },
    { id: 'i2', order_id: 's1', product_id: null, product_name_custom: 'Pain aux noix', qty: 1, notes: null, tranche: true, position: 1 },
    { id: 'i3', order_id: 's2', product_id: 'vp_croissant', qty: 12, notes: 'bien dorés', tranche: false, position: 0 },
    { id: 'i4', order_id: 's3', product_id: 'vt_trad', qty: 1, notes: null, tranche: false, position: 0 },
    { id: 'i5', order_id: 's4', product_id: 'vt_trad', qty: 3, notes: null, tranche: false, position: 0 },
  ];
  d.fete_orders = [
    { id: 'f1', tenant_id: T, event_id: 'noel', origin_shop: 'veigne', customer_name: 'M. Lefèvre', customer_phone: '0600000000', pickup_date: TEST_TODAY, pickup_time: '10:00', items: [{ fp_id: 'buche', nom: 'Bûche', taille: '6 pers.', prix: 26, qty: 1 }, { fp_id: 'cro', nom: 'Croissant', prix: 1, qty: 6 }], total: 32, paiement: 'acompte', acompte: 10, status: 'a_faire', notes: 'chocolat-praliné' },
  ];
  return d;
}
async function ouvrir(ctx, d) {
  const page = await preparePage(ctx, { db: d || db() });
  await gotoApp(page);
  await enterBoutique(page, 'veigne');
  await page.evaluate(() => { window.__printed = []; _printDocument = (html) => { window.__printed.push(html); }; printWindowOpen = () => null; /* v20.349 : pas d'onglet d'impression dans les tests */ });
  return page;
}

export const tests = [
  {
    name: 'Numéros du jour — une suite par boutique et par jour de retrait, spéciales et fêtes mélangées, via next_order_num ; une commande déjà numérotée garde son numéro',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        const s = (id) => window.__mockDB.special_orders.find((o) => o.id === id);
        const a = await assignOrderNum('special_orders', s('s1'));
        const b = await assignOrderNum('fete_orders', window.__mockDB.fete_orders[0]);
        const c = await assignOrderNum('special_orders', s('s2'));
        const again = await assignOrderNum('special_orders', s('s1'));
        const tours = await assignOrderNum('special_orders', s('tours'));
        const autreJour = await nextOrderNum('veigne', '2026-07-23');
        return { a, b, c, again, tours, autreJour, base: [s('s1').num_jour, window.__mockDB.fete_orders[0].num_jour, s('s2').num_jour, s('tours').num_jour], compteur: window.__mockDB.order_day_counters.map((x) => x.shop + '|' + x.jour + '|' + x.last) };
      });
      assert(r.a === 1 && r.b === 2 && r.c === 3, 'Veigné 22/07 : 1 (spéciale), 2 (fête), 3 (spéciale) : ' + JSON.stringify(r));
      assert(r.again === 1, 'déjà numérotée → inchangée : ' + r.again);
      assert(r.tours === 1 && r.autreJour === 1, 'Tours même jour = 1, Veigné le lendemain = 1 : ' + JSON.stringify(r));
      assert(JSON.stringify(r.base) === '[1,2,3,1]', 'numéros écrits en base : ' + JSON.stringify(r.base));
      await page.close();
    },
  },
  {
    name: 'Étiquettes 62 mm — client (paiement, téléphone boutique) et sac (téléphone client, prise par, fait ailleurs) ; fête : cadre, total, acompte, reste ; 🖨 = fenêtre Client / Client + sac, le client part toujours',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        const s2 = window.__mockDB.special_orders.find((o) => o.id === 's2'); s2.items = window.__mockDB.special_order_items.filter((i) => i.order_id === 's2'); s2.num_jour = 7;
        const txt = (h) => { const d = document.createElement('div'); d.innerHTML = h.replace(/>/g, '> '); return d.textContent.replace(/\s+/g, ' ').trim(); };
        rememberPerson('Zora');   // v20.321 — prénom réglé sur la tablette = « Préparé par »
        const s1 = window.__mockDB.special_orders.find((o) => o.id === 's1'); s1.items = window.__mockDB.special_order_items.filter((i) => i.order_id === 's1');
        const tranche = ticketLabelHtml(s1, 'special', 'sac');   // v20.326 — pain aux noix à trancher : rouge souligné
        const client = txt(ticketLabelHtml(s2, 'special', 'client')), sac = txt(ticketLabelHtml(s2, 'special', 'sac'));
        rememberPerson('');
        const sansPrep = txt(ticketLabelHtml(s2, 'special', 'sac'));
        const f = window.__mockDB.fete_orders[0]; f.num_jour = 2;
        const fete = txt(ticketLabelHtml(f, 'fete', 'client'));
        // 🖨 depuis l'écran : la fenêtre, puis « Client + sac »
        specialOrdersData = [s2];
        openTicketChoice('special', 's2');
        const modal = document.getElementById('ticket-choice-modal');
        const boutons = Array.from(modal.querySelectorAll('button')).filter((b) => !b.closest('.cont-step')).map((b) => b.textContent.trim());   // v20.348 : le compteur « contenants » a ses propres − / +
        await printOrderTickets('special', 's2', true);
        await new Promise((res) => setTimeout(res, 150));
        const n1 = (window.__printed[0].match(/class="lb( lb-sac)?"/g) || []).length;
        await printOrderTickets('special', 's2', false);
        await new Promise((res) => setTimeout(res, 150));
        const n2 = (window.__printed[1].match(/class="lb( lb-sac)?"/g) || []).length;
        await printOrderTickets('special', 's2', 'sac');   // v20.318 — sac seul
        await new Promise((res) => setTimeout(res, 150));
        const sacSeul = (window.__printed[2].match(/class="lb lb-sac"/g) || []).length + '/' + (window.__printed[2].match(/Votre commande/g) || []).length;
        // v20.309 — secours (impression depuis la page) : le mode étiquette reste posé après window.print(), ne tombe pas sur afterprint
        window.print = () => {};
        _printModeStart(ticketLabelHtml(s2, 'special', 'client'), LABEL_PAGE_RULE);
        await new Promise((res) => setTimeout(res, 500));
        const hauteurMesuree = (document.getElementById('label-page-style').textContent.match(/@page \{ size: 62mm (\d+)mm; margin: 0; \}/) || [])[1];   // v20.349 : hauteur du ticket mesurée
        const modeApres = document.body.classList.contains('printing-label') && document.title.trim() === '' && /body::before/.test(document.getElementById('label-page-style').textContent) && Number(hauteurMesuree) > 60 && Number(hauteurMesuree) < 200;
        window.dispatchEvent(new Event('afterprint'));   // v20.310 : ignoré (Chrome Android l'envoie trop tôt)
        const modeIgnore = document.body.classList.contains('printing-label');
        await new Promise((res) => setTimeout(res, 1200));
        document.dispatchEvent(new Event('touchstart'));   // premier geste sur la page = retour de la fenêtre d'impression
        const modeFini = !document.body.classList.contains('printing-label') && document.title.trim() !== '' && document.getElementById('label-page-style').textContent === '';
        return { client, sac, sansPrep, tranche: /<li class="lb-tranche"><b>1<\/b><span>Pain aux noix — À TRANCHER/.test(tranche) && /lb-tranche span \{ color: #e00000/.test(TICKET_PRINT_CSS), fete, boutons, n1, n2, sacSeul, modeApres, modeIgnore, modeFini, tels: { tours: ticketTel('tours'), amboise: ticketTel('amboise'), local: ticketTel('local') }, ouvert: modal.classList.contains('show'), pageStyle: document.getElementById('label-page-style').textContent, logo: /class="lb-brand"><img src="data:image\/png;base64,/.test(ticketLabelHtml(s2, 'special', 'client')) };
      });
      assert(/^Veigné/.test(r.client) && r.logo && /Votre commande 07/.test(r.client) && /09h30 mercredi 22 juil\./.test(r.client) && /Dupont Claire/.test(r.client), 'client : site, n° 07, heure, jour, nom : ' + r.client);
      assert(/12 Croissant/.test(r.client) && /bien dorés/.test(r.client) && /Réglé ✓/.test(r.client) && /Retrait : Veigné · 02 47 26 02 82 20 Place du Maréchal Leclerc, 37250 Veigné Merci de votre confiance, à très bientôt !/.test(r.client) && !/Place du Maréchal/.test(r.sac), 'client : lignes, note, paiement, téléphone boutique : ' + r.client);
      assert(/N° du jour 07/.test(r.sac) && !/RETRAIT/.test(r.sac) && !/Préparé/.test(r.sac) && !/prise par/.test(r.sac) && /📞 pas de numéro/.test(r.sac) && !/SAC/.test(r.sac) && !/fait à/.test(r.sac) && /Réglé ✓\s*$/.test(r.sac) && /Réglé ✓/.test(r.sac) && !/Retrait :/.test(r.sac), 'ticket retrait : n° du jour, sans pied de page (v20.322), réglé ou non (sans montant), pas le pied client : ' + r.sac);
      assert(/Fêtes · noel/.test(r.fete) && /Votre commande 02/.test(r.fete) && /1 Bûche 6 pers\./.test(r.fete) && /6 Croissant/.test(r.fete) && /Total : 32,00 €/.test(r.fete) && /Acompte versé : 10,00 €/.test(r.fete) && /Reste au retrait : 22,00 €/.test(r.fete) && /chocolat-praliné/.test(r.fete), 'fête : cadre, lignes, total, acompte, reste, note : ' + r.fete);
      const ticketTelOk = r.tels.tours === '02 47 64 14 51' && r.tels.amboise === '02 47 26 02 82' && r.tels.local === '07 50 05 22 96';
      assert(ticketTelOk, 'téléphones du ticket : Tours fixe, marchés = Veigné : ' + JSON.stringify(r.tels));
      assert(r.boutons.map((b) => b.replace(/\s+/g, ' ')).join('|') === '🏷️ Ticket retrait · à coller sur la commande, avec le téléphone du client|🎫 Ticket client · réimpression (il part déjà à la commande)|📄 Ticket A4 · imprimante classique|Fermer', 'fenêtre 🖨 : sac seul en premier, client en réimpression : ' + r.boutons.join('|'));
      assert(r.n1 === 2 && r.n2 === 1, 'Client + sac = 2 étiquettes, Client = 1 : ' + r.n1 + '/' + r.n2);
      assert(r.tranche, 'ligne à trancher marquée (rouge souligné dans le CSS d\'impression)');
      assert(r.sacSeul === '1/0', 'Étiquette sac seule = 1 sac, 0 client : ' + r.sacSeul);
      assert(r.modeApres && r.modeIgnore && r.modeFini, 'mode étiquette gardé après window.print et après afterprint (Android), levé au premier geste : ' + JSON.stringify({ a: r.modeApres, i: r.modeIgnore, f: r.modeFini }));
      await page.close();
    },
  },
  {
    name: 'Récap du jour — par heure / par nom, Tout / Matin / Après-midi (coupure 14h par défaut, réglable par site), loupe sans re-rendu, « Mis de côté » cache la ligne, « Voir les faites », tous les sacs dans l\'ordre des heures',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        await openRecapJour('special');
        await new Promise((res) => setTimeout(res, 200));
        const rows = () => Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).filter((x) => x.style.display !== 'none').map((x) => x.querySelector('.rj-client').textContent.trim().split(' ').slice(0, 2).join(' '));
        const heure = rows();
        recapSet('sort', 'nom');
        const nom = rows();
        recapSet('sort', 'heure');
        recapSet('period', 'pm');
        const pm14 = rows();
        recapSet('period', 'am');
        const am14 = rows();
        // coupure réglée à 11h pour Veigné : Mme Barbier (11h15) passe l'après-midi
        ticketReglages.veigne = '11:00';
        recapSet('period', 'pm');
        const pm11 = rows();
        ticketReglages.veigne = '14:00';
        recapSet('period', 'all');
        // loupe : filtre sans re-rendu
        const inp = document.querySelector('#recap-jour-modal input[type=search]');
        inp.value = 'barb'; inp.dispatchEvent(new Event('input'));
        const loupe = rows(); const memeInput = document.querySelector('#recap-jour-modal input[type=search]') === inp;
        inp.value = ''; inp.dispatchEvent(new Event('input'));
        // mis de côté : la ligne disparaît
        rememberPerson('Zora');   // v20.322 — prénom réglé sur la tablette = qui prépare
        const btn = Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).find((x) => /Barbier/.test(x.textContent)).querySelector('button.btn-gold-sm');
        btn.click();
        await new Promise((res) => setTimeout(res, 150));
        const juste = rows();   // v20.323 — la ligne qu'on vient de faire reste visible, avec ↩️ Annuler
        const undoBtn = Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).find((x) => /Barbier/.test(x.textContent)).querySelector('button[title="Annuler la mise de côté"]');
        const s1 = window.__mockDB.special_orders.find((o) => o.id === 's1');
        const enBase = s1.status;
        const prepare = s1.prepared_by + '|' + (s1.prepared_at ? 'date' : 'rien');
        // erreur de clic → ↩️ Annuler : la commande repasse à préparer, qui a préparé effacé
        undoBtn.click();
        await new Promise((res) => setTimeout(res, 150));
        const annule = s1.status + '|' + s1.prepared_by + '|' + s1.prepared_at;
        const apresAnnul = rows();
        // on la remet de côté pour la suite du test, puis on change de période : elle disparaît
        Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).find((x) => /Barbier/.test(x.textContent)).querySelector('button.btn-gold-sm').click();
        await new Promise((res) => setTimeout(res, 150));
        recapSet('period', 'all');
        const apres = rows();
        const cb = document.querySelector('#recap-jour-modal .rj-done input'); cb.checked = true; cb.dispatchEvent(new Event('change'));
        const avecFaites = rows();
        const faitesLbl = document.querySelector('#recap-jour-modal .rj-done').textContent.trim();
        const ligneFaite = Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).find((x) => /Barbier/.test(x.textContent)).querySelector('.rj-st').textContent;
        cb.checked = false; cb.dispatchEvent(new Event('change'));
        // tous les sacs (liste visible, ordre des heures), numéros attribués au passage
        window.__printed = [];
        await recapPrintSacs();
        await new Promise((res) => setTimeout(res, 150));
        const sacs = window.__printed[0];
        const ordre = (sacs.match(/class="lb-client">[^<]+/g) || []).map((x) => x.replace('class="lb-client">', ''));
        const nums = window.__mockDB.special_orders.filter((o) => o.origin_shop === 'veigne' && o.status === 'confirmee').map((o) => o.customer_name + ':' + o.num_jour);
        const nbSac = (sacs.match(/lb-sac/g) || []).length, nbClient = (sacs.match(/Votre commande/g) || []).length;
        recapSet('period', 'all'); recapSet('sort', 'heure'); recapSet('showDone', '1');   // Barbier (mise de côté) doit figurer sur la feuille
        const feuille = recapSheetHtml();
        return { heure, nom, pm14, am14, pm11, loupe, memeInput, juste, undo: !!undoBtn, annule, apresAnnul, apres, enBase, prepare, ligneFaite, avecFaites, faitesLbl, ordre, nums, nbSac, nbClient, feuille };
      });
      assert(r.heure.join(',') === 'Dupont Claire,Mme Barbier,Sans Heure', 'par heure, faites cachées (Aubry mis de côté), annulée absente, sans heure en fin : ' + r.heure.join(','));
      assert(r.nom.join(',') === 'Mme Barbier,Dupont Claire,Sans Heure', 'par nom (Mme ignoré : Barbier < Dupont < Sans) : ' + r.nom.join(','));
      assert(r.pm14.length === 0 && r.am14.join(',') === 'Dupont Claire,Mme Barbier,Sans Heure', 'coupure 14h : tout le matin : ' + JSON.stringify({ pm: r.pm14, am: r.am14 }));
      assert(r.pm11.join(',') === 'Mme Barbier', 'coupure 11h réglée pour Veigné : Barbier (11h15) après-midi : ' + r.pm11.join(','));
      assert(r.loupe.join(',') === 'Mme Barbier' && r.memeInput, 'loupe « barb » sans re-rendu : ' + r.loupe.join(','));
      assert(r.juste.join(',') === 'Dupont Claire,Mme Barbier,Sans Heure' && r.undo && r.enBase === 'prete', 'mis de côté → statut prete en base, la ligne reste visible avec ↩️ Annuler : ' + r.juste.join(',') + ' / ' + r.enBase);
      assert(r.annule === 'confirmee|null|null' && r.apresAnnul.join(',') === 'Dupont Claire,Mme Barbier,Sans Heure', '↩️ Annuler : à préparer, qui a préparé effacé : ' + r.annule);
      assert(r.apres.join(',') === 'Dupont Claire,Sans Heure', 'remise de côté puis changement de période → cachée : ' + r.apres.join(','));
      assert(r.avecFaites.length === 4 && /Voir les faites \(2\)/.test(r.faitesLbl), 'voir les faites : 4 lignes, (2) : ' + r.avecFaites.join(',') + ' / ' + r.faitesLbl);
      assert(r.prepare === 'Zora|date' && /Mis de côté · 🧺 Zora \d\dh\d\d/.test(r.ligneFaite), 'mis de côté → préparée par Zora + heure, en base et à l\'écran : ' + r.prepare + ' / ' + r.ligneFaite);
      assert(r.ordre.join(',') === 'Dupont Claire,Sans Heure' && r.nbSac === 2 && r.nbClient === 0, 'tous les sacs : les 2 à faire, ordre des heures, étiquettes sac seulement : ' + JSON.stringify({ ordre: r.ordre, s: r.nbSac, c: r.nbClient }));
      assert(r.nums.every((x) => /:\d+$/.test(x)), 'numéros attribués au passage : ' + r.nums.join(','));
      assert(/<img src="data:image\/png;base64,/.test(r.feuille) && /Retraits à Veigné/.test(r.feuille) && /📞 0612345678/.test(r.feuille) && /👤 Noé/.test(r.feuille) && /À régler au retrait/.test(r.feuille) && /11h15/.test(r.feuille) && /sans graines/.test(r.feuille) && /✓<br><small>Zora<\/small>/.test(r.feuille), 'feuille A4 : logo, lieu de retrait, téléphone, prise par, paiement, heure, note : ' + r.feuille.slice(0, 200));
      await page.close();
    },
  },
  {
    name: 'Enregistrer une commande spéciale lui donne son numéro ; déplacer son jour de retrait en donne un nouveau ; fêtes : récap et ticket client à la création',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        setVue('specials'); openNewSpecialOrder();
        Object.assign(specialFormDraft, { customer_name: 'Nouveau Client', customer_phone: '0611223344', pickup_date: '2026-07-24', pickup_time: '10:00', taken_by: 'Noé', items: [{ product_id: 'vt_trad', product_name_custom: '', qty: '2', notes: '', category: '', tranche: false }] });
        // v20.325 — sans Brother branchée sur la tablette : rien ne s'imprime tout seul
        window.__printed = [];
        localStorage.setItem('lbdd_brother', '0');
        Object.assign(specialFormDraft, { customer_name: 'Sans Brother', customer_phone: '0611223355', pickup_date: '2026-07-24', pickup_time: '09:00', taken_by: 'Noé', items: [{ product_id: 'vt_trad', product_name_custom: '', qty: '1', notes: '', category: '', tranche: false }] });
        await upsertSpecialOrder();
        await new Promise((res) => setTimeout(res, 300));
        const sw = document.querySelector('.brother-reglages');   // v20.360 : bloc repliable avec le réglage « Ticket client à la commande »
        const sansBrother = window.__printed.length + '|' + (sw ? (/Ticket client à la commande/.test(sw.textContent) && ticketClientMode() === 'jamais' ? 'off' : 'on') : 'absent');
        localStorage.setItem('lbdd_brother', '1');
        openNewSpecialOrder();
        Object.assign(specialFormDraft, { customer_name: 'Nouveau Client', customer_phone: '0611223344', pickup_date: '2026-07-24', pickup_time: '10:00', taken_by: 'Noé', items: [{ product_id: 'vt_trad', product_name_custom: '', qty: '2', notes: '', category: '', tranche: false }] });
        window.__printed = [];
        await upsertSpecialOrder();
        await new Promise((res) => setTimeout(res, 300));
        const o = window.__mockDB.special_orders.find((x) => x.customer_name === 'Nouveau Client');
        const num1 = o && o.num_jour;
        const auto = window.__printed.length === 1 ? (window.__printed[0].match(/Votre commande/g) || []).length + '/' + (window.__printed[0].match(/lb-sac/g) || []).length : 'rien';
        // déplacée au 25 → nouveau numéro (suite du 25)
        specialOrdersData = [Object.assign({ items: [] }, o)];
        specialFormMode = 'edit';
        specialFormDraft = { id: o.id, origin_shop: 'veigne', customer_name: o.customer_name, customer_phone: o.customer_phone, paiement: 'non_regle', acompte_montant: '', pickup_date: '2026-07-25', pickup_time: '10:00', status: 'confirmee', notes: '', taken_by: 'Noé', items: [{ product_id: 'vt_trad', product_name_custom: '', qty: '2', notes: '', category: '', tranche: false }] };
        await upsertSpecialOrder();
        await new Promise((res) => setTimeout(res, 200));
        const o2 = window.__mockDB.special_orders.find((x) => x.customer_name === 'Nouveau Client');
        const compteur = window.__mockDB.order_day_counters.map((x) => x.shop + '|' + x.jour + '|' + x.last);
        // fêtes : récap du jour
        await openRecapJour('fete');
        await new Promise((res) => setTimeout(res, 200));
        const fete = Array.from(document.querySelectorAll('#recap-jour-modal .rj-row')).map((x) => x.querySelector('.rj-client').textContent.trim() + ' / ' + x.querySelector('.rj-cmd').textContent + ' / ' + x.querySelector('.rj-pay').textContent);
        closeRecapJour();
        return { num1, auto, sansBrother, date2: o2.pickup_date, num2: o2.num_jour, compteur, fete };
      });
      assert(r.sansBrother === '0|off', 'Brother débranchée (défaut) : pas d\'impression automatique, interrupteur visible : ' + r.sansBrother);
      assert(r.num1 === 2, 'nouvelle commande du 24 : n° 2 (la commande sans Brother a pris le 1) : ' + r.num1);
      assert(r.auto === '1/0', 'Brother branchée : à la création, le ticket client part d\'office, pas le retrait : ' + r.auto);
      assert(r.date2 === '2026-07-25' && r.num2 === 1 && r.compteur.indexOf('veigne|2026-07-24|2') !== -1 && r.compteur.indexOf('veigne|2026-07-25|1') !== -1, 'déplacée au 25 : nouveau numéro dans la suite du 25 : ' + JSON.stringify(r));
      assert(r.fete.length === 1 && /M\. Lefèvre Fête/.test(r.fete[0]) && /1 Bûche 6 pers\. · 6 Croissant/.test(r.fete[0]) && /Reste au retrait : 22,00 €/.test(r.fete[0]), 'récap fêtes : ' + JSON.stringify(r.fete));
      await page.close();
    },
  },
  {
    name: 'v20.349 — impression dans un onglet à part (ticket.html) : travail passé par localStorage, onglet nommé lbdd_print ouvert dans le geste, secours plein écran si la fenêtre est bloquée ; la page imprime une fois tout chargé, pas deux fois, format de papier réglable',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: db() });
      await page.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
      await gotoApp(page);
      await enterBoutique(page, 'veigne');
      const app = await page.evaluate(async () => {
        const opened = []; let fake = null;
        window.open = (url, name) => { opened.push({ url, name }); fake = { closed: false, focused: 0, focus() { this.focused++; }, close() { this.closed = true; } }; return fake; };
        const s2 = window.__mockDB.special_orders.find((o) => o.id === 's2'); s2.items = window.__mockDB.special_order_items.filter((i) => i.order_id === 's2'); s2.num_jour = 7;
        specialOrdersData = [s2];
        await printOrderTickets('special', 's2', 'sac');   // ouvre l'onglet dans le geste, puis envoie le travail
        await new Promise((res) => setTimeout(res, 150));
        const job = JSON.parse(localStorage.getItem('lbdd_print_job'));
        const pre = printWindowOpen();   // onglet déjà ouvert → réutilisé, pas de second window.open
        const nbAvantCancel = opened.length;
        printWindowCancel();
        // fenêtre bloquée → secours : impression depuis la page (mode étiquette posé)
        window.open = () => null;
        _printDocument(ticketLabelHtml(s2, 'special', 'client'), LABEL_PAGE_RULE);
        await new Promise((res) => setTimeout(res, 300));
        const secours = document.body.classList.contains('printing-label');
        document.dispatchEvent(new Event('touchstart'));
        return { opened, job: { html: /class="lb lb-sac"/.test(job.html), rule: job.pageRule, css: /\.lb \{ width: 62mm/.test(job.css), frais: Date.now() - job.at < 5000 }, focused: fake.focused, reuse: pre === fake && nbAvantCancel === opened.length, ferme: fake.closed, secours };
      });
      assert(app.opened.length === 2 && app.opened.every((o) => o.name === 'lbdd_print' && /^ticket\.html\?v=v20\./.test(o.url)) && /&t=\d+$/.test(app.opened[1].url), 'onglet lbdd_print ouvert dans le geste puis renvoyé sur le travail : ' + JSON.stringify(app.opened));
      assert(app.job.html && app.job.css && app.job.rule === '@page { size: 62mm 120mm; margin: 0; }' && app.job.frais, 'travail dans localStorage (html, CSS, @page 62 mm, horodaté) : ' + JSON.stringify(app.job));
      assert(app.focused >= 1 && app.reuse && app.ferme, 'onglet mis devant, réutilisé, refermé par printWindowCancel : ' + JSON.stringify(app));
      assert(app.secours, 'fenêtre bloquée → impression depuis la page (secours)');
      // la page d'impression elle-même
      await page.evaluate(() => { const j = JSON.parse(localStorage.getItem('lbdd_print_job')); j.at = Date.now(); j.html = '<div class="lb"><div class="lb-brand"><img src="' + TICKET_LOGO + '" alt=""></div><b>TICKET TEST</b></div>'; localStorage.setItem('lbdd_print_job', JSON.stringify(j)); localStorage.removeItem('lbdd_print_done'); localStorage.removeItem('lbdd_print_papier'); });
      await page.goto('http://127.0.0.1:8787/ticket.html?v=test');
      await page.waitForFunction(() => window.__prints === 1, null, { timeout: 5000 });
      const t1 = await page.evaluate(() => ({ zone: document.getElementById('zone').textContent, rule: document.getElementById('page-rule').textContent, css: /\.lb \{ width: 62mm/.test(document.getElementById('job-css').textContent), titre: document.title.trim(), papier: getComputedStyle(document.getElementById('papier')).display !== 'none', done: localStorage.getItem('lbdd_print_done') === String(JSON.parse(localStorage.getItem('lbdd_print_job')).at), msg: document.getElementById('msg').textContent }));
      assert(/TICKET TEST/.test(t1.zone) && /^@page \{ size: 62mm \d+mm; margin: 0; \}$/.test(t1.rule) && t1.rule !== '@page { size: 62mm 120mm; margin: 0; }' && t1.css && t1.titre === '' && t1.papier && t1.done, 'ticket.html : contenu, @page 62 mm × hauteur mesurée (CSS valide), CSS, titre vide (pas d\'en-tête Chrome), format visible, travail marqué sorti : ' + JSON.stringify(t1));
      await page.reload();
      await new Promise((res) => setTimeout(res, 600));
      const t2 = await page.evaluate(() => ({ prints: window.__prints, msg: document.getElementById('msg').textContent }));
      assert(t2.prints === 0 && /déjà sorti/.test(t2.msg), 'rechargée : pas de seconde impression, message « déjà sorti » : ' + JSON.stringify(t2));
      await page.selectOption('#papier', '90');
      const t3 = await page.evaluate(() => ({ rule: document.getElementById('page-rule').textContent, memo: localStorage.getItem('lbdd_print_papier') }));
      assert(t3.rule === '@page { size: 62mm 90mm; margin: 0; }' && t3.memo === '90', 'format 62 × 90 mm appliqué et mémorisé sur la tablette : ' + JSON.stringify(t3));
      // onglet ouvert d'avance (dans le geste), travail envoyé après : la page attend puis imprime
      await page.evaluate(() => { localStorage.removeItem('lbdd_print_job'); localStorage.setItem('lbdd_print_papier', 'auto'); });
      await page.goto('http://127.0.0.1:8787/ticket.html?v=test');
      await new Promise((res) => setTimeout(res, 400));
      const attend = await page.evaluate(() => ({ msg: document.getElementById('msg').textContent, prints: window.__prints, bouton: document.getElementById('b-print').disabled }));
      assert(/Préparation/.test(attend.msg) && attend.prints === 0 && attend.bouton, 'sans travail : la page attend, bouton Imprimer grisé : ' + JSON.stringify(attend));
      await page.evaluate(() => { localStorage.setItem('lbdd_print_job', JSON.stringify({ at: Date.now(), html: '<div class="lb">ARRIVÉ APRÈS</div>', pageRule: '@page { size: 62mm 120mm; margin: 0; }', css: '' })); });
      await page.waitForFunction(() => window.__prints === 1, null, { timeout: 5000 });
      const t4 = await page.evaluate(() => document.getElementById('zone').textContent);
      assert(/ARRIVÉ APRÈS/.test(t4), 'le travail arrivé après coup est imprimé : ' + t4);
      await page.close();
    },
  },
  {
    name: 'v20.354 — tickets par l\'app Brother iPrint&Label : une image PNG de 62 mm (732 px, pas vide) par ticket, partagée ; partage refusé sans geste → fenêtre « Envoyer à l\'app Brother » ; annulé → rien ; image impossible → onglet ; réglage par tablette, pas d\'onglet ouvert d\'avance en mode image',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        const s2 = window.__mockDB.special_orders.find((o) => o.id === 's2'); s2.items = window.__mockDB.special_order_items.filter((i) => i.order_id === 's2'); s2.num_jour = 7;
        specialOrdersData = [s2];
        const dodo = (ms) => new Promise((res) => setTimeout(res, ms));
        window.__shared = []; let fail = null;
        navigator.canShare = () => true;
        navigator.share = async (d) => { if (fail) { const e = new Error(fail); e.name = fail; throw e; } window.__shared.push(d); };
        const avant = printModeApp();   // Chromium de test : pas Android → fenêtre d'impression
        localStorage.setItem('lbdd_print_mode', 'app');
        const apres = printModeApp();
        const w = printWindowOpen();   // mode image : pas d'onglet ouvert d'avance
        await printOrderTickets('special', 's2', true);   // client + retrait
        for (let i = 0; i < 80 && !window.__shared.length; i++) await dodo(100);
        const d = window.__shared[0] || { files: [] };
        const dims = [];
        for (const f of d.files) {
          const bm = await createImageBitmap(f);
          const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
          const cx = c.getContext('2d'); cx.drawImage(bm, 0, 0);
          const px = cx.getImageData(0, 0, bm.width, bm.height).data; let noirs = 0;
          for (let i = 0; i < px.length; i += 4) if (px[i] < 100) noirs++;
          dims.push({ w: bm.width, h: bm.height, noirs, type: f.type, name: f.name });
        }
        // partage refusé (geste trop vieux) → fenêtre avec un bouton
        fail = 'NotAllowedError';
        await printOrderTickets('special', 's2', 'sac');
        for (let i = 0; i < 80 && !(document.getElementById('tickets-partage-modal') && document.getElementById('tickets-partage-modal').classList.contains('show')); i++) await dodo(100);
        const modal = document.getElementById('tickets-partage-modal');
        const modalOuvert = !!modal && modal.classList.contains('show') && /Envoyer à l.app Brother/.test(modal.textContent) && !!_ticketsPartage && _ticketsPartage.length === 1;
        fail = null;
        await ticketsPartageEnvoyer();
        const envoye = window.__shared.length === 2 && window.__shared[1].files.length === 1 && !modal.classList.contains('show') && _ticketsPartage === null;
        // feuille de partage fermée par la vendeuse → rien
        fail = 'AbortError';
        await printOrderTickets('special', 's2', 'sac');
        await dodo(1200);
        const annule = !modal.classList.contains('show') && window.__shared.length === 2;
        // image impossible (Safari) → impression par l'onglet
        fail = null;
        const toBlob = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(cb) { cb(null); };
        window.__printed = [];
        await printOrderTickets('special', 's2', 'sac');
        for (let i = 0; i < 80 && !window.__printed.length; i++) await dodo(100);
        HTMLCanvasElement.prototype.toBlob = toBlob;
        const secours = window.__printed.length === 1 && /class="lb lb-sac"/.test(window.__printed[0]);
        localStorage.setItem('lbdd_print_mode', 'onglet');
        const onglet = printModeApp() === false;
        localStorage.removeItem('lbdd_print_mode');
        return { avant, apres, w, nb: d.files.length, dims, modalOuvert, envoye, annule, secours, onglet, switchHtml: /<details class="brother-reglages"/.test(brotherSwitchHtml()) && /Imprimante Brother/.test(brotherSwitchHtml()) && (localStorage.setItem('lbdd_print_mode', 'app'), /app Brother \(partage\)/.test(brotherSwitchHtml())) };
      });
      assert(r.avant === false && r.apres === true && r.onglet && r.w === null, 'réglage par tablette (lbdd_print_mode), défaut hors Android = fenêtre, pas d\'onglet en mode image : ' + JSON.stringify({ avant: r.avant, apres: r.apres, onglet: r.onglet, w: r.w }));
      assert(r.nb === 2 && r.dims.every((x) => x.type === 'image/png' && x.w === 732 && x.h > 900 && x.h < 2400 && x.noirs > 5000), 'client + retrait = 2 PNG de 732 px de large (62 mm à 300 dpi), ~120-200 mm de haut, avec du noir dedans : ' + JSON.stringify(r.dims));
      assert(/^ticket-07-1\.png$/.test(r.dims[0].name) && /^ticket-07-2\.png$/.test(r.dims[1].name), 'noms des fichiers avec le n° du jour : ' + r.dims.map((x) => x.name).join(', '));
      assert(r.modalOuvert && r.envoye, 'partage refusé sans geste → fenêtre « Envoyer à l\'app Brother », un appui = partage : ' + JSON.stringify({ m: r.modalOuvert, e: r.envoye }));
      assert(r.annule, 'feuille de partage fermée → rien');
      assert(r.secours, 'image impossible → secours par l\'onglet d\'impression');
      assert(r.switchHtml, 'réglages Brother dans un bloc repliable (v20.359) ; la ligne « app Brother (partage) » n\'apparaît que si elle est cochée');
      await page.close();
    },
  },
  {
    name: 'v20.356 — Brother en USB (WebUSB) : raster continu 62 mm (en-tête ESC i z, 90 octets par ligne, une ligne par pixel, marge de 12 points, miroir), envoi bulk à l\'imprimante autorisée, client + retrait = 2 travaux, pas d\'onglet ; imprimante absente → fenêtre d\'impression ; bloc Connecter / Débrancher',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(async () => {
        const s2 = window.__mockDB.special_orders.find((o) => o.id === 's2'); s2.items = window.__mockDB.special_order_items.filter((i) => i.order_id === 's2'); s2.num_jour = 7;
        specialOrdersData = [s2];
        const dodo = (ms) => new Promise((res) => setTimeout(res, ms));
        const fake = {
          vendorId: 0x04F9, productName: 'QL-820NWB', serialNumber: 'X1', opened: false, configuration: null, jobs: [], cur: null,
          async open() { this.opened = true; },
          async selectConfiguration() { this.configuration = { interfaces: [{ interfaceNumber: 0, claimed: false, alternates: [{ interfaceClass: 7, endpoints: [{ direction: 'out', type: 'bulk', endpointNumber: 2 }] }] }] }; },
          async claimInterface(n) { this.configuration.interfaces[n].claimed = true; },
          async transferOut(ep, data) { const a = new Uint8Array(data); if (!this.cur) { this.cur = []; this.jobs.push(this.cur); } for (const b of a) this.cur.push(b); if (a[a.length - 1] === 0x1A) this.cur = null; return { status: 'ok', bytesWritten: a.length }; },
        };
        // 1. le raster d'un petit canvas connu : point noir à x=0, y=1 ; blanc ailleurs
        const c = document.createElement('canvas'); c.width = 696; c.height = 2;
        const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 696, 2); cx.fillStyle = '#000'; cx.fillRect(0, 1, 1, 1);
        const ras = usbBrotherRaster(c, { miroir: false });
        const rasM = usbBrotherRaster(c, { miroir: usbBrotherMiroir() });   // v20.357 : miroir par défaut (la QL numérote ses points de droite à gauche)
        const defautMiroir = usbBrotherMiroir() === true;
        const hex = (a, i, n) => Array.from(a.slice(i, i + n)).map((b) => b.toString(16).padStart(2, '0')).join(' ');
        const zeros = Array.from(ras.slice(0, 200)).every((b) => b === 0);
        const entete = hex(ras, 200, 6);   // 1b 40 1b 69 61 01
        const iz = hex(ras, 206, 13);      // 1b 69 7a 86 0a 3e 00 02 00 00 00 00 00
        const reste = hex(ras, 219, 15);   // 1b 69 4d 40 1b 69 41 01 1b 69 4b 08 1b 69 64
        const debutLignes = 219 + 15 + 2 + 2;   // + marge (23 00) + M 00
        const l0 = ras.slice(debutLignes, debutLignes + 93), l1 = ras.slice(debutLignes + 93, debutLignes + 186);
        const l1m = rasM.slice(debutLignes + 93, debutLignes + 186);
        const ligneVide = hex(l0, 0, 3) === '67 00 5a' && Array.from(l0.slice(3)).every((b) => b === 0);
        const pointGauche = hex(l1, 0, 3) === '67 00 5a' && l1[3 + 1] === 0x08 && Array.from(l1.slice(3)).filter((b) => b).length === 1;   // point 12 → octet 1, bit 0x08
        const pointMiroir = l1m[3 + 88] === 0x10 && Array.from(l1m.slice(3)).filter((b) => b).length === 1;                               // point 707 → octet 88, bit 0x10
        const finOk = ras.length === debutLignes + 186 + 1 && ras[ras.length - 1] === 0x1A;
        // 2. impression des vrais tickets vers la fausse imprimante
        const ok = await usbBrotherImprimer(ticketLabelHtml(s2, 'special', 'client') + ticketsRetraitHtml(s2, 'special', 1), fake);
        const jobs = fake.jobs.map((j) => { const u = new Uint8Array(j); const h = u[213] | (u[214] << 8) | (u[215] << 16); let noirs = 0; for (let i = debutLignes; i < u.length - 1; i += 93) for (let k = 3; k < 93; k++) if (u[i + k]) noirs++; return { h, lignes: (u.length - 1 - debutLignes) / 93, noirs, fin: u[u.length - 1] }; });
        // 3. routage : USB voulue + imprimante autorisée → pas d'onglet, 2 travaux ; imprimante absente → fenêtre d'impression
        let devices = [fake];
        const usbStub = { getDevices: async () => devices, requestDevice: async () => fake, addEventListener() {} };
        Object.defineProperty(navigator, 'usb', { value: usbStub, configurable: true });
        localStorage.setItem('lbdd_usb_brother', '1');
        _usbBrother = null;
        const w = printWindowOpen();
        const avant = fake.jobs.length;
        await printOrderTickets('special', 's2', true);
        for (let i = 0; i < 80 && fake.jobs.length < avant + 2; i++) await dodo(100);
        const nbJobs = fake.jobs.length - avant;
        const blocOn = usbBrotherBlockHtml();
        // v20.358 — imprimante absente → fenêtre « Reconnecter » (pas de fenêtre d'impression toute seule) ; Reconnecter = geste → requestDevice → imprime
        devices = []; _usbBrother = null; window.__printed = [];
        await printOrderTickets('special', 's2', 'sac');
        const modalUsb = () => document.getElementById('usb-brother-modal');
        for (let i = 0; i < 80 && !(modalUsb() && modalUsb().classList.contains('show')); i++) await dodo(100);
        const modalOuvert = !!modalUsb() && modalUsb().classList.contains('show') && /Reconnecter la Brother/.test(modalUsb().textContent) && window.__printed.length === 0;
        const avantRec = fake.jobs.length;
        await usbBrotherReconnecter();   // requestDevice (stub) rend la fausse imprimante
        const reconnecte = fake.jobs.length === avantRec + 1 && !modalUsb().classList.contains('show') && _usbBrotherAttente === null;
        devices = []; _usbBrother = null;
        await printOrderTickets('special', 's2', 'sac');
        for (let i = 0; i < 80 && !(modalUsb().classList.contains('show')); i++) await dodo(100);
        usbBrotherFenetre();   // la vendeuse choisit la fenêtre d'impression (1 m)
        for (let i = 0; i < 80 && !window.__printed.length; i++) await dodo(100);
        const secours = window.__printed.length === 1 && !modalUsb().classList.contains('show');
        usbBrotherOublier();
        const blocOff = usbBrotherBlockHtml();
        localStorage.removeItem('lbdd_usb_brother');
        return { zeros, entete, iz, reste, ligneVide, pointGauche, pointMiroir, finOk, defautMiroir, ok, jobs, w, nbJobs, secours, modalOuvert, reconnecte, blocOn: /Débrancher/.test(blocOn) && /QL-820NWB/.test(blocOn), blocOff: /Connecter/.test(blocOff) };
      });
      assert(r.zeros && r.entete === '1b 40 1b 69 61 01' && r.iz === '1b 69 7a 86 0a 3e 00 02 00 00 00 00 00' && r.reste === '1b 69 4d 40 1b 69 41 01 1b 69 4b 08 1b 69 64', 'en-tête raster : init, mode raster, ESC i z continu 62 mm 2 lignes, coupe auto / chaque / fin, marge : ' + JSON.stringify([r.entete, r.iz, r.reste]));
      assert(r.ligneVide && r.pointGauche && r.pointMiroir && r.finOk && r.defautMiroir, 'lignes : 93 octets, point noir x=0 → bit 12 (octet 1, 0x08) en ordre naturel, miroir (défaut v20.357) → point 707 (octet 88, 0x10), 1A à la fin : ' + JSON.stringify({ v: r.ligneVide, g: r.pointGauche, m: r.pointMiroir, f: r.finOk, d: r.defautMiroir }));
      assert(r.ok && r.jobs.length === 2 && r.jobs.every((j) => j.h === j.lignes && j.h > 1200 && j.h < 2200 && j.noirs > 3000 && j.fin === 0x1A), 'client + retrait → 2 travaux, hauteur annoncée = lignes envoyées (~120-180 mm à 300 dpi), du noir, fin 1A : ' + JSON.stringify(r.jobs));
      assert(r.w === null && r.nbJobs === 2 && r.blocOn, 'routage USB : pas d\'onglet, 2 travaux via printOrderTickets, bloc « Débrancher » avec le nom : ' + JSON.stringify({ w: r.w, n: r.nbJobs, b: r.blocOn }));
      assert(r.modalOuvert && r.reconnecte, 'imprimante absente → fenêtre « Reconnecter la Brother » (pas de fenêtre d\'impression seule), Reconnecter → autorisation → ticket imprimé : ' + JSON.stringify({ m: r.modalOuvert, r: r.reconnecte }));
      assert(r.secours && r.blocOff, '« Imprimer par la fenêtre » → onglet d\'impression ; bloc « Connecter » après Débrancher : ' + JSON.stringify({ s: r.secours, b: r.blocOff }));
      await page.close();
    },
  },
  {
    name: 'v20.360 — ticket client à la commande en 3 positions par tablette : jamais (défaut) / pendant une fête (fête active dans l\'app) / toujours ; ancienne case « Brother branchée » → toujours ; bouton « ✓ Créer + 🖨 » et résumé du bloc',
    fn: async (ctx) => {
      const page = await ouvrir(ctx);
      const r = await page.evaluate(() => {
        localStorage.removeItem('lbdd_ticket_client'); localStorage.removeItem('lbdd_brother');
        const feteAvant = feteActive;
        const out = {};
        out.defaut = ticketClientMode() + '/' + brotherBranchee();
        localStorage.setItem('lbdd_brother', '1');
        out.ancienne = ticketClientMode() + '/' + brotherBranchee();
        localStorage.removeItem('lbdd_brother');
        setTicketClientMode('fete');
        feteActive = null;
        out.feteSans = ticketClientMode() + '/' + brotherBranchee();
        feteActive = { id: 'noel', nom: 'Noël' };
        out.feteAvec = brotherBranchee() + '/' + feteRemplaceSpecial(currentBoutique);
        out.resume = brotherEtatCourt();
        out.html = ticketClientModeHtml();
        setTicketClientMode('toujours');
        feteActive = null;
        out.toujours = brotherBranchee();
        specialFormDraft = { customer_name: 'X', customer_phone: '0600000000', pickup_date: '2026-07-22', items: [{ product_id: 'cro', qty: 1 }], paiement: 'non_regle' };
        setTicketClientMode('jamais');
        feteActive = feteAvant;
        return out;
      });
      assert(r.defaut === 'jamais/false' && r.ancienne === 'toujours/true', 'défaut = jamais ; ancienne case Brother branchée = toujours : ' + JSON.stringify(r));
      assert(r.feteSans === 'fete/false' && r.feteAvec === 'true/true' && r.toujours === true, 'pendant une fête : seulement si une fête est active dans l\'app ; toujours = toujours : ' + JSON.stringify(r));
      assert(/ticket client : pendant une fête/.test(r.resume) && /btn-gold-sm[^>]*>Pendant une fête/.test(r.html) && /Jamais \(à la demande\)/.test(r.html) && /Toujours/.test(r.html), 'résumé et boutons du bloc : ' + r.resume + ' | ' + r.html);
      await page.close();
    },
  },
  {
    name: 'v20.361 — Récap du jour : une puce par heure de retrait (09h (2), 10h (1), Sans heure (1)) ; une heure choisie = liste et « Tickets retrait de 09h » limités à cette heure, dans l\'ordre ; changer de période remet « Toutes les heures »',
    fn: async (ctx) => {
      const d = db();
      d.special_orders = d.special_orders.filter((o) => o.id !== 'tours' && o.id !== 'annulee');
      d.special_orders.forEach((o, i) => { o.pickup_time = ['09:00', '09:30', '10:00', null][i] || null; o.status = 'a_faire'; });
      const page = await ouvrir(ctx, d);
      const r = await page.evaluate(async () => {
        const dodo = (ms) => new Promise((res) => setTimeout(res, ms));
        await openRecapJour('special', '2026-07-22');
        for (let i = 0; i < 50 && recapJour.loading; i++) await dodo(100);
        const modal = () => document.getElementById('recap-jour-modal');
        const puces = Array.from(modal().querySelectorAll('.rj-heures button')).map((b) => b.textContent.trim());
        const avant = recapVisibleRows().length;
        recapSet('heure', '09');
        const vis = recapVisibleRows().map((o) => o.pickup_time);
        const bouton = modal().querySelector('.rj-bar:last-child .btn-gold').textContent.replace(/\s+/g, ' ').trim();
        const on = Array.from(modal().querySelectorAll('.rj-heures button.on')).map((b) => b.textContent.trim());
        window.__printed = [];
        await recapPrintSacs();
        for (let i = 0; i < 50 && !window.__printed.length; i++) await dodo(100);
        const imprimes = (window.__printed[0] || '').match(/class="lb lb-sac"/g) || [];
        recapSet('heure', 'sans');
        const sans = recapVisibleRows().map((o) => o.pickup_time);
        recapSet('period', 'am');
        const apresPeriode = recapJour.heure;
        closeRecapJour();
        return { puces, avant, vis, bouton, on, nbImprimes: imprimes.length, sans, apresPeriode };
      });
      assert(r.puces.join('|') === 'Toutes les heures|09h (2)|10h (1)|Sans heure (1)', 'puces d\'heures : ' + r.puces.join('|'));
      assert(r.avant === 4 && r.vis.join(',') === '09:00,09:30' && r.on.join('|') === '09h (2)', '09h choisie → 2 commandes dans l\'ordre, puce allumée : ' + JSON.stringify({ a: r.avant, v: r.vis, on: r.on }));
      assert(/^🏷️ Tickets retrait de 09h \(2\)/.test(r.bouton) && r.nbImprimes === 2, 'bouton « Tickets retrait de 09h (2) » et 2 tickets imprimés : ' + r.bouton + ' / ' + r.nbImprimes);
      assert(r.sans.length === 1 && r.sans[0] === null && r.apresPeriode === null, '« Sans heure » = la commande sans heure ; changer de période remet toutes les heures : ' + JSON.stringify({ s: r.sans, p: r.apresPeriode }));
      await page.close();
    },
  },
];
