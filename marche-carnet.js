// v20.417 — 📷 Commandes clients des marchés lues sur la photo du carnet (Phil, 17/12/2026, « façon A »)
// L'équipe garde son carnet papier. Une photo de la page → la fonction serveur lire-facture ({ carnet: true }) lit
// « client : produits + BC / PTC / (T) tranché » → l'équipe vérifie et corrige à l'écran → ✓ Valider.
// Les commandes vont dans marche_commandes (une ligne par produit et par client, PAS de téléphone) ; les cases
// Cmd / Cmd 🔪 du Tableau marché (+ BC / PTC des commandes) deviennent la SOMME de ces lignes pour chaque produit qui
// en a (elles ne se tapent plus à la main) : la production lit toujours market_entries, rien n'est compté deux fois.
// Chargé par index-cloud-test.html (marche-carnet.js?v=…). Dépend de ses fonctions : supa, products, marketEntriesData…

let marcheCmd = { list: [], ready: null, market: null, date: null };   // ready : null = pas encore su, false = migration v20.417 pas lancée
let marcheCmdOuvert = false;    // bloc « Commandes clients » du Tableau marché
let mcEd = null;                // éditeur : { mode: 'photo'|'main'|'edit', clients: [...], lectures, erreurs, busy }

function mcNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function mcId() { return 'mc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
function mcProd(pid) { return (products || []).find(function(p) { return p.id === pid; }) || null; }
function mcNomProd(pid) { const p = mcProd(pid); return p ? p.name : pid; }

async function marcheCmdCharger(mid, date) {
  marcheCmd.market = mid; marcheCmd.date = date;
  try {
    const r = await supa.from('marche_commandes').select('*').eq('tenant_id', TENANT_ID).eq('market_id', mid).eq('service_date', date)
      .order('client', { ascending: true }).order('position', { ascending: true });
    if (r.error) { marcheCmd.ready = false; marcheCmd.list = []; return; }
    marcheCmd.ready = true; marcheCmd.list = r.data || [];
  } catch (e) { marcheCmd.ready = false; marcheCmd.list = []; }
}
// Les commandes d'un jour (lecture seule, pour la feuille de marché) : { pid: [{client, qty, tranche, cuisson, note}] }
async function marcheCmdParProduit(mid, date) {
  const out = {};
  try {
    const r = await supa.from('marche_commandes').select('*').eq('tenant_id', TENANT_ID).eq('market_id', mid).eq('service_date', date).order('client', { ascending: true });
    if (r.error) return out;
    (r.data || []).forEach(function(l) { if (!l.product_id) return; (out[l.product_id] = out[l.product_id] || []).push(l); });
  } catch (e) {}
  return out;
}
// Le produit a-t-il des commandes du carnet ce jour-là ? (alors ses cases Cmd / Cmd 🔪 ne se tapent plus)
function marcheCmdVerrou(pid) {
  return marcheCmd.ready && marcheCmd.market === currentMarketId && marcheCmd.date === currentMarketDate
    && marcheCmd.list.some(function(l) { return l.product_id === pid; });
}
// Somme des commandes d'un produit → { commande, commande_tranchee, cuCmd:{bc,ptc}, cuTr:{bc,ptc} }
function marcheCmdSomme(pid, list) {
  const s = { commande: 0, commande_tranchee: 0, cuCmd: { bc: 0, ptc: 0 }, cuTr: { bc: 0, ptc: 0 } };
  (list || marcheCmd.list).forEach(function(l) {
    if (l.product_id !== pid) return;
    const q = +l.qty || 0;
    if (l.tranche) { s.commande_tranchee += q; if (l.cuisson) s.cuTr[l.cuisson] += q; }
    else { s.commande += q; if (l.cuisson) s.cuCmd[l.cuisson] += q; }
  });
  return s;
}
// Recopie les sommes dans le Tableau marché (market_entries) pour ces produits
async function marcheCmdAppliquer(pids) {
  for (const pid of pids) {
    const s = marcheCmdSomme(pid);
    const m = marketEntriesData[pid] = marketEntriesData[pid] || { marche: '', commande: '', commande_tranchee: '', pertes: '', product_notes: '' };
    m.commande = s.commande ? String(s.commande).replace('.', ',') : '';
    m.commande_tranchee = s.commande_tranchee ? String(s.commande_tranchee).replace('.', ',') : '';
    const cu = Object.assign({}, m.cuisson || {});
    if (s.cuCmd.bc || s.cuCmd.ptc) cu.commande = s.cuCmd; else delete cu.commande;
    if (s.cuTr.bc || s.cuTr.ptc) cu.commande_tranchee = s.cuTr; else delete cu.commande_tranchee;
    m.cuisson = Object.keys(cu).length ? cu : null;
    await upsertMarketEntry(pid);
  }
}

// ---------- Bloc « 🧾 Commandes clients » du Tableau marché ----------
function marcheCmdBlocHtml() {
  if (marcheCmd.ready === false) return '<div class="mc-bloc"><div class="mc-head"><b>🧾 Commandes clients</b></div>'
    + '<div class="pn-warn">⚠️ La mise à jour de la base (migration v20.417) n\'est pas encore lancée : la photo du carnet n\'est pas encore possible.</div></div>';
  const parClient = mcGrouper(marcheCmd.list);
  const nb = parClient.length;
  let h = '<div class="mc-bloc' + (marcheCmdOuvert ? ' open' : '') + '"><div class="mc-head">'
    + '<button type="button" class="mc-toggle" onclick="marcheCmdToggle()"><b>🧾 Commandes clients</b> · ' + (nb ? nb + ' client' + (nb > 1 ? 's' : '') : 'aucune') + ' <span>' + (marcheCmdOuvert ? '▲' : '▼') + '</span></button>'
    + '<label class="btn-gold-sm mc-photo">📷 Photo du carnet<input type="file" accept="image/*,.heic,.heif,application/pdf" multiple style="display:none" onchange="marcheCmdPhoto(this)"></label>'
    + '<button type="button" class="btn-grey-sm" onclick="marcheCmdMain()">✏️ À la main</button>'
    + (nb ? '<button type="button" class="btn-gold-sm" onclick="openMarcheRecap()">📋 Récap · tickets</button>' : '') + '</div>';
  if (nb) h += '<div class="mc-hint">Les cases <b>Cmd</b> et <b>Cmd 🔪</b> des produits commandés se remplissent toutes seules d\'après ces commandes.</div>';
  if (!marcheCmdOuvert || !nb) return h + '</div>';
  h += '<div class="mc-liste">';
  parClient.forEach(function(c) {
    h += '<div class="mc-client"><div class="mc-client-nom">' + escapeHtml(c.client)
      + '<button type="button" class="mc-mini" onclick="marcheCmdEditer(\'' + escapeHtml(c.cle) + '\')">✏️</button>'
      + '<button type="button" class="mc-mini" onclick="marcheCmdSupprimer(\'' + escapeHtml(c.cle) + '\')">🗑</button></div>'
      + '<div class="mc-client-l">' + c.lignes.map(mcLigneTxt).join('<br>') + '</div></div>';
  });
  return h + '</div></div>';
}
function mcGrouper(list) {
  const m = {}, ordre = [];
  (list || []).forEach(function(l) { const k = mcNorm(l.client); if (!m[k]) { m[k] = { cle: k, client: l.client, lignes: [] }; ordre.push(k); } m[k].lignes.push(l); });
  return ordre.map(function(k) { return m[k]; });
}
function mcLigneTxt(l) {
  return '<b>' + formatQty(+l.qty || 0) + '</b> ' + escapeHtml(l.product_id ? mcNomProd(l.product_id) : (l.libelle || '?'))
    + (l.tranche ? ' <span class="mc-tag tr">🔪 tranché</span>' : '')
    + (l.cuisson ? ' <span class="mf-chip ' + l.cuisson + '">' + l.cuisson.toUpperCase() + '</span>' : '')
    + (l.note ? ' <span class="mc-note">' + escapeHtml(l.note) + '</span>' : '');
}
function marcheCmdToggle() { marcheCmdOuvert = !marcheCmdOuvert; renderMarket(); }

// ---------- Photo → lecture ----------
// v20.459 (Phil, 30/12 : « pas pratique ») : pages lues ensemble, photo affichée à côté, 🔄 Relire sans reprendre la photo.
async function marcheCmdPhoto(input) {
  const files = Array.prototype.slice.call(input.files || []); input.value = '';
  if (!files.length) return;
  const ed = mcEd = { mode: 'photo', clients: [], erreurs: [], remarques: [], page: 0, zoom: 1,
    pages: files.map(function(f) { return { file: f, blob: null, url: null, pdf: false, etat: 'lecture', erreur: null, remarques: [] }; }) };
  mcProgres(ed);
  const lus = await Promise.all(ed.pages.map(function(p, i) { return mcLirePage(ed, i); }));
  if (mcEd !== ed) return mcLiberer(ed);   // fermé pendant la lecture
  ed.clients = [].concat.apply([], lus);
  if (!ed.clients.length) ed.clients.push({ client: '', lignes: [mcLigneVide()], choix: 'remplacer' });
  const rate = ed.pages.findIndex(function(p) { return p.etat === 'erreur'; });
  if (rate !== -1) ed.page = rate;
  ed.busy = null; mcRender();
}
function mcProgres(ed) {
  const n = ed.pages.length, faits = ed.pages.filter(function(p) { return p.etat !== 'lecture'; }).length;
  ed.busy = '📖 Lecture du carnet' + (n > 1 ? ' : ' + faits + ' page' + (faits > 1 ? 's' : '') + ' sur ' + n : '') + '… (une demi-minute environ)';
  if (mcEd === ed) mcRender();
}
// Lit une page → ses clients (vide si la lecture a raté : l'erreur est gardée sur la page)
async function mcLirePage(ed, i) {
  const p = ed.pages[i], date = currentMarketDate;
  p.etat = 'lecture'; p.erreur = null; p.remarques = [];
  const clients = [];
  try {
    if (!p.blob) { p.blob = await blReduire(p.file); p.pdf = /pdf/i.test(p.blob.type); p.url = URL.createObjectURL(p.blob); }
    const r = await supa.functions.invoke('lire-facture', { body: { carnet: true, fichier: await blB64(p.blob), mimeType: p.pdf ? 'application/pdf' : 'image/jpeg',
      produits: mcProduitsLecture(), marche: BOUTIQUE_NAMES[currentMarketId] || currentMarketId, date: date } });
    const dt = r.data || {};
    if (!dt.ok) {
      let msg = dt.error || '';
      if (!msg && r.error && r.error.context && r.error.context.json) { try { msg = (await r.error.context.json()).error; } catch (e) {} }
      throw new Error(msg || (r.error && r.error.message) || 'lecture impossible');
    }
    const lec = dt.lecture || {};
    if (lec.remarques) p.remarques.push(lec.remarques);
    if (lec.date_lue && lec.date_lue !== date) p.remarques.push('La page est datée du ' + lec.date_lue.split('-').reverse().join('/') + ' : vérifie que c\'est bien pour ce marché.');
    (lec.clients || []).forEach(function(c) {
      const lignes = (c.lignes || []).map(function(x) {
        const pid = x.produit_id && mcProd(x.produit_id) ? x.produit_id : null;
        return { product_id: pid, libelle: x.texte || '', qty: x.qte != null && +x.qte > 0 ? +x.qte : 1, tranche: !!x.tranche,
          cuisson: x.cuisson === 'bc' || x.cuisson === 'ptc' ? x.cuisson : null, note: mcNotePoids(x.note, x.texte, pid), doute: x.confiance === 'basse' || !pid };
      });
      if (c.client || lignes.length) clients.push({ client: c.client || '', lignes: lignes, choix: 'remplacer', page: i });
    });
    p.etat = 'ok';
    if (!clients.length) p.remarques.push('Aucune commande trouvée sur cette page.');
  } catch (e) { p.etat = 'erreur'; p.erreur = mcErreurTxt(e && e.message); }
  if (ed.busy) mcProgres(ed);
  return clients;
}
// Un poids écrit au carnet (« mathis 1kg ») ne se perd jamais : ni dans le nom de la fiche, ni dans la précision → on l'ajoute
function mcNotePoids(note, texte, pid) {
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr)(?![a-zà-ÿ])/i.exec(texte || ''); note = note || '';
  if (!m) return note;
  const g = function(n, u) { return Math.round(parseFloat(n.replace(',', '.')) * (/kg/i.test(u) ? 1000 : 1)); }, poids = g(m[1], m[2]);
  const dit = function(t) { let r, re = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr)(?![a-zà-ÿ])/gi; while ((r = re.exec(t))) if (g(r[1], r[2]) === poids) return true; return false; };
  if (dit(note) || (pid && dit(mcNomProd(pid)))) return note;
  const txt = m[1].replace('.', ',') + (/kg/i.test(m[2]) ? ' kg' : ' g');
  return note ? txt + ' · ' + note : txt;
}
// Le message technique du service → ce que l'équipe doit faire
function mcErreurTxt(m) {
  m = String(m || '');
  if (/could not process image|media_processing/i.test(m)) return 'la photo n\'a pas pu être ouverte, reprends-la';
  if (/credit balance|usage limit|billing/i.test(m)) return 'le compte de lecture est épuisé, préviens Phil';
  if (/overloaded|rate.?limit|\b(429|529|503)\b/i.test(m)) return 'le service de lecture est débordé, réessaie dans une minute';
  if (/failed to (fetch|send)|network|load failed/i.test(m)) return 'pas de réponse, vérifie la connexion internet';
  return m || 'lecture impossible';
}
async function mcRelire(i) {
  const ed = mcEd; if (!ed || !ed.pages || ed.busy) return;
  const p = ed.pages[i];
  if (p.etat === 'ok' && !confirm('Relire cette page ? Les corrections faites sur ses clients seront perdues.')) return;
  ed.page = i; p.etat = 'lecture'; ed.busy = '📖 Nouvelle lecture…'; mcRender();
  const lus = await mcLirePage(ed, i);
  if (mcEd !== ed) return mcLiberer(ed);
  if (p.etat === 'ok') {
    const vide = function(c) { return !String(c.client || '').trim() && c.lignes.every(function(l) { return !l.product_id && !l.libelle; }); };
    const autres = ed.clients.filter(function(c) { return c.page !== i && !vide(c); });
    let k = autres.findIndex(function(c) { return c.page == null || c.page > i; }); if (k === -1) k = autres.length;
    autres.splice.apply(autres, [k, 0].concat(lus));
    ed.clients = autres.length ? autres : [{ client: '', lignes: [mcLigneVide()], choix: 'remplacer' }];
  }
  ed.busy = null; mcRender();
}
function mcLiberer(ed) { ((ed && ed.pages) || []).forEach(function(p) { if (p.url) { URL.revokeObjectURL(p.url); p.url = null; } }); }
function mcVoirPage(i) { mcEd.page = i; mcRender(); const v = document.querySelector('#mc-ov .mc-ph-vue'); if (v) { v.scrollTop = 0; v.scrollLeft = 0; } }
function mcZoom(d) {
  mcEd.zoom = Math.min(4, Math.max(1, (mcEd.zoom || 1) + d));
  const im = document.querySelector('#mc-ov .mc-ph-vue img'); if (im) im.style.width = mcEd.zoom * 100 + '%';
}
function mcPhotoHtml() {
  const i = mcEd.page || 0, p = mcEd.pages[i];
  return '<div class="mc-ph"><div class="mc-ph-bar">'
    + (mcEd.pages.length > 1 ? mcEd.pages.map(function(x, k) { return '<button type="button" class="mc-opt' + (k === i ? ' on' : '') + '" onclick="mcVoirPage(' + k + ')">' + (x.etat === 'erreur' ? '⚠️ ' : '') + 'Page ' + (k + 1) + '</button>'; }).join('') : '<b>📷 Le carnet</b>')
    + '<span class="sp"></span>' + (p.pdf || !p.url ? '' : '<button type="button" class="mc-mini" title="Réduire" onclick="mcZoom(-0.5)">➖</button><button type="button" class="mc-mini" title="Agrandir" onclick="mcZoom(0.5)">➕</button>')
    + '<button type="button" class="mc-mini" onclick="mcRelire(' + i + ')">🔄 Relire</button></div>'
    + '<div class="mc-ph-vue">' + (!p.url ? '<div class="mc-hint" style="padding:14px">Photo pas affichable.</div>'
      : p.pdf ? '<iframe src="' + p.url + '" title="Page du carnet"></iframe>' : '<img alt="Page du carnet" src="' + p.url + '" style="width:' + (mcEd.zoom || 1) * 100 + '%">') + '</div></div>';
}
// Produits envoyés à la lecture : ceux du marché, puis tous les autres produits vendus (signalés), sans doublon de nom
function mcProduitsLecture() {
  const du = mcProduitsMarche(), noms = {}, out = du.map(function(p) { noms[mcNorm(p.name)] = 1; return { id: p.id, nom: p.name }; });
  (products || []).forEach(function(p) {
    const n = mcNorm(p.name);
    if (noms[n] || p.actif === false || p.usage === 'reappro' || /surgel/.test(n)) return;
    noms[n] = 1; out.push({ id: p.id, nom: p.name, note: 'pas vendu d\'habitude sur ce marché : seulement si aucun autre ne correspond' });
  });
  return out;
}
function mcLigneVide() { return { product_id: null, libelle: '', qty: 1, tranche: false, cuisson: null, note: '', doute: false }; }
function marcheCmdMain() { mcEd = { mode: 'main', clients: [{ client: '', lignes: [mcLigneVide()], choix: 'remplacer' }], erreurs: [], remarques: [] }; mcRender(); }
function marcheCmdEditer(cle) {
  const c = mcGrouper(marcheCmd.list).find(function(x) { return x.cle === cle; }); if (!c) return;
  mcEd = { mode: 'edit', cleOrig: cle, erreurs: [], remarques: [], clients: [{ client: c.client, choix: 'remplacer',
    lignes: c.lignes.map(function(l) { return { product_id: l.product_id, libelle: l.libelle || '', qty: +l.qty || 1, tranche: !!l.tranche, cuisson: l.cuisson || null, note: l.note || '', doute: false }; }) }] };
  mcRender();
}
async function marcheCmdSupprimer(cle) {
  const c = mcGrouper(marcheCmd.list).find(function(x) { return x.cle === cle; }); if (!c) return;
  if (!confirm('Supprimer la commande de ' + c.client + ' ? Les cases Cmd du Tableau marché seront recalculées.')) return;
  const ids = c.lignes.map(function(l) { return l.id; });
  const pids = c.lignes.map(function(l) { return l.product_id; }).filter(Boolean);
  setSyncStatus('syncing');
  const r = await supa.from('marche_commandes').delete().in('id', ids);
  if (r.error) { setSyncStatus('error'); showToast(r.error.message, 'error'); return; }
  marcheCmd.list = marcheCmd.list.filter(function(l) { return ids.indexOf(l.id) === -1; });
  await marcheCmdAppliquer(Array.from(new Set(pids)));
  showToast('Commande de ' + c.client + ' supprimée', 'ok');
  renderMarket();
}

