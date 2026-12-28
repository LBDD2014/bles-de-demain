/* ============================================================
   v20.443 — 🚚 LIVRAISONS aux clients de passage (Phil, 28/12/2026 : « mon livreur doit aller livrer des clients éphémères,
   des associations ou des professionnels »). Approche A : une livraison = une commande client ordinaire + une adresse.
   Saisie : BackOffice (normalement) et Le Local. Départ : Le Local (origin_shop 'local', règle de production ci-dessous).
   Paiement : facturé par Le Local, le livreur n'encaisse rien. Frais de livraison facultatifs. Toute l'année, tous les produits.
   Livreur : Ma journée + Tournée, adresse (GPS), téléphone, « ✓ Livré ». Écran 🚚 : à venir / à facturer / passées.
   ============================================================ */
let lvFiltre = 'avenir';   // avenir | facturer | passees
const LV_JOURS_PASSES = 120;
let livreurLivraisons = [];

function lvPeut() { return currentBoutique === 'backoffice' || currentBoutique === 'local'; }
// Atelier d'une ligne qui part du Local : Le Local ne fait pas tout. Même partage que St-Avertin (livrée par Le Local et Veigné).
function lvAtelier(p) {
  if (p.category === 'viennoiserie' || p.category === 'brioches_special') return 'local';
  const s = getProductSupply(p, 'saint-avertin');
  if (s === 'veigne' || s === 'local') return s;
  return ['patisserie_petits', 'patisserie_gros', 'traiteur'].indexOf(p.category) !== -1 ? 'veigne' : 'local';
}
function lvFrais(d) { return d && d.livraison ? Math.max(0, parseQty(d.livraison_frais) || 0) : 0; }
function lvMaps(adr) { return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(String(adr || '').replace(/\s+/g, ' ').trim()); }
function lvHeure(o) { return o.pickup_time ? String(o.pickup_time).slice(0, 5).replace(':', 'h') : ''; }
// Reste à facturer (total − acompte) ; null = pas de prix
function lvReste(o) { return +o.total > 0 ? (o.paiement === 'regle' ? 0 : +o.total - (o.paiement === 'acompte' ? (+o.acompte_montant || 0) : 0)) : null; }
function lvAFacturer(o) { return o.status !== 'annulee' && o.paiement !== 'regle' && !o.facture_at; }

/* ---------- Chargement ---------- */
async function lvCharger() {
  const r = await oublisFetchAll(function(a, b) {
    return supa.from('special_orders').select('*').eq('tenant_id', TENANT_ID).eq('livraison', true)
      .gte('pickup_date', addDays(todayISO(), -LV_JOURS_PASSES)).order('pickup_date').order('id').range(a, b);
  });
  if (r.error) return { error: r.error, data: [] };
  const os = r.data || [];
  const it = os.length ? await specialItemsDe(os.map(function(o) { return o.id; })) : { data: [] };
  if (it.error) return { error: it.error, data: [] };
  os.forEach(function(o) { o.items = (it.data || []).filter(function(i) { return i.order_id === o.id; }); });
  return { data: os };
}
let lvErreur = '';
async function lvChargerEcran() {
  const r = await lvCharger();
  lvErreur = r.error ? (r.error.message || 'erreur') : '';
  specialOrdersData = r.data;
}
async function openLivraisons() {
  if (!currentSpecialWeekStart) currentSpecialWeekStart = getMondayOf(todayISO());
  specialFormMode = null; specialFormDraft = null;
  await loadShopPeople();
  await lvChargerEcran();
  subscribeRealtimeSpecialOrders();
  renderSpecials();
}

