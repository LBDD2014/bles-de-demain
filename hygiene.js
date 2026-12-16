/* ============================================================================
   v20.382 — 🧼 Hygiène (HACCP), étape 1 (13/12/2026). Phil : « Remplacer Octopus » ; maquette hygiene-mockup.html validée.
   Onglet « 🧼 Hygiène » au Local, à Veigné, à Tours et à St-Avertin (tablettes) :
     · Températures : chaque appareil (frigo, vitrine, congélateur) noté à la main MATIN (avant 14h) et SOIR (à partir de 14h).
       Hors norme = « qu'avez-vous fait ? » (action corrective, obligatoire pour éteindre l'alerte). Sondes : étape 3.
     · Nettoyage : tâches du jour / de la semaine (jour prévu) / du mois, un appui = fait (prénom + heure), un 2e = annulé.
     · Étiquettes : produit fabriqué / ouvert / décongelé / congelé / mis sous vide → étiquette Brother (« Décongelé le… », à utiliser jusqu'au…),
       produits rangés par famille, appui long = changer la date ou la durée (v20.404) ; liste des produits
       ouverts jusqu'à « fini » ou « jeté » ; dernier jour / dépassé en couleur.
   BackOffice → 🧼 Hygiène : registre semaine × site (% de ce qui devait être fait), détail d'une journée, hors normes,
   feuille A4 pour un contrôle sanitaire ; réglages (appareils, tâches, produits) + modèle de départ à corriger.
   Tables hy_* (migration-v20.382-hygiene.sql) : rien n'est supprimé du journal, sauf une tâche décochée dans la journée.
   Utilise les fonctions de l'app : supa, currentBoutique, escapeHtml, showToast, printLabels, _printDocument,
   peopleOf, loadShopPeople, rememberedPerson, rememberPerson, isPermissionDenied, renderNav, BOUTIQUE_NAMES.
   ============================================================================ */
const HY_SITES = ['local', 'veigne', 'tours', 'saint-avertin'];
const HY_SOIR = 14;   // à partir de 14h, c'est le relevé du soir
const HY_ACTIONS = ['Porte mal fermée, refermée', 'Thermostat réglé', 'Dégivrage en cours', 'Produits déplacés dans un autre frigo', 'Produits jetés', 'Réparateur appelé'];
const HY_JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
// v20.404 — ce qu'on a fait au produit (le mot imprimé sur l'étiquette) et les familles
const HY_ETATS = [['fabrique', 'Fabriqué le', 'Fabriqué'], ['ouvert', 'Ouvert le', 'Ouvert'], ['decongele', 'Décongelé le', 'Décongelé'], ['congele', 'Congelé le', 'Congelé'], ['sous_vide', 'Mis sous vide le', 'Sous vide']];
// v20.411 — 🥖 Boulanger et 🥪 Traiteur (Phil, 16/12 : une liste par défaut par métier et par site, surgélateur + étiquettes)
const HY_METIERS = [['boulanger', '🥖 Boulanger'], ['tourier', '🥐 Tourier'], ['patissier', '🍰 Pâtissier'], ['traiteur', '🥪 Traiteur']];
const HY_FAMILLES = [['cremerie', '🥛 Crèmerie et œufs'], ['fromages', '🧀 Fromages'], ['traiteur', '🥪 Traiteur et charcuterie'], ['patisserie', '🍰 Pâtisserie maison'], ['viennoiserie', '🥐 Viennoiserie et congelés'], ['pates', '🥣 Pâtes et préparations'], ['condiments', '🫙 Condiments et épicerie'], ['autre', '📦 Autres']];
// v20.409 — ❄️ Surgélateur : mise / sortie, heure et durée, température à cœur à la sortie (facultative), alerte au bout de 2 h
const HY_SURGEL_SITES = ['local', 'veigne', 'tours'];
const HY_SURGEL_MAX_H = 2;
const HY_SURGEL_TEMP = -18;   // à cœur, à la sortie : au-dessus = hors norme
const HY_SURGEL_ACTIONS = ['Remis au surgélateur', 'Gardé au froid positif, à utiliser vite', 'Produit jeté', 'Réparateur appelé'];
let hy = null;           // écran de la boutique
let hyBadgeCount = 0;    // pastille de l'onglet
let hyA = null;          // écran du BackOffice

