/* ============================================================
   v20.402 — Remise 5 / 10 / 15 / 20 % sur les commandes clients (Phil, 15/12/2026 : « juste au-dessus de
   À régler / Réglé / Acompte »). Toute vendeuse ; sous-total, remise et « À payer » ; acompte calculé sur le
   montant remisé ; ticket client avec la ligne Remise ; un 2e appui retire la remise.
   ============================================================ */
import { preparePage, gotoApp, enterBoutique, assert } from '../helpers/harness.mjs';
import { makeDB } from '../helpers/fixtures.mjs';

export const tests = [
  {
    name: 'Remise 10 % — boutons au-dessus du paiement, À payer 153 €, acompte 30 % sur le remisé, total et remise enregistrés, ticket client, 2e appui retire',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: makeDB() });
      await gotoApp(page); await enterBoutique(page, 'veigne');
      const r = await page.evaluate(async () => {
        await setVue('specials'); openNewSpecialOrder();
        const avantPrix = !!document.querySelector('.sp-remises');
        specialSearchPick('pat_eclair'); specialItemQtyStep(0, 1);
        specialFormDraft.recherche = 'Pièce montée 30 pers.'; specialAddLibre();
        specialItemPrixOuvrir(1); document.getElementById('sp-px-in').value = '120'; specialItemSetPrix(1);
        specialItemPrixOuvrir(0); document.getElementById('sp-px-in').value = '25'; specialItemSetPrix(0);
        // ordre : boutons de remise juste avant le paiement
        const lbls = Array.from(document.querySelectorAll('.sp-lbl')).map((l) => l.textContent.trim());
        const iR = lbls.indexOf('Remise'), iP = lbls.indexOf('Paiement');
        setSpecialPaiement('acompte'); setSpecialAcompte(0.3);
        setSpecialRemise(10);
        const total = Array.from(document.querySelectorAll('.sp-total > div')).map((x) => x.innerText.replace(/\s+/g, ' ').trim()).join(' | ');
        const reste = document.getElementById('sp-reste').textContent;
        const on = document.querySelector('.sp-remise.on').textContent;
        const bar = document.querySelector('.sp-bar-t b').textContent;
        Object.assign(specialFormDraft, { customer_name: 'Mme Remise', customer_phone: '0600000000', pickup_date: '2026-07-25', pickup_time: '10:00' });
        await upsertSpecialOrder();
        const o = window.__mockDB.special_orders.find((x) => x.customer_name === 'Mme Remise');
        const its = window.__mockDB.special_order_items.filter((i) => i.order_id === o.id);
        const tk = document.createElement('div'); tk.innerHTML = ticketLabelHtml(Object.assign({}, o, { items: its }), 'special', 'client');
        // rouvrir : remise retrouvée ; 2e appui sur 10 % = plus de remise
        openEditSpecialOrder(o.id);
        const rouverte = specialFormDraft.remise_pct;
        setSpecialRemise(10);
        const apres = Array.from(document.querySelectorAll('.sp-total > div')).map((x) => x.innerText.replace(/\s+/g, ' ').trim()).join(' | ');
        return { avantPrix, iR, iP, total, reste, on, bar, o: { total: o.total, remise: o.remise_pct, acompte: o.acompte_montant }, ticket: tk.textContent.replace(/\s+/g, ' '), rouverte, apres, nbOn: document.querySelectorAll('.sp-remise.on').length };
      });
      assert(r.avantPrix === false, 'pas de remise sans prix');
      assert(r.iR >= 0 && r.iP === r.iR + 1, 'Remise juste au-dessus de Paiement : ' + r.iR + ' / ' + r.iP);
      assert(/Sous-total 170,00 €/.test(r.total) && /Remise 10 % −17,00 €/.test(r.total) && /À payer 153,00 €/.test(r.total), 'total : ' + r.total);
      assert(r.on === '10 %' && /153,00/.test(r.bar), 'bouton allumé + barre : ' + r.on + ' ' + r.bar);
      assert(r.reste === 'reste 107,00 €', 'acompte 30 % de 153 = 46, reste 107 : ' + r.reste);
      assert(r.o.total === 153 && r.o.remise === 10 && r.o.acompte === 46, 'commande : ' + JSON.stringify(r.o));
      assert(/Sous-total : 170,00 €/.test(r.ticket) && /Remise 10 % : −17,00 €/.test(r.ticket) && /Total : 153,00 €/.test(r.ticket) && /Reste au retrait : 107,00 €/.test(r.ticket), 'ticket client : ' + r.ticket);
      assert(r.rouverte === 10, 'remise retrouvée en modification');
      assert(r.nbOn === 0 && /^Total 170,00 €/.test(r.apres), '2e appui retire la remise : ' + r.apres);
      await page.close();
    },
  },
  {
    name: 'v20.403 — Anti-doublons : deux appuis sur « Créer » = une seule commande ; la même commande refaite dans les 2 min demande confirmation',
    fn: async (ctx) => {
      const page = await preparePage(ctx, { db: makeDB() });
      await gotoApp(page); await enterBoutique(page, 'tours');
      const r = await page.evaluate(async () => {
        const remplir = () => { openNewSpecialOrder(); specialSearchPick('vt_trad'); Object.assign(specialFormDraft, { customer_name: 'Rayo', customer_phone: '0600000000', pickup_date: '2026-07-25', pickup_time: '10:15' }); renderSpecials(); };
        remplir();
        const p1 = upsertSpecialOrder(); const grise = document.querySelector('.sp-bar .btn-gold').textContent; const p2 = upsertSpecialOrder();
        await Promise.all([p1, p2]);
        const n1 = window.__mockDB.special_orders.filter((x) => x.customer_name === 'Rayo').length;
        let question = '';
        window.confirm = (m) => { question = m; return false; };
        remplir(); await upsertSpecialOrder();
        const n2 = window.__mockDB.special_orders.filter((x) => x.customer_name === 'Rayo').length;
        window.confirm = () => true;
        await upsertSpecialOrder();
        const n3 = window.__mockDB.special_orders.filter((x) => x.customer_name === 'Rayo').length;
        return { grise, n1, n2, n3, question };
      });
      assert(/Enregistrement/.test(r.grise), 'bouton grisé pendant l\'enregistrement : ' + r.grise);
      assert(r.n1 === 1, 'double appui = 1 commande : ' + r.n1);
      assert(r.n2 === 1 && /DEUXIÈME/.test(r.question), 'refaite dans les 2 min : question, rien créé si Annuler : ' + r.n2 + ' ' + r.question);
      assert(r.n3 === 2, 'confirmée = 2e commande : ' + r.n3);
      await page.close();
    },
  },
];