/* ---------- Écran 🚚 Livraisons (BackOffice et Le Local) ---------- */
function lvListe() {
  const t = todayISO();
  const l = specialOrdersData.filter(function(o) {
    if (lvFiltre === 'facturer') return lvAFacturer(o);
    if (lvFiltre === 'passees') return o.pickup_date < t;
    return o.pickup_date >= t && o.status !== 'annulee';
  });
  l.sort(function(a, b) { const k = (a.pickup_date + (a.pickup_time || '99')).localeCompare(b.pickup_date + (b.pickup_time || '99')); return lvFiltre === 'passees' ? -k : k; });
  return l;
}
function lvSetFiltre(f) { lvFiltre = f; renderSpecials(); }
function lvLignesTxt(o) {
  return (o.items || []).map(function(it) { return '<strong>' + escapeHtml(formatQty(parseQty(it.qty) || 1)) + '</strong> ' + escapeHtml(specialItemName(it, '?')) + (it.tranche ? ' 🔪' : '') + (it.notes ? ' <em>(' + escapeHtml(it.notes) + ')</em>' : ''); }).join('<br>');
}
function renderLivraisons() {
  const mc = document.getElementById('main-content');
  const t = todayISO();
  const nAv = specialOrdersData.filter(function(o) { return o.pickup_date >= t && o.status !== 'annulee'; }).length;
  const nFa = specialOrdersData.filter(lvAFacturer).length;
  let h = '<div class="info-banner"><strong>🚚 Livraisons</strong><br>Associations, mairies, entreprises, clients de passage : le livreur part du Local, Le Local facture.</div>';
  if (lvErreur) h += '<div class="cmd-delai-warn">⚠️ Livraisons pas lues : ' + escapeHtml(lvErreur) + '</div>';
  h += '<button class="btn-gold" onclick="lvNouvelle()" style="width:100%;padding:13px;font-size:15px;margin:10px 0">+ Nouvelle livraison</button>';
  h += '<div class="pro-period-filter" style="margin-bottom:10px">' + [['avenir', 'À venir (' + nAv + ')'], ['facturer', '🧾 À facturer (' + nFa + ')'], ['passees', 'Passées']].map(function(f) {
    return '<button class="pro-period-btn' + (lvFiltre === f[0] ? ' active' : '') + '" onclick="lvSetFiltre(\'' + f[0] + '\')">' + f[1] + '</button>';
  }).join('') + '</div>';
  const l = lvListe();
  if (!l.length) h += '<div class="empty-state">' + (lvFiltre === 'avenir' ? 'Aucune livraison prévue.' : (lvFiltre === 'facturer' ? 'Rien à facturer.' : 'Aucune livraison passée.')) + '</div>';
  let jour = null;
  l.forEach(function(o) {
    if (o.pickup_date !== jour) { jour = o.pickup_date; h += '<div class="pro-orders-date">' + escapeHtml(formatProOrderDate(jour)) + (jour === t ? ' · aujourd\'hui' : '') + '</div>'; }
    h += lvCarteHtml(o);
  });
  mc.innerHTML = h;
}
function lvCarteHtml(o) {
  const id = escapeHtml(o.id), livre = o.status === 'livree', reste = lvReste(o);
  let h = '<div class="lv-card' + (livre ? ' lv-ok' : '') + (o.status === 'annulee' ? ' lv-annul' : '') + '" data-id="' + id + '" onclick="openEditSpecialOrder(\'' + id + '\')">'
    + '<div class="lv-h"><b>' + (o.pickup_time ? escapeHtml(lvHeure(o)) + ' · ' : '') + escapeHtml(o.customer_name) + '</b>'
    + '<span class="lv-st">' + (o.status === 'annulee' ? 'Annulée' : (livre ? '✓ Livré' + (o.livre_at ? ' ' + formatDeliveredTime(o.livre_at) : '') : 'À livrer')) + '</span></div>'
    + '<div class="lv-adr">📍 ' + escapeHtml(o.livraison_adresse || 'pas d\'adresse') + '</div>'
    + '<div class="lv-items">' + lvLignesTxt(o) + '</div>'
    + (o.notes ? '<div class="sp-note">⭐ ' + escapeHtml(o.notes) + '</div>' : '')
    + '<div class="lv-pay">' + (+o.total > 0 ? '<b>' + feteEUR(o.total) + '</b>' + (+o.livraison_frais > 0 ? ' <small>dont livraison ' + feteEUR(o.livraison_frais) + '</small>' : '') : '<small>sans prix</small>')
    + ' · ' + (o.paiement === 'regle' ? '💰 Réglé' : (o.facture_at ? '🧾 Facturé le ' + boJourCourt(o.facture_at) : '🧾 À facturer' + (o.paiement === 'acompte' && reste != null ? ' : reste ' + feteEUR(reste) : ''))) + '</div>'
    + '<div class="lv-btns" onclick="event.stopPropagation()">'
    + '<button class="btn-grey" onclick="openEditSpecialOrder(\'' + id + '\')">✏️ Modifier</button>'
    + '<button class="btn-grey" onclick="openTicketChoice(\'special\',\'' + id + '\')">🖨 Ticket</button>';
  if (o.status !== 'annulee' && o.paiement !== 'regle') h += '<button class="' + (o.facture_at ? 'btn-grey' : 'btn-gold-sm') + '" onclick="lvFacture(\'' + id + '\',' + (o.facture_at ? 'false' : 'true') + ')">' + (o.facture_at ? '↩️ Pas facturé' : '🧾 Facturé') + '</button>';
  if (o.status !== 'annulee') h += '<button class="btn-grey" onclick="lvLivre(\'' + id + '\',' + (livre ? 'false' : 'true') + ')">' + (livre ? '↩️ Pas livré' : '✓ Livré') + '</button>';
  return h + '</div></div>';
}
function lvNouvelle() {
  selectedSpecialDay = addDays(todayISO(), 1);
  openNewSpecialOrder();
}
// Champs du brouillon (nouvelle commande ou commande ouverte)
function lvDraft(o) {
  if (!o) return currentVue === 'livraisons'
    ? { origin_shop: 'local', livraison: true, livraison_adresse: '', livraison_contact: '', livraison_frais: '', paiement: 'facture' } : {};
  return { livraison: !!o.livraison, livraison_adresse: o.livraison_adresse || '', livraison_contact: o.livraison_contact || '',
    livraison_frais: +o.livraison_frais > 0 ? String(o.livraison_frais).replace('.', ',') : '' };
}
// Ce qui part en base ; {} pour une commande ordinaire (colonnes jamais touchées)
function lvRow(d) {
  if (!d.livraison) return {};
  return { livraison: true, livraison_adresse: String(d.livraison_adresse || '').trim() || null, livraison_contact: String(d.livraison_contact || '').trim() || null, livraison_frais: lvFrais(d) || null };
}
function lvGens() {   // BackOffice : tous les prénoms, une fois chacun (Marc-Antoine et Philippe sont dans les listes des boutiques)
  const vus = {}, out = [];
  Object.keys(shopPeople).forEach(function(s) { shopPeople[s].forEach(function(g) { const k = _normClient(g.prenom); if (!vus[k]) { vus[k] = 1; out.push(g); } }); });
  return out.sort(function(a, b) { return a.prenom.localeCompare(b.prenom); });
}
function lvFormHtml(d) {
  const dow = new Date(d.pickup_date + 'T12:00').getDay();
  return '<div class="lv-form"><div class="sp-items-title">🚚 Où livrer ?</div>'
    + '<label class="sp-lbl">Adresse *</label><textarea class="sp-input" id="lv-adr" rows="2" placeholder="ex : Salle des fêtes, place Auguste Nayant, 37320 Esvres" oninput="handleSpecialFormField(\'livraison_adresse\', this.value)">' + escapeHtml(d.livraison_adresse || '') + '</textarea>'
    + '<label class="sp-lbl" style="margin-top:8px">Contact sur place, consigne <small style="font-weight:400;text-transform:none">(facultatif)</small></label><input class="sp-input" id="lv-ctc" type="text" value="' + escapeHtml(d.livraison_contact || '') + '" placeholder="ex : accueil, Mme Martin 06 12 34 56 78" oninput="handleSpecialFormField(\'livraison_contact\', this.value)">'
    + (dow === 0 || dow === 1 ? '<div class="cmd-delai-warn">⚠️ Le livreur ne fait pas de tournée le ' + (dow ? 'lundi' : 'dimanche') + ' : vois avec lui avant de promettre ce jour.</div>' : '')
    + '</div>';
}
function lvFraisHtml(d) {
  return '<div class="sp-form-row"><label class="sp-lbl">Frais de livraison <small style="font-weight:400;text-transform:none">(facultatif)</small></label>'
    + '<div class="sp-acompte" style="margin-top:0"><input class="sp-input" id="lv-frais" type="text" inputmode="decimal" style="max-width:110px" value="' + escapeHtml(d.livraison_frais || '') + '" placeholder="aucun" oninput="lvFraisTape(this.value)"><span style="font-weight:700">€</span></div></div>';
}
function lvFraisTape(v) {   // sans re-rendu : on garde le clavier ouvert
  const d = specialFormDraft; if (!d) return;
  d.livraison_frais = v;
  const n = feteEUR(specialDraftNet(d));
  ['sp-tot-net', 'sp-bar-net'].forEach(function(id) { const e = document.getElementById(id); if (e) e.textContent = n; });
  specialMajReste();
}

