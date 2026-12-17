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
    + '<label class="btn-gold-sm mc-photo">📷 Photo du carnet<input type="file" accept="image/*,application/pdf" multiple style="display:none" onchange="marcheCmdPhoto(this)"></label>'
    + '<button type="button" class="btn-grey-sm" onclick="marcheCmdMain()">✏️ À la main</button></div>';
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
async function marcheCmdPhoto(input) {
  const files = Array.prototype.slice.call(input.files || []); input.value = '';
  if (!files.length) return;
  mcEd = { mode: 'photo', clients: [], erreurs: [], busy: 'Envoi de la photo…', remarques: [] };
  mcRender();
  const liste = mcProduitsMarche().map(function(p) { return { id: p.id, nom: p.name }; });
  for (let i = 0; i < files.length; i++) {
    mcEd.busy = 'Lecture du carnet' + (files.length > 1 ? ' (photo ' + (i + 1) + ' / ' + files.length + ')' : '') + '… (une demi-minute environ)';
    mcRender();
    try {
      const blob = await blReduire(files[i]), pdf = /pdf/i.test(blob.type || files[i].type);
      const r = await supa.functions.invoke('lire-facture', { body: { carnet: true, fichier: await blB64(blob), mimeType: pdf ? 'application/pdf' : 'image/jpeg',
        produits: liste, marche: BOUTIQUE_NAMES[currentMarketId] || currentMarketId, date: currentMarketDate } });
      const dt = r.data || {};
      if (!dt.ok) {
        let msg = dt.error || '';
        if (!msg && r.error && r.error.context && r.error.context.json) { try { msg = (await r.error.context.json()).error; } catch (e) {} }
        throw new Error(msg || (r.error && r.error.message) || 'lecture impossible');
      }
      const lec = dt.lecture || {};
      if (lec.remarques) mcEd.remarques.push(lec.remarques);
      if (lec.date_lue && lec.date_lue !== currentMarketDate) mcEd.remarques.push('La page est datée du ' + lec.date_lue.split('-').reverse().join('/') + ' : vérifie que c\'est bien pour ce marché.');
      (lec.clients || []).forEach(function(c) {
        const lignes = (c.lignes || []).map(function(x) {
          const pid = x.produit_id && mcProd(x.produit_id) ? x.produit_id : null;
          return { product_id: pid, libelle: x.texte || '', qty: x.qte != null && +x.qte > 0 ? +x.qte : 1, tranche: !!x.tranche,
            cuisson: x.cuisson === 'bc' || x.cuisson === 'ptc' ? x.cuisson : null, note: x.note || '', doute: x.confiance === 'basse' || !pid };
        });
        if (c.client || lignes.length) mcEd.clients.push({ client: c.client || '', lignes: lignes, choix: 'remplacer' });
      });
    } catch (e) { mcEd.erreurs.push('Photo ' + (i + 1) + ' : ' + (e.message || 'lecture impossible')); }
  }
  mcEd.busy = null;
  if (!mcEd.clients.length && mcEd.erreurs.length) mcEd.clients.push({ client: '', lignes: [mcLigneVide()], choix: 'remplacer' });
  mcRender();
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
  let h = '<div class="mc-ed"><div class="mc-ed-head"><h2>' + titre + '</h2><span>' + escapeHtml(BOUTIQUE_NAMES[currentMarketId] || '') + ' · ' + escapeHtml(formatDateFr(currentMarketDate)) + '</span></div>';
  if (mcEd.busy) { ov.innerHTML = h + '<div class="loading">' + escapeHtml(mcEd.busy) + '</div></div>'; return; }
  mcEd.erreurs.forEach(function(e) { h += '<div class="pn-warn">⚠️ ' + escapeHtml(e) + ' — tape les commandes à la main ou reprends la photo.</div>'; });
  mcEd.remarques.forEach(function(e) { h += '<div class="pn-info">📝 ' + escapeHtml(e) + '</div>'; });
  if (mcEd.mode === 'photo') h += '<div class="mc-hint">Vérifie chaque client. En <b style="color:var(--orange)">orange</b> : mal lu ou produit à choisir. Rien n\'est enregistré avant « ✓ Valider ».</div>';
  const exist = mcGrouper(marcheCmd.list);
  mcEd.clients.forEach(function(c, ci) {
    const deja = mcEd.mode !== 'edit' && c.client ? exist.find(function(x) { return x.cle === mcNorm(c.client); }) : null;
    h += '<div class="mc-card' + (deja ? ' deja' : '') + '"><div class="mc-card-head"><input type="text" class="mc-nom" placeholder="Nom du client" value="' + escapeHtml(c.client) + '" oninput="mcSetNom(' + ci + ',this.value)">'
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
  ov.innerHTML = h;
}
function mcFermer() { mcEd = null; mcRender(); }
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
    mcEd = null; mcRender(); marcheCmdOuvert = true; renderMarket();
  } catch (e) {
    setSyncStatus('error'); showToast('Pas enregistré : ' + (e.message || e), 'error');
    if (mcEd) { mcEd.saving = false; mcRender(); }
  }
}