// Produits proposés : ceux du marché affiché, puis les autres
function mcProduitsMarche() {
  const regle = marketListeReglee(currentMarketId);
  return (products || []).filter(function(p) { return !regle || marketProduitChoisi(p, currentMarketId) || marcheNum((marketEntriesData[p.id] || {}).marche) > 0; });
}
function mcSelectHtml(ci, li, pid) {
  const du = mcProduitsMarche(), ids = du.map(function(p) { return p.id; });
  const autres = (products || []).filter(function(p) { return ids.indexOf(p.id) === -1; });
  const opt = function(p) { return '<option value="' + escapeHtml(p.id) + '"' + (p.id === pid ? ' selected' : '') + '>' + escapeHtml(p.name) + '</option>'; };
  return '<select class="mc-sel' + (pid ? '' : ' vide') + '" onchange="mcSet(' + ci + ',' + li + ',\'product_id\',this.value||null)">'
    + '<option value="">— choisir le produit —</option><optgroup label="Produits du marché">' + du.map(opt).join('') + '</optgroup>'
    + (autres.length ? '<optgroup label="Autres produits">' + autres.map(opt).join('') + '</optgroup>' : '') + '</select>';
}

// ---------- Éditeur (vérifier avant d'enregistrer) ----------
function mcRender() {
  let ov = document.getElementById('mc-ov');
  if (!mcEd) { if (ov) ov.remove(); return; }
  if (!ov) { ov = document.createElement('div'); ov.id = 'mc-ov'; ov.className = 'mc-ov'; document.body.appendChild(ov); }
  const titre = mcEd.mode === 'photo' ? '📷 Commandes lues sur le carnet' : (mcEd.mode === 'edit' ? '✏️ Modifier la commande' : '✏️ Commande à la main');
  const vueAv = ov.querySelector('.mc-ph-vue'), pos = vueAv ? [vueAv.scrollTop, vueAv.scrollLeft] : null;
  const photo = !!(mcEd.pages && !mcEd.busy);
  let h = '<div class="mc-ed' + (photo ? ' avec-photo' : '') + '"><div class="mc-ed-head"><h2>' + titre + '</h2><span>' + escapeHtml(BOUTIQUE_NAMES[currentMarketId] || '') + ' · ' + escapeHtml(formatDateFr(currentMarketDate)) + '</span></div>';
  if (mcEd.busy) { ov.innerHTML = h + '<div class="loading">' + escapeHtml(mcEd.busy) + '</div><div class="mc-foot"><button type="button" class="btn-grey" onclick="mcFermer()">Annuler</button></div></div>'; return; }
  mcEd.erreurs.forEach(function(e) { h += '<div class="pn-warn">⚠️ ' + escapeHtml(e) + ' — tape les commandes à la main ou reprends la photo.</div>'; });
  (mcEd.pages || []).forEach(function(p, i) {
    const n = mcEd.pages.length > 1 ? 'Page ' + (i + 1) + ' : ' : '';
    if (p.etat === 'erreur') h += '<div class="pn-warn">⚠️ ' + escapeHtml(n + p.erreur) + '. <button type="button" class="btn-gold-sm" onclick="mcRelire(' + i + ')">🔄 Relire</button> ou tape les commandes à la main.</div>';
    p.remarques.forEach(function(e) { h += '<div class="pn-info">📝 ' + escapeHtml(n + e) + '</div>'; });
  });
  mcEd.remarques.forEach(function(e) { h += '<div class="pn-info">📝 ' + escapeHtml(e) + '</div>'; });
  if (mcEd.mode === 'photo') h += '<div class="mc-hint">Vérifie chaque client. En <b style="color:var(--orange)">orange</b> : mal lu ou produit à choisir. Rien n\'est enregistré avant « ✓ Valider ».</div>';
  if (photo) h += '<div class="mc-cols">' + mcPhotoHtml() + '<div class="mc-droite">';
  const exist = mcGrouper(marcheCmd.list);
  mcEd.clients.forEach(function(c, ci) {
    const deja = mcEd.mode !== 'edit' && c.client ? exist.find(function(x) { return x.cle === mcNorm(c.client); }) : null;
    h += '<div class="mc-card' + (deja ? ' deja' : '') + '"><div class="mc-card-head"><input type="text" class="mc-nom" placeholder="Nom du client" value="' + escapeHtml(c.client) + '" oninput="mcSetNom(' + ci + ',this.value)">'
      + (photo && mcEd.pages.length > 1 && c.page != null ? '<button type="button" class="mc-pg" onclick="mcVoirPage(' + c.page + ')">page ' + (c.page + 1) + '</button>' : '')
      + '<button type="button" class="mc-mini" title="Retirer ce client" onclick="mcRetirerClient(' + ci + ')">✕</button></div>';
    if (deja) h += '<div class="mc-deja">Déjà enregistré ce jour-là : ' + deja.lignes.map(function(l) { return formatQty(+l.qty || 0) + ' ' + escapeHtml(l.product_id ? mcNomProd(l.product_id) : (l.libelle || '?')); }).join(', ')
      + '<div><button type="button" class="mc-opt' + (c.choix === 'remplacer' ? ' on' : '') + '" onclick="mcChoix(' + ci + ',\'remplacer\')">Remplacer par celle-ci</button>'
      + '<button type="button" class="mc-opt' + (c.choix === 'ajouter' ? ' on' : '') + '" onclick="mcChoix(' + ci + ',\'ajouter\')">Ajouter en plus</button>'
      + '<button type="button" class="mc-opt' + (c.choix === 'ignorer' ? ' on' : '') + '" onclick="mcChoix(' + ci + ',\'ignorer\')">Garder l\'ancienne</button></div></div>';
    c.lignes.forEach(function(l, li) {
      h += '<div class="mc-l' + (l.doute || !l.product_id ? ' doute' : '') + '">'
        + (l.libelle && mcEd.mode === 'photo' ? '<div class="mc-lu">carnet : « ' + escapeHtml(l.libelle) + ' »</div>' : '')
        + '<div class="mc-l-row">' + mcSelectHtml(ci, li, l.product_id)
        + '<span class="mc-q"><button type="button" onclick="mcQte(' + ci + ',' + li + ',-1)">−</button><b>' + formatQty(l.qty) + '</b><button type="button" onclick="mcQte(' + ci + ',' + li + ',1)">+</button></span>'
        + '<button type="button" class="mc-opt' + (l.tranche ? ' on tr' : '') + '" onclick="mcSet(' + ci + ',' + li + ',\'tranche\',' + !l.tranche + ')">🔪 Tranché</button>'
        + '<button type="button" class="mc-opt' + (l.cuisson === 'bc' ? ' on bc' : '') + '" onclick="mcSet(' + ci + ',' + li + ',\'cuisson\',' + (l.cuisson === 'bc' ? 'null' : '\'bc\'') + ')">BC</button>'
        + '<button type="button" class="mc-opt' + (l.cuisson === 'ptc' ? ' on ptc' : '') + '" onclick="mcSet(' + ci + ',' + li + ',\'cuisson\',' + (l.cuisson === 'ptc' ? 'null' : '\'ptc\'') + ')">PTC</button>'
        + '<input type="text" class="mc-noteIn" placeholder="précision (7 cm, entier…)" value="' + escapeHtml(l.note || '') + '" oninput="mcSetNote(' + ci + ',' + li + ',this.value)">'
        + '<button type="button" class="mc-mini" title="Retirer ce produit" onclick="mcRetirerLigne(' + ci + ',' + li + ')">✕</button></div></div>';
    });
    h += '<button type="button" class="mc-add" onclick="mcAjouterLigne(' + ci + ')">+ un produit</button></div>';
  });
  if (mcEd.mode !== 'edit') h += '<button type="button" class="mc-add mc-add-c" onclick="mcAjouterClient()">+ un client</button>';
  // Ce qui change dans le Tableau marché
  const ch = mcChangements();
  if (ch.length) h += '<div class="mc-chg"><b>Ce qui change dans le Tableau marché :</b>' + ch.map(function(x) { return '<div>' + escapeHtml(x) + '</div>'; }).join('') + '</div>';
  const pb = mcProbleme();
  h += '<div class="mc-foot">' + (pb ? '<div class="mc-pb">' + escapeHtml(pb) + '</div>' : '')
    + '<button type="button" class="btn-grey" onclick="mcFermer()">Annuler</button>'
    + '<button type="button" class="btn-gold" ' + (pb || mcEd.saving ? 'disabled' : '') + ' onclick="mcValider()">' + (mcEd.saving ? '⏳ Enregistrement…' : '✓ Valider') + '</button></div></div>';
  if (photo) h = h.replace(/<\/div>$/, '</div></div></div>');
  ov.innerHTML = h;
  const vue = ov.querySelector('.mc-ph-vue'); if (vue && pos) { vue.scrollTop = pos[0]; vue.scrollLeft = pos[1]; }
}
function mcFermer() { if (mcEd && !mcEd.busy) mcLiberer(mcEd); mcEd = null; mcRender(); }
function mcSetNom(ci, v) { mcEd.clients[ci].client = v; clearTimeout(mcSetNom._t); mcSetNom._t = setTimeout(function() { const el = document.activeElement, pos = el && el.selectionStart; mcRender(); const n = document.querySelectorAll('#mc-ov .mc-nom')[ci]; if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }, 500); }
function mcSetNote(ci, li, v) { mcEd.clients[ci].lignes[li].note = v; }
function mcSet(ci, li, k, v) { const l = mcEd.clients[ci].lignes[li]; l[k] = v; if (k === 'product_id' && v) l.doute = false; mcRender(); }
function mcQte(ci, li, d) { const l = mcEd.clients[ci].lignes[li]; l.qty = Math.max(1, (+l.qty || 1) + d); mcRender(); }
function mcChoix(ci, v) { mcEd.clients[ci].choix = v; mcRender(); }
function mcAjouterLigne(ci) { mcEd.clients[ci].lignes.push(mcLigneVide()); mcRender(); }
function mcRetirerLigne(ci, li) { mcEd.clients[ci].lignes.splice(li, 1); mcRender(); }
function mcAjouterClient() { mcEd.clients.push({ client: '', lignes: [mcLigneVide()], choix: 'remplacer' }); mcRender(); }
function mcRetirerClient(ci) { mcEd.clients.splice(ci, 1); mcRender(); }
function mcProbleme() {
  const cl = mcEd.clients.filter(function(c) { return c.choix !== 'ignorer'; });
  if (!cl.length && mcEd.mode !== 'edit') return 'Aucune commande à enregistrer.';
  for (const c of cl) {
    if (!String(c.client || '').trim()) return 'Il manque le nom d\'un client.';
    if (!c.lignes.length) return c.client + ' : aucun produit (retire le client avec ✕).';
    if (c.lignes.some(function(l) { return !l.product_id; })) return c.client + ' : choisis le produit de chaque ligne (ou retire la ligne).';
  }
  return null;
}
// Ce que deviendra la liste du jour après validation
function mcListeApres() {
  let list = marcheCmd.list.slice();
  const nouv = [];
  if (mcEd.mode === 'edit') list = list.filter(function(l) { return mcNorm(l.client) !== mcEd.cleOrig; });
  mcEd.clients.forEach(function(c) {
    if (c.choix === 'ignorer') return;
    const k = mcNorm(c.client);
    if (c.choix === 'remplacer' && mcEd.mode !== 'edit') list = list.filter(function(l) { return mcNorm(l.client) !== k; });
    c.lignes.forEach(function(l, i) { nouv.push(Object.assign({}, l, { client: String(c.client).trim(), position: i })); });
  });
  return { garder: list, nouv: nouv, toutes: list.concat(nouv) };
}
function mcChangements() {
  if (mcProbleme()) return [];
  const apres = mcListeApres().toutes;
  const pids = Array.from(new Set(marcheCmd.list.concat(apres).map(function(l) { return l.product_id; }).filter(Boolean)));
  const out = [];
  pids.forEach(function(pid) {
    const m = marketEntriesData[pid] || {}, s = marcheCmdSomme(pid, apres);
    const av = [marcheNum(m.commande), marcheNum(m.commande_tranchee)], ap = [s.commande, s.commande_tranchee];
    if (av[0] === ap[0] && av[1] === ap[1]) return;
    const t = [];
    if (av[0] !== ap[0]) t.push('Cmd ' + formatQty(av[0]) + ' → ' + formatQty(ap[0]));
    if (av[1] !== ap[1]) t.push('Cmd 🔪 ' + formatQty(av[1]) + ' → ' + formatQty(ap[1]));
    out.push(mcNomProd(pid) + ' : ' + t.join(' · '));
  });
  return out;
}
async function mcValider() {
  if (!mcEd || mcEd.saving || mcProbleme()) return;
  if (refuseJourFerme(currentMarketDate)) return;
  mcEd.saving = true; mcRender();
  const L = mcListeApres(), lot = 'lot_' + Date.now().toString(36);
  const aSupprimer = marcheCmd.list.filter(function(l) { return L.garder.indexOf(l) === -1; });
  const rows = L.nouv.map(function(l) { return { id: mcId(), tenant_id: TENANT_ID, market_id: currentMarketId, service_date: currentMarketDate,
    client: l.client, product_id: l.product_id, libelle: l.libelle || null, qty: +l.qty || 1, tranche: !!l.tranche, cuisson: l.cuisson || null,
    note: String(l.note || '').trim() || null, position: l.position, lot: mcEd.mode === 'photo' ? lot : null, created_by: DEVICE_ID }; });
  try {
    setSyncStatus('syncing');
    if (rows.length) { const r = await supa.from('marche_commandes').insert(rows); if (r.error) throw new Error(r.error.message); }
    if (aSupprimer.length) { const r = await supa.from('marche_commandes').delete().in('id', aSupprimer.map(function(l) { return l.id; })); if (r.error) throw new Error(r.error.message); }
    const pids = Array.from(new Set(marcheCmd.list.concat(rows).map(function(l) { return l.product_id; }).filter(Boolean)));
    marcheCmd.list = L.garder.concat(rows);
    await marcheCmdAppliquer(pids);
    setSyncStatus('ok');
    const n = new Set(rows.map(function(r) { return mcNorm(r.client); })).size;
    showToast(n ? n + ' commande' + (n > 1 ? 's' : '') + ' enregistrée' + (n > 1 ? 's' : '') : 'Enregistré', 'ok');
    mcFermer(); marcheCmdOuvert = true; renderMarket();
  } catch (e) {
    setSyncStatus('error'); showToast('Pas enregistré : ' + (e.message || e), 'error');
    if (mcEd) { mcEd.saving = false; mcRender(); }
  }
}