/* ---------- Livré / facturé ---------- */
async function lvMaj(id, patch) {
  setSyncStatus('syncing');
  const r = await supa.from('special_orders').update(Object.assign({ updated_at: new Date().toISOString() }, patch)).eq('id', id).select('id');
  if (r.error || !(r.data || []).length) { setSyncStatus('error'); showToast(r.error ? r.error.message : 'Rien enregistré, réessaie', 'error'); return false; }
  setSyncStatus('ok');
  specialOrdersData.concat(livreurLivraisons).forEach(function(o) { if (o.id === id) Object.assign(o, patch); });
  return true;
}
async function lvLivre(id, oui) {
  const liv = currentBoutique === 'livreur';
  if (!await lvMaj(id, { status: oui ? 'livree' : 'confirmee', livre_at: oui ? new Date().toISOString() : null, given_by: oui ? (liv ? 'Livreur' : 'Le Local') : null })) return;
  showToast(oui ? '🚚 Livré' : 'Remis « à livrer »', 'sync');
  if (currentVue === 'ma_journee') renderMaJournee();
  else if (currentVue === 'tournee' || currentVue === 'livraison') renderLivraison();
  else renderSpecials();
}
async function lvFacture(id, oui) {
  if (!await lvMaj(id, { facture_at: oui ? new Date().toISOString() : null, facture_par: oui ? currentBoutique : null })) return;
  showToast(oui ? '🧾 Facturé' : 'Remis « à facturer »', 'sync');
  renderSpecials();
}