function hySiteOk(b) { return HY_SITES.indexOf(b) !== -1; }
function hySiteNom(s) { return (typeof BOUTIQUE_NAMES !== 'undefined' && BOUTIQUE_NAMES[s]) || s; }
function hyP2(n) { return String(n).padStart(2, '0'); }
function hyISO(d) { return d.getFullYear() + '-' + hyP2(d.getMonth() + 1) + '-' + hyP2(d.getDate()); }
function hyD(iso) { const p = String(iso).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function hyAdd(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
function hyLundi(d) { return hyAdd(d, -((d.getDay() + 6) % 7)); }
function hyDow(d) { return (d.getDay() + 6) % 7; }   // 0 = lundi
function hyHm(iso) { const d = new Date(iso); return hyP2(d.getHours()) + 'h' + hyP2(d.getMinutes()); }
function hyJM(d) { return hyP2(d.getDate()) + '/' + hyP2(d.getMonth() + 1); }
function hyJour(d) { return HY_JOURS[hyDow(d)] + ' ' + hyJM(d); }
function hyTemp(t) { return t == null ? '' : (t > 0 ? '+' : t < 0 ? '−' : '') + String(Math.abs(+t)).replace('.', ',') + ' °C'; }
function hyHors(a, t) { return (a.t_min != null && t < +a.t_min) || (a.t_max != null && t > +a.t_max); }
function hyLimites(a) {
  if (a.t_min == null && a.t_max != null) return hyTemp(a.t_max) + ' ou moins';
  if (a.t_max == null && a.t_min != null) return hyTemp(a.t_min) + ' ou plus';
  return 'entre ' + hyTemp(a.t_min) + ' et ' + hyTemp(a.t_max);
}
function hyCle(t, d) {   // période d'une tâche pour le jour d
  if (t.frequence === 'semaine') return 'S:' + hyISO(hyLundi(d));
  if (t.frequence === 'mois') return 'M:' + hyISO(d).slice(0, 7);
  return hyISO(d);
}
function hyEcheance(t, d) {   // jour où la tâche doit être faite (pour la période qui contient d)
  if (t.frequence === 'semaine') return hyAdd(hyLundi(d), t.jour == null ? 6 : +t.jour);
  if (t.frequence === 'mois') return new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function hyCreneau(iso) { return new Date(iso).getHours() < HY_SOIR ? 'matin' : 'soir'; }
function hyId(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function hyErr(e) {
  return isPermissionDenied(e) ? 'Cette tablette n\'est pas connectée : entre dans la boutique avec son code, puis réessaie.'
    : /hy_|relation|does not exist|schema cache/i.test((e && e.message) || '') ? 'L\'hygiène n\'est pas encore installée dans la base (migration v20.382 à lancer).'
    : 'Lecture impossible (' + ((e && e.message) || e) + ').';
}
async function hyTout(q) { const r = await q; if (r.error) throw r.error; return r.data || []; }

// ---------------------------------------------------------------- styles
(function () {
  if (document.getElementById('hy-css')) return;
  const st = document.createElement('style'); st.id = 'hy-css';
  st.textContent = '.hy{padding:4px 2px 40px;max-width:1100px;margin:0 auto}'
    + '.hy-qui{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:2px 0 10px;font-size:14px;color:var(--grey-light)}'
    + '.hy-chip{min-height:40px;border-radius:20px;border:2px solid #E5DCC8;background:#fff;color:var(--grey-dark,#2E3044);padding:4px 12px;font:inherit;font-size:15px;cursor:pointer}'
    + '.hy-chip.on{border-color:var(--gold);background:#FFF5DC;font-weight:700}'
    + '.hy-tabs{display:flex;gap:8px;overflow-x:auto;margin-bottom:12px}'
    + '.hy-tab{flex:none;min-height:46px;padding:6px 16px;border-radius:23px;border:2px solid #E5DCC8;background:#fff;font:inherit;font-weight:700;cursor:pointer;color:var(--grey-dark,#2E3044)}'
    + '.hy-tab.on{background:var(--grey-dark,#2E3044);color:#fff;border-color:var(--gold)}'
    + '.hy-pill{display:inline-block;min-width:22px;padding:0 6px;margin-left:6px;border-radius:11px;background:var(--red);color:#fff;font-size:13px;text-align:center}'
    + '.hy-pill.ok{background:var(--green)}'
    + '.hy-alerte{background:#FBE3E3;color:var(--red);border-radius:12px;padding:10px 14px;font-weight:600;margin-bottom:10px}'
    + '.hy-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}'
    + '.hy-ap{background:#fff;border:2px solid #E5DCC8;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:5px}'
    + '.hy-ap.ko{border-color:var(--red)}.hy-ap.att{border-color:var(--orange)}'
    + '.hy-ap .n{font-weight:700;font-size:17px}.hy-ap .l,.hy-ap .s{font-size:13.5px;color:var(--grey-light)}'
    + '.hy-ap .t{font-size:34px;font-weight:700;line-height:1.05}.hy-ap.ok .t{color:var(--green)}.hy-ap.ko .t{color:var(--red)}.hy-ap.att .t{color:var(--orange);font-size:19px}'
    + '.hy-act{font-size:13.5px;border-radius:8px;padding:5px 8px;background:#FBE3E3;color:var(--red)}.hy-act.ok{background:#E4EFE6;color:var(--green)}'
    + '.hy-btn{min-height:44px;border-radius:22px;border:2px solid var(--gold);background:#fff;font:inherit;font-weight:700;padding:6px 14px;cursor:pointer;color:var(--grey-dark,#2E3044)}'
    + '.hy-btn.p{background:var(--gold);color:#2E3044}.hy-btn.r{border-color:var(--red);color:var(--red)}'
    + '.hy-grp{margin:16px 0 6px;font-weight:700;color:var(--gold-dark)}'
    + '.hy-task{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #E5DCC8;border-radius:12px;padding:9px 12px;margin-bottom:7px;width:100%;text-align:left;min-height:56px;font:inherit;cursor:pointer;color:var(--grey-dark,#2E3044)}'
    + '.hy-task .bx{flex:none;width:32px;height:32px;border-radius:8px;border:2px solid #E5DCC8;display:grid;place-items:center;font-weight:700}'
    + '.hy-task.on .bx{background:var(--green);border-color:var(--green);color:#fff}'
    + '.hy-task .tx{flex:1}.hy-task .tx b{display:block}.hy-task .tx span{font-size:13.5px;color:var(--grey-light)}'
    + '.hy-task.late .tx span{color:var(--red);font-weight:600}.hy-task.plus{opacity:.65}'
    + '.hy-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}@media(max-width:760px){.hy-cols{grid-template-columns:minmax(0,1fr)}}'
    + '.hy-prods{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}'
    + '.hy-prods button{min-height:60px;border-radius:12px;border:2px solid #E5DCC8;background:#fff;text-align:left;padding:7px 10px;font:inherit;cursor:pointer;color:var(--grey-dark,#2E3044)}'
    + '.hy-prods button b{display:block}.hy-prods button span{font-size:12.5px;color:var(--grey-light)}'
    + '.hy-row{background:#fff;border:1px solid #E5DCC8;border-radius:12px;padding:9px 12px;margin-bottom:7px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}'
    + '.hy-row .tx{flex:1;min-width:160px}.hy-row .tx b{display:block}.hy-row .tx span{font-size:13.5px;color:var(--grey-light)}'
    + '.hy-tag{font-size:12.5px;font-weight:700;padding:3px 9px;border-radius:12px;white-space:nowrap}'
    + '.hy-tag.r{background:#FBE3E3;color:var(--red)}.hy-tag.o{background:#FFF1D6;color:var(--orange)}.hy-tag.g{background:#E4EFE6;color:var(--green)}'
    + '.hy-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}'
    + '.hy-pad button{min-height:54px;font-size:22px;font-weight:700;border-radius:12px;border:1px solid #E5DCC8;background:#FAF6EE;cursor:pointer}'
    + '.hy-disp{font-size:38px;font-weight:700;text-align:center;padding:8px;border-radius:12px;background:#FAF6EE}'
    + '.hy-tbl{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}'
    + '.hy-tbl th,.hy-tbl td{padding:8px;border-bottom:1px solid #EEE7D8;text-align:center;font-size:14.5px}'
    + '.hy-tbl th:first-child,.hy-tbl td:first-child{text-align:left}'
    + '.hy-c{display:inline-block;min-width:52px;padding:4px 6px;border-radius:8px;font-weight:700;cursor:pointer;border:0;font:inherit;font-weight:700}'
    + '.hy-c.g{background:#E4EFE6;color:var(--green)}.hy-c.o{background:#FFF1D6;color:var(--orange)}.hy-c.r{background:#FBE3E3;color:var(--red)}.hy-c.n{background:#F2EEE6;color:var(--grey-light)}'
    + '.hy-in{font:inherit;font-size:16px;padding:7px 9px;border:1px solid #D8CFBE;border-radius:8px;background:#fff;min-width:0}'
    + '.hy-scroll{overflow-x:auto}'
    + '[data-hylong]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'
    + '.hy-ed{background:#FAF6EE;border-radius:12px;padding:10px 12px;margin:10px 0;display:flex;flex-direction:column;gap:8px;font-size:15px}'
    + '.hy-ed label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}'
    + '.hy-et{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px}'
    + '.hy-sg-big{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:6px}'
    + '.hy-sg-big button{border:0;border-radius:18px;min-height:118px;font:inherit;font-weight:700;font-size:22px;color:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;box-shadow:0 3px 0 rgba(0,0,0,.18)}'
    + '.hy-sg-big button span{font-size:34px;line-height:1}.hy-sg-big button small{font-weight:400;font-size:13px;opacity:.9}'
    + '.hy-sg-big .in{background:var(--blue,#2C5F8A)}.hy-sg-big .out{background:var(--green)}.hy-sg-big button:disabled{opacity:.4;cursor:default}'
    + '.hy-sg-card{background:#fff;border:2px solid #E5DCC8;border-radius:14px;padding:9px 12px;margin-bottom:7px;cursor:pointer}'
    + '.hy-sg-card .l1{display:flex;justify-content:space-between;gap:8px;align-items:center}.hy-sg-card .l2{font-size:13px;color:var(--grey-light);margin-top:2px}'
    + '.hy-sg-card.o{border-color:var(--orange)}.hy-sg-card.r{border-color:var(--red);background:#FFF5F5}.hy-sg-card.sel{border-color:var(--green);background:#E4EFE6}'
    + '.hy-cd{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--blue,#2C5F8A);white-space:nowrap}.hy-sg-card.o .hy-cd{color:var(--orange)}.hy-sg-card.r .hy-cd{color:var(--red)}'
    + '.hy-sg-bar{height:9px;border-radius:5px;background:#EEE7D8;margin-top:7px;overflow:hidden}.hy-sg-bar i{display:block;height:100%;border-radius:5px;background:var(--blue,#2C5F8A)}'
    + '.hy-sg-card.o .hy-sg-bar i{background:var(--orange)}.hy-sg-card.r .hy-sg-bar i{background:var(--red)}'
    + '.hy-sg-tiroir{margin-top:10px}.hy-sg-tiroir summary{background:#fff;border:1px solid #E5DCC8;border-radius:12px;padding:10px 12px;font-weight:700;cursor:pointer;margin-bottom:7px}'
    + '.hy-sg-prods{max-height:260px;overflow-y:auto;margin-top:4px}.hy-sg-prods button.on{border-color:var(--blue,#2C5F8A);background:#E3ECF5}'
    + '.hy-btn.hy-sg-in{background:var(--blue,#2C5F8A);border-color:var(--blue,#2C5F8A);color:#fff}.hy-btn.hy-sg-out{background:var(--green);border-color:var(--green);color:#fff}'
    + '#hy-alarme{position:fixed;inset:0;z-index:100000;background:rgba(46,48,68,.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#fff;text-align:center;padding:20px;overflow-y:auto}'
    + '#hy-alarme .bell{font-size:76px;animation:hydring .5s infinite alternate}@keyframes hydring{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}'
    + '#hy-alarme h2{margin:0;font-size:32px;color:var(--gold-light,#E8D5A3)}#hy-alarme .p{font-size:24px;font-weight:700}#hy-alarme .s{font-size:14px;opacity:.85}'
    + '#hy-alarme .hy-al-item{display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 0;border-top:1px solid rgba(255,255,255,.15)}'
    + '#hy-alarme .b{border:0;border-radius:18px;padding:16px 22px;font:inherit;font-weight:700;font-size:21px;min-width:270px;cursor:pointer}'
    + '#hy-alarme .b.ok{background:var(--green);color:#fff}#hy-alarme .b.snz{background:#fff;color:#2E3044;font-size:16px;min-width:200px;padding:10px}';
  document.head.appendChild(st);
})();

// ---------------------------------------------------------------- la boutique
function hyPrenom() { return (hy && hy.prenom) || rememberedPerson() || ''; }
async function hyCharger(site) {
  const now = new Date(), d0 = hyAdd(now, -7);
  const cles = [hyISO(now), 'S:' + hyISO(hyLundi(now)), 'M:' + hyISO(now).slice(0, 7)];
  const [ap, rel, ta, fa, pr, ou] = await Promise.all([
    hyTout(supa.from('hy_appareils').select('*').eq('site', site).eq('actif', true).order('ordre')),
    hyTout(supa.from('hy_releves').select('*').eq('site', site).gte('pris_le', d0.toISOString()).order('pris_le', { ascending: false }).limit(2000)),
    hyTout(supa.from('hy_taches').select('*').eq('site', site).eq('actif', true).order('ordre')),
    hyTout(supa.from('hy_faits').select('*').eq('site', site).in('periode', cles)),
    hyTout(supa.from('hy_produits').select('*').eq('actif', true).order('ordre')),
    hyTout(supa.from('hy_ouverts').select('*').eq('site', site).is('clos_le', null).order('limite')),
  ]);
  let sg = [], sgManque = false;   // v20.409 — surgélateur (en cours + mis depuis 7 jours) ; sans la migration : onglet en attente
  if (hySurgelOk(site)) {
    try {
      const [a, b] = await Promise.all([
        hyTout(supa.from('hy_surgel').select('*').eq('site', site).is('sortie_le', null).order('entree_le')),
        hyTout(supa.from('hy_surgel').select('*').eq('site', site).gte('entree_le', d0.toISOString()).order('entree_le', { ascending: false }).limit(500)),
      ]);
      const vu = {}; sg = a.concat(b).filter(function (x) { if (vu[x.id] || x.annule) return false; vu[x.id] = 1; return true; });
    } catch (e) { sgManque = true; }
  }
  let so = [];   // v20.385 — dernières mesures des sondes (sans la migration : aucune)
  if (ap.some(function (a) { return a.sonde_boitier; })) { try { so = await hyTout(supa.from('hy_sondes').select('*').eq('site', site)); } catch (e) {} }
  return { app: ap, rel: rel, taches: ta, faits: fa, prods: pr.filter(function (p) { return !p.site || p.site === site; }), ouv: ou, sondes: so, surg: sg, surgManque: sgManque };
}
// état d'un appareil aujourd'hui : relevé du créneau en cours, dernier relevé, hors norme sans réponse
function hyEtatAppareil(a, rel, now) {
  const auj = hyISO(now), cr = now.getHours() < HY_SOIR ? 'matin' : 'soir';
  const siens = rel.filter(function (r) { return r.appareil_id === a.id; });
  const dernier = siens[0] || null;
  const duJour = siens.filter(function (r) { return hyISO(new Date(r.pris_le)) === auj; });
  const creneau = duJour.find(function (r) { return hyCreneau(r.pris_le) === cr; }) || null;
  const sansReponse = duJour.find(function (r) { return r.hors_norme && !r.action; }) || null;
  return { dernier: dernier, creneau: creneau, cr: cr, sansReponse: sansReponse, aNoter: !creneau && a.mode !== 'sonde' && !a.sonde_boitier };
}
// v20.385 — la sonde d'un appareil : { temp, hors, muette, txt } (muette = pas de mesure depuis 30 min)
const HY_MUETTE_MIN = 30;
function hySondeDe(a, sondes) {
  if (!a.sonde_boitier) return null;
  const x = (sondes || []).find(function (y) { return y.boitier === a.sonde_boitier && +y.capteur === +a.sonde_capteur; });
  if (!x || !x.vu_le) return { muette: true, txt: '📡 sonde pas encore vue' };
  const min = Math.round((Date.now() - new Date(x.vu_le)) / 6e4);
  if (min > HY_MUETTE_MIN) return { muette: true, temp: x.temp, txt: '📡 muette depuis ' + hyHm(x.vu_le) + ' (' + hyJM(new Date(x.vu_le)) + ')' };
  const h = x.temp != null && hyHors(a, +x.temp);
  return { temp: x.temp, hors: h, txt: '📡 ' + (min <= 1 ? 'à l\'instant' : 'il y a ' + min + ' min') + (h ? ' · hors norme depuis ' + hyHm(x.hors_depuis || x.vu_le) : '') };
}
function hyEtatTache(t, faits, now) {
  const fait = faits.find(function (f) { return f.tache_id === t.id && f.periode === hyCle(t, now); }) || null;
  const ech = hyEcheance(t, now), auj = hyAdd(now, 0);
  return { fait: fait, ech: ech, du: !fait && ech <= auj, retard: !fait && ech < auj };
}
function hyEtatOuvert(o, now) {
  if (o.limite_at && new Date(o.limite_at) < now) return { cls: 'r', txt: 'dépassé → à jeter', n: -1 };
  const n = Math.round((hyD(o.limite) - hyAdd(now, 0)) / 864e5);
  return n < 0 ? { cls: 'r', txt: 'dépassé → à jeter', n: n } : n === 0 ? { cls: 'r', txt: o.limite_at ? 'jusqu\'à ' + hyHm(o.limite_at) : 'dernier jour', n: n } : n === 1 ? { cls: 'o', txt: 'jusqu\'à demain', n: n } : { cls: 'g', txt: 'encore ' + n + ' j', n: n };
}
function hyCompte(s, now) {
  const t = s.app.filter(function (a) { const e = hyEtatAppareil(a, s.rel, now); return e.aNoter || e.sansReponse; }).length;
  const n = s.taches.filter(function (x) { return hyEtatTache(x, s.faits, now).du; }).length;
  const e = s.ouv.filter(function (o) { return hyEtatOuvert(o, now).n <= 0; }).length;
  const sg = (s.surg || []).filter(function (x) { return !x.sortie_le && hySurgelFin(x) <= now; }).length;   // v20.410 — à sortir (le minuteur a sonné)
  return { t: t, n: n, e: e, s: sg, total: t + e + sg };   // v20.383 — pastille de l'onglet : températures + à jeter (le nettoyage a sa pastille dans l'onglet)
}
async function hyBadgeMaj() {   // pastille de l'onglet, chargée en arrière-plan à l'entrée de la boutique
  if (!hySiteOk(currentBoutique)) { hyBadgeCount = 0; return; }
  const site = currentBoutique;
  try { const s = await hyCharger(site); if (currentBoutique !== site) return; hyBadgeCount = hyCompte(s, new Date()).total; }
  catch (e) { hyBadgeCount = 0; }
  if (typeof renderNav === 'function') renderNav();
}
async function openHygiene() {
  const site = currentBoutique;
  hy = { site: site, onglet: (hy && hy.site === site && hy.onglet) || 'temp', prenom: rememberedPerson() || '', err: null };
  try {
    if (typeof loadShopPeople === 'function') await loadShopPeople();
    Object.assign(hy, await hyCharger(site));
  } catch (e) { hy.err = hyErr(e); }
  hyBadgeCount = hy.err ? 0 : hyCompte(hy, new Date()).total;
  if (typeof renderNav === 'function') renderNav();
  renderHygiene();
}
async function hyRecharger() {
  if (!hy) return;
  try { Object.assign(hy, await hyCharger(hy.site)); hy.err = null; } catch (e) { hy.err = hyErr(e); }
  hyBadgeCount = hy.err ? 0 : hyCompte(hy, new Date()).total;
  if (typeof renderNav === 'function') renderNav();
  renderHygiene();
}
function renderHygiene() {
  const el = document.getElementById('main-content'); if (!el || !hy) return;
  if (hy.err) { el.innerHTML = '<div class="hy"><div class="hy-alerte">' + escapeHtml(hy.err) + '</div></div>'; return; }
  const now = new Date(), c = hyCompte(hy, now);
  const gens = peopleOf(hy.site).map(function (p) { return p.prenom; });
  let h = '<div class="hy"><div class="hy-qui">Qui fait l\'hygiène ? ';
  if (gens.length) h += gens.map(function (p) { return '<button class="hy-chip' + (p === hy.prenom ? ' on' : '') + '" onclick="hyChoisirPrenom(\'' + escapeHtml(p).replace(/'/g, '&#39;') + '\')">' + escapeHtml(p) + '</button>'; }).join('');
  else h += '<input class="hy-in" style="width:160px" placeholder="Ton prénom" value="' + escapeHtml(hy.prenom) + '" onchange="hyChoisirPrenom(this.value)">';
  if (typeof openPeopleModal === 'function') h += '<button class="hy-chip" style="border-style:dashed" onclick="openPeopleModal()" title="Ajouter ou retirer un prénom">👥 ＋ / −</button>';   // v20.413 — ajouter / retirer un collaborateur
  h += '</div>';
  const sansRep = hy.app.map(function (a) { return { a: a, e: hyEtatAppareil(a, hy.rel, now) }; }).filter(function (x) { return x.e.sansReponse; });
  if (sansRep.length) h += '<div class="hy-alerte">⚠️ ' + sansRep.map(function (x) { return escapeHtml(x.a.nom) + ' à ' + hyTemp(x.e.sansReponse.temp); }).join(', ') + ' : dites ce que vous avez fait.</div>';
  const T = [['temp', 'Températures', c.t], ['net', 'Nettoyage', c.n], ['etq', 'Étiquettes', c.e]];
  if (hySurgelOk(hy.site)) T.push(['surg', '❄️ Surgélateur', c.s]);
  if (hy.onglet === 'surg' && !hySurgelOk(hy.site)) hy.onglet = 'temp';
  h += '<div class="hy-tabs">' + T.map(function (x) { return '<button class="hy-tab' + (hy.onglet === x[0] ? ' on' : '') + '" onclick="hy.onglet=\'' + x[0] + '\';renderHygiene()">' + x[1] + '<span class="hy-pill' + (x[2] ? '' : ' ok') + '">' + (x[2] || '✓') + '</span></button>'; }).join('') + '</div>';
  h += hy.onglet === 'net' ? hyVueNettoyage(now) : hy.onglet === 'etq' ? hyVueEtiquettes(now) : hy.onglet === 'surg' ? hyVueSurgel(now) : hyVueTemperatures(now);
  el.innerHTML = h + '</div>';
}
function hyChoisirPrenom(p) { hy.prenom = String(p || '').trim(); rememberPerson(hy.prenom); renderHygiene(); }
function hyQui() { const p = hyPrenom(); if (!p) showToast('Choisis d\'abord ton prénom en haut de l\'écran', 'error'); return p; }

function hyVueTemperatures(now) {
  if (!hy.app.length) return '<div class="hy-row"><div class="tx"><b>Aucun appareil réglé pour ce site.</b><span>À régler en BackOffice → 🧼 Hygiène → Réglages.</span></div></div>';
  return '<p style="margin:0 0 10px;color:var(--grey-light);font-size:14px">Chaque appareil se note le matin (avant ' + HY_SOIR + 'h) et le soir. Ce que je dois noter maintenant est en orange. Appui long sur un appareil : changer son nom.' + (hy.app.some(function (a) { return a.sonde_boitier; }) ? ' 📡 = mesuré tout seul par une sonde, rien à noter.' : '') + '</p><div class="hy-grid">'
    + hy.app.map(function (a) {
      const e = hyEtatAppareil(a, hy.rel, now), r = e.creneau || null;
      const so = hySondeDe(a, hy.sondes);
      const cls = e.sansReponse || (so && (so.hors || so.muette)) ? 'ko' : e.aNoter ? 'att' : r && r.hors_norme && !so ? 'ko' : 'ok';
      let s = '<div class="hy-ap ' + cls + '" data-hylong="a:' + escapeHtml(a.id) + '"><div class="n">' + escapeHtml(a.nom) + '</div><div class="l">' + escapeHtml(hyLimites(a)) + '</div>';
      if (so) s += '<div class="t">' + (so.muette ? '📡 —' : hyTemp(so.temp)) + '</div><div class="s" style="font-weight:700;color:' + (so.muette ? 'var(--red)' : so.hors ? 'var(--red)' : 'var(--green)') + '">' + escapeHtml(so.txt) + '</div>';
      else s += '<div class="t">' + (e.aNoter ? 'À noter ce ' + e.cr : r ? hyTemp(r.temp) : '—') + '</div>';
      if (!so) s += '<div class="s">' + (r ? '✍️ ' + escapeHtml(r.par || '') + ' à ' + hyHm(r.pris_le) : e.dernier ? 'Dernier : ' + hyTemp(e.dernier.temp) + ' le ' + hyJM(new Date(e.dernier.pris_le)) + ' à ' + hyHm(e.dernier.pris_le) : 'Jamais noté') + '</div>';
      if (e.sansReponse) s += '<div class="hy-act">Hors norme à ' + hyHm(e.sansReponse.pris_le) + '</div><button class="hy-btn p" onclick="hyOuvrirAction(\'' + e.sansReponse.id + '\')">Dire ce qu\'on a fait</button>';
      else if (r && r.hors_norme && r.action) s += '<div class="hy-act ok">✓ ' + escapeHtml(r.action) + ' · ' + escapeHtml(r.action_par || '') + '</div>';
      if (!a.sonde_boitier) s += '<button class="hy-btn' + (e.aNoter ? ' p' : '') + '" onclick="hyOuvrirReleve(\'' + escapeHtml(a.id) + '\')">✍️ ' + (e.aNoter ? 'Noter la température' : 'Noter à nouveau') + '</button>';
      s += '</div>';
      return s;
    }).join('') + '</div>';
}
function hyVueNettoyage(now) {
  if (!hy.taches.length) return '<div class="hy-row"><div class="tx"><b>Aucune tâche de nettoyage réglée pour ce site.</b><span>À régler en BackOffice → 🧼 Hygiène → Réglages.</span></div></div>';
  const G = [['jour', 'Chaque jour'], ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois']];
  return '<p style="margin:0 0 4px;color:var(--grey-light);font-size:14px">Un appui = fait (prénom et heure). Un deuxième appui annule. Appui long : changer le nom du secteur.</p>' + G.map(function (g) {
    const L = hy.taches.filter(function (t) { return (t.frequence || 'jour') === g[0]; });
    if (!L.length) return '';
    return '<div class="hy-grp">' + g[1] + '</div>' + L.map(function (t) {
      const e = hyEtatTache(t, hy.faits, now);
      let sous = e.fait ? 'Fait par ' + (e.fait.par || '?') + ' le ' + hyJM(new Date(e.fait.fait_le)) + ' à ' + hyHm(e.fait.fait_le)
        : e.retard ? 'En retard : c\'était ' + (t.frequence === 'semaine' ? HY_JOURS[hyDow(e.ech)] : hyJM(e.ech))
        : t.frequence === 'semaine' ? (t.jour == null ? 'Dans la semaine' : (e.du ? 'Aujourd\'hui' : 'Le ' + HY_JOURS[+t.jour]))
        : t.frequence === 'mois' ? 'Avant le ' + hyJM(e.ech) : '';
      if (t.consigne && !e.fait) sous = escapeHtml(t.consigne) + (sous ? ' · ' + sous : ''); else sous = escapeHtml(sous);
      return '<button data-hylong="t:' + escapeHtml(t.id) + '" class="hy-task' + (e.fait ? ' on' : '') + (e.retard ? ' late' : '') + (!e.fait && !e.du ? ' plus' : '') + '" onclick="hyCocher(\'' + escapeHtml(t.id) + '\')"><span class="bx">' + (e.fait ? '✓' : '') + '</span><span class="tx"><b>' + escapeHtml(t.nom) + '</b><span>' + sous + '</span></span></button>';
    }).join('');
  }).join('');
}
function hyVueEtiquettes(now) {
  const L = hy.ouv.slice().sort(function (a, b) { return String(a.limite_at || a.limite).localeCompare(String(b.limite_at || b.limite)); });
  let h = '<p style="margin:0 0 10px;color:var(--grey-light);font-size:14px">Un appui : l\'étiquette sort sur la Brother. <b>Appui long : changer la date ou la durée.</b> Le jour où il faut jeter, il passe en rouge.</p><div class="hy-cols"><div><div class="hy-grp" style="margin-top:0">Nouvelle étiquette</div>';
  // v20.405 — métiers (Pâtissier = Stock Pât., Tourier = Stock Tourier) : un appui, seulement ses produits
  const mets = HY_METIERS.filter(function (m) { return hy.prods.some(function (p) { return p.metier === m[0]; }); });
  const met = mets.some(function (m) { return m[0] === hyMetier(); }) ? hyMetier() : '';
  if (mets.length) h += '<div class="hy-et" style="margin:0 0 8px"><button class="hy-chip' + (!met ? ' on' : '') + '" onclick="hyChoisirMetier(\'\')">Tout</button>' + mets.map(function (m) { return '<button class="hy-chip' + (met === m[0] ? ' on' : '') + '" onclick="hyChoisirMetier(\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>';
  const prods = met ? hy.prods.filter(function (p) { return p.metier === met; }) : hy.prods;
  h += '<div class="hy-prods" style="margin-bottom:4px"><button style="border-style:dashed" onclick="hyOuvrirLibre()"><b>✏️ Autre produit</b><span>produit éphémère : j\'écris le nom</span></button></div>';
  h += prods.length ? hyFamillesDe(prods).map(function (g) {
    return '<div class="hy-grp">' + escapeHtml(g.nom) + '</div><div class="hy-prods">' + g.prods.map(function (p) {
      return '<button data-hylong="p:' + escapeHtml(p.id) + '" onclick="hyOuvrirProduit(\'' + escapeHtml(p.id) + '\')"><b>' + escapeHtml(p.nom) + '</b><span>' + escapeHtml(hyEtatsDe(p).map(function (e) { return hyEtatLib(e.action, true) + ' ' + hyDureeTxt(e); }).join(' · ')) + '</span></button>';
    }).join('') + '</div>';
  }).join('') : '<div class="hy-row"><div class="tx"><b>Aucun produit réglé.</b><span>À régler en BackOffice → 🧼 Hygiène → Réglages.</span></div></div>';
  h += '</div><div><div class="hy-grp" style="margin-top:0">En cours (' + L.length + ')</div>';
  h += L.length ? L.map(function (o) {
    const e = hyEtatOuvert(o, now);
    return '<div class="hy-row"><div class="tx" data-hylong="o:' + o.id + '"><b>' + escapeHtml(o.nom) + '</b><span>' + escapeHtml(hyEtatLib(o.action).toLowerCase()) + ' ' + hyJM(new Date(o.ouvert_le)) + ' par ' + escapeHtml(o.par || '?') + ' · jusqu\'au ' + hyLimiteTxt(o) + '</span></div><span class="hy-tag ' + e.cls + '">' + e.txt + '</span>'
      + '<button class="hy-btn" onclick="hyModifierOuvert(\'' + o.id + '\')" title="Changer la date ou la durée">✏️</button>'
      + '<button class="hy-btn" onclick="hyReimprimer(\'' + o.id + '\')" title="Réimprimer">🖨</button>'
      + '<button class="hy-btn' + (e.n <= 0 ? ' r' : '') + '" onclick="hyClore(\'' + o.id + '\',\'' + (e.n < 0 ? 'jete' : 'fini') + '\')">' + (e.n < 0 ? '🗑 Jeté' : 'Fini') + '</button>'
      + (e.n >= 0 ? '<button class="hy-btn r" onclick="hyClore(\'' + o.id + '\',\'jete\')" title="Jeté">🗑</button>' : '') + '</div>';
  }).join('') : '<div style="color:var(--grey-light);padding:8px">Rien en cours.</div>';
  return h + '</div></div>';
}

// fenêtres
function hyModal(html) {
  let el = document.getElementById('hy-modal');
  if (!el) { el = document.createElement('div'); el.id = 'hy-modal'; el.className = 'modal-overlay'; document.body.appendChild(el); }
  el.innerHTML = '<div class="modal" style="max-width:460px;max-height:94vh;overflow-y:auto">' + html + '</div>';
  el.classList.add('show');
}
function hyFermer() { const el = document.getElementById('hy-modal'); if (el) { el.classList.remove('show'); el.innerHTML = ''; } }

let hySaisie = null;   // { appareil, s }
function hyOuvrirReleve(aid) {
  if (!hyQui()) return;
  const a = hy.app.find(function (x) { return x.id === aid; }); if (!a) return;
  hySaisie = { a: a, s: '', neg: a.t_max != null && +a.t_max < 0 };
  hyModal('<div class="modal-title">' + escapeHtml(a.nom) + '</div><div style="font-size:14px;color:var(--grey-light)">' + escapeHtml(hyLimites(a)) + (hySaisie.neg ? ' · le signe moins est mis tout seul' : '') + '</div>'
    + '<div class="hy-disp" id="hy-disp"></div><div class="hy-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map(function (k) { return '<button onclick="hyTouche(\'' + k + '\')">' + k + '</button>'; }).join('') + '</div>'
    + (hySaisie.neg ? '' : '<div style="text-align:center;margin-bottom:6px"><button class="hy-chip" id="hy-signe" onclick="hySaisie.neg=!hySaisie.neg;hyTouche()">± signe moins</button></div>')
    + '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="hy-btn" onclick="hyFermer()">Annuler</button><button class="hy-btn p" onclick="hyEnregistrerReleve()">Enregistrer</button></div>');
  hyTouche();
}
function hyTouche(k) {
  const s = hySaisie; if (!s) return;
  if (k === '⌫') s.s = s.s.slice(0, -1); else if (k === ',') { if (s.s.indexOf(',') === -1) s.s = (s.s || '0') + ','; } else if (k != null) s.s = (s.s + k).slice(0, 5);
  const el = document.getElementById('hy-disp'); if (el) el.textContent = s.s ? (s.neg ? '−' : '') + s.s + ' °C' : '… °C';
}
async function hyEnregistrerReleve() {
  const s = hySaisie; if (!s || !s.s) return;
  const t = (s.neg ? -1 : 1) * parseFloat(s.s.replace(',', '.'));
  if (!isFinite(t)) return;
  const par = hyQui(); if (!par) return;
  const hors = hyHors(s.a, t);
  const r = await supa.from('hy_releves').insert({ site: hy.site, appareil_id: s.a.id, temp: t, source: 'main', pris_le: new Date().toISOString(), par: par, hors_norme: hors }).select().single();
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  hySaisie = null; hyFermer();
  hy.rel.unshift(r.data);
  if (hors) { hyOuvrirAction(r.data.id); renderHygiene(); return; }
  showToast(s.a.nom + ' : ' + hyTemp(t) + ' ✓', 'success');
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
let hyActionChoix = '';
function hyOuvrirAction(rid) {
  const r = hy.rel.find(function (x) { return String(x.id) === String(rid); }); if (!r) return;
  const a = hy.app.find(function (x) { return x.id === r.appareil_id; }) || { nom: '' };
  hyActionChoix = '';
  hyModal('<div class="modal-title">' + escapeHtml(a.nom) + ' à ' + hyTemp(r.temp) + '</div><div style="font-size:14px;color:var(--red);margin-bottom:6px">Hors norme (' + escapeHtml(hyLimites(a)) + '). Qu\'avez-vous fait ?</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px" id="hy-acts">' + HY_ACTIONS.map(function (x) { return '<button class="hy-chip" onclick="hyChoixAction(this)">' + escapeHtml(x) + '</button>'; }).join('') + '</div>'
    + '<input class="hy-in" id="hy-act-autre" style="width:100%;margin-top:8px" placeholder="Autre chose, ou un détail (facultatif)">'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="hy-btn" onclick="hyFermer()">Plus tard</button><button class="hy-btn p" onclick="hyEnregistrerAction(\'' + r.id + '\')">Enregistrer</button></div>');
}
function hyChoixAction(b) { hyActionChoix = b.textContent; document.querySelectorAll('#hy-acts .hy-chip').forEach(function (x) { x.classList.toggle('on', x === b); }); }
async function hyEnregistrerAction(rid) {
  const autre = (document.getElementById('hy-act-autre') || {}).value || '';
  const txt = [hyActionChoix, autre.trim()].filter(Boolean).join(' · ');
  if (!txt) { showToast('Choisis ce que vous avez fait, ou écris-le', 'error'); return; }
  const par = hyQui(); if (!par) return;
  const patch = { action: txt, action_par: par, action_le: new Date().toISOString() };
  const r = await supa.from('hy_releves').update(patch).eq('id', rid);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  const x = hy.rel.find(function (y) { return String(y.id) === String(rid); }); if (x) Object.assign(x, patch);
  hyFermer(); hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
async function hyCocher(tid) {
  const t = hy.taches.find(function (x) { return x.id === tid; }); if (!t) return;
  const now = new Date(), e = hyEtatTache(t, hy.faits, now);
  if (e.fait) {
    const r = await supa.from('hy_faits').delete().eq('id', e.fait.id);
    if (r.error) { showToast(isPermissionDenied(r.error) ? 'Trop tard pour annuler (plus d\'un jour)' : hyErr(r.error), 'error'); return; }
    hy.faits = hy.faits.filter(function (f) { return f !== e.fait; });
  } else {
    const par = hyQui(); if (!par) return;
    const r = await supa.from('hy_faits').insert({ site: hy.site, tache_id: t.id, periode: hyCle(t, now), fait_le: now.toISOString(), par: par }).select().single();
    if (r.error) { showToast(hyErr(r.error), 'error'); return; }
    hy.faits.push(r.data);
  }
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
function hyLimite(jours, d) { return hyISO(hyAdd(d || new Date(), +jours || 0)); }
// ---- v20.404 — états d'un produit (fabriqué / ouvert / décongelé / congelé / sous vide), familles
function hyEtatLib(a, court) { const e = HY_ETATS.find(function (x) { return x[0] === a; }) || HY_ETATS[1]; return court ? e[2] : e[1]; }
function hyFamilleDe(p) { return HY_FAMILLES.some(function (f) { return f[0] === p.famille; }) ? p.famille : 'autre'; }
function hyFamillesDe(prods) {
  return HY_FAMILLES.map(function (f) { return { id: f[0], nom: f[1], prods: prods.filter(function (p) { return hyFamilleDe(p) === f[0]; }) }; }).filter(function (g) { return g.prods.length; });
}
function hyEtatsDe(p) {
  const L = Array.isArray(p.etats) ? p.etats.filter(function (e) { return e && e.action; }) : [];
  return L.length ? L.map(function (e) { return { action: e.action, duree: Math.max(0, +e.duree || 0), unite: e.unite === 'h' ? 'h' : 'j' }; }) : [{ action: 'ouvert', duree: Math.max(0, +p.jours || 0), unite: 'j' }];
}
function hyDureeTxt(e) { return String(e.duree).replace('.', ',') + (e.unite === 'h' ? ' h' : ' j'); }
function hyCalcLimite(le, duree, unite) {
  const d = new Date(le);
  if (unite === 'h') { const x = new Date(d.getTime() + (+duree || 0) * 3.6e6); return { limite: hyISO(x), limite_at: x.toISOString() }; }
  return { limite: hyISO(hyAdd(d, Math.round(+duree || 0))), limite_at: null };
}
function hyLimiteTxt(o, an) { const d = o.limite_at ? new Date(o.limite_at) : hyD(o.limite); return hyJM(d) + (an ? '/' + d.getFullYear() : '') + (o.limite_at ? ' à ' + hyHm(o.limite_at) : ''); }
function hyEtiquetteHtml(o) {
  const le = new Date(o.ouvert_le), lim = o.limite_at ? new Date(o.limite_at) : hyD(o.limite);
  return '<div class="lb"><div class="lb-site">' + escapeHtml(hyEtatLib(o.action, true)) + ' · ' + escapeHtml(hySiteNom(o.site)) + '</div><div class="lb-cut"></div>'
    + '<div class="lb-client">' + escapeHtml(o.nom) + '</div>'
    + '<div class="lb-tel">' + escapeHtml(hyEtatLib(o.action)) + ' ' + hyJM(le) + '/' + le.getFullYear() + ' à ' + hyHm(o.ouvert_le) + '</div>'
    + '<div class="lb-big">À utiliser jusqu\'au ' + HY_JOURS[hyDow(lim)].toUpperCase() + ' ' + hyLimiteTxt(o, true) + '</div>'
    + '<div class="lb-foot">Par ' + escapeHtml(o.par || '') + '</div></div>';
}
// Fenêtre d'une étiquette : hySel = { mode: 'nouveau' | 'modif', pid, id, nom, etats, action, duree, unite, le (Date), limite, limite_at, edit }
let hySel = null;
function hySelCalc() { Object.assign(hySel, hyCalcLimite(hySel.le, hySel.duree, hySel.unite)); }
function hySelNouveau(p, edit) {
  const E = hyEtatsDe(p), e0 = E[0];
  hySel = { mode: 'nouveau', pid: p.id, nom: p.nom, etats: E, action: e0.action, duree: e0.duree, unite: e0.unite, le: new Date(), edit: !!edit };
  hySelCalc();
}
function hySelLigne() {
  return { site: hy.site, produit_id: hySel.pid || null, nom: hySel.nom, action: hySel.action, jours: hySel.unite === 'h' ? Math.ceil(hySel.duree / 24) : Math.round(hySel.duree),
    ouvert_le: hySel.le.toISOString(), limite: hySel.limite, limite_at: hySel.limite_at, par: hyPrenom() };
}
function hyOuvrirProduit(pid, edit) {
  if (!hyQui()) return;
  const p = hy.prods.find(function (x) { return x.id === pid; }); if (!p) return;
  hySelNouveau(p, edit); hyRenderSel();
}
function hyModifierOuvert(id) {
  if (!hyQui()) return;
  const o = hy.ouv.find(function (x) { return String(x.id) === String(id); }); if (!o) return;
  const p = hy.prods.find(function (x) { return x.id === o.produit_id; });
  const le = new Date(o.ouvert_le), h = !!o.limite_at;
  const duree = h ? Math.round((new Date(o.limite_at) - le) / 3.6e6) : Math.round((hyD(o.limite) - hyAdd(le, 0)) / 864e5);
  hySel = { mode: 'modif', id: o.id, pid: o.produit_id, nom: o.nom, etats: p ? hyEtatsDe(p) : [], action: o.action || 'ouvert', duree: Math.max(0, duree), unite: h ? 'h' : 'j', le: le, limite: o.limite, limite_at: o.limite_at || null, edit: true };
  hyRenderSel();
}
function hyMetier() { try { return localStorage.getItem('lbdd_hy_metier') || ''; } catch (e) { return ''; } }
function hyChoisirMetier(m) { try { localStorage.setItem('lbdd_hy_metier', m || ''); } catch (e) {} renderHygiene(); }
// v20.405 — produit éphémère : on écrit le nom, on choisit l'état et la durée ; « garder dans la liste » = fiche du site
function hyOuvrirLibre() {
  if (!hyQui()) return;
  const met = hyMetier();
  hySel = { mode: 'libre', pid: null, nom: '', etats: HY_ETATS.map(function (e) { return { action: e[0], duree: e[0] === 'congele' ? 90 : e[0] === 'ouvert' ? 3 : e[0] === 'decongele' ? 1 : 2, unite: 'j' }; }),
    action: 'fabrique', duree: 2, unite: 'j', le: new Date(), edit: true, garder: false, metier: met || null, famille: met === 'tourier' ? 'viennoiserie' : met === 'patissier' ? 'patisserie' : 'autre' };
  hySelCalc(); hyRenderSel();
  setTimeout(function () { const i = document.getElementById('hy-libre-nom'); if (i) i.focus(); }, 50);
}
async function hyEnregistrerLibre(imprimer) {
  const S = hySel; if (!S || S.mode !== 'libre') return;
  const i = document.getElementById('hy-libre-nom'); if (i) S.nom = i.value.trim();
  if (!S.nom) { showToast('Écris d\'abord le nom du produit', 'error'); return; }
  if (!hyQui()) return;
  if (S.garder) {
    const row = { id: hyId('hyp_eph'), site: hy.site, nom: S.nom, jours: S.unite === 'h' ? Math.ceil(S.duree / 24) : Math.round(S.duree), famille: S.famille, metier: S.metier,
      etats: [{ action: S.action, duree: S.duree, unite: S.unite }], ordre: hyOrdre(hy.prods), actif: true };
    const r = await supa.from('hy_produits').insert(row).select().single();
    if (r.error) { showToast('Produit pas gardé dans la liste (' + hyErr(r.error) + '). L\'étiquette sort quand même.', 'error'); }
    else { hy.prods.push(r.data || row); S.pid = (r.data || row).id; }
  }
  const r2 = await hyEcrireOuvert(hySelLigne());
  if (r2.error) { showToast(hyErr(r2.error), 'error'); return; }
  hy.ouv.push(r2.data); hySel = null; hyFermer();
  if (imprimer) printLabels(hyEtiquetteHtml(r2.data));
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
// v20.405 — appui long : « garder ces durées » pour un produit du site (les produits « tous les sites » restent au BackOffice)
function hyPeutGarder(S) { const p = S && S.pid && hy.prods.find(function (x) { return x.id === S.pid; }); return !!(p && p.site === hy.site); }
async function hyGarderDurees(S) {
  const p = hy.prods.find(function (x) { return x.id === S.pid; }); if (!p) return;
  const E = hyEtatsDe(p), k = E.findIndex(function (e) { return e.action === S.action; });
  if (k >= 0) { E[k].duree = S.duree; E[k].unite = S.unite; } else E.push({ action: S.action, duree: S.duree, unite: S.unite });
  const patch = { etats: E, jours: E[0].unite === 'h' ? Math.ceil(E[0].duree / 24) : Math.round(E[0].duree) };
  const r = await supa.from('hy_produits').update(patch).eq('id', p.id);
  if (r.error) { showToast('Durée pas gardée (' + hyErr(r.error) + ')', 'error'); return; }
  Object.assign(p, patch); showToast('Durée gardée pour ' + p.nom, 'success');
}
function hyAppuiLong(v) { if (!hy) return; if (v.indexOf('p:') === 0) hyOuvrirProduit(v.slice(2), true); else if (v.indexOf('o:') === 0) hyModifierOuvert(v.slice(2)); else if (v.indexOf('a:') === 0) hyRenommer('appareil', v.slice(2)); else if (v.indexOf('t:') === 0) hyRenommer('tache', v.slice(2)); }
// v20.412 — appui long sur un frigo (Températures) ou un secteur (Nettoyage) = changer son nom (fonction hy_renommer : le nom seulement, son site seulement)
function hyRenommer(quoi, id) {
  const L = quoi === 'appareil' ? hy.app : hy.taches, x = L.find(function (y) { return String(y.id) === String(id); }); if (!x) return;
  hyModal('<div class="modal-title">✏️ ' + (quoi === 'appareil' ? 'Nom de l\'appareil' : 'Nom du secteur') + '</div>'
    + '<input id="hy-ren-nom" class="hy-in" style="width:100%;font-size:18px" maxlength="80" value="' + escapeHtml(x.nom) + '" onkeydown="if(event.key===\'Enter\')hyRenommerOk(\'' + quoi + '\',\'' + escapeHtml(String(id)) + '\')">'
    + '<div style="font-size:13px;color:var(--grey-light);margin-top:6px">Seul le nom change ; l\'historique et le registre suivent.</div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="hy-btn" onclick="hyFermer()">Annuler</button><button class="hy-btn p" onclick="hyRenommerOk(\'' + quoi + '\',\'' + escapeHtml(String(id)) + '\')">✓ Enregistrer</button></div>');
  setTimeout(function () { const i = document.getElementById('hy-ren-nom'); if (i) { i.focus(); i.select(); } }, 50);
}
async function hyRenommerOk(quoi, id) {
  const i = document.getElementById('hy-ren-nom'), nom = i ? i.value.trim() : '';
  if (!nom) { showToast('Écris un nom', 'error'); return; }
  const L = quoi === 'appareil' ? hy.app : hy.taches, x = L.find(function (y) { return String(y.id) === String(id); }); if (!x) return;
  if (nom === x.nom) { hyFermer(); return; }
  const r = await supa.rpc('hy_renommer', { p_quoi: quoi, p_id: String(id), p_nom: nom });
  if (r.error) { showToast(/hy_renommer|function/.test(r.error.message || '') ? 'Pas encore possible : la migration v20.412 n\'est pas lancée' : hyErr(r.error), 'error'); return; }
  x.nom = nom; hyFermer(); showToast('✓ Renommé : ' + nom, 'success'); renderHygiene();
}
function hyRenderSel() {
  const S = hySel; if (!S) return;
  const o = hySelLigne();
  let h = S.mode === 'libre'
    ? '<div class="modal-title">✏️ Produit éphémère</div><input id="hy-libre-nom" class="hy-in" style="width:100%;font-size:18px" placeholder="Nom du produit (ex. Tarte du moment)" value="' + escapeHtml(S.nom) + '" onchange="hySel.nom=this.value.trim();hyRenderSel()">'
    : '<div class="modal-title">' + escapeHtml(S.nom) + (S.mode === 'modif' ? ' · modifier' : '') + '</div>';
  if (S.etats.length > 1) h += '<div class="hy-et">' + S.etats.map(function (e, i) { return '<button class="hy-chip' + (e.action === S.action ? ' on' : '') + '" onclick="hySelEtat(' + i + ')">' + escapeHtml(hyEtatLib(e.action, true)) + ' · ' + hyDureeTxt(e) + '</button>'; }).join('') + '</div>';
  if (S.edit) {
    h += '<div class="hy-ed">'
      + '<label>' + escapeHtml(hyEtatLib(S.action)) + ' <input class="hy-in" type="date" value="' + hyISO(S.le) + '" onchange="hySelSet(\'jour\',this.value)"> à <input class="hy-in" type="time" value="' + hyP2(S.le.getHours()) + ':' + hyP2(S.le.getMinutes()) + '" onchange="hySelSet(\'heure\',this.value)"></label>'
      + '<label>Se garde <input class="hy-in" style="width:80px" inputmode="decimal" value="' + String(S.duree).replace('.', ',') + '" onchange="hySelSet(\'duree\',this.value)"> <select class="hy-in" onchange="hySelSet(\'unite\',this.value)"><option value="j"' + (S.unite === 'j' ? ' selected' : '') + '>jour(s)</option><option value="h"' + (S.unite === 'h' ? ' selected' : '') + '>heure(s)</option></select></label>'
      + '<label>À utiliser jusqu\'au <input class="hy-in" type="date" value="' + S.limite + '" onchange="hySelSet(\'limite\',this.value)">' + (S.limite_at ? ' à ' + hyHm(S.limite_at) : '') + '</label>'
      + (S.mode === 'libre'
        ? '<label>Famille <select class="hy-in" onchange="hySel.famille=this.value">' + HY_FAMILLES.map(function (f) { return '<option value="' + f[0] + '"' + (S.famille === f[0] ? ' selected' : '') + '>' + escapeHtml(f[1]) + '</option>'; }).join('') + '</select></label>'
          + '<label style="font-weight:700;flex-wrap:nowrap"><input type="checkbox" style="flex:none;width:22px;height:22px"' + (S.garder ? ' checked' : '') + ' onchange="hySel.garder=this.checked"> 📌 Garder ce produit dans la liste (' + escapeHtml(hySiteNom(hy.site)) + (S.metier ? ', ' + escapeHtml((HY_METIERS.find(function (m) { return m[0] === S.metier; }) || ['', ''])[1]) : '') + ')</label>'
        : S.mode === 'nouveau' && hyPeutGarder(S)
          ? '<label style="flex-wrap:nowrap"><input type="checkbox" style="flex:none;width:22px;height:22px"' + (S.garderDuree ? ' checked' : '') + ' onchange="hySel.garderDuree=this.checked"> 📌 Garder cette durée pour la prochaine fois (« ' + escapeHtml(hyEtatLib(S.action, true)) + ' »)</label>'
          : '<div style="font-size:13px;color:var(--grey-light)">Ne change que cette étiquette. La durée habituelle du produit se règle en BackOffice → 🧼 Hygiène → Réglages.</div>')
      + '</div>';
  } else {
    h += '<div style="font-size:14px;color:var(--grey-light)">' + escapeHtml(hyEtatLib(S.action)) + ' maintenant, se garde ' + hyDureeTxt(S) + '. <button class="hy-btn" style="min-height:34px;padding:2px 10px" onclick="hySel.edit=true;hyRenderSel()">✏️ Changer la date ou la durée</button></div>';
  }
  h += '<div style="background:#fff;border:1px dashed #bbb;padding:4px;margin:10px 0;display:inline-block"><style>.lb{width:62mm;font-family:Arial,Helvetica,sans-serif;color:#000;padding:2mm 2.5mm 3mm;line-height:1.15}' + (typeof TICKET_PRINT_CSS !== 'undefined' ? TICKET_PRINT_CSS : '') + '</style>' + hyEtiquetteHtml(o) + '</div>';
  h += '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="hy-btn" onclick="hySel=null;hyFermer()">Annuler</button>'
    + (S.mode === 'libre'
      ? '<button class="hy-btn" onclick="hyEnregistrerLibre(false)">Noter sans imprimer</button><button class="hy-btn p" onclick="hyEnregistrerLibre(true)">🖨 Imprimer</button>'
      : S.mode === 'modif'
      ? '<button class="hy-btn" onclick="hyEnregistrerModif(false)">Enregistrer</button><button class="hy-btn p" onclick="hyEnregistrerModif(true)">🖨 Enregistrer et réimprimer</button>'
      : '<button class="hy-btn" onclick="hyEnregistrerOuvert(\'' + escapeHtml(S.pid) + '\',false)">Noter sans imprimer</button><button class="hy-btn p" onclick="hyEnregistrerOuvert(\'' + escapeHtml(S.pid) + '\',true)">🖨 Imprimer</button>')
    + '</div>';
  hyModal(h);
}
function hySelEtat(i) { const e = hySel.etats[i]; if (!e) return; hySel.action = e.action; hySel.duree = e.duree; hySel.unite = e.unite; hySelCalc(); hyRenderSel(); }
function hySelSet(k, v) {
  const S = hySel; if (!S) return;
  if (k === 'jour' && v) { const d = hyD(v); d.setHours(S.le.getHours(), S.le.getMinutes()); S.le = d; }
  else if (k === 'heure' && v) { const t = v.split(':'); const d = new Date(S.le); d.setHours(+t[0] || 0, +t[1] || 0, 0, 0); S.le = d; }
  else if (k === 'duree') { S.duree = Math.max(0, parseFloat(String(v).replace(',', '.')) || 0); }
  else if (k === 'unite') { S.unite = v === 'h' ? 'h' : 'j'; }
  else if (k === 'limite' && v) { S.unite = 'j'; S.duree = Math.max(0, Math.round((hyD(v) - hyAdd(S.le, 0)) / 864e5)); }
  hySelCalc(); hyRenderSel();
}
// v20.404 — sans la migration, les colonnes action / limite_at n'existent pas : on enregistre sans
let hyMigr404 = true;
function hyColonneManque(e) { return /action|limite_at|column|colonne|schema cache|PGRST204/i.test(String((e && (e.message || '')) + ' ' + (e && e.code || ''))); }
async function hyEcrireOuvert(row, id) {
  const q = function (r) { return id == null ? supa.from('hy_ouverts').insert(r).select().single() : supa.from('hy_ouverts').update(r).eq('id', id).select().single(); };
  let r = await q(row);
  if (r.error && hyColonneManque(r.error)) {
    const r2 = Object.assign({}, row); delete r2.action; delete r2.limite_at;
    r = await q(r2);
    if (!r.error) { if (hyMigr404) showToast('Étiquette notée. La migration v20.404 n\'est pas encore lancée : l\'état et l\'heure limite ne sont pas gardés.', 'error'); hyMigr404 = false; r.data = Object.assign({}, r.data || r2, { action: row.action, limite_at: row.limite_at }); }
  }
  return r;
}
async function hyEnregistrerOuvert(pid, imprimer) {
  const p = hy.prods.find(function (x) { return x.id === pid; }); if (!p) return;
  if (!hyQui()) return;
  if (!hySel || hySel.mode !== 'nouveau' || hySel.pid !== pid) hySelNouveau(p);
  if (hySel.garderDuree && hyPeutGarder(hySel)) await hyGarderDurees(hySel);
  const r = await hyEcrireOuvert(hySelLigne());
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  hy.ouv.push(r.data); hySel = null; hyFermer();
  if (imprimer) printLabels(hyEtiquetteHtml(r.data));
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
async function hyEnregistrerModif(imprimer) {
  const S = hySel; if (!S || S.mode !== 'modif') return;
  if (!hyQui()) return;
  const L = hySelLigne(), patch = { action: L.action, jours: L.jours, ouvert_le: L.ouvert_le, limite: L.limite, limite_at: L.limite_at };
  const r = await hyEcrireOuvert(patch, S.id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  const o = hy.ouv.find(function (x) { return String(x.id) === String(S.id); }); if (o) Object.assign(o, patch);
  hySel = null; hyFermer();
  if (imprimer && o) printLabels(hyEtiquetteHtml(o));
  showToast('Étiquette modifiée', 'success');
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
function hyReimprimer(id) { const o = hy.ouv.find(function (x) { return String(x.id) === String(id); }); if (o) printLabels(hyEtiquetteHtml(o)); }
// Appui long (0,55 s) sur un produit ou une étiquette en cours = changer la date ou la durée
(function () {
  let t = null, x0 = 0, y0 = 0, tire = false;
  function stop() { clearTimeout(t); t = null; }
  document.addEventListener('pointerdown', function (e) {
    const b = e.target.closest && e.target.closest('[data-hylong]'); tire = false;
    if (!b) return;
    x0 = e.clientX; y0 = e.clientY;
    t = setTimeout(function () { t = null; tire = true; hyAppuiLong(b.getAttribute('data-hylong')); }, 550);
  });
  document.addEventListener('pointermove', function (e) { if (t && (Math.abs(e.clientX - x0) > 10 || Math.abs(e.clientY - y0) > 10)) stop(); });
  ['pointerup', 'pointercancel', 'scroll'].forEach(function (ev) { document.addEventListener(ev, stop, true); });
  document.addEventListener('click', function (e) { if (tire && e.target.closest && e.target.closest('[data-hylong]')) { e.preventDefault(); e.stopPropagation(); } tire = false; }, true);
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-hylong]')) e.preventDefault(); });
})();
async function hyClore(id, how) {
  const par = hyQui(); if (!par) return;
  const patch = { clos: how, clos_le: new Date().toISOString(), clos_par: par };
  const r = await supa.from('hy_ouverts').update(patch).eq('id', id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  hy.ouv = hy.ouv.filter(function (o) { return String(o.id) !== String(id); });
  showToast(how === 'jete' ? 'Noté : jeté' : 'Noté : fini', 'success');
  hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}

// ---------------------------------------------------------------- ❄️ Surgélateur (v20.409 ; v20.410 : ENTRÉE / SORTIE, minuteur, sonnerie)
// Phil (16/12) : « beaucoup à scroller », « un bouton entrée et sortie du surgélateur », « que ça lance un minuteur et sonne pour
// rappeler aux équipes ». Maquette surgelateur-mockup.html validée (« ça c'est top »).
// À 2 h : alerte plein écran par-dessus toute l'app + sonnerie jusqu'à « C'est sorti » ; « Encore 10 min » ; personne au bout de
// 15 min → sortie notée à 2 h, sortie_par = 'auto' (l'app, et la tâche de la base pour une tablette éteinte : migration v20.410).
const HY_SURGEL_RAPPEL_MIN = 10;   // « Encore 10 min »
const HY_SURGEL_AUTO_MIN = 15;     // sans réponse : sortie notée à 2 h
function hySurgelOk(site) { return HY_SURGEL_SITES.indexOf(site) !== -1; }
function hyDureeMs(ms) { const m = Math.max(0, Math.round(ms / 6e4)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + hyP2(m % 60); }
function hySurgelMs(x, now) { return (x.sortie_le ? new Date(x.sortie_le) : now || new Date()) - new Date(x.entree_le); }
// v20.410 — minuteur par entrée (Phil : « 2 h par défaut sur les crèmes à chaud et les mousses, 1 h sur le reste, modifiable ») ;
// hy_surgel.duree_min ; une ligne sans durée (avant la v20.410) = 2 h.
const HY_SURGEL_MINUTES = [30, 60, 90, 120, 180];
function hySurgDefautMin(nom) { const n = String(nom || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return /mousse|creme\s*(a\s*)?chaud/.test(n) ? 120 : 60; }
function hySurgDuree(x) { return (x && +x.duree_min > 0 ? +x.duree_min : HY_SURGEL_MAX_H * 60) * 6e4; }
function hySurgelTrop(x, now) { return x.sortie_par !== 'auto' && hySurgelMs(x, now || new Date()) > hySurgDuree(x) + 6e4; }
function hySurgelFin(x) { return new Date(new Date(x.entree_le).getTime() + hySurgDuree(x)); }
function hyCompteRebours(ms) { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 3600) + ':' + hyP2(Math.floor(s / 60) % 60) + ':' + hyP2(s % 60); }
function hySurgelCongele(p) {   // durée de l'étiquette « Congelé le » : état « congelé » du produit, sinon 90 jours
  const e = p ? hyEtatsDe(p).find(function (x) { return x.action === 'congele'; }) : null;
  return e ? { duree: e.duree, unite: e.unite } : { duree: 90, unite: 'j' };
}
function hySurgelDedans() { return (hy && hy.surg || []).filter(function (x) { return !x.sortie_le; }).sort(function (a, b) { return String(a.entree_le).localeCompare(String(b.entree_le)); }); }
function hyVueSurgel(now) {
  if (hy.surgManque) return '<div class="hy-alerte">Le surgélateur n\'est pas encore installé dans la base (migration v20.409 à lancer).</div>';
  const dedans = hySurgelDedans();
  const sortis = hy.surg.filter(function (x) { return x.sortie_le && hyISO(new Date(x.sortie_le)) === hyISO(now); }).sort(function (a, b) { return String(b.sortie_le).localeCompare(String(a.sortie_le)); });
  let h = '<div class="hy-sg-big"><button class="in" onclick="hySurgOuvrir()"><span>❄️</span>ENTRÉE<small>mettre au surgélateur</small></button>'
    + '<button class="out" onclick="hySurgSortir()"' + (dedans.length ? '' : ' disabled') + '><span>⏹</span>SORTIE<small>sortir du surgélateur</small></button></div>';
  h += '<div class="hy-grp">Dedans maintenant (' + dedans.length + ')</div>';
  h += dedans.length ? dedans.map(function (x) {
    const reste = hySurgelFin(x) - now, pct = Math.min(100, Math.max(0, 100 - reste / (hySurgDuree(x) / 100)));
    const cls = reste <= 0 ? 'r' : reste <= 9e5 ? 'o' : 'b';
    return '<div class="hy-sg-card ' + cls + '" onclick="hySurgSortir(\'' + x.id + '\')"><div class="l1"><b>' + escapeHtml(x.nom) + (x.quantite ? ' · ' + escapeHtml(x.quantite) : '') + '</b>'
      + '<span class="hy-cd" data-fin="' + hySurgelFin(x).getTime() + '">' + (reste <= 0 ? '⏰ à sortir' : '⏱ ' + hyCompteRebours(reste)) + '</span></div>'
      + '<div class="l2">entré à ' + hyHm(x.entree_le) + (hyISO(new Date(x.entree_le)) !== hyISO(now) ? ' le ' + hyJM(new Date(x.entree_le)) : '') + ' par ' + escapeHtml(x.entree_par || '?') + ' · sonne à ' + hyHm(hySurgelFin(x).toISOString()) + '</div>'
      + '<div class="hy-sg-bar"><i style="width:' + pct.toFixed(1) + '%"></i></div></div>';
  }).join('') : '<div style="color:var(--grey-light);padding:6px 2px">Rien au surgélateur.</div>';
  const nAuto = sortis.filter(function (x) { return x.sortie_par === 'auto'; }).length;
  h += '<details class="hy-sg-tiroir"><summary>Sortis aujourd\'hui (' + sortis.length + ')' + (nAuto ? ' <span class="hy-tag" style="background:#F2EEE6;color:var(--grey-light)">' + nAuto + ' auto</span>' : '') + '</summary>';
  h += sortis.length ? sortis.map(function (x) {
    const auto = x.sortie_par === 'auto';
    return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(x.nom) + (x.quantite ? ' · ' + escapeHtml(x.quantite) : '') + '</b><span>' + hyHm(x.entree_le) + ' → ' + hyHm(x.sortie_le) + ' (' + hyDureeMs(hySurgelMs(x)) + ')'
      + (x.temp_coeur != null ? ' · ' + hyTemp(x.temp_coeur) + ' à cœur' : '') + (auto ? ' · sortie notée toute seule' : ' · ' + escapeHtml(x.sortie_par || '?')) + (x.hors_norme ? '<br>→ ' + escapeHtml(x.action || '?') : '') + '</span></div>'
      + (x.hors_norme ? '<span class="hy-tag r">hors norme</span>' : auto ? '<span class="hy-tag" style="background:#F2EEE6;color:var(--grey-light)">⏱ auto</span>' : hySurgelTrop(x) ? '<span class="hy-tag o">plus de ' + hyDureeMs(hySurgDuree(x)) + '</span>' : '<span class="hy-tag g">ok</span>')
      + '<button class="hy-btn" style="min-height:36px" onclick="hySurgCorriger(\'' + x.id + '\')" title="Corriger l\'heure de sortie">✏️</button></div>';
  }).join('') : '<div style="color:var(--grey-light);padding:8px">Rien de sorti aujourd\'hui.</div>';
  return h + '</details>';
}
// ENTRÉE : hySg = { pid, nom, libre, quantite, le (Date), duree, unite, q (recherche), filtre ('recents' / métier / 'libre') }
let hySg = null;
function hySurgRecents() {   // les produits les plus souvent mis ici (7 derniers jours chargés)
  const n = {}; (hy.surg || []).forEach(function (x) { if (x.produit_id) n[x.produit_id] = (n[x.produit_id] || 0) + 1; });
  return hy.prods.filter(function (p) { return n[p.id]; }).sort(function (a, b) { return n[b.id] - n[a.id]; }).slice(0, 8);
}
function hySurgOuvrir(pid) {
  if (!hyQui()) return;
  hySg = { pid: null, nom: '', libre: false, quantite: '', le: new Date(), duree: 90, unite: 'j', minutes: 60, q: '', filtre: hy.prods.some(function (p) { return hyMetier() && p.metier === hyMetier(); }) ? hyMetier() : hySurgRecents().length ? 'recents' : '' };   // v20.411 — le métier de la tablette d'abord
  if (pid) hySurgChoisir(pid); else hySurgRender();
}
function hySurgChoisir(pid) {
  const p = hy.prods.find(function (x) { return x.id === pid; }); if (!p || !hySg) return;
  const c = hySurgelCongele(p);
  Object.assign(hySg, { pid: p.id, nom: p.nom, libre: false, duree: c.duree, unite: c.unite, minutes: hySurgDefautMin(p.nom) });
  hySurgRender();
}
function hySurgFiltre(f) { if (!hySg) return; hySg.filtre = f; hySg.q = ''; if (HY_METIERS.some(function (m) { return m[0] === f; })) { try { localStorage.setItem('lbdd_hy_metier', f); } catch (e) {} } if (f === 'libre') Object.assign(hySg, { pid: null, nom: '', libre: true, duree: 90, unite: 'j' }); hySurgRender(); if (f === 'libre') setTimeout(function () { const i = document.getElementById('hy-sg-nom'); if (i) i.focus(); }, 50); }
function hySurgChercher(v) {
  if (!hySg) return; hySg.q = v;
  const el = document.getElementById('hy-sg-liste');
  if (el) { el.innerHTML = hySurgListeHtml(); return; }
  Object.assign(hySg, { libre: false, filtre: '' }); hySurgRender();   // on était sur « ✏️ Autre » : retour à la liste
  const i = document.querySelector('#hy-modal input.hy-in'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
function hySurgListeHtml() {
  const nz = function (x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe'); };
  const S = hySg, q = nz(S.q).trim();
  let L = q.length >= 2 ? hy.prods.filter(function (p) { return nz(p.nom).indexOf(q) !== -1; })
    : S.filtre === 'recents' ? hySurgRecents() : S.filtre ? hy.prods.filter(function (p) { return p.metier === S.filtre; }) : [];
  if (!L.length) return '<div style="color:var(--grey-light);font-size:14px;padding:4px 2px">' + (q.length >= 2 ? 'Aucun produit. Essaie « ✏️ Autre ».' : 'Tape 2 lettres ou choisis une puce.') + '</div>';
  return L.slice(0, 24).map(function (p) {
    return '<button class="' + (S.pid === p.id ? 'on' : '') + '" onclick="hySurgChoisir(\'' + escapeHtml(p.id) + '\')"><b>' + escapeHtml(p.nom) + '</b><span>congelé ' + hyDureeTxt(hySurgelCongele(p)) + '</span></button>';
  }).join('');
}
function hySurgLigneEtiq() {
  const L = hyCalcLimite(hySg.le, hySg.duree, hySg.unite);
  return { site: hy.site, produit_id: hySg.pid, nom: hySg.nom + (hySg.quantite ? ' (' + hySg.quantite + ')' : ''), action: 'congele', jours: hySg.unite === 'h' ? Math.ceil(hySg.duree / 24) : Math.round(hySg.duree),
    ouvert_le: hySg.le.toISOString(), limite: L.limite, limite_at: L.limite_at, par: hyPrenom() };
}
function hySurgSet(k, v) {
  if (!hySg) return;
  if (k === 'heure' && v) { const t = v.split(':'); const d = new Date(hySg.le); d.setHours(+t[0] || 0, +t[1] || 0, 0, 0); hySg.le = d; }
  else if (k === 'duree') hySg.duree = Math.max(0, parseFloat(String(v).replace(',', '.')) || 0);
  else if (k === 'nom') { hySg.nom = String(v || '').trim(); if (!hySg.minutesTouche) hySg.minutes = hySurgDefautMin(hySg.nom); }
  else if (k === 'minutes') { hySg.minutes = +v || 60; hySg.minutesTouche = true; }
  else if (k === 'quantite') hySg.quantite = String(v || '').trim();
  hySurgRender();
}
function hySurgRender() {
  const S = hySg; if (!S) return;
  const mets = HY_METIERS.filter(function (m) { return hy.prods.some(function (p) { return p.metier === m[0]; }); });
  const F = (hySurgRecents().length ? [['recents', 'Derniers mis']] : []).concat(mets).concat([['libre', '✏️ Autre']]);
  let h = '<div class="modal-title">❄️ Entrée au surgélateur</div>';
  h += '<input class="hy-in" style="width:100%;font-size:17px" placeholder="🔍 Chercher un produit (2 lettres)" value="' + escapeHtml(S.q) + '" oninput="hySurgChercher(this.value)">';
  h += '<div class="hy-et">' + F.map(function (f) { return '<button class="hy-chip' + (S.filtre === f[0] && !(S.q && S.q.length >= 2) ? ' on' : '') + '" onclick="hySurgFiltre(\'' + f[0] + '\')">' + f[1] + '</button>'; }).join('') + '</div>';
  if (S.libre) h += '<input id="hy-sg-nom" class="hy-in" style="width:100%;font-size:17px;margin-top:6px" placeholder="Nom du produit" value="' + escapeHtml(S.nom) + '" onchange="hySurgSet(\'nom\',this.value)">';
  else h += '<div id="hy-sg-liste" class="hy-prods hy-sg-prods">' + hySurgListeHtml() + '</div>';
  if (S.nom || S.libre) {
    h += '<div class="hy-ed"><label>Quantité <input class="hy-in" style="width:170px" placeholder="ex. 3 plaques (facultatif)" value="' + escapeHtml(S.quantite) + '" onchange="hySurgSet(\'quantite\',this.value)"></label>'
      + '<label>Entré à <input class="hy-in" type="time" value="' + hyP2(S.le.getHours()) + ':' + hyP2(S.le.getMinutes()) + '" onchange="hySurgSet(\'heure\',this.value)"></label>'
      + '<div>⏱ Minuteur <span class="hy-et" style="display:inline-flex;margin:0">' + HY_SURGEL_MINUTES.map(function (m) { return '<button class="hy-chip' + (S.minutes === m ? ' on' : '') + '" onclick="hySurgSet(\'minutes\',' + m + ')">' + hyDureeMs(m * 6e4).replace(' 00', '') + '</button>'; }).join('') + '</span>'
      + ' → <b>sonne à ' + hyHm(new Date(S.le.getTime() + S.minutes * 6e4).toISOString()) + '</b></div>'
      + '<label>Se garde congelé <input class="hy-in" style="width:70px" inputmode="decimal" value="' + String(S.duree).replace('.', ',') + '" onchange="hySurgSet(\'duree\',this.value)"> ' + (S.unite === 'h' ? 'heure(s)' : 'jour(s)') + '</label></div>';
    if (S.nom) h += '<div style="background:#fff;border:1px dashed #bbb;padding:4px;margin:6px 0;display:inline-block"><style>.lb{width:62mm;font-family:Arial,Helvetica,sans-serif;color:#000;padding:2mm 2.5mm 3mm;line-height:1.15}' + (typeof TICKET_PRINT_CSS !== 'undefined' ? TICKET_PRINT_CSS : '') + '</style>' + hyEtiquetteHtml(hySurgLigneEtiq()) + '</div>'
      + '<div style="font-size:13px;color:var(--grey-light)">Colle l\'étiquette <b>avant</b> de mettre au surgélateur.</div>';
  }
  h += '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px"><button class="hy-btn" onclick="hySg=null;hyFermer()">Annuler</button>'
    + (S.nom || S.libre ? '<button class="hy-btn" onclick="hySurgMettre(false)">ENTRÉE sans étiquette</button><button class="hy-btn hy-sg-in" onclick="hySurgMettre(true)">🖨 Étiquette + ENTRÉE</button>' : '') + '</div>';
  hyModal(h);
}
async function hySurgMettre(imprimer) {
  const S = hySg; if (!S) return;
  const i = document.getElementById('hy-sg-nom'); if (i) S.nom = i.value.trim();
  if (!S.nom) { showToast('Choisis ou écris d\'abord le produit', 'error'); return; }
  const par = hyQui(); if (!par) return;
  let etq = null;
  if (imprimer) {
    const r1 = await hyEcrireOuvert(hySurgLigneEtiq());
    if (r1.error) { showToast(hyErr(r1.error), 'error'); return; }
    etq = r1.data; hy.ouv.push(etq);
  }
  const row = { site: hy.site, produit_id: S.pid, nom: S.nom, quantite: S.quantite || null, entree_le: S.le.toISOString(), entree_par: par, ouvert_id: etq ? etq.id : null, duree_min: S.minutes };
  let r = await supa.from('hy_surgel').insert(row).select().single();
  if (r.error && /duree_min/.test(r.error.message || '')) { delete row.duree_min; r = await supa.from('hy_surgel').insert(row).select().single(); if (!r.error) showToast('Minuteur de 2 h : la migration v20.410 n\'est pas lancée', 'error'); }
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  hy.surg.push(r.data || row); hySg = null; hyFermer();
  if (etq) printLabels(hyEtiquetteHtml(etq));
  hySonAutoriser();
  showToast('❄️ ' + S.nom + ' : minuteur lancé, sonne à ' + hyHm(hySurgelFin(row).toISOString()), 'success');
  hyAlarme.maj = 0; hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
// SORTIE : hySo = { id, le (Date), signe, t, action, corr (corriger une sortie déjà notée) }
let hySo = null;
function hySurgSortir(id) {
  if (!hyQui()) return;
  const dedans = hySurgelDedans(); if (!dedans.length) return;
  hySo = { id: id || (dedans.length === 1 ? dedans[0].id : null), le: new Date(), signe: -1, t: '', action: '' };
  hySortieRender();
}
function hySurgCorriger(id) {
  if (!hyQui()) return;
  const x = hy.surg.find(function (y) { return String(y.id) === String(id); }); if (!x) return;
  hySo = { id: x.id, le: new Date(x.sortie_le), signe: x.temp_coeur > 0 ? 1 : -1, t: x.temp_coeur != null ? String(Math.abs(x.temp_coeur)).replace('.', ',') : '', action: x.action || '', corr: true };
  hySortieRender();
}
function hySortieTemp() { const n = hyNum(hySo.t); return n == null ? null : hySo.signe * Math.abs(n); }
function hySortieSet(k, v) {
  if (!hySo) return;
  if (k === 'id') hySo.id = v;
  else if (k === 'heure' && v) { const t = v.split(':'); const d = new Date(hySo.le); d.setHours(+t[0] || 0, +t[1] || 0, 0, 0); hySo.le = d; }
  else if (k === 't') hySo.t = v;
  else if (k === 'signe') hySo.signe = -hySo.signe;
  else if (k === 'action') hySo.action = v;
  hySortieRender();
}
function hySortieRender() {
  const S = hySo; if (!S) return;
  const now = new Date();
  let h = '<div class="modal-title">⏹ ' + (S.corr ? 'Corriger la sortie' : 'Sortie du surgélateur') + '</div>';
  if (!S.corr) {
    h += '<div style="font-size:14px;color:var(--grey-light);margin-bottom:6px">Qu\'est-ce qu\'on sort ?</div>' + hySurgelDedans().map(function (x) {
      return '<div class="hy-sg-card' + (String(S.id) === String(x.id) ? ' sel' : '') + '" onclick="hySortieSet(\'id\',\'' + x.id + '\')"><div class="l1"><b>' + (String(S.id) === String(x.id) ? '✓ ' : '') + escapeHtml(x.nom) + (x.quantite ? ' · ' + escapeHtml(x.quantite) : '') + '</b><span>' + hyDureeMs(hySurgelMs(x, now)) + '</span></div><div class="l2">entré à ' + hyHm(x.entree_le) + ' par ' + escapeHtml(x.entree_par || '?') + '</div></div>';
    }).join('');
  }
  const x = hy.surg.find(function (y) { return String(y.id) === String(S.id); });
  if (x) {
    const ms = S.le - new Date(x.entree_le), t = hySortieTemp(), hors = t != null && t > HY_SURGEL_TEMP;
    if (S.corr) h += '<div style="margin-bottom:6px"><b>' + escapeHtml(x.nom) + '</b> · entré à ' + hyHm(x.entree_le) + '</div>';
    h += '<div class="hy-ed"><label>Sorti à <input class="hy-in" type="time" value="' + hyP2(S.le.getHours()) + ':' + hyP2(S.le.getMinutes()) + '" onchange="hySortieSet(\'heure\',this.value)"> → <b style="font-size:18px;color:' + (ms > hySurgDuree(x) + 6e4 ? 'var(--red)' : 'var(--green)') + '">' + hyDureeMs(ms) + '</b> au surgélateur</label>'
      + '<label>T° à cœur (facultatif) <button class="hy-btn" style="min-height:40px;min-width:48px;padding:2px 10px" onclick="hySortieSet(\'signe\')">' + (S.signe < 0 ? '−' : '+') + '</button>'
      + '<input class="hy-in" style="width:80px" inputmode="decimal" placeholder="18" value="' + escapeHtml(S.t) + '" onchange="hySortieSet(\'t\',this.value)"> °C'
      + (t != null ? ' <b style="color:' + (hors ? 'var(--red)' : 'var(--green)') + '">' + hyTemp(t) + (hors ? ' : au-dessus de ' + hyTemp(HY_SURGEL_TEMP) : ' ✓') + '</b>' : '') + '</label></div>';
    if (hors) h += '<div class="hy-alerte" style="margin-top:8px">Qu\'avez-vous fait ?</div><div class="hy-et">' + HY_SURGEL_ACTIONS.map(function (a) { return '<button class="hy-chip' + (S.action === a ? ' on' : '') + '" onclick="hySortieSet(\'action\',this.textContent)">' + escapeHtml(a) + '</button>'; }).join('') + '</div>';
  }
  h += '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px">'
    + (!S.corr && x ? '<button class="hy-btn r" style="margin-right:auto" onclick="hySurgAnnuler(\'' + x.id + '\')">✕ Mis par erreur</button>' : '')
    + '<button class="hy-btn" onclick="hySo=null;hyFermer()">Annuler</button>' + (x ? '<button class="hy-btn hy-sg-out" onclick="hySurgSortie()">⏹ ' + (S.corr ? 'Enregistrer' : 'SORTIE') + '</button>' : '') + '</div>';
  hyModal(h);
}
async function hySurgSortie() {
  const S = hySo; if (!S) return;
  const par = hyQui(); if (!par) return;
  const x = hy.surg.find(function (y) { return String(y.id) === String(S.id); }); if (!x) { showToast('Choisis le produit qu\'on sort', 'error'); return; }
  if (S.le < new Date(x.entree_le)) { showToast('L\'heure de sortie est avant l\'heure d\'entrée', 'error'); return; }
  const t = hySortieTemp(), hors = t != null && t > HY_SURGEL_TEMP;
  if (hors && !S.action) { showToast('Dis ce que vous avez fait (température au-dessus de ' + hyTemp(HY_SURGEL_TEMP) + ')', 'error'); return; }
  const patch = { sortie_le: S.le.toISOString(), sortie_par: par, temp_coeur: t, hors_norme: hors, action: hors ? S.action : null };
  const r = await supa.from('hy_surgel').update(patch).eq('id', x.id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  Object.assign(x, patch); hySo = null; hyFermer();
  showToast('⏹ ' + x.nom + ' sorti à ' + hyHm(patch.sortie_le) + ' (' + hyDureeMs(hySurgelMs(x)) + ')', 'success');
  hyAlarmeRetirer(x.id); hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}
async function hySurgAnnuler(id) {
  const x = hy.surg.find(function (y) { return String(y.id) === String(id); }); if (!x) return;
  if (!confirm('« ' + x.nom + ' » mis au surgélateur par erreur ? Il sera retiré de la liste.')) return;
  const r = await supa.from('hy_surgel').update({ annule: true }).eq('id', x.id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  hy.surg = hy.surg.filter(function (y) { return y !== x; }); hySo = null; hyFermer();
  hyAlarmeRetirer(x.id); hyBadgeCount = hyCompte(hy, new Date()).total; renderNav(); renderHygiene();
}

// ⏰ Sonnerie : par-dessus toute l'app, dans la boutique (Local, Veigné, Tours), pour ce qui est dedans depuis 2 h.
// La liste vient de l'onglet Hygiène s'il est chargé, sinon d'une lecture toutes les 90 s. Le son (WebAudio) ne marche
// qu'après un premier appui sur la page (règle des navigateurs) : on l'autorise au premier geste.
const hyAlarme = { site: null, liste: [], maj: 0, ctx: null, bip: null, snooze: {}, retires: {} };
function hySonAutoriser() {
  try { if (!hyAlarme.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) hyAlarme.ctx = new C(); } if (hyAlarme.ctx && hyAlarme.ctx.state === 'suspended') hyAlarme.ctx.resume(); } catch (e) {}
}
document.addEventListener('pointerdown', hySonAutoriser, { capture: true, passive: true });
function hySonner() {
  const c = hyAlarme.ctx; if (!c || c.state !== 'running') return;
  try {
    [0, 0.25, 0.5].forEach(function (d) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, c.currentTime + d); g.gain.exponentialRampToValueAtTime(0.35, c.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d + 0.18);
      o.connect(g); g.connect(c.destination); o.start(c.currentTime + d); o.stop(c.currentTime + d + 0.2);
    });
  } catch (e) {}
}
// v20.410 — tant qu'un produit est au surgélateur : pas de rechargement automatique de l'app, écran gardé allumé (sinon pas de sonnerie)
function hySurgelOccupe() { return hySurgelOk(typeof currentBoutique !== 'undefined' ? currentBoutique : null) && hyAlarme.liste.some(function (x) { return !x.sortie_le && !hyAlarme.retires[String(x.id)]; }); }
function hyEcranAllume() {
  const occ = hySurgelOccupe();
  if (occ && !hyAlarme.wake && typeof requestWakeLock === 'function') { hyAlarme.wake = true; requestWakeLock(); }
  else if (!occ && hyAlarme.wake) { hyAlarme.wake = false; if (typeof releaseWakeLock === 'function' && currentBoutique !== 'livreur') releaseWakeLock(); }
}
function hyAlarmeRetirer(id) { hyAlarme.retires[String(id)] = 1; hyAlarme.liste = hyAlarme.liste.filter(function (x) { return String(x.id) !== String(id); }); hyAlarmeAfficher(); }
async function hyAlarmeCharger(site) {
  if (hy && hy.site === site && hy.surg && !hy.surgManque) { hyAlarme.liste = hySurgelDedans(); hyAlarme.maj = Date.now(); return; }
  try { hyAlarme.liste = (await hyTout(supa.from('hy_surgel').select('*').eq('site', site).is('sortie_le', null))).filter(function (x) { return !x.annule; }); } catch (e) { hyAlarme.liste = []; }
  hyAlarme.maj = Date.now();
}
function hyAlarmeDues(now) {
  return hyAlarme.liste.filter(function (x) { return !x.sortie_le && !hyAlarme.retires[String(x.id)] && hySurgelFin(x) <= now && !(hyAlarme.snooze[String(x.id)] > now.getTime()); });
}
async function hyAlarmeTick() {
  const site = typeof currentBoutique !== 'undefined' ? currentBoutique : null;
  if (!hySurgelOk(site)) { hyAlarme.liste = []; hyAlarme.site = site; hyAlarmeAfficher(); return; }
  if (hyAlarme.site !== site || Date.now() - hyAlarme.maj > 90000) { hyAlarme.site = site; await hyAlarmeCharger(site); }
  else if (hy && hy.site === site && hy.surg) hyAlarme.liste = hySurgelDedans();
  const now = new Date();
  // personne n'a répondu au bout de 15 min : sortie notée à 2 h
  for (const x of hyAlarmeDues(now)) {
    if (now - hySurgelFin(x) > HY_SURGEL_AUTO_MIN * 6e4) await hyAlarmeAuto(x);
  }
  hyAlarmeAfficher(); hyEcranAllume();
  // minuteurs de l'écran : à la seconde, sans tout redessiner
  document.querySelectorAll('.hy-cd[data-fin]').forEach(function (el) { const r = +el.getAttribute('data-fin') - Date.now(); el.textContent = r <= 0 ? '⏰ à sortir' : '⏱ ' + hyCompteRebours(r); });
}
async function hyAlarmeAuto(x) {
  const patch = { sortie_le: hySurgelFin(x).toISOString(), sortie_par: 'auto' };
  const r = await supa.from('hy_surgel').update(patch).eq('id', x.id).is('sortie_le', null);
  if (r.error) return;
  Object.assign(x, patch);
  const y = hy && hy.surg && hy.surg.find(function (z) { return String(z.id) === String(x.id); }); if (y) Object.assign(y, patch);
  hyAlarmeRetirer(x.id);
  if (hy && hy.onglet === 'surg' && document.querySelector('#main-content .hy')) renderHygiene();
}
function hyAlarmeAfficher() {
  const dues = hyAlarmeDues(new Date());
  let el = document.getElementById('hy-alarme');
  if (!dues.length) { if (el) el.remove(); if (hyAlarme.bip) { clearInterval(hyAlarme.bip); hyAlarme.bip = null; } return; }
  if (!el) { el = document.createElement('div'); el.id = 'hy-alarme'; document.body.appendChild(el); }
  const now = new Date();
  el.innerHTML = '<div class="bell">⏰</div><h2>À sortir du surgélateur !</h2>' + dues.map(function (x) {
    return '<div class="hy-al-item"><div class="p">Sortez : ' + escapeHtml(x.nom) + (x.quantite ? ' · ' + escapeHtml(x.quantite) : '') + '</div>'
      + '<div class="s">minuteur ' + hyDureeMs(hySurgDuree(x)) + ' · entré à ' + hyHm(x.entree_le) + ' par ' + escapeHtml(x.entree_par || '?') + ' · ça sonne depuis ' + hyDureeMs(now - hySurgelFin(x)) + '</div>'
      + '<button class="b ok" onclick="hyAlarmeSorti(\'' + x.id + '\')">⏹ C\'est sorti</button>'
      + '<button class="b snz" onclick="hyAlarmeEncore(\'' + x.id + '\')">🔕 Encore ' + HY_SURGEL_RAPPEL_MIN + ' min</button></div>';
  }).join('') + '<div class="s">Sans réponse au bout de ' + HY_SURGEL_AUTO_MIN + ' min, la sortie est notée toute seule à la fin du minuteur.</div>';
  if (!hyAlarme.bip) { hySonner(); hyAlarme.bip = setInterval(hySonner, 1500); }
}
function hyAlarmeEncore(id) { hyAlarme.snooze[String(id)] = Date.now() + HY_SURGEL_RAPPEL_MIN * 6e4; hyAlarmeAfficher(); }
async function hyAlarmeSorti(id) {
  const x = hyAlarme.liste.find(function (y) { return String(y.id) === String(id); }); if (!x) return;
  const par = (hy && hy.prenom) || rememberedPerson() || 'équipe';
  const patch = { sortie_le: new Date().toISOString(), sortie_par: par };
  const r = await supa.from('hy_surgel').update(patch).eq('id', x.id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  Object.assign(x, patch);
  const y = hy && hy.surg && hy.surg.find(function (z) { return String(z.id) === String(id); }); if (y) Object.assign(y, patch);
  showToast('⏹ ' + x.nom + ' sorti à ' + hyHm(patch.sortie_le), 'success');
  hyAlarmeRetirer(id);
  if (hy && hy.site === hyAlarme.site) { hyBadgeCount = hyCompte(hy, new Date()).total; if (typeof renderNav === 'function') renderNav(); }
  if (hy && hy.onglet === 'surg' && document.querySelector('#main-content .hy')) renderHygiene();
}
let hyAlarmeEnCours = false;
setInterval(function () { if (hyAlarmeEnCours) return; hyAlarmeEnCours = true; hyAlarmeTick().catch(function () {}).then(function () { hyAlarmeEnCours = false; }); }, 1000);

// ---------------------------------------------------------------- BackOffice
async function hyAdminCharger() {
  const lun = hyD(hyA.semaine), dim = hyAdd(lun, 7);
  const cles = [];
  for (let i = 0; i < 7; i++) { const d = hyAdd(lun, i); cles.push(hyISO(d)); cles.push('M:' + hyISO(d).slice(0, 7)); }
  cles.push('S:' + hyISO(lun));
  const [ap, rel, ta, fa, pr, ou] = await Promise.all([
    hyTout(supa.from('hy_appareils').select('*').order('ordre')),
    hyTout(supa.from('hy_releves').select('*').gte('pris_le', lun.toISOString()).lt('pris_le', dim.toISOString()).order('pris_le').limit(5000)),
    hyTout(supa.from('hy_taches').select('*').order('ordre')),
    hyTout(supa.from('hy_faits').select('*').in('periode', cles.filter(function (x, i) { return cles.indexOf(x) === i; }))),
    hyTout(supa.from('hy_produits').select('*').order('ordre')),
    hyTout(supa.from('hy_ouverts').select('*').gte('ouvert_le', hyAdd(lun, -60).toISOString()).order('ouvert_le')),
  ]);
  // v20.384 — contrôle à réception (📸 Bon) : bons de la semaine + fournisseurs ; sans ces tables, le registre marche quand même
  let four = [], bons = [], lb = [];
  try {
    four = await hyTout(supa.from('ach_fournisseurs').select('*').order('nom'));
    bons = (await hyTout(supa.from('ach_documents').select('*').eq('type', 'bon_livraison').gte('saisi_le', lun.toISOString()).lt('saisi_le', dim.toISOString()).order('saisi_le')))
      .filter(function (b) { return b.recep_type; });
    if (bons.length) lb = await hyTout(supa.from('ach_lignes').select('*').in('document_id', bons.map(function (b) { return b.id; })));
  } catch (e) {}
  // v20.385 — sondes connectées (sans la migration : rien)
  let so = [], al = [], cfg = {};
  try {
    so = await hyTout(supa.from('hy_sondes').select('*'));
    al = await hyTout(supa.from('hy_alertes').select('*').gte('debut', hyAdd(lun, -1).toISOString()).lt('debut', dim.toISOString()).order('debut'));
    (await hyTout(supa.from('hy_config').select('*'))).forEach(function (x) { cfg[x.cle] = x.valeur; });
  } catch (e) {}
  let sg = [];   // v20.409 — surgélateur de la semaine (sans la migration : rien)
  try { sg = (await hyTout(supa.from('hy_surgel').select('*').gte('entree_le', lun.toISOString()).lt('entree_le', dim.toISOString()).order('entree_le'))).filter(function (x) { return !x.annule; }); } catch (e) {}
  hyA.data = { app: ap, rel: rel, taches: ta, faits: fa, prods: pr, ouv: ou, four: four, bons: bons, bl: lb, sondes: so, alertes: al, cfg: cfg, surg: sg };
}
function hyAppNom(D, id) { const a = (D.app || []).find(function (x) { return x.id === id; }); return a ? a.nom : 'Appareil ?'; }
function hyAlerteTxt(x) {
  const q = function (iso) { return hyJour(new Date(iso)) + ' ' + hyHm(iso); };
  return (x.type === 'muette' ? 'Sonde muette (plus de mesure)' : 'Hors norme à ' + hyTemp(x.temp) + (x.temp_extreme != null && +x.temp_extreme !== +x.temp ? ', pire ' + hyTemp(x.temp_extreme) : ''))
    + ' · du ' + q(x.debut) + (x.fin ? ' au ' + q(x.fin) : ', toujours en cours');
}
function hyFourNom(D, b) { const f = (D.four || []).find(function (x) { return x.id === b.fournisseur_id; }); return (f && f.nom) || b.fournisseur_nom || 'Fournisseur ?'; }
function hyRecepTxt(D, b) {
  return (b.recep_type === 'surgele' ? 'surgelé' : 'frais') + ' à ' + hyTemp(b.recep_temp) + (b.recep_camion === false ? ' · camion pas conforme' : '') + (b.recep_emballage === false ? ' · emballages abîmés' : '')
    + ' · ' + (b.pointe_par || '') + ' ' + hyHm(b.pointe_le || b.saisi_le) + (b.recep_hors ? ' · HORS NORME → ' + (b.recep_action || '?') : '');
}
function hyLots(D, b) {
  return (D.bl || []).filter(function (l) { return l.document_id === b.id && (l.lot || l.dlc); })
    .map(function (l) { return (l.libelle || 'article') + (l.lot ? ' lot ' + l.lot : '') + (l.dlc ? ' DLC ' + hyJM(hyD(l.dlc)) : ''); });
}
async function openHygieneAdmin() {
  if (!hyA) hyA = { vue: 'reg', site: 'veigne', semaine: hyISO(hyLundi(new Date())), jour: null, err: null, data: null };
  try { await hyAdminCharger(); hyA.err = null; } catch (e) { hyA.err = hyErr(e); }
  renderHygieneAdmin();
}
// un appareil / une tâche créé(e) après ce jour-là ne compte pas comme un oubli
function hyDejaLa(x, iso) { return !x.cree_le || hyISO(new Date(x.cree_le)) <= iso; }
// ce qui devait être fait / ce qui a été fait, pour un site un jour donné
function hyBilanJour(D, site, d) {
  const now = new Date(), auj = hyAdd(now, 0), iso = hyISO(d);
  if (d > auj) return null;
  const out = { attendu: 0, fait: 0, lignes: [] };
  D.app.filter(function (a) { return a.site === site && a.actif !== false && a.mode !== 'sonde' && hyDejaLa(a, iso); }).forEach(function (a) {
    const rs = D.rel.filter(function (r) { return r.appareil_id === a.id && hyISO(new Date(r.pris_le)) === iso; });
    ['matin', 'soir'].forEach(function (cr) {
      if (+d === +auj && cr === 'soir' && now.getHours() < HY_SOIR) return;
      const r = rs.find(function (x) { return hyCreneau(x.pris_le) === cr; });
      out.attendu++; if (r) out.fait++;
      out.lignes.push({ k: 'temp', nom: a.nom + ' · ' + cr, ok: !!r, txt: r ? hyTemp(r.temp) + ' · ' + (r.par || '') + ' ' + hyHm(r.pris_le) + (r.hors_norme ? ' · HORS NORME' + (r.action ? ' → ' + r.action : ' · sans réponse') : '') : 'pas noté', hors: r && r.hors_norme });
    });
  });
  D.taches.filter(function (t) { return t.site === site && t.actif !== false && hyDejaLa(t, iso); }).forEach(function (t) {
    if (+hyEcheance(t, d) !== +d) return;   // seulement le jour où elle doit être faite
    const f = D.faits.find(function (x) { return x.tache_id === t.id && x.periode === hyCle(t, d); });
    out.attendu++; if (f) out.fait++;
    out.lignes.push({ k: 'net', nom: t.nom, ok: !!f, txt: f ? (f.par || '') + ' le ' + hyJM(new Date(f.fait_le)) + ' ' + hyHm(f.fait_le) : 'pas fait' });
  });
  (D.bons || []).filter(function (b) { return b.site === site && hyISO(new Date(b.saisi_le)) === iso; }).forEach(function (b) {
    out.lignes.push({ k: 'rec', nom: hyFourNom(D, b) + (b.numero ? ' · bon n° ' + b.numero : ''), ok: true, hors: !!b.recep_hors, txt: hyRecepTxt(D, b) });
  });
  (D.surg || []).filter(function (x) { return x.site === site && hyISO(new Date(x.entree_le)) === iso; }).forEach(function (x) {
    out.lignes.push({ k: 'surg', nom: x.nom + (x.quantite ? ' · ' + x.quantite : ''), ok: !!x.sortie_le && !hySurgelTrop(x), hors: !!x.hors_norme, txt: hySurgelTxt(x) });
  });
  D.ouv.filter(function (o) { return o.site === site && hyISO(new Date(o.ouvert_le)) === iso; }).forEach(function (o) {
    out.lignes.push({ k: 'etq', nom: o.nom, ok: true, txt: hyEtatLib(o.action, true).toLowerCase() + ' ' + hyHm(o.ouvert_le) + ' par ' + (o.par || '') + ', jusqu\'au ' + hyLimiteTxt(o) + (o.clos ? ' · ' + (o.clos === 'jete' ? 'jeté' : o.clos) + ' le ' + hyJM(new Date(o.clos_le)) : '') });
  });
  return out;
}
function hySurgelTxt(x) {
  return 'mis à ' + hyHm(x.entree_le) + ' par ' + (x.entree_par || '?') + (x.sortie_le ? ', sorti à ' + hyHm(x.sortie_le) + (hyISO(new Date(x.sortie_le)) !== hyISO(new Date(x.entree_le)) ? ' le ' + hyJM(new Date(x.sortie_le)) : '') + (x.sortie_par === 'auto' ? ' (⏱ sortie notée toute seule au bout de ' + hyDureeMs(hySurgDuree(x)) + ')' : ' par ' + (x.sortie_par || '?')) + ' · ' + hyDureeMs(hySurgelMs(x)) : ' · toujours au surgélateur')
    + (x.temp_coeur != null ? ' · ' + hyTemp(x.temp_coeur) + ' à cœur' : '') + (x.hors_norme ? ' · HORS NORME → ' + (x.action || '?') : '') + (x.sortie_le && hySurgelTrop(x) ? ' · plus de ' + hyDureeMs(hySurgDuree(x)) + ' (minuteur)' : '');
}
function renderHygieneAdmin() {
  const el = document.getElementById('main-content'); if (!el || !hyA) return;
  let h = '<div class="hy"><div class="hy-tabs"><button class="hy-tab' + (hyA.vue === 'reg' ? ' on' : '') + '" onclick="hyA.vue=\'reg\';renderHygieneAdmin()">Registre</button><button class="hy-tab' + (hyA.vue === 'regl' ? ' on' : '') + '" onclick="hyA.vue=\'regl\';renderHygieneAdmin()">Réglages</button></div>';
  if (hyA.err) { el.innerHTML = h + '<div class="hy-alerte">' + escapeHtml(hyA.err) + '</div></div>'; return; }
  if (!hyA.data) { el.innerHTML = h + '<div style="padding:20px;color:var(--grey-light)">Chargement…</div></div>'; return; }
  el.innerHTML = h + (hyA.vue === 'regl' ? hyAdminReglages() : hyAdminRegistre()) + '</div>';
}
function hyAdminRegistre() {
  const D = hyA.data, lun = hyD(hyA.semaine), jours = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return hyAdd(lun, i); });
  let h = '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><button class="hy-btn" onclick="hyAdminSemaine(-7)">◀</button><b style="font-size:17px">Semaine du ' + hyJM(lun) + ' au ' + hyJM(jours[6]) + '</b><button class="hy-btn" onclick="hyAdminSemaine(7)">▶</button>'
    + '<span style="flex:1"></span><button class="hy-btn p" onclick="hyAdminImprimer()">🖨 Registre A4 (contrôle sanitaire)</button></div>';
  h += '<p style="margin:0 0 8px;color:var(--grey-light);font-size:14px">Part de ce qui devait être fait (températures matin et soir, tâches de nettoyage du jour). Un appui sur une case = le détail de la journée.</p>';
  h += '<div class="hy-scroll"><table class="hy-tbl"><thead><tr><th>Site</th>' + jours.map(function (d) { return '<th>' + HY_JOURS[hyDow(d)].slice(0, 3) + ' ' + d.getDate() + '</th>'; }).join('') + '</tr></thead><tbody>';
  HY_SITES.forEach(function (s) {
    h += '<tr><td><b>' + escapeHtml(hySiteNom(s)) + '</b></td>' + jours.map(function (d) {
      const b = hyBilanJour(D, s, d);
      if (!b) return '<td></td>';
      if (!b.attendu) return '<td><button class="hy-c n" onclick="hyAdminJour(\'' + s + '\',\'' + hyISO(d) + '\')">—</button></td>';
      const p = Math.round(b.fait / b.attendu * 100);
      return '<td><button class="hy-c ' + (p >= 95 ? 'g' : p >= 80 ? 'o' : 'r') + '" onclick="hyAdminJour(\'' + s + '\',\'' + hyISO(d) + '\')">' + p + ' %</button></td>';
    }).join('') + '</tr>';
  });
  h += '</tbody></table></div>';
  if (hyA.jour) {
    const b = hyBilanJour(D, hyA.jour.site, hyD(hyA.jour.date)) || { lignes: [] };
    h += '<div class="hy-grp">' + escapeHtml(hySiteNom(hyA.jour.site)) + ' · ' + hyJour(hyD(hyA.jour.date)) + '</div>';
    h += b.lignes.length ? b.lignes.map(function (l) {
      return '<div class="hy-row"><div class="tx"><b>' + (l.k === 'temp' ? '🌡 ' : l.k === 'net' ? '🧽 ' : l.k === 'rec' ? '📦 ' : l.k === 'surg' ? '❄️ ' : '🏷 ') + escapeHtml(l.nom) + '</b><span>' + escapeHtml(l.txt) + '</span></div><span class="hy-tag ' + (l.hors ? 'r' : l.ok ? 'g' : l.k === 'surg' ? 'o' : 'r') + '">' + (l.hors ? 'hors norme' : l.ok ? 'ok' : l.k === 'surg' ? 'à vérifier' : 'oubli') + '</span></div>';
    }).join('') : '<div style="color:var(--grey-light)">Rien de prévu ce jour-là.</div>';
  }
  const hors = D.rel.filter(function (r) { return r.hors_norme; });
  h += '<div class="hy-grp">Hors normes de la semaine (' + hors.length + ')</div>';
  h += hors.length ? hors.map(function (r) {
    const a = D.app.find(function (x) { return x.id === r.appareil_id; }) || { nom: '?' };
    return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(hySiteNom(r.site)) + ' · ' + escapeHtml(a.nom) + ' à ' + hyTemp(r.temp) + ', ' + hyJour(new Date(r.pris_le)) + ' ' + hyHm(r.pris_le) + '</b><span>' + (r.action ? escapeHtml(r.action) + ' · ' + escapeHtml(r.action_par || '') : 'Pas de réponse') + '</span></div><span class="hy-tag ' + (r.action ? 'o' : 'r') + '">' + (r.action ? 'réglé' : 'sans réponse') + '</span></div>';
  }).join('') : '<div style="color:var(--grey-light)">Aucun.</div>';
  const als = (D.alertes || []).filter(function (x) { return new Date(x.debut) >= lun; });
  if (als.length || (D.sondes || []).length) {
    h += '<div class="hy-grp">📡 Alertes des sondes (' + als.length + ')</div>';
    h += als.length ? als.map(function (x) { return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(hySiteNom(x.site)) + ' · ' + escapeHtml(hyAppNom(D, x.appareil_id)) + '</b><span>' + escapeHtml(hyAlerteTxt(x)) + '</span></div><span class="hy-tag ' + (x.fin ? 'o' : 'r') + '">' + (x.fin ? 'terminée' : 'en cours') + '</span></div>'; }).join('')
      : '<div style="color:var(--grey-light)">Aucune cette semaine.</div>';
  }
  const bons = D.bons || [];
  h += '<div class="hy-grp">📦 Réceptions contrôlées (frais / surgelé) · ' + bons.length + (bons.filter(function (b) { return b.recep_hors; }).length ? ', dont ' + bons.filter(function (b) { return b.recep_hors; }).length + ' hors norme' : '') + '</div>';
  h += bons.length ? bons.map(function (b) {
    const lots = hyLots(D, b);
    return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(hySiteNom(b.site)) + ' · ' + escapeHtml(hyFourNom(D, b)) + ', ' + hyJour(new Date(b.saisi_le)) + '</b><span>' + escapeHtml(hyRecepTxt(D, b)) + (lots.length ? '<br>' + escapeHtml(lots.join(' · ')) : '') + '</span></div><span class="hy-tag ' + (b.recep_hors ? 'r' : 'g') + '">' + (b.recep_hors ? 'hors norme' : 'conforme') + '</span></div>';
  }).join('') : '<div style="color:var(--grey-light)">Aucune cette semaine. Le contrôle se fait dans 📸 Bon, pour les fournisseurs réglés dans Réglages.</div>';
  const sgs = D.surg || [];
  if (sgs.length) {
    const pb = sgs.filter(function (x) { return x.hors_norme || hySurgelTrop(x); }).length;
    h += '<div class="hy-grp">❄️ Surgélateur · ' + sgs.length + ' passage' + (sgs.length > 1 ? 's' : '') + (pb ? ', dont ' + pb + ' à vérifier' : '') + '</div>';
    h += sgs.map(function (x) { const k = x.hors_norme ? 'r' : hySurgelTrop(x) ? 'o' : 'g'; return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(hySiteNom(x.site)) + ' · ' + escapeHtml(x.nom) + (x.quantite ? ' · ' + escapeHtml(x.quantite) : '') + ', ' + hyJour(new Date(x.entree_le)) + '</b><span>' + escapeHtml(hySurgelTxt(x)) + '</span></div><span class="hy-tag ' + k + '">' + (x.hors_norme ? 'hors norme' : k === 'o' ? 'plus de ' + hyDureeMs(hySurgDuree(x)) : x.sortie_par === 'auto' ? '⏱ auto' : 'ok') + '</span></div>'; }).join('');
  }
  const jetes = D.ouv.filter(function (o) { return o.clos === 'jete' && o.clos_le && new Date(o.clos_le) >= lun && new Date(o.clos_le) < hyAdd(lun, 7); });
  if (jetes.length) h += '<div class="hy-grp">Produits jetés cette semaine (' + jetes.length + ')</div>' + jetes.map(function (o) { return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(hySiteNom(o.site)) + ' · ' + escapeHtml(o.nom) + '</b><span>' + escapeHtml(hyEtatLib(o.action).toLowerCase()) + ' ' + hyJM(new Date(o.ouvert_le)) + ', jeté le ' + hyJM(new Date(o.clos_le)) + ' par ' + escapeHtml(o.clos_par || '') + '</span></div></div>'; }).join('');
  return h;
}
async function hyAdminSemaine(n) { hyA.semaine = hyISO(hyAdd(hyD(hyA.semaine), n)); hyA.jour = null; hyA.data = null; renderHygieneAdmin(); await openHygieneAdmin(); }
function hyAdminJour(site, iso) { hyA.jour = (hyA.jour && hyA.jour.site === site && hyA.jour.date === iso) ? null : { site: site, date: iso }; renderHygieneAdmin(); }
function hyAdminRegistreHtml() {
  const D = hyA.data, lun = hyD(hyA.semaine), jours = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return hyAdd(lun, i); });
  let h = '<div class="rj-sheet"><div class="rj-sheet-head"><h1>Registre d\'hygiène — Les Blés de Demain</h1></div><div class="rj-sheet-sub">Semaine du ' + hyJM(lun) + ' au ' + hyJM(jours[6]) + '/' + jours[6].getFullYear() + ' · imprimé le ' + hyJM(new Date()) + ' à ' + hyHm(new Date().toISOString()) + '</div>';
  HY_SITES.forEach(function (s, i) {
    const apps = D.app.filter(function (a) { return a.site === s && a.actif !== false; });
    const taches = D.taches.filter(function (t) { return t.site === s && t.actif !== false; });
    if (!apps.length && !taches.length && !(D.bons || []).some(function (b) { return b.site === s; }) && !(D.surg || []).some(function (x) { return x.site === s; })) return;
    h += '<div style="' + (i ? 'page-break-before:always;' : '') + 'margin-top:4mm"><h1 style="font-size:14pt">' + escapeHtml(hySiteNom(s)) + '</h1>';
    if (apps.length) {
      h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Températures</h2><table><thead><tr><th>Jour</th>' + apps.map(function (a) { return '<th>' + escapeHtml(a.nom) + '<br><small>' + escapeHtml(hyLimites(a)) + '</small></th>'; }).join('') + '</tr></thead><tbody>';
      jours.forEach(function (d) {
        h += '<tr><td class="h">' + hyJour(d) + '</td>' + apps.map(function (a) {
          const rs = D.rel.filter(function (r) { return r.appareil_id === a.id && hyISO(new Date(r.pris_le)) === hyISO(d); });
          return '<td>' + ['matin', 'soir'].map(function (cr) {
            const r = rs.find(function (x) { return hyCreneau(x.pris_le) === cr; });
            return r ? (r.hors_norme ? '<b>' : '') + hyTemp(r.temp) + (r.hors_norme ? '</b>' : '') + ' <small>' + hyHm(r.pris_le) + ' ' + escapeHtml(r.par || '') + '</small>' + (r.hors_norme ? '<br><small>→ ' + escapeHtml(r.action || 'sans réponse') + '</small>' : '') : '<small>' + cr + ' : —</small>';
          }).join('<br>') + '</td>';
        }).join('') + '</tr>';
      });
      h += '</tbody></table>';
    }
    if (taches.length) {
      h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Nettoyage</h2><table><thead><tr><th>Tâche</th><th>Fréquence</th>' + jours.map(function (d) { return '<th>' + HY_JOURS[hyDow(d)].slice(0, 3) + ' ' + d.getDate() + '</th>'; }).join('') + '</tr></thead><tbody>';
      taches.forEach(function (t) {
        h += '<tr><td>' + escapeHtml(t.nom) + '</td><td>' + (t.frequence === 'semaine' ? 'semaine' + (t.jour != null ? ' (' + HY_JOURS[+t.jour] + ')' : '') : t.frequence === 'mois' ? 'mois' : 'jour') + '</td>' + jours.map(function (d) {
          const f = D.faits.find(function (x) { return x.tache_id === t.id && x.periode === hyCle(t, d) && hyISO(new Date(x.fait_le)) === hyISO(d); });
          return '<td>' + (f ? '✓ <small>' + escapeHtml(f.par || '') + ' ' + hyHm(f.fait_le) + '</small>' : (+hyEcheance(t, d) === +d && d <= hyAdd(new Date(), 0) && !D.faits.some(function (x) { return x.tache_id === t.id && x.periode === hyCle(t, d); }) ? '<b>non fait</b>' : '')) + '</td>';
        }).join('') + '</tr>';
      });
      h += '</tbody></table>';
    }
    const sa = (D.alertes || []).filter(function (x) { return x.site === s && new Date(x.debut) >= lun; });
    if (sa.length) h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Alertes des sondes</h2><table><thead><tr><th>Appareil</th><th>Alerte</th></tr></thead><tbody>'
      + sa.map(function (x) { return '<tr><td>' + escapeHtml(hyAppNom(D, x.appareil_id)) + '</td><td>' + escapeHtml(hyAlerteTxt(x)) + '</td></tr>'; }).join('') + '</tbody></table>';
    const rb = (D.bons || []).filter(function (b) { return b.site === s; });
    if (rb.length) {
      h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Contrôle à réception</h2><table><thead><tr><th>Jour</th><th>Fournisseur</th><th>Bon</th><th>Type</th><th>Temp.</th><th>Camion</th><th>Emballages</th><th>Lots / DLC</th><th>Par</th><th>Décision</th></tr></thead><tbody>'
        + rb.map(function (b) { return '<tr><td>' + hyJM(new Date(b.saisi_le)) + ' ' + hyHm(b.pointe_le || b.saisi_le) + '</td><td>' + escapeHtml(hyFourNom(D, b)) + '</td><td>' + escapeHtml(b.numero || '') + '</td><td>' + (b.recep_type === 'surgele' ? 'surgelé' : 'frais') + '</td><td>' + (b.recep_hors ? '<b>' : '') + hyTemp(b.recep_temp) + (b.recep_hors ? '</b>' : '') + '</td><td>' + (b.recep_camion === false ? '<b>non</b>' : 'ok') + '</td><td>' + (b.recep_emballage === false ? '<b>non</b>' : 'ok') + '</td><td><small>' + escapeHtml(hyLots(D, b).join(' ; ')) + '</small></td><td>' + escapeHtml(b.pointe_par || '') + '</td><td>' + (b.recep_hors ? '<b>' + escapeHtml(b.recep_action || '?') + '</b>' : 'accepté') + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    const sgs = (D.surg || []).filter(function (x) { return x.site === s; });
    if (sgs.length) {
      h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Surgélateur</h2><table><thead><tr><th>Produit</th><th>Quantité</th><th>Mis le</th><th>Par</th><th>Sorti le</th><th>Par</th><th>Durée</th><th>T° à cœur</th><th>Action</th></tr></thead><tbody>'
        + sgs.map(function (x) { const trop = hySurgelTrop(x); return '<tr><td>' + escapeHtml(x.nom) + '</td><td>' + escapeHtml(x.quantite || '') + '</td><td>' + hyJM(new Date(x.entree_le)) + ' ' + hyHm(x.entree_le) + '</td><td>' + escapeHtml(x.entree_par || '') + '</td><td>' + (x.sortie_le ? hyJM(new Date(x.sortie_le)) + ' ' + hyHm(x.sortie_le) : '<b>pas sorti</b>') + '</td><td>' + escapeHtml(x.sortie_par || '') + '</td><td>' + (trop ? '<b>' : '') + hyDureeMs(hySurgelMs(x)) + (trop ? '</b>' : '') + '</td><td>' + (x.hors_norme ? '<b>' : '') + hyTemp(x.temp_coeur) + (x.hors_norme ? '</b>' : '') + '</td><td>' + escapeHtml(x.hors_norme ? (x.action || '?') : '') + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    const ou = D.ouv.filter(function (o) { return o.site === s && new Date(o.ouvert_le) >= lun && new Date(o.ouvert_le) < hyAdd(lun, 7); });
    if (ou.length) {
      h += '<h2 style="font-size:11pt;margin:3mm 0 1mm">Étiquettes (fabriqué, ouvert, décongelé…)</h2><table><thead><tr><th>Produit</th><th>État, le</th><th>Par</th><th>Jusqu\'au</th><th>Fin</th></tr></thead><tbody>'
        + ou.map(function (o) { return '<tr><td>' + escapeHtml(o.nom) + '</td><td>' + escapeHtml(hyEtatLib(o.action, true)) + ' ' + hyJM(new Date(o.ouvert_le)) + ' ' + hyHm(o.ouvert_le) + '</td><td>' + escapeHtml(o.par || '') + '</td><td>' + hyLimiteTxt(o) + '</td><td>' + (o.clos ? (o.clos === 'jete' ? 'jeté' : o.clos) + ' le ' + hyJM(new Date(o.clos_le)) : 'en cours') + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    h += '</div>';
  });
  return h + '</div>';
}
function hyAdminImprimer() { _printDocument(hyAdminRegistreHtml(), '@page { size: A4 landscape; margin: 10mm; }'); }

// Réglages
function hyAdminReglages() {
  const D = hyA.data, s = hyA.site;
  const apps = D.app.filter(function (a) { return a.site === s && a.actif !== false; });
  const taches = D.taches.filter(function (t) { return t.site === s && t.actif !== false; });
  const prods = D.prods.filter(function (p) { return p.actif !== false && (!p.site || p.site === s); });
  let h = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + HY_SITES.map(function (x) { return '<button class="hy-chip' + (x === s ? ' on' : '') + '" onclick="hyA.site=\'' + x + '\';renderHygieneAdmin()">' + escapeHtml(hySiteNom(x)) + '</button>'; }).join('') + '</div>';
  if (!apps.length && !taches.length) h += '<div class="hy-row" style="background:#FFF5DC"><div class="tx"><b>Rien de réglé pour ' + escapeHtml(hySiteNom(s)) + '.</b><span>Le modèle de départ pose 3 appareils, 8 tâches de nettoyage et des produits « entamé » courants. Tout se corrige ensuite (les vrais réglages viendront d\'Octopus).</span></div><button class="hy-btn p" onclick="hyAdminModele()">Charger le modèle de départ</button></div>';
  // appareils
  h += '<div class="hy-grp">🌡 Appareils · ' + escapeHtml(hySiteNom(s)) + '</div>';
  h += apps.map(function (a) {
    const id = escapeHtml(a.id);
    return '<div class="hy-row"><input class="hy-in" style="flex:2;min-width:160px" value="' + escapeHtml(a.nom) + '" onchange="hyAdminMaj(\'hy_appareils\',\'' + id + '\',{nom:this.value.trim()})">'
      + '<label style="font-size:13px;color:var(--grey-light)">min <input class="hy-in" style="width:70px" inputmode="decimal" value="' + (a.t_min == null ? '' : String(a.t_min).replace('.', ',')) + '" onchange="hyAdminMaj(\'hy_appareils\',\'' + id + '\',{t_min:hyNum(this.value)})"></label>'
      + '<label style="font-size:13px;color:var(--grey-light)">max <input class="hy-in" style="width:70px" inputmode="decimal" value="' + (a.t_max == null ? '' : String(a.t_max).replace('.', ',')) + '" onchange="hyAdminMaj(\'hy_appareils\',\'' + id + '\',{t_max:hyNum(this.value)})"></label>'
      + '<button class="hy-btn r" onclick="hyAdminRetirer(\'hy_appareils\',\'' + id + '\')">Retirer</button></div>';
  }).join('');
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="hy-btn" onclick="hyAdminAjouterAppareil(\'Frigo\',0,4)">+ Frigo (0 à +4)</button><button class="hy-btn" onclick="hyAdminAjouterAppareil(\'Vitrine réfrigérée\',0,4)">+ Vitrine (0 à +4)</button><button class="hy-btn" onclick="hyAdminAjouterAppareil(\'Congélateur\',null,-18)">+ Congélateur (−18 ou moins)</button></div>';
  // tâches
  h += '<div class="hy-grp">🧽 Nettoyage · ' + escapeHtml(hySiteNom(s)) + '</div>';
  h += taches.map(function (t) {
    const id = escapeHtml(t.id);
    return '<div class="hy-row"><input class="hy-in" style="flex:2;min-width:160px" value="' + escapeHtml(t.nom) + '" onchange="hyAdminMaj(\'hy_taches\',\'' + id + '\',{nom:this.value.trim()})">'
      + '<input class="hy-in" style="flex:2;min-width:140px" placeholder="Consigne (facultatif)" value="' + escapeHtml(t.consigne || '') + '" onchange="hyAdminMaj(\'hy_taches\',\'' + id + '\',{consigne:this.value.trim()||null})">'
      + '<select class="hy-in" onchange="hyAdminMaj(\'hy_taches\',\'' + id + '\',{frequence:this.value})">' + [['jour', 'Chaque jour'], ['semaine', 'Chaque semaine'], ['mois', 'Chaque mois']].map(function (f) { return '<option value="' + f[0] + '"' + ((t.frequence || 'jour') === f[0] ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select>'
      + (t.frequence === 'semaine' ? '<select class="hy-in" onchange="hyAdminMaj(\'hy_taches\',\'' + id + '\',{jour:this.value===\'\'?null:+this.value})"><option value="">dans la semaine</option>' + HY_JOURS.map(function (j, i) { return '<option value="' + i + '"' + (t.jour != null && +t.jour === i ? ' selected' : '') + '>le ' + j + '</option>'; }).join('') + '</select>' : '')
      + '<button class="hy-btn r" onclick="hyAdminRetirer(\'hy_taches\',\'' + id + '\')">Retirer</button></div>';
  }).join('');
  h += '<button class="hy-btn" onclick="hyAdminAjouterTache()">+ Tâche</button>';
  // produits
  h += '<div class="hy-grp">🏷 Étiquettes (vues à ' + escapeHtml(hySiteNom(s)) + ')</div>';
  h += '<p style="margin:0 0 8px;color:var(--grey-light);font-size:14px">Chaque produit a une famille et un ou plusieurs états (fabriqué, ouvert, décongelé, congelé, sous vide), chacun avec sa durée en jours ou en heures. Plusieurs états = l\'équipe choisit au moment d\'imprimer.</p>';
  h += hyFamillesDe(prods).map(function (g) {
    return '<div style="font-weight:700;margin:12px 0 4px">' + escapeHtml(g.nom) + '</div>' + g.prods.map(function (p) {
      const id = escapeHtml(p.id), E = hyEtatsDe(p);
      return '<div class="hy-row"><input class="hy-in" style="flex:2;min-width:160px" value="' + escapeHtml(p.nom) + '" onchange="hyAdminMaj(\'hy_produits\',\'' + id + '\',{nom:this.value.trim()})">'
        + '<select class="hy-in" onchange="hyAdminMaj(\'hy_produits\',\'' + id + '\',{metier:this.value||null})"><option value="">tous métiers</option>' + HY_METIERS.map(function (m) { return '<option value="' + m[0] + '"' + (p.metier === m[0] ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('') + '</select>'
        + '<select class="hy-in" onchange="hyAdminMaj(\'hy_produits\',\'' + id + '\',{famille:this.value})">' + HY_FAMILLES.map(function (f) { return '<option value="' + f[0] + '"' + (hyFamilleDe(p) === f[0] ? ' selected' : '') + '>' + escapeHtml(f[1]) + '</option>'; }).join('') + '</select>'
        + '<div style="display:flex;flex-direction:column;gap:4px;flex:3;min-width:260px">' + E.map(function (e, k) {
          return '<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap"><select class="hy-in" onchange="hyAdminEtat(\'' + id + '\',' + k + ',\'action\',this.value)">' + HY_ETATS.map(function (x) { return '<option value="' + x[0] + '"' + (e.action === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'
            + '<label style="font-size:13px;color:var(--grey-light)">+ <input class="hy-in" style="width:64px" inputmode="decimal" value="' + String(e.duree).replace('.', ',') + '" onchange="hyAdminEtat(\'' + id + '\',' + k + ',\'duree\',this.value)"></label>'
            + '<select class="hy-in" onchange="hyAdminEtat(\'' + id + '\',' + k + ',\'unite\',this.value)"><option value="j"' + (e.unite === 'j' ? ' selected' : '') + '>jour(s)</option><option value="h"' + (e.unite === 'h' ? ' selected' : '') + '>heure(s)</option></select>'
            + (E.length > 1 ? '<button class="hy-btn r" style="min-height:34px;padding:2px 10px" title="Retirer cet état" onclick="hyAdminEtat(\'' + id + '\',' + k + ',\'retirer\')">✕</button>' : '') + '</div>';
        }).join('') + '<button class="hy-btn" style="min-height:34px;padding:2px 10px;align-self:flex-start" onclick="hyAdminEtat(\'' + id + '\',-1,\'ajouter\')">+ état</button></div>'
        + '<select class="hy-in" onchange="hyAdminMaj(\'hy_produits\',\'' + id + '\',{site:this.value||null})"><option value="">tous les sites</option><option value="' + s + '"' + (p.site === s ? ' selected' : '') + '>' + escapeHtml(hySiteNom(s)) + ' seulement</option></select>'
        + '<button class="hy-btn r" onclick="hyAdminRetirer(\'hy_produits\',\'' + id + '\')">Retirer</button></div>';
    }).join('');
  }).join('');
  h += '<button class="hy-btn" onclick="hyAdminAjouterProduit()">+ Produit</button>';
  h += hyAdminSondesHtml(D, s, apps);
  // v20.384 — fournisseurs dont la livraison se contrôle à réception (tous les sites)
  const four = (D.four || []).filter(function (f) { return f.actif !== false; });
  h += '<div class="hy-grp">📦 Contrôle à réception · fournisseurs (tous les sites)</div>';
  h += '<p style="margin:0 0 8px;color:var(--grey-light);font-size:14px">Frais ou surgelé = le 📸 Bon demande la température, l\'état du camion et des emballages. « Les deux » = l\'équipe choisit à chaque livraison. Rien = pas de contrôle (farines, emballages…).</p>';
  h += four.length ? four.map(function (f) {
    const id = escapeHtml(f.id);
    return '<div class="hy-row"><div class="tx"><b>' + escapeHtml(f.nom) + '</b></div><select class="hy-in" onchange="hyAdminFroid(\'' + id + '\',this.value)">'
      + [['', 'Pas de contrôle'], ['frais', 'Frais (+4 °C max)'], ['surgele', 'Surgelé (−18 °C)'], ['mixte', 'Les deux']].map(function (o) { return '<option value="' + o[0] + '"' + ((f.controle_froid || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
  }).join('') : '<div style="color:var(--grey-light)">Aucun fournisseur (ils se créent dans Fiches → 🧾 Factures).</div>';
  return h;
}
// ---------------------------------------------------------------- v20.385 — sondes connectées (Shelly)
const HY_FN_SONDE = 'https://utavpdhphdztvrmzyeeo.supabase.co/functions/v1/sonde-releve';
function hyAdminSondesHtml(D, s, apps) {
  const cfg = D.cfg || {}, cle = cfg['sonde_cle_' + s];
  let h = '<div class="hy-grp">📡 Sondes connectées · ' + escapeHtml(hySiteNom(s)) + '</div>';
  if (!cle) return h + '<div style="color:var(--grey-light)">Pas encore installé (migration v20.385 à lancer).</div>';
  h += '<p style="margin:0 0 8px;color:var(--grey-light);font-size:14px">Chaque boîtier Shelly envoie ses sondes toutes les 5 minutes. 1) Brancher le boîtier et le relier au Wi-Fi (appli Shelly). 2) Dans la page du boîtier → Scripts → nouveau script : coller le programme, enregistrer, démarrer, cocher « au démarrage ». 3) Les sondes apparaissent ci-dessous : choisir l\'appareil de chacune. Un appareil relié n\'est plus noté à la main.</p>'
    + '<button class="hy-btn p" onclick="hyAdminCopierProgramme(\'' + s + '\')">📋 Copier le programme du boîtier (' + escapeHtml(hySiteNom(s)) + ')</button>';
  const so = (D.sondes || []).filter(function (x) { return x.site === s; }).sort(function (a, b) { return (a.boitier + a.capteur).localeCompare(b.boitier + b.capteur); });
  h += so.length ? so.map(function (x) {
    const lie = apps.find(function (a) { return a.sonde_boitier === x.boitier && +a.sonde_capteur === +x.capteur; });
    const min = x.vu_le ? Math.round((Date.now() - new Date(x.vu_le)) / 6e4) : null;
    return '<div class="hy-row"><div class="tx"><b>' + hyTemp(x.temp) + ' · sonde ' + x.capteur + '</b><span>boîtier ' + escapeHtml(x.boitier) + ' · ' + (min == null ? 'jamais vue' : min > HY_MUETTE_MIN ? '<b style="color:var(--red)">muette depuis ' + hyHm(x.vu_le) + '</b>' : 'vue il y a ' + min + ' min') + '</span></div>'
      + '<select class="hy-in" onchange="hyAdminLierSonde(\'' + escapeHtml(x.boitier) + '\',' + (+x.capteur) + ',this.value)"><option value="">— pas reliée —</option>'
      + apps.map(function (a) { return '<option value="' + escapeHtml(a.id) + '"' + (lie && lie.id === a.id ? ' selected' : '') + '>' + escapeHtml(a.nom) + (a.sonde_boitier && !(lie && lie.id === a.id) ? ' (a déjà une sonde)' : '') + '</option>'; }).join('') + '</select></div>';
  }).join('') : '<div style="color:var(--grey-light);margin-top:6px">Aucune sonde vue pour ce site. Elles apparaissent 5 minutes après le démarrage du programme.</div>';
  // alertes sur le téléphone (une fois pour tous les sites)
  h += '<div class="hy-grp">🔔 Alertes sur le téléphone (tous les sites)</div><p style="margin:0 0 8px;color:var(--grey-light);font-size:14px">Installer l\'appli gratuite <b>ntfy</b> (App Store / Play Store) → « + » → s\'abonner au sujet ci-dessous (serveur ntfy.sh). Toutes les personnes abonnées reçoivent les alertes : hors norme plus de '
    + escapeHtml(cfg.alerte_delai_min || '30') + ' min, sonde muette (coupure de courant ou d\'internet), retour à la normale. Ne donnez le sujet qu\'aux responsables.</p>'
    + '<div class="hy-row"><div class="tx"><b style="font-family:monospace;font-size:16px;user-select:all">' + escapeHtml(cfg.ntfy_topic || '') + '</b><span>sujet ntfy</span></div><button class="hy-btn" onclick="hyAdminCopier(hyA.data.cfg.ntfy_topic)">📋 Copier</button><button class="hy-btn p" onclick="hyAdminEssaiNtfy()">🔔 Alerte d\'essai</button></div>'
    + '<div class="hy-row"><label style="font-size:14px">Alerter après <input class="hy-in" style="width:60px" inputmode="numeric" value="' + escapeHtml(cfg.alerte_delai_min || '30') + '" onchange="hyAdminCfg(\'alerte_delai_min\',this.value)"> min hors norme</label>'
    + '<label style="font-size:14px">Sonde muette après <input class="hy-in" style="width:60px" inputmode="numeric" value="' + escapeHtml(cfg.muette_delai_min || '30') + '" onchange="hyAdminCfg(\'muette_delai_min\',this.value)"> min</label></div>';
  return h;
}
function hySondeProgramme(site, cle) {   // programme Shelly (scripts des boîtiers Gen2 et plus, sondes DS18B20 du module Add-on : 100 à 104)
  return '// Les Blés de Demain · ' + hySiteNom(site) + ' · envoie les sondes toutes les 5 minutes (v20.385)\n'
    + 'let URL = "' + HY_FN_SONDE + '";\nlet SITE = "' + site + '";\nlet CLE = "' + cle + '";\n'
    + 'function envoyer() {\n  let m = [];\n  for (let id = 100; id <= 104; id++) {\n    let s = Shelly.getComponentStatus("temperature", id);\n'
    + '    if (s && typeof s.tC === "number") m.push({ id: id, t: s.tC });\n  }\n  if (m.length === 0) return;\n'
    + '  let corps = JSON.stringify({ site: SITE, cle: CLE, boitier: Shelly.getDeviceInfo().id, mesures: m });\n'
    + '  Shelly.call("HTTP.POST", { url: URL, body: corps, content_type: "application/json", timeout: 20 }, function (r, err) {});\n}\n'
    + 'Timer.set(300000, true, envoyer);\nenvoyer();\n';
}
function hyAdminCopier(txt) {
  try { navigator.clipboard.writeText(txt).then(function () { showToast('Copié'); }, function () { prompt('Copier :', txt); }); } catch (e) { prompt('Copier :', txt); }
}
function hyAdminCopierProgramme(site) {
  const cle = (hyA.data.cfg || {})['sonde_cle_' + site]; if (!cle) return;
  hyAdminCopier(hySondeProgramme(site, cle));
}
async function hyAdminLierSonde(boitier, capteur, appId) {
  try {
    const avant = hyA.data.app.filter(function (a) { return a.sonde_boitier === boitier && +a.sonde_capteur === +capteur && a.id !== appId; });
    for (let i = 0; i < avant.length; i++) {
      const r = await supa.from('hy_appareils').update({ sonde_boitier: null, sonde_capteur: null }).eq('id', avant[i].id); if (r.error) throw r.error;
      avant[i].sonde_boitier = null; avant[i].sonde_capteur = null;
    }
    if (appId) {
      const r = await supa.from('hy_appareils').update({ sonde_boitier: boitier, sonde_capteur: +capteur }).eq('id', appId); if (r.error) throw r.error;
      const a = hyA.data.app.find(function (x) { return x.id === appId; }); if (a) { a.sonde_boitier = boitier; a.sonde_capteur = +capteur; }
    }
    showToast(appId ? 'Sonde reliée : plus de relevé à la main pour cet appareil' : 'Sonde déliée');
    renderHygieneAdmin();
  } catch (e) { showToast('Pas enregistré : ' + hyErr(e), 'error'); }
}
async function hyAdminCfg(cle, v) {
  const n = Math.max(5, Math.min(240, parseInt(v, 10) || 30));
  const r = await supa.from('hy_config').update({ valeur: String(n), maj_le: new Date().toISOString() }).eq('cle', cle);
  if (r.error) { showToast('Pas enregistré : ' + hyErr(r.error), 'error'); return; }
  hyA.data.cfg[cle] = String(n); showToast('Enregistré : ' + n + ' min');
}
async function hyAdminEssaiNtfy() {
  const t = (hyA.data.cfg || {}).ntfy_topic; if (!t) return;
  try {
    const r = await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: t, title: 'Les Blés de Demain · alerte d\'essai', message: 'Si vous lisez ceci, les alertes des sondes arriveront sur ce téléphone.', priority: 4, tags: ['white_check_mark'] }) });
    showToast(r.ok ? 'Alerte d\'essai envoyée : regardez le téléphone' : 'Envoi refusé (' + r.status + ')', r.ok ? '' : 'error');
  } catch (e) { showToast('Envoi impossible : ' + (e.message || e), 'error'); }
}
async function hyAdminFroid(id, v) {
  const r = await supa.from('ach_fournisseurs').update({ controle_froid: v || null }).eq('id', id);
  if (r.error) { showToast(/controle_froid|column/i.test(r.error.message || '') ? 'Pas encore installé : migration v20.384 à lancer' : 'Pas enregistré : ' + hyErr(r.error), 'error'); return; }
  const f = (hyA.data.four || []).find(function (x) { return x.id === id; }); if (f) f.controle_froid = v || null;
  showToast('Enregistré');
}
function hyNum(v) { v = String(v || '').trim().replace(',', '.').replace('−', '-'); if (!v) return null; const n = parseFloat(v); return isFinite(n) ? n : null; }
function hyTableData(t) { return { hy_appareils: 'app', hy_taches: 'taches', hy_produits: 'prods' }[t]; }
async function hyAdminMaj(table, id, patch) {
  const r = await supa.from(table).update(patch).eq('id', id);
  if (r.error) { showToast(hyErr(r.error), 'error'); return; }
  const x = hyA.data[hyTableData(table)].find(function (y) { return y.id === id; }); if (x) Object.assign(x, patch);
  showToast('Enregistré', 'success'); renderHygieneAdmin();
}
async function hyAdminRetirer(table, id) {   // retiré = plus affiché, l'historique du registre reste
  await hyAdminMaj(table, id, { actif: false });
}
async function hyAdminInserer(table, rows) {
  const r = await supa.from(table).insert(rows).select();
  if (r.error) { showToast(hyErr(r.error), 'error'); return false; }
  hyA.data[hyTableData(table)] = hyA.data[hyTableData(table)].concat(r.data || rows);
  return true;
}
function hyOrdre(list) { return list.reduce(function (m, x) { return Math.max(m, +x.ordre || 0); }, 0) + 1; }
async function hyAdminAjouterAppareil(nom, min, max) {
  const n = hyA.data.app.filter(function (a) { return a.site === hyA.site && a.actif !== false && a.nom.indexOf(nom) === 0; }).length;
  if (await hyAdminInserer('hy_appareils', [{ id: hyId('hya'), site: hyA.site, nom: nom + (n ? ' ' + (n + 1) : ''), t_min: min, t_max: max, mode: 'main', ordre: hyOrdre(hyA.data.app), actif: true }])) renderHygieneAdmin();
}
async function hyAdminAjouterTache() {
  if (await hyAdminInserer('hy_taches', [{ id: hyId('hyt'), site: hyA.site, nom: 'Nouvelle tâche', frequence: 'jour', ordre: hyOrdre(hyA.data.taches), actif: true }])) renderHygieneAdmin();
}
// v20.404 — un état d'un produit changé dans les réglages (jours = durée du premier état, pour les anciens écrans)
async function hyAdminEtat(id, k, champ, v) {
  const p = hyA.data.prods.find(function (x) { return x.id === id; }); if (!p) return;
  const E = hyEtatsDe(p);
  if (champ === 'ajouter') { const used = E.map(function (e) { return e.action; }); const a = (HY_ETATS.find(function (x) { return used.indexOf(x[0]) === -1; }) || HY_ETATS[1])[0]; E.push({ action: a, duree: a === 'congele' ? 90 : 1, unite: 'j' }); }
  else if (champ === 'retirer') { if (E.length > 1) E.splice(k, 1); }
  else if (E[k]) { E[k][champ] = champ === 'duree' ? Math.max(0, parseFloat(String(v).replace(',', '.')) || 0) : v; }
  const e0 = E[0];
  await hyAdminMaj('hy_produits', id, { etats: E, jours: e0.unite === 'h' ? Math.ceil(e0.duree / 24) : Math.round(e0.duree) });
}
async function hyAdminAjouterProduit() {
  if (await hyAdminInserer('hy_produits', [{ id: hyId('hyp'), site: null, nom: 'Nouveau produit', jours: 3, ordre: hyOrdre(hyA.data.prods), actif: true }])) renderHygieneAdmin();
}
// modèle de départ (à corriger : les vrais réglages viendront d'Octopus)
const HY_MODELE = {
  app: [['Chambre froide', 0, 4], ['Vitrine réfrigérée', 0, 4], ['Congélateur', null, -18]],
  taches: [['Plans de travail et tables', 'Après chaque production', 'jour'], ['Matériel : trancheuse, batteur, couteaux', 'Le soir', 'jour'], ['Vitrines', 'Avant l\'ouverture', 'jour'],
    ['Sols', 'Le soir', 'jour'], ['Poubelles vidées et lavées', 'Le soir', 'jour'], ['Chambre froide et frigos : étagères, joints', '', 'semaine', 0],
    ['Fours, chariots et grilles', '', 'semaine', 4], ['Hotte, filtres, murs et plafonds', '', 'mois']],
  prods: [['Crème liquide', 3, 'cremerie', 'ouvert'], ['Lait', 3, 'cremerie', 'ouvert'], ['Coulis de fruits', 3, 'pates', 'fabrique'], ['Crème pâtissière maison', 2, 'pates', 'fabrique'], ['Œufs liquides', 2, 'cremerie', 'ouvert'], ['Mascarpone', 3, 'cremerie', 'ouvert'], ['Jambon entamé', 3, 'traiteur', 'ouvert'], ['Fromage râpé', 5, 'fromages', 'ouvert']],
};
async function hyAdminModele() {
  const s = hyA.site, o = hyOrdre(hyA.data.app), ot = hyOrdre(hyA.data.taches);
  const ok1 = await hyAdminInserer('hy_appareils', HY_MODELE.app.map(function (a, i) { return { id: hyId('hya') + i, site: s, nom: a[0], t_min: a[1], t_max: a[2], mode: 'main', ordre: o + i, actif: true }; }));
  const ok2 = ok1 && await hyAdminInserer('hy_taches', HY_MODELE.taches.map(function (t, i) { return { id: hyId('hyt') + i, site: s, nom: t[0], consigne: t[1] || null, frequence: t[2], jour: t[3] == null ? null : t[3], ordre: ot + i, actif: true }; }));
  if (ok2 && !hyA.data.prods.some(function (p) { return p.actif !== false && !p.site; })) {
    const op = hyOrdre(hyA.data.prods);
    await hyAdminInserer('hy_produits', HY_MODELE.prods.map(function (p, i) { return { id: hyId('hyp') + i, site: null, nom: p[0], jours: p[1], famille: p[2], etats: [{ action: p[3], duree: p[1], unite: 'j' }], ordre: op + i, actif: true }; }));
  }
  if (ok2) showToast('Modèle chargé pour ' + hySiteNom(s) + ' : à corriger', 'success');
  renderHygieneAdmin();
}