/* ===== v20.441 — 📋 RÉCAP DU MARCHÉ (Phil, 23/12/2026) =====
   « je veux un recap comme en boutique par heure ou par clients et aussi pour imprimer les tickets retrait ».
   Lecture de marche_commandes, une ligne par client. Pas de colonne heure : l'heure est écrite dans la précision d'une ligne
   (« retrait 9h », « vers 10h ») et le menu ⏰ du récap l'écrit de la même façon. « Mis de côté » et le nombre de contenants
   restent sur la tablette (localStorage). */
let mrecap = null;   // { sort: 'heure'|'nom', heure, q, showDone, memo: { cle: { fait, n } } }
const MR_HEURE = /\b(retrait|vers|à)\s*(\d{1,2})\s*h\s*([0-5]\d)?(?!\w)/i;
function mrCle() { return 'lbdd_mr_' + marcheCmd.market + '_' + marcheCmd.date; }
function mrMemoLire() { try { return JSON.parse(localStorage.getItem(mrCle()) || '{}') || {}; } catch (e) { return {}; } }
function mrMemoEcrire() {
  try {
    const lim = addDaysISO(todayISO(), -14);
    Object.keys(localStorage).forEach(function(k) { if (/^lbdd_mr_/.test(k) && k.slice(-10) < lim) localStorage.removeItem(k); });
    localStorage.setItem(mrCle(), JSON.stringify(mrecap.memo));
  } catch (e) {}
}
function mrNoteSansHeure(n) { return String(n || '').replace(MR_HEURE, '').replace(/(^|·|,)\s*(réglé|regle)\s*(?=$|·|,)/i, '$1').replace(/\s*·\s*(·\s*)*/g, ' · ').replace(/^[\s·,]+|[\s·,]+$/g, ''); }
function mrClients() {
  return mrRepartir(mcGrouper(marcheCmd.list).map(function(c) {
    let hhmm = null, regle = false;
    c.lignes.forEach(function(l) {
      const m = MR_HEURE.exec(l.note || '');
      if (m && +m[2] < 24 && !hhmm) hhmm = String(m[2]).padStart(2, '0') + ':' + (m[3] || '00');
      if (/(^|[\s·,])(réglé|regle)(?=$|[\s·,])/i.test(l.note || '')) regle = true;
    });
    const items = c.lignes.map(function(l) {
      const nom = l.product_id ? mcNomProd(l.product_id) : (l.libelle || '?'), px = mrPrix(l.product_id, nom, l.note);
      return { qty: +l.qty || 0, nom: nom, tranche: !!l.tranche, cuisson: l.cuisson, note: mrNoteSansHeure(l.note), pu: px.pu, kg: px.kg };
    });
    return { cle: c.cle, client: c.client, heure: hhmm, regle: regle, items: items, lignes: c.lignes };
  }));
}
// Une ligne « Fruité à découper au marché » (« Fougeron ≈ 4 cm · Richard 7 tranches ») = un pain entier pour plusieurs clients :
// chaque morceau va sur le récap et le ticket de SON client (créé s'il n'a que ça). Si un bout ne se lit pas, la ligne reste telle quelle.
function mrRepartir(L) {
  const out = L.filter(function(c) { return !/ a decouper( au marche)?$/.test(c.cle); });
  L.forEach(function(c) {
    if (out.indexOf(c) !== -1) return;
    const parts = [];
    const ok = c.items.every(function(i) {
      return i.note && i.note.replace(/\([^)]*\)/g, '').split('·').every(function(t) {
        const m = /^(.+?)\s+((?:≈\s*)?\d.*)$/.exec(t.trim());
        if (m) parts.push({ client: m[1], nom: i.nom, note: m[2].trim(), kg: i.kg });
        return !!m;
      });
    });
    if (!ok) { out.push(c); return; }
    parts.forEach(function(x) {
      const k = mcNorm(x.client);
      let d = out.find(function(o) { return o.cle === k; });
      if (!d) { d = { cle: k, client: x.client, heure: null, regle: false, items: [], lignes: [] }; out.push(d); }
      d.items.push({ qty: 0, nom: x.nom, tranche: false, cuisson: null, note: x.note, pu: null, kg: x.kg });
    });
  });
  return out;
}
// v20.442 — PRIX (Phil, 23/12 : « prix carte de Noël + les prix que tu connais déjà, si tu ne sais pas tu mets un ? »).
// 1) la carte de la fête, 2) le prix à la pièce de la fiche, 3) sinon « ? » (avec le prix au kilo en rappel). Un poids noté qui ne
// correspond pas au pain de la carte (Mathis de 1,1 kg), une moitié ou un morceau = « ? » : on pèse.
function mrCarte(pid, nom) {
  const L = (typeof feteProducts === 'undefined' ? [] : feteProducts).filter(function(f) { return f.actif !== false && +f.prix > 0; });
  const n = mcNorm(nom), pp = /^petits? pains? /.test(n);
  const cible = pp ? (/graine/.test(n) ? 'petit pain de table aux graines' : /tradition|trad\b|blanc|table/.test(n) ? 'petit pain de table' : n) : n;
  return L.find(function(f) { return pid && f.product_id === pid; }) || L.find(function(f) { return !f.product_id && !f.taille && mcNorm(f.nom) === cible; }) || null;
}
function mrPrix(pid, nom, note) {   // { pu: prix d'une pièce ou null, kg: rappel « 7,00 € / kg » }
  const p = pid ? products.find(function(x) { return x.id === pid; }) : null, carte = mrCarte(pid, nom);
  const auKilo = p && +p.prix_vente > 0 && /^(kg|100g)$/.test(p.prix_vente_unite || '') ? +p.prix_vente * (p.prix_vente_unite === '100g' ? 10 : 1) : 0;
  const out = { pu: null, kg: auKilo ? prixVenteRappel(p) : '' };
  const txt = nom + ' ' + (note || '');
  if (/½|\bdemi\b|(^|\s)1\/[234](?!\d)/i.test(note || '')) return out;
  const m = /(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i.exec(txt);
  if (carte) {
    const attendu = m && auKilo ? parseFloat(m[1].replace(',', '.')) / (m[2].toLowerCase() === 'g' ? 1000 : 1) * auKilo : 0;
    if (!attendu || Math.abs(attendu - carte.prix) <= attendu * 0.16) out.pu = +carte.prix;
  } else out.pu = prixVenteAuto(p);
  return out;
}
function mrLignePrix(i) { return i.qty && i.pu != null ? Math.round(i.qty * i.pu * 100) / 100 : null; }
function mrPrixTxt(i) { const x = mrLignePrix(i); return x == null ? '?' : feteEUR(x); }
function mrTotalTxt(c) {
  let t = 0, inconnu = false;
  c.items.forEach(function(i) { const x = mrLignePrix(i); if (x == null) inconnu = true; else t += x; });
  return t ? feteEUR(t) + (inconnu ? ' + ?' : '') : '?';
}
function mrQ(i) { return i.qty ? formatQty(i.qty) : '•'; }   // • = un morceau, pas un pain entier
function mrHeureTxt(h) { return h ? h.replace(/^0/, '').replace(':', 'h').replace(/h00$/, 'h') : '—'; }
function mrH(c) { return c.heure ? c.heure.slice(0, 2) : 'sans'; }
function mrMemo(cle) { return mrecap.memo[cle] || {}; }
function mrBase() { return mrClients().filter(function(c) { return mrecap.showDone || !mrMemo(c.cle).fait || mrecap.just === c.cle; }); }
function mrVisibles() {
  const q = mcNorm(mrecap.q);
  return mrBase().filter(function(c) { return (!mrecap.heure || mrH(c) === mrecap.heure) && (!q || (c.cle + ' ' + c.items.map(function(i) { return mcNorm(i.nom); }).join(' ')).indexOf(q) !== -1); })
    .sort(function(a, b) {
      const n = recapCustomerKey(a.client).localeCompare(recapCustomerKey(b.client), 'fr');
      return mrecap.sort === 'nom' ? n : (String(a.heure || '99').localeCompare(String(b.heure || '99')) || n);
    });
}
async function openMarcheRecap() {
  if (!feteProducts.length) await loadFetes();   // la carte de la fête = les prix
  mrecap = { sort: 'heure', heure: null, q: '', showDone: false, memo: mrMemoLire(), just: null };
  renderMarcheRecap();
}
function closeMarcheRecap() { mrecap = null; const o = document.getElementById('mr-ov'); if (o) o.remove(); }
function mrSet(k, v) { mrecap[k] = v; mrecap.just = null; if (k === 'showDone') mrecap.heure = null; renderMarcheRecap(); }
function mrItemHtml(i) {
  return '<b>' + mrQ(i) + '</b> ' + escapeHtml(i.nom) + (i.tranche ? ' <span class="mc-tag tr">🔪 à trancher</span>' : '')
    + (i.cuisson ? ' <span class="mf-chip ' + i.cuisson + '">' + i.cuisson.toUpperCase() + '</span>' : '') + (i.note ? ' <span class="mc-note">' + escapeHtml(i.note) + '</span>' : '')
    + ' <span class="mr-px" style="white-space:nowrap;color:var(--gold-dark);font-weight:700">· ' + mrPrixTxt(i) + '</span>' + (mrLignePrix(i) == null && i.kg ? ' <span class="mc-note">' + i.kg + '</span>' : '');
}
function renderMarcheRecap() {
  const s = mrecap; if (!s) return;
  let ov = document.getElementById('mr-ov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'mr-ov'; ov.className = 'mc-ov'; document.body.appendChild(ov); }
  const tous = mrClients(), cnt = {};
  mrBase().forEach(function(c) { const h = mrH(c); cnt[h] = (cnt[h] || 0) + 1; });
  const hs = Object.keys(cnt).sort(function(a, b) { return a === 'sans' ? 1 : b === 'sans' ? -1 : a.localeCompare(b); });
  if (s.heure && !cnt[s.heure]) s.heure = null;
  const seg = function(k, cur, o) { return '<div class="rj-seg">' + o.map(function(x) { return '<button type="button" class="' + (cur === x[0] ? 'on' : '') + '" onclick="mrSet(\'' + k + '\',' + (x[0] ? '\'' + x[0] + '\'' : 'null') + ')">' + x[1] + '</button>'; }).join('') + '</div>'; };
  ov.innerHTML = '<div class="mc-ed"><div class="mc-ed-head"><h2>📋 Récap du marché</h2><span>' + escapeHtml(BOUTIQUE_NAMES[marcheCmd.market] || '') + ' · ' + escapeHtml(formatDateFr(marcheCmd.date)) + ' · ' + tous.length + ' client' + (tous.length > 1 ? 's' : '') + '</span></div>'
    + '<div class="rj-bar">' + seg('sort', s.sort, [['heure', '⏰ Par heure'], ['nom', '🔤 Par client']])
    + '<input type="search" class="product-filter-input rj-search" placeholder="🔍 Client ou produit" value="' + escapeHtml(s.q) + '" oninput="mrecap.q=this.value;mrListe()">'
    + '<label class="rj-done"><input type="checkbox" ' + (s.showDone ? 'checked' : '') + ' onchange="mrSet(\'showDone\',this.checked)"> Voir les faites (' + tous.filter(function(c) { return mrMemo(c.cle).fait; }).length + ')</label></div>'
    + (hs.length > 1 ? '<div class="rj-bar rj-heures">' + seg('heure', s.heure, [[null, 'Toutes les heures']].concat(hs.map(function(h) { return [h, recapHeureLabel(h) + ' (' + cnt[h] + ')']; }))) + '</div>' : '')
    + '<div class="rj-list" id="mr-liste"></div><div class="mc-foot" id="mr-pied"></div></div>';
  mrListe();
}
function mrListe() {   // la loupe ne redessine que la liste (le clavier reste ouvert)
  const L = mrVisibles(); let cour = null, h = '';
  L.forEach(function(c) {
    const m = mrMemo(c.cle), k = escapeHtml(c.cle), n = m.n || 1;
    if (mrecap.sort === 'heure' && mrH(c) !== cour) { cour = mrH(c); h += '<div class="rj-hsep">' + recapHeureLabel(cour) + '</div>'; }
    const opts = ['<option value="">⏰ heure</option>'];
    const vals = []; for (let x = 7; x <= 13; x++) { vals.push(String(x).padStart(2, '0') + ':00', String(x).padStart(2, '0') + ':30'); }
    if (c.heure && vals.indexOf(c.heure) === -1) { vals.push(c.heure); vals.sort(); }
    vals.forEach(function(v) { opts.push('<option value="' + v + '"' + (v === c.heure ? ' selected' : '') + '>' + mrHeureTxt(v) + '</option>'); });
    h += '<div class="rj-row mr-row' + (m.fait ? ' done' : '') + '" style="flex-wrap:wrap"><div class="rj-main" style="min-width:230px"><div class="rj-client">' + escapeHtml(c.client) + (c.regle ? ' <span class="rj-st">✓ réglé</span>' : '') + '</div>'
      + '<div class="rj-cmd" style="line-height:1.55">' + c.items.map(mrItemHtml).join('<br>') + '</div><div class="mr-total" style="font-weight:800;margin-top:4px">Total : ' + mrTotalTxt(c) + '</div></div>'
      + '<div class="rj-act" style="flex-wrap:wrap">' + (c.lignes.length ? '<select class="mc-sel" style="flex:0 0 auto" onchange="mrHeure(\'' + k + '\',this.value)">' + opts.join('') + '</select>' : '')
      + '<span class="mc-q" title="Combien de contenants ?"><button type="button" onclick="mrCont(\'' + k + '\',-1)">−</button><b>' + n + '</b><button type="button" onclick="mrCont(\'' + k + '\',1)">+</button></span>'
      + '<button type="button" class="btn-grey-sm" onclick="mrPrint(\'' + k + '\')">🏷️ Retrait</button>'
      + (m.fait ? '<button type="button" class="btn-grey-sm" onclick="mrFait(\'' + k + '\')">↩️ Annuler</button>' : '<button type="button" class="btn-gold-sm" onclick="mrFait(\'' + k + '\')">Mis de côté ✓</button>') + '</div></div>';
  });
  document.getElementById('mr-liste').innerHTML = h || '<div class="empty-state">' + (marcheCmd.list.length ? 'Rien à afficher ici.' : 'Aucune commande client ce jour-là.') + '</div>';
  document.getElementById('mr-pied').innerHTML = '<button type="button" class="btn-grey" onclick="closeMarcheRecap()">Fermer</button>'
    + '<button type="button" class="btn-gold"' + (L.length ? '' : ' disabled') + ' onclick="mrPrintA4()">🖨 Feuille A4</button>'
    + '<button type="button" class="btn-gold"' + (L.length ? '' : ' disabled') + ' onclick="mrPrint()">🏷️ Tickets retrait (' + L.length + ')</button>';
}
function mrCont(cle, d) { const m = mrecap.memo[cle] = mrMemo(cle); m.n = Math.max(1, Math.min(9, (m.n || 1) + d)); mrMemoEcrire(); mrListe(); }
function mrFait(cle) { const m = mrecap.memo[cle] = mrMemo(cle); m.fait = !m.fait; mrecap.just = m.fait ? cle : null; mrMemoEcrire(); renderMarcheRecap(); }
async function mrHeure(cle, v) {
  const c = mrClients().find(function(x) { return x.cle === cle; }); if (!c) return;
  setSyncStatus('syncing');
  let premier = true;
  for (const l of c.lignes) {
    const base = String(l.note || '').replace(MR_HEURE, '').replace(/\s*·\s*(·\s*)*/g, ' · ').replace(/^[\s·,]+|[\s·,]+$/g, '');
    const note = [base, premier && v ? 'retrait ' + mrHeureTxt(v) : ''].filter(Boolean).join(' · ') || null;
    premier = false;
    if (note === (l.note || null)) continue;
    const r = await supa.from('marche_commandes').update({ note: note }).eq('id', l.id);
    if (r.error) { setSyncStatus('error'); showToast('Heure pas enregistrée : ' + r.error.message, 'error'); break; }
    l.note = note;
  }
  setSyncStatus('ok');
  renderMarcheRecap();
}
function mrTicketHtml(c, n) {
  let h = '';
  for (let i = 1; i <= n; i++) {
    h += '<div class="lb lb-sac"><div class="lb-brand"><img src="' + TICKET_LOGO + '" alt="Les Blés de Demain"></div><div class="lb-site">' + escapeHtml(ticketSiteNom(marcheCmd.market)) + '</div><div class="lb-cut"></div>'
      + '<div class="lb-num"><div><small>' + (c.heure ? 'Retrait' : 'Commande') + '</small>' + (c.heure ? '<b>' + mrHeureTxt(c.heure) + '</b>' : '') + (n > 1 ? '<span class="lb-part">' + i + '/' + n + '</span>' : '') + '</div><div class="lb-when"><span>' + escapeHtml(ticketJourCourt(marcheCmd.date)) + '</span></div></div>'
      + '<div class="lb-client">' + escapeHtml(c.client) + '</div><ul class="lb-items">'
      + c.items.map(function(l) {
        const det = [l.cuisson ? l.cuisson.toUpperCase() : '', l.note, mrLignePrix(l) == null ? l.kg : ''].filter(Boolean).join(' · ');
        return '<li' + (l.tranche ? ' class="lb-tranche"' : '') + '><b>' + mrQ(l) + '</b><span>' + escapeHtml(l.nom) + (l.tranche ? ' — À TRANCHER' : '') + (det ? '<small>' + escapeHtml(det) + '</small>' : '') + '</span><i>' + mrPrixTxt(l) + '</i></li>';
      }).join('') + '</ul><div class="lb-pay"><div class="lb-big">Total : ' + mrTotalTxt(c) + '</div>' + (c.regle ? '<div class="lb-big">Réglé ✓</div>' : '') + '</div></div>';
  }
  return h;
}
function mrPrint(cle) {
  const L = cle ? mrClients().filter(function(c) { return c.cle === cle; }) : mrVisibles();
  if (!L.length) return;
  printWindowOpen();
  printLabels(L.map(function(c) { return mrTicketHtml(c, mrMemo(c.cle).n || 1); }).join(''));
}
function mrA4Html() {
  const L = mrVisibles();
  return '<div class="rj-sheet"><div class="rj-sheet-head"><img src="' + TICKET_LOGO + '" alt="Les Blés de Demain"><h1>' + escapeHtml(BOUTIQUE_NAMES[marcheCmd.market] || '') + '</h1></div>'
    + '<div class="rj-sheet-sub">Commandes clients · ' + escapeHtml(formatDateFr(marcheCmd.date)) + ' · ' + (mrecap.heure ? recapHeureLabel(mrecap.heure) + ' · ' : '') + (mrecap.sort === 'nom' ? 'par client' : 'par heure') + ' · ' + L.length + ' client' + (L.length > 1 ? 's' : '') + '</div>'
    + '<table><thead><tr><th>Heure</th><th>Client</th><th>Commande</th><th>Total</th><th>Fait</th></tr></thead><tbody>'
    + L.map(function(c) {
      return '<tr style="page-break-inside:avoid;break-inside:avoid"><td class="h">' + mrHeureTxt(c.heure) + '</td><td><strong>' + escapeHtml(c.client) + '</strong>' + (c.regle ? '<br><small>réglé ✓</small>' : '') + '</td><td>'
        + c.items.map(function(i) { return '<b>' + mrQ(i) + '</b> ' + escapeHtml(i.nom) + (i.tranche ? ' <b>🔪 À TRANCHER</b>' : '') + (i.cuisson ? ' <b>' + i.cuisson.toUpperCase() + '</b>' : '') + (i.note ? ' <i>(' + escapeHtml(i.note) + ')</i>' : '') + ' · ' + mrPrixTxt(i) + (mrLignePrix(i) == null && i.kg ? ' <small>(' + i.kg + ')</small>' : ''); }).join('<br>')
        + '</td><td style="white-space:nowrap"><strong>' + mrTotalTxt(c) + '</strong></td><td class="c">' + (mrMemo(c.cle).fait ? '✓' : '☐') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function mrPrintA4() {
  showToast('Dans la fenêtre d\'impression : choisir l\'imprimante A4 (pas la Brother)', 'sync');
  _printDocument(mrA4Html(), '@page { size: A4 portrait; margin: 12mm; }');
}