/* ---------- Livreur : Ma journée + Tournée (aucun prix, rien à encaisser) ---------- */
async function lvChargerLivreur(iso) {
  livreurLivraisons = [];
  const r = await supa.from('special_orders').select('*').eq('tenant_id', TENANT_ID).eq('livraison', true).eq('pickup_date', iso);
  if (r.error) { showToast('Livraisons clients pas lues : ' + r.error.message, 'error'); return; }
  const os = (r.data || []).filter(function(o) { return o.status !== 'annulee'; });
  if (os.length) {
    const it = await specialItemsDe(os.map(function(o) { return o.id; }));
    if (it.error) showToast('Produits des livraisons pas lus : ' + it.error.message, 'error');
    os.forEach(function(o) { o.items = (it.data || []).filter(function(i) { return i.order_id === o.id; }); });
  }
  os.sort(function(a, b) { return String(a.pickup_time || '99').localeCompare(String(b.pickup_time || '99')); });
  livreurLivraisons = os;
}
function lvTel(t) { return '<a class="lv-lien" href="tel:' + escapeHtml(String(t).replace(/[^\d+]/g, '')) + '">📞 ' + escapeHtml(t) + '</a>'; }
function lvLivreurHtml() {
  if (!livreurLivraisons.length) return '';
  const reste = livreurLivraisons.filter(function(o) { return o.status !== 'livree'; }).length;
  let h = '<div class="lv-bloc"><div class="lv-bloc-h">🚚 Livraisons clients · ' + (reste ? reste + ' à livrer' : 'tout est livré ✓') + '</div>';
  livreurLivraisons.forEach(function(o) {
    const ok = o.status === 'livree';
    const par = {};
    (o.items || []).forEach(function(it) { const a = getItemProductionShop(it, o); (par[a] = par[a] || []).push(it); });
    h += '<div class="lv-card' + (ok ? ' lv-ok' : '') + '" data-id="' + escapeHtml(o.id) + '"><div class="lv-h"><b>' + (o.pickup_time ? '⏰ ' + escapeHtml(lvHeure(o)) + ' · ' : '') + escapeHtml(o.customer_name) + '</b>'
      + '<button class="livreur-check' + (ok ? ' checked' : '') + '" title="' + (ok ? 'Annuler' : 'Livré') + '" onclick="lvLivre(\'' + escapeHtml(o.id) + '\',' + (ok ? 'false' : 'true') + ')">✓</button></div>'
      + '<div class="lv-adr">📍 ' + escapeHtml(o.livraison_adresse || 'pas d\'adresse, appelle le client') + '</div>'
      + (o.livraison_contact ? '<div class="lv-ctc">👤 ' + escapeHtml(o.livraison_contact) + '</div>' : '')
      + '<div class="lv-btns">' + (o.livraison_adresse ? '<a class="lv-lien" target="_blank" rel="noopener" href="' + escapeHtml(lvMaps(o.livraison_adresse)) + '">🧭 Itinéraire</a>' : '') + (o.customer_phone ? lvTel(o.customer_phone) : '') + '</div>'
      + Object.keys(par).sort().map(function(a) {
          return '<div class="lv-items"><small>' + (a === 'local' ? 'Charger au Local' : 'Prendre à ' + escapeHtml(BOUTIQUE_NAMES[a] || a)) + '</small><br>' + lvLignesTxt({ items: par[a] }) + '</div>';
        }).join('')
      + (o.notes ? '<div class="sp-note">⭐ ' + escapeHtml(o.notes) + '</div>' : '')
      + '<div class="lv-pay"><small>' + (ok ? '✓ Livré' + (o.livre_at ? ' à ' + formatDeliveredTime(o.livre_at) : '') : (o.paiement === 'regle' ? 'Déjà réglé, rien à encaisser' : 'Le Local facture, rien à encaisser')) + '</small></div></div>';
  });
  return h + '</div>';
}
