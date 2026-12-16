/* ============================================================
   v20.407 — ⚖️ Comparatif des prix fournisseurs + 🛒 Commande de la semaine (16/12/2026)
   Maquettes validées : comparatif-prix-mockup.html, commande-fournisseurs-mockup.html (Phil : « Oui, code les deux »).
   Chargé par fiches.html : utilise ses globales (mats, pa, supa, compte, ftSite, socDe, socLbl, socs, esc, norm, fe, fq, num,
   toast, ftOpen, ftClose, matById, aujourdhui, paOpen, paRecharger, FT_SITES) et FTC.
   - Comparatif : par société, une ligne par matière, une colonne par fournisseur (prix au kg / L / pièce de son dernier prix),
     vert = le moins cher, rouge = le plus cher, ▲ / ▼ = par rapport au prix d'avant du même fournisseur, 🔒 = prix bloqué
     (ft_prix_achat.bloque_jusquau). Un appui = la courbe (marches : un prix vaut jusqu'au suivant) sur 6 ou 12 mois.
   - Commande : liste habituelle du site (ach_listes), quantités en colis du fournisseur choisi (contenu = la quantité du prix),
     le moins cher proposé en vert, raison demandée sinon, récap par fournisseur (franco, mail / WhatsApp / copier), « ✓ Commandé »
     enregistré (ach_commandes). Brouillon gardé sur la tablette (localStorage lbdd_cde_<site>).
   ============================================================ */
const ACH_COUL = ['#2A6CB0', '#B07A12', '#7A4FA0', '#00968F']; // palette validée (4 fournisseurs, ordre fixe) ; au-delà : gris + initiale
const ACH_SITES = [['local', 'Le Local'], ['veigne', 'Veigné'], ['tours', 'Tours Grand Marché'], ['saint-avertin', 'St-Avertin']];
const ACH_RAISONS = ['Qualité différente', 'Livré plus vite', 'Pour atteindre le franco', 'Rupture chez l\'autre', 'Prix bloqué / contrat', 'Autre'];
const ACH_CANAUX = [['mail', '📧 mail'], ['whatsapp', '💬 WhatsApp'], ['telephone', '📞 téléphone'], ['sur_place', '🛒 sur place']];
let achFour = [], achListes = [], achCmd = [], achCharge = false, achManque = false;
let cmpSoc = '', cmpFiltre = '', cmpQ = '', cmpOuvert = null, cmpPer = 12;
let cdeSite = '', cdeFiltre = '', cdeQ = '', cdeEtat = null;

function achSiteCompte() { const m = String(compte || '').match(/^achats-(.+)$/); return m ? m[1] : null; } // achats-saint-avertin → saint-avertin
function achPeutPrix() { return compte === 'backoffice' || compte === 'master' || compte === 'communication'; } // noter un prix / un prix bloqué
function achBo() { return compte === 'backoffice' || compte === 'master'; }
async function achLoad(force) {
  if (achCharge && !force) return;
  const [f, l, c] = await Promise.all([ftAll('ach_fournisseurs', '*').catch(() => null), ftAll('ach_listes', '*').catch(() => null),
    ftAll('ach_commandes', '*', q => q.gte('commande_le', new Date(Date.now() - 120 * 864e5).toISOString())).catch(() => null)]);
  achManque = l === null || c === null;
  achFour = f || []; achListes = l || []; achCmd = c || []; achCharge = true;
}
// ---------- prix par fournisseur ----------
function achDate(d) { return String(d || '').slice(0, 10); }
function achAuj() { return aujourdhui(); }
function achJours(d) { return Math.round((new Date(achDate(d) + 'T12:00:00') - new Date(achAuj() + 'T12:00:00')) / 864e5); }
function achDfr(d) { const p = achDate(d).split('-'); return p[2] + '/' + p[1] + (p[0] !== achAuj().slice(0, 4) ? '/' + p[0].slice(2) : ''); }
function achFourCle(n) { return norm(n || '') || '?'; }
function achFiche(nom) { const k = achFourCle(nom); return achFour.find(f => achFourCle(f.nom) === k || (f.alias || []).some(a => achFourCle(a) === k)) || null; }
function achUnite(m, r) { const u = FTC.prixUnitaire(r); if (!u) return null; if (u.parKg != null) return { v: u.parKg, u: String(m && m.unite || '').toLowerCase() === 'l' ? 'L' : 'kg' }; return u.parPiece != null ? { v: u.parPiece, u: 'pièce' } : null; }
function achContenu(r) { // ce que contient le prix (le colis) dans l'unité de comparaison
  const u = String(r.unite || 'kg').toLowerCase();
  if (u === 'pièce' || u === 'piece') return { q: +r.qte || 1, u: 'pièce', lib: (+r.qte || 1) > 1 ? 'colis de ' + fq(+r.qte) : 'pièce' };
  const k = FTC.enKg(+r.qte || 1, r.unite); const L = u === 'l' || u === 'cl';
  return { q: k || 1, u: L ? 'L' : 'kg', lib: (k && k !== 1 ? 'colis de ' + fq(k) + ' ' + (L ? 'L' : 'kg') : (L ? 'litre' : 'kg')) };
}
/* données d'une société : fournisseurs (ordre fixe : le plus de matières d'abord), et par matière les séries de chaque fournisseur */
function achDonnees(soc) {
  const rows = pa.filter(r => r.societe === soc && r.prix != null);
  const parF = {}; rows.forEach(r => { const k = achFourCle(r.fournisseur); (parF[k] = parF[k] || { nom: r.fournisseur || 'Sans fournisseur', ids: new Set() }).ids.add(r.ingredient_id); });
  const fours = Object.keys(parF).map(k => ({ k: k, nom: parF[k].nom, n: parF[k].ids.size })).sort((a, b) => b.n - a.n || norm(a.nom).localeCompare(norm(b.nom)));
  fours.forEach((f, i) => { f.c = ACH_COUL[i] || '#6A6C75'; f.i = (String(f.nom).replace(/[^A-Za-zÀ-ÿ]/g, '')[0] || '?').toUpperCase(); f.fiche = achFiche(f.nom); });
  const parM = {};
  rows.forEach(r => { const m = matById(r.ingredient_id); if (!m || m.actif === false) return; const u = achUnite(m, r); if (!u) return;
    const e = parM[r.ingredient_id] = parM[r.ingredient_id] || { m: m, s: {} };
    (e.s[achFourCle(r.fournisseur)] = e.s[achFourCle(r.fournisseur)] || []).push({ d: achDate(r.date_effet), v: u.v, u: u.u, r: r }); });
  const auj = achAuj(), an = (+auj.slice(0, 4) - 1) + auj.slice(4);
  const lignes = Object.keys(parM).map(id => {
    const e = parM[id], L = [];
    Object.keys(e.s).forEach(k => {
      const h = e.s[k].sort((a, b) => a.d.localeCompare(b.d) || String(a.r.saisi_le || '').localeCompare(String(b.r.saisi_le || '')) || (+a.r.id || 0) - (+b.r.id || 0));
      const cur = h[h.length - 1]; let pv = null; for (let j = h.length - 2; j >= 0; j--) if (Math.abs(h[j].v - cur.v) > 1e-6) { pv = h[j]; break; }
      let avant = null; h.forEach(x => { if (x.d <= an) avant = x; });
      L.push({ k: k, f: fours.find(f => f.k === k), h: h, cur: cur, v: cur.v, u: cur.u, pv: pv, var: pv ? (cur.v - pv.v) / pv.v * 100 : 0,
        lock: cur.r.bloque_jusquau && achDate(cur.r.bloque_jusquau) >= auj ? achDate(cur.r.bloque_jusquau) : null, avant: avant ? avant.v : h[0].v });
    });
    const vs = L.map(x => x.v), min = Math.min(...vs), max = Math.max(...vs);
    L.forEach(x => { x.cl = L.length < 2 ? 'seul' : x.v === min ? 'best' : x.v === max ? 'worst' : 'mid'; });
    const best0 = Math.min(...L.map(x => x.avant));
    // fournisseur « actuel » = celui du dernier prix toutes sources confondues
    const dernier = L.slice().sort((a, b) => b.cur.d.localeCompare(a.cur.d))[0];
    return { id: id, m: e.m, L: L, min: min, max: max, an: (min - best0) / best0 * 100, actuel: dernier, u: L[0].u };
  }).sort((a, b) => norm(a.m.categorie || '').localeCompare(norm(b.m.categorie || '')) || norm(a.m.nom).localeCompare(norm(b.m.nom)));
  return { fours: fours, lignes: lignes };
}
// consommation par mois d'une matière dans une société : listes habituelles des sites de la société × 4,33 (commande de la semaine)
function achConsoMois(soc, id) { return achListes.filter(l => l.ingredient_id === id && socDe(l.site) === soc).reduce((s, l) => s + (+l.qte || 0), 0) * 4.33; }
function achEco(soc, x) { if (x.L.length < 2) return 0; const q = achConsoMois(soc, x.id); return q ? Math.max(0, (x.actuel.v - x.min) * q) : 0; }
const achPc = x => (x > 0 ? '+' : x < 0 ? '−' : '') + String(Math.abs(x).toFixed(Math.abs(x) < 10 ? 1 : 0)).replace('.', ',').replace(/,0$/, '') + ' %';
const achEu = (x, d) => (x < 0 ? '−' : '') + fe(Math.abs(x), d == null ? 2 : d) + ' €';

/* ======================= ⚖️ Comparatif ======================= */
async function renderCmp() {
  const main = document.getElementById('main');
  if (!achCharge) { main.innerHTML = '<div class="muted">Chargement…</div>'; await achLoad(); }
  const sa = achSiteCompte();
  if (!cmpSoc || socs().indexOf(cmpSoc) === -1) cmpSoc = socDe(sa || ftSite || 'veigne');
  const D = achDonnees(cmpSoc);
  let h = '<div class="ach-titre"><div><h2 style="margin:0">⚖️ Comparatif des prix</h2><div class="muted">Prix HT ramenés au kg, au litre ou à la pièce · d\'après les factures et les prix tapés</div></div><span style="flex:1"></span>'
    + (sa ? '<b>' + esc(socLbl(cmpSoc)) + '</b>' : '<select onchange="cmpSoc=this.value;cmpOuvert=null;renderCmp()">' + socs().map(s => '<option value="' + s + '"' + (s === cmpSoc ? ' selected' : '') + '>' + esc(socLbl(s)) + '</option>').join('') + '</select>') + '</div>';
  if (!D.lignes.length) { main.innerHTML = h + '<div class="card banner warn">Aucun prix d\'achat pour cette société. Ils arrivent avec les factures (🧾) ou l\'import Excel des prix (💶 Prix d\'achat).</div>'; return; }
  h += '<div class="ach-alerts">' + cmpAlertes(D) + '</div><div class="ach-kpis">' + cmpKpis(D) + '</div><div class="ach-fours">' + cmpFours(D) + '</div>';
  h += '<div class="bar" id="cmpFiltres"></div><div class="card" style="padding:0;overflow-x:auto"><table class="ach-t" id="cmpT"></table></div>'
    + '<div class="muted" style="font-size:12.5px;margin-top:10px;line-height:1.8"><span class="ach-px best" style="min-width:0;padding:0 8px">le moins cher</span> <span class="ach-px worst" style="min-width:0;padding:0 8px">le plus cher</span> <span class="ach-px seul" style="min-width:0;padding:0 8px">un seul fournisseur</span> · '
    + '<span class="ach-up">▲</span> / <span class="ach-down">▼</span> = par rapport au prix d\'avant chez le même fournisseur · <span class="ach-lock">🔒 jusqu\'au …</span> prix garanti (orange : se termine dans moins d\'un mois).'
    + ' « Où se situent les prix » : un rond par fournisseur, du moins cher (gauche) au plus cher (droite). L\'économie suppose la commande habituelle des sites (🛒) chaque semaine.</div>';
  main.innerHTML = h; cmpRenderFiltres(D); cmpRenderTable(D);
}
function cmpAlertes(D) {
  const locks = [], ups = []; D.lignes.forEach(x => x.L.forEach(y => { if (y.lock) locks.push({ x: x, y: y }); if (y.var > 0.05) ups.push({ x: x, y: y }); }));
  locks.sort((a, b) => a.y.lock.localeCompare(b.y.lock)); ups.sort((a, b) => b.y.cur.d.localeCompare(a.y.cur.d) || b.y.var - a.y.var);
  const ecos = D.lignes.map(x => ({ x: x, e: achEco(cmpSoc, x) })).filter(e => e.e > 0.5).sort((a, b) => b.e - a.e);
  const c = (cls, ic, t, b, s, id) => '<div class="ach-al ' + cls + '" onclick="cmpOuvrir(\'' + esc(id) + '\')"><div class="ic">' + ic + '</div><div><small>' + t + '</small><b>' + b + '</b><span>' + s + '</span></div></div>';
  let h = '';
  if (locks.length) { const l = locks[0]; h += c('a-lock', '🔒', 'Prix bloqué', esc(l.x.m.nom) + ' · ' + esc(l.y.f.nom), 'Garanti jusqu\'au ' + achDfr(l.y.lock) + ', <b style="color:var(--orange)">dans ' + achJours(l.y.lock) + ' jours</b>.', l.x.id); }
  else h += c('a-lock', '🔒', 'Prix bloqués', 'Aucun noté', 'Un prix garanti par un fournisseur se note sur le prix (✏️ dans la courbe).', '');
  if (ups.length) { const u = ups[0]; h += c('a-up', '📈', 'Dernière hausse', esc(u.x.m.nom) + ' · ' + esc(u.y.f.nom), '<b class="ach-up">▲ ' + achPc(u.y.var) + '</b> le ' + achDfr(u.y.cur.d) + ' (' + achEu(u.y.pv.v) + ' → ' + achEu(u.y.v) + ' / ' + u.y.u + ').', u.x.id); }
  else h += c('a-up', '📈', 'Hausses', 'Aucune', 'Pas de hausse dans les derniers prix.', '');
  if (ecos.length) { const e = ecos[0], b = e.x.L.find(y => y.cl === 'best'); h += c('a-eco', '💡', 'Meilleure affaire', esc(e.x.m.nom) + ' chez ' + esc(b.f.nom), 'Au lieu de ' + esc(e.x.actuel.f.nom) + ' : <b class="ach-down">≈ ' + achEu(e.e, 0) + ' de moins par mois</b>.', e.x.id); }
  else h += c('a-eco', '💡', 'Meilleure affaire', '—', 'Il faut au moins deux fournisseurs pour une même matière (et la liste habituelle 🛒 pour chiffrer).', '');
  return h;
}
function cmpIndice(D) { // panier au meilleur prix, mois par mois sur 12 mois (pondéré par la conso habituelle, sinon à poids égal)
  const auj = new Date(achAuj() + 'T12:00:00'), pts = [];
  for (let i = 12; i >= 0; i--) { const d = new Date(auj); d.setMonth(d.getMonth() - i); const iso = d.toISOString().slice(0, 10); let s = 0, n = 0;
    D.lignes.forEach(x => { const w = achConsoMois(cmpSoc, x.id) || 1; let b = null; x.L.forEach(y => { let v = null; y.h.forEach(p => { if (p.d <= iso) v = p.v; }); if (v == null) v = y.h[0].v; if (b == null || v < b) b = v; }); s += b * w; n += w; });
    pts.push(s / n); }
  const base = pts[0], P = pts.map(v => v / base * 100), W = 300, H = 46, lo = Math.min(...P) - 1, hi = Math.max(...P) + 1, X = i => 4 + i * (W - 8) / 12, Y = v => H - 4 - (v - lo) / (hi - lo) * (H - 10);
  const d = P.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
  return { v: P[12] - 100, svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '"><path d="' + d + ' L' + X(12) + ' ' + H + ' L' + X(0) + ' ' + H + 'Z" fill="#F6E9C8" opacity=".7"/><path d="' + d + '" fill="none" stroke="#8B6914" stroke-width="2"/><circle cx="' + X(12) + '" cy="' + Y(P[12]) + '" r="4" fill="#8B6914" stroke="#fff" stroke-width="2"/></svg>' };
}
function cmpKpis(D) {
  const ind = cmpIndice(D); let up = 0, dn = 0, lk = 0, fin = 0, eco = 0;
  D.lignes.forEach(x => { eco += achEco(cmpSoc, x); x.L.forEach(y => { if (y.var > 0.05) up++; if (y.var < -0.05) dn++; if (y.lock) { lk++; if (achJours(y.lock) < 31) fin++; } }); });
  return '<div class="ach-kpi"><small>Vos matières coûtent, en 12 mois</small><div class="big ' + (ind.v > 0.05 ? 'ach-up' : ind.v < -0.05 ? 'ach-down' : '') + '">' + (ind.v > 0.05 ? '▲ ' : ind.v < -0.05 ? '▼ ' : '') + achPc(ind.v) + '</div><div class="sub">au meilleur prix' + (achListes.length ? ', pondéré par vos commandes habituelles' : '') + '</div>' + ind.svg + '</div>'
    + '<div class="ach-kpi"><small>Économie possible</small><div class="big" style="color:var(--green)">' + (eco > 0.5 ? '≈ ' + achEu(eco, 0) : '—') + '</div><div class="sub">' + (achListes.length ? 'par mois, en prenant partout le moins cher' : 'remplis la liste habituelle 🛒 pour la chiffrer') + '</div></div>'
    + '<div class="ach-kpi"><small>Derniers prix</small><div class="big"><span class="ach-up">▲ ' + up + '</span> <span class="ach-down" style="font-size:18px">▼ ' + dn + '</span></div><div class="sub">en hausse · en baisse</div></div>'
    + '<div class="ach-kpi"><small>Prix bloqués</small><div class="big" style="color:var(--blue)">🔒 ' + lk + '</div><div class="sub" style="color:var(--orange)">' + (fin ? fin + ' se termine dans moins d\'un mois' : 'aucun ne se termine bientôt') + '</div></div>';
}
function cmpFours(D) {
  return D.fours.slice(0, 8).map(f => { let nb = 0, best = 0, ev = [], lk = 0;
    D.lignes.forEach(x => { const y = x.L.find(z => z.k === f.k); if (!y) return; nb++; if (y.cl === 'best') best++; if (y.lock) lk++; ev.push((y.v - y.avant) / y.avant * 100); });
    const moy = ev.reduce((s, v) => s + v, 0) / (ev.length || 1);
    return '<div class="ach-four" style="--c:' + f.c + '"><div class="n"><span class="ach-dot" style="background:' + f.c + '">' + esc(f.i) + '</span>' + esc(f.nom) + '</div><div class="st"><div><b>' + best + ' / ' + nb + '</b>le moins cher</div>'
      + '<div><b class="' + (moy > 0.05 ? 'ach-up' : moy < -0.05 ? 'ach-down' : '') + '">' + (moy > 0.05 ? '▲ ' : moy < -0.05 ? '▼ ' : '') + achPc(moy) + '</b>sur 12 mois</div>' + (lk ? '<div><b style="color:var(--blue)">🔒 ' + lk + '</b>bloqué' + (lk > 1 ? 's' : '') + '</div>' : '') + '</div></div>'; }).join('');
}
function cmpTags(x) { return { up: x.L.some(y => y.var > 0.05), down: x.L.some(y => y.var < -0.05), lock: x.L.some(y => y.lock), multi: x.L.length > 1 }; }
function cmpRenderFiltres(D) {
  const n = t => D.lignes.filter(x => cmpTags(x)[t]).length;
  document.getElementById('cmpFiltres').innerHTML = [['', 'Toutes', D.lignes.length], ['up', '▲ En hausse', n('up')], ['down', '▼ En baisse', n('down')], ['lock', '🔒 Prix bloqués', n('lock')], ['multi', '⚖️ À comparer', n('multi')]]
    .map(x => '<span class="chip' + (cmpFiltre === x[0] ? ' on' : '') + '" onclick="cmpFiltre=\'' + x[0] + '\';renderCmp()">' + x[1] + ' (' + x[2] + ')</span>').join('')
    + '<input class="q" placeholder="🔍 Chercher une matière" value="' + esc(cmpQ) + '" oninput="cmpQ=this.value;cmpRenderTable(achDonnees(cmpSoc))">';
}
function cmpPiste(x) {
  if (x.L.length < 2) return '<span class="muted" style="font-size:12.5px">un seul fournisseur</span>';
  const pos = v => 10 + (v - x.min) / ((x.max - x.min) || 1) * 170;
  return '<div class="ach-piste"><div class="rail"></div>' + x.L.map(y => '<div class="pin" style="left:' + pos(y.v) + 'px" title="' + esc(y.f.nom) + ' : ' + achEu(y.v) + '"><span class="ach-dot" style="background:' + y.f.c + '">' + esc(y.f.i) + '</span></div>').join('')
    + '<span class="lo">' + achEu(x.min) + '</span><span class="hi">' + achEu(x.max) + '</span></div>';
}
function cmpCell(y) {
  if (!y) return '<td><span class="muted">—</span></td>';
  const s = y.var > 0.05 ? '<span class="ach-up">▲ ' + achPc(y.var) + '</span>' : y.var < -0.05 ? '<span class="ach-down">▼ ' + achPc(y.var) + '</span>' : '<span class="muted">= stable</span>';
  const lk = y.lock ? '<br><span class="ach-lock' + (achJours(y.lock) < 31 ? ' fin' : '') + '">🔒 ' + (achJours(y.lock) < 31 ? 'fin le ' : 'jusqu\'au ') + achDfr(y.lock) + '</span>' : '';
  const tg = y.cl === 'best' ? '<span class="tag b">✓ le moins cher</span>' : y.cl === 'worst' ? '<span class="tag w">le plus cher</span>' : '';
  return '<td><span class="ach-px ' + y.cl + '">' + tg + '<span class="v">' + achEu(y.v, y.u === 'pièce' ? 3 : 2) + '</span><span class="u"> / ' + y.u + '</span><div class="t">' + s + '</div>' + lk + '</span></td>';
}
function cmpRenderTable(D) {
  const el = document.getElementById('cmpT'); if (!el) return;
  const F = D.fours.slice(0, 6), q = norm(cmpQ);
  let h = '<tr><th class="l">Matière</th><th>Où se situent les prix<br><span style="font-size:11px">le moins cher ← → le plus cher</span></th>'
    + F.map(f => '<th><span class="ach-dot" style="background:' + f.c + ';width:18px;height:18px;font-size:10px">' + esc(f.i) + '</span><br>' + esc(f.nom) + '</th>').join('')
    + (D.fours.length > 6 ? '<th>Autres</th>' : '') + '<th>Écart<br>max − min</th><th>Meilleur prix<br>sur 12 mois</th></tr>';
  let n = 0;
  D.lignes.forEach(x => {
    if (cmpFiltre && !cmpTags(x)[cmpFiltre]) return; if (q && norm(x.m.nom).indexOf(q) === -1) return; n++;
    const ec = x.L.length > 1 ? '<b style="color:' + ((x.max - x.min) / x.min > 0.08 ? 'var(--red)' : 'inherit') + '">' + achEu(x.max - x.min, x.u === 'pièce' ? 3 : 2) + '</b><div class="muted" style="font-size:12px">' + achPc((x.max - x.min) / x.min * 100) + '</div>' : '<span class="muted">—</span>';
    const autres = x.L.filter(y => F.indexOf(y.f) === -1);
    h += '<tr class="ach-m' + (cmpOuvert === x.id ? ' open' : '') + '" onclick="cmpBasculer(\'' + esc(x.id) + '\')"><td class="l"><b>' + esc(x.m.nom) + '</b><div class="muted" style="font-size:12.5px">' + esc(x.m.categorie || '') + '</div></td><td>' + cmpPiste(x) + '</td>'
      + F.map(f => cmpCell(x.L.find(y => y.k === f.k))).join('') + (D.fours.length > 6 ? '<td>' + (autres.length ? autres.map(y => esc(y.f.nom) + ' ' + achEu(y.v)).join('<br>') : '<span class="muted">—</span>') + '</td>' : '')
      + '<td>' + ec + '</td><td><span class="' + (x.an > 0.05 ? 'ach-up' : x.an < -0.05 ? 'ach-down' : 'muted') + '">' + (x.an > 0.05 ? '▲ ' : x.an < -0.05 ? '▼ ' : '= ') + achPc(x.an) + '</span></td></tr>';
    if (cmpOuvert === x.id) h += '<tr class="ach-detail"><td colspan="' + (F.length + 4 + (D.fours.length > 6 ? 1 : 0)) + '">' + cmpDetail(x) + '</td></tr>';
  });
  el.innerHTML = n ? h : h + '<tr><td colspan="9" class="muted" style="padding:16px">Rien ici.</td></tr>';
  if (cmpOuvert) cmpBrancher(D.lignes.find(x => x.id === cmpOuvert));
}
function cmpBasculer(id) { cmpOuvert = cmpOuvert === id ? null : id; cmpRenderTable(achDonnees(cmpSoc)); }
function cmpOuvrir(id) { if (!id) return; cmpFiltre = ''; cmpQ = ''; cmpOuvert = id; renderCmp().then(() => { const r = document.querySelector('tr.ach-m.open'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
// ----- courbe -----
const CW = 680, CH = 280, PL = 52, PR = 130, PT = 16, PB = 30;
function cmpEchelle(x) {
  const auj = new Date(achAuj() + 'T12:00:00'), t1 = auj.getTime(), d0 = new Date(auj); d0.setMonth(d0.getMonth() - cmpPer); const t0 = d0.getTime();
  const fins = x.L.filter(y => y.lock).map(y => new Date(y.lock + 'T12:00:00').getTime()), maxF = fins.length ? Math.max(...fins) : t1;
  const t2 = Math.min(Math.max(t1, maxF), t1 + 183 * 864e5) + (maxF > t1 ? 12 * 864e5 : 0);
  const vals = []; x.L.forEach(y => { y.h.forEach(p => { if (new Date(p.d + 'T12:00:00').getTime() >= t0) vals.push(p.v); }); vals.push(y.v); let av = null; y.h.forEach(p => { if (new Date(p.d + 'T12:00:00').getTime() < t0) av = p.v; }); if (av != null) vals.push(av); });
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || hi * 0.05 || 1) * 0.18;
  return { t0: t0, t1: t1, t2: t2, lo: lo - pad, hi: hi + pad, X: t => PL + (t - t0) / (t2 - t0) * (CW - PL - PR), Y: v => PT + (hi + pad - v) / ((hi + pad) - (lo - pad)) * (CH - PT - PB) };
}
function cmpCourbe(x) {
  const S = cmpEchelle(x), dec = x.u === 'pièce' ? 3 : 2; let s = '<svg id="cmpSvg" viewBox="0 0 ' + CW + ' ' + CH + '" style="width:100%;height:auto;display:block;touch-action:pan-y">';
  for (let g = 0; g <= 4; g++) { const v = S.lo + (S.hi - S.lo) * g / 4; s += '<line x1="' + PL + '" x2="' + (CW - PR) + '" y1="' + S.Y(v) + '" y2="' + S.Y(v) + '" stroke="#F0E9DA"/><text x="' + (PL - 8) + '" y="' + (S.Y(v) + 4) + '" font-size="11" text-anchor="end" fill="#8A8578">' + v.toFixed(dec).replace('.', ',') + '</text>'; }
  const xa = S.X(S.t1);
  if (S.t2 > S.t1 + 864e5) s += '<rect x="' + xa + '" y="' + PT + '" width="' + (CW - PR - xa) + '" height="' + (CH - PT - PB) + '" fill="#F4F1EA"/><text x="' + (xa + 6) + '" y="' + (PT + 13) + '" font-size="11" fill="#8A8578">à venir</text>';
  s += '<line x1="' + xa + '" x2="' + xa + '" y1="' + PT + '" y2="' + (CH - PB) + '" stroke="#C8BFA9" stroke-dasharray="3 3"/><text x="' + (xa - 4) + '" y="' + (CH - PB - 6) + '" font-size="10.5" fill="#8A8578" text-anchor="end">aujourd\'hui</text>';
  const M = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  for (let d = new Date(S.t0); d.getTime() <= S.t2; d.setMonth(d.getMonth() + (cmpPer > 6 ? 2 : 1))) { const m1 = new Date(d.getFullYear(), d.getMonth(), 1, 12); if (m1.getTime() < S.t0) continue;
    s += '<text x="' + S.X(m1.getTime()) + '" y="' + (CH - 10) + '" font-size="11" text-anchor="middle" fill="#8A8578">' + M[m1.getMonth()] + (m1.getMonth() === 0 ? ' ' + String(m1.getFullYear()).slice(2) : '') + '</text>'; }
  const ends = [];
  x.L.forEach(y => {
    const T = p => Math.max(S.t0, new Date(p.d + 'T12:00:00').getTime()); let st = '', prev = null;
    let av = null; y.h.forEach(p => { if (new Date(p.d + 'T12:00:00').getTime() < S.t0) av = p; });
    const pts = (av ? [{ d: new Date(S.t0).toISOString().slice(0, 10), v: av.v, debut: true }] : []).concat(y.h.filter(p => new Date(p.d + 'T12:00:00').getTime() >= S.t0));
    pts.forEach(p => { const X0 = S.X(T(p)), Y0 = S.Y(p.v); st += prev == null ? 'M' + X0 + ' ' + Y0 : ' H' + X0 + ' V' + Y0; prev = p; });
    if (!pts.length) return;
    s += '<path d="' + st + ' H' + xa + '" fill="none" stroke="' + y.f.c + '" stroke-width="2.4" stroke-linejoin="round"/>';
    pts.forEach((p, i) => { if (!p.debut) s += '<circle cx="' + S.X(T(p)) + '" cy="' + S.Y(p.v) + '" r="4" fill="' + y.f.c + '" stroke="#fff" stroke-width="2"><title>' + esc(y.f.nom) + ' · ' + achDfr(p.d) + ' : ' + achEu(p.v, dec) + '</title></circle>'; });
    if (y.lock) { const xe = S.X(Math.min(new Date(y.lock + 'T12:00:00').getTime(), S.t2));
      if (xe > xa + 4) s += '<line x1="' + xa + '" x2="' + xe + '" y1="' + S.Y(y.v) + '" y2="' + S.Y(y.v) + '" stroke="' + y.f.c + '" stroke-width="2.4" stroke-dasharray="6 5"/><text x="' + xe + '" y="' + (S.Y(y.v) - 8) + '" font-size="12" text-anchor="middle">🔒</text><text x="' + xe + '" y="' + (S.Y(y.v) + 17) + '" font-size="10.5" text-anchor="middle" fill="#555">jusqu\'au ' + achDfr(y.lock) + '</text>'; }
    ends.push({ y: S.Y(y.v), t: String(y.f.nom).split(' ')[0] + ' ' + achEu(y.v, dec), c: y.f.c });
  });
  ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
  ends.forEach(e => { s += '<circle cx="' + (CW - PR + 12) + '" cy="' + (e.y - 4) + '" r="4" fill="' + e.c + '"/><text x="' + (CW - PR + 20) + '" y="' + e.y + '" font-size="12" fill="#3D2B1F">' + esc(e.t) + '</text>'; });
  return s + '<line id="cmpXh" x1="0" x2="0" y1="' + PT + '" y2="' + (CH - PB) + '" stroke="#3D2B1F" stroke-width="1" opacity="0"/></svg>';
}
function cmpBrancher(x) {
  const svg = document.getElementById('cmpSvg'), tip = document.getElementById('cmpTip'), xh = document.getElementById('cmpXh'); if (!svg || !x) return;
  const S = cmpEchelle(x), dec = x.u === 'pièce' ? 3 : 2;
  const mv = ev => { const r = svg.getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left, X0 = cx / r.width * CW;
    const t = S.t0 + (X0 - PL) / (CW - PL - PR) * (S.t2 - S.t0); if (t < S.t0 || t > S.t1 + 864e5) { tip.style.display = 'none'; xh.setAttribute('opacity', 0); return; }
    const iso = new Date(t).toISOString().slice(0, 10); xh.setAttribute('x1', S.X(t)); xh.setAttribute('x2', S.X(t)); xh.setAttribute('opacity', .35);
    const rows = x.L.map(y => { let v = null; y.h.forEach(p => { if (p.d <= iso) v = p.v; }); return v == null ? null : { y: y, v: v }; }).filter(Boolean).sort((a, b) => a.v - b.v);
    if (!rows.length) { tip.style.display = 'none'; return; }
    tip.innerHTML = '<b>' + achDfr(iso) + '</b>' + rows.map((z, i) => '<div><span><span class="ach-dot" style="width:10px;height:10px;background:' + z.y.f.c + ';box-shadow:none"></span> ' + esc(z.y.f.nom) + '</span><b>' + achEu(z.v, dec) + (i === 0 && rows.length > 1 ? ' ✓' : '') + '</b></div>').join('');
    tip.style.display = 'block'; const px = S.X(t) / CW * r.width; tip.style.left = Math.min(px + 14, r.width - 200) + 'px'; tip.style.top = '18px'; };
  svg.addEventListener('mousemove', mv); svg.addEventListener('touchmove', mv, { passive: true }); svg.addEventListener('touchstart', mv, { passive: true });
  svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; xh.setAttribute('opacity', 0); });
}
function cmpDetail(x) {
  const best = x.L.find(y => y.cl === 'best'), worst = x.L.find(y => y.cl === 'worst'), dec = x.u === 'pièce' ? 3 : 2;
  const leg = x.L.map(y => '<span><i style="background:' + y.f.c + '"></i>' + esc(y.f.nom) + '</span>').join('') + (x.L.some(y => y.lock) ? '<span><i style="background:repeating-linear-gradient(90deg,#666 0 5px,transparent 5px 9px)"></i>prix garanti</span>' : '');
  let dit = '';
  if (best && worst) dit += '<li>⚖️<span><b style="color:var(--green)">' + esc(best.f.nom) + '</b> est le moins cher (' + achEu(best.v, dec) + ' / ' + x.u + '), <b style="color:var(--red)">' + esc(worst.f.nom) + '</b> le plus cher (' + achEu(worst.v, dec) + ') : <b>' + achPc((worst.v - best.v) / best.v * 100) + '</b> d\'écart.</span></li>';
  else dit += '<li>ℹ️<span>Un seul fournisseur : rien à comparer pour l\'instant. Le prix d\'un autre fournisseur (facture ou prix tapé) s\'ajoutera ici tout seul.</span></li>';
  const e = achEco(cmpSoc, x); if (e > 0.5) dit += '<li>💡<span>Dernier prix chez ' + esc(x.actuel.f.nom) + ' ; chez ' + esc(best.f.nom) + ' : <b class="ach-down">≈ ' + achEu(e, 0) + ' de moins par mois</b> (commande habituelle des sites).</span></li>';
  x.L.filter(y => y.var > 3).forEach(y => { dit += '<li>📈<span>' + esc(y.f.nom) + ' : <b class="ach-up">▲ ' + achPc(y.var) + '</b> le ' + achDfr(y.cur.d) + ' (' + achEu(y.pv.v, dec) + ' → ' + achEu(y.v, dec) + ').</span></li>'; });
  x.L.filter(y => y.lock).forEach(y => { dit += '<li>🔒<span>' + esc(y.f.nom) + ' : prix garanti jusqu\'au ' + achDfr(y.lock) + (achJours(y.lock) < 31 ? ' · <b style="color:var(--orange)">à renégocier, plus que ' + achJours(y.lock) + ' jours</b>' : '') + '.</span></li>'; });
  dit += '<li>📅<span>Sur 12 mois, le meilleur prix a ' + (x.an > 0.05 ? '<b class="ach-up">augmenté de ' + achPc(x.an).slice(1) + '</b>' : x.an < -0.05 ? '<b class="ach-down">baissé de ' + achPc(x.an).slice(1) + '</b>' : 'pas bougé') + '.</span></li>';
  const hist = x.L.slice().sort((a, b) => a.v - b.v).map(y => '<tr><td><span class="ach-dot" style="width:12px;height:12px;background:' + y.f.c + ';box-shadow:none"></span> ' + esc(y.f.nom) + '</td><td><b>' + achEu(y.v, dec) + '</b></td><td class="muted">' + (y.pv ? 'avant ' + achEu(y.pv.v, dec) : '—') + '</td><td>' + achDfr(y.cur.d) + '</td>'
    + (achBo() ? '<td><button class="b sm" title="Prix bloqué jusqu\'au…" onclick="event.stopPropagation();cmpBloquer(\'' + esc(String(y.cur.r.id)) + '\')">🔒</button></td>' : '') + '</tr>').join('');
  return '<div class="ach-dgrid"><div class="ach-panel"><h3>' + esc(x.m.nom) + ' <span class="muted" style="font-weight:normal;font-size:13px">prix HT au ' + x.u + '</span>'
    + '<span class="ach-seg">' + [[6, '6 mois'], [12, '12 mois'], [24, '2 ans']].map(p => '<button class="' + (cmpPer === p[0] ? 'on' : '') + '" onclick="event.stopPropagation();cmpPer=' + p[0] + ';cmpRenderTable(achDonnees(cmpSoc))">' + p[1] + '</button>').join('') + '</span></h3>'
    + '<div class="ach-leg">' + leg + '</div><div style="position:relative">' + cmpCourbe(x) + '<div class="ach-tip" id="cmpTip"></div></div></div>'
    + '<div class="ach-panel"><h3>Ce qu\'il faut retenir</h3><ul class="ach-lst">' + dit + '</ul><h3 style="margin-top:12px">Prix du moment</h3><table class="ach-hist">' + hist + '</table>'
    + (achPeutPrix() ? '<div class="bar" style="margin-top:12px"><button class="b gold" onclick="event.stopPropagation();paOpen(\'' + esc(x.id) + '\',\'' + cmpSoc + '\')">✏️ Noter un prix</button></div>' : '') + '</div></div>';
}
async function cmpBloquer(id) {
  const r = pa.find(z => String(z.id) === String(id)); if (!r) return;
  const v = prompt('Prix garanti par ' + (r.fournisseur || 'le fournisseur') + ' jusqu\'au (JJ/MM/AAAA) ? Vide = pas bloqué.', r.bloque_jusquau ? achDate(r.bloque_jusquau).split('-').reverse().join('/') : '');
  if (v === null) return;
  let d = null; const t = String(v).trim();
  if (t) { const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (!m) { toast('Date à écrire comme 30/06/2027'); return; } d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
  const res = await supa.from('ft_prix_achat').update({ bloque_jusquau: d }).eq('id', r.id);
  if (res.error) { toast(/column/.test(res.error.message || '') ? 'Le fichier SQL v20.407 n\'est pas encore lancé' : 'Pas enregistré : ' + (res.error.message || '')); return; }
  r.bloque_jusquau = d; toast(d ? 'Prix bloqué jusqu\'au ' + t : 'Prix débloqué'); cmpRenderTable(achDonnees(cmpSoc));
}

/* ======================= 🛒 Commande de la semaine ======================= */
function cdeOptions(id, soc) { // fournisseurs qui ont un prix pour cette matière : colis, prix du colis, prix unitaire
  const D = cdeDonnees(soc), x = D.lignes.find(l => l.id === id); if (!x) return [];
  return x.L.map(y => { const c = achContenu(y.cur.r); return { k: y.k, f: y.f, v: y.v, u: y.u, cl: y.cl, var: y.var, lock: y.lock, contenu: c.q, cu: c.u, lib: c.lib, prixColis: +y.cur.r.prix }; });
}
let cdeCache = null;
function cdeDonnees(soc) { if (!cdeCache || cdeCache.soc !== soc || cdeCache.n !== pa.length) cdeCache = { soc: soc, n: pa.length, D: achDonnees(soc) }; return cdeCache.D; }
function cdeCle() { return 'lbdd_cde_' + cdeSite; }
function cdeInit(repartir) {
  const soc = socDe(cdeSite), L = achListes.filter(l => l.site === cdeSite).sort((a, b) => (a.position || 0) - (b.position || 0));
  let brouillon = null; if (!repartir) try { brouillon = JSON.parse(localStorage.getItem(cdeCle()) || 'null'); } catch (e) {}
  const lignes = {};
  L.forEach(l => { const o = cdeOptions(l.ingredient_id, soc); const hab = o.find(z => achFourCle(l.fournisseur) === z.k && l.fournisseur) || o.slice().sort((a, b) => a.v - b.v)[0];
    lignes[l.ingredient_id] = { f: hab ? hab.k : null, colis: hab ? Math.ceil(((+l.qte || 0) / hab.contenu) - 1e-9) : (+l.qte || 0), why: '' }; });
  if (brouillon && brouillon.lignes) Object.keys(brouillon.lignes).forEach(id => { if (lignes[id] || matById(id)) lignes[id] = brouillon.lignes[id]; });
  cdeEtat = { lignes: lignes, depuis: brouillon && brouillon.le ? brouillon.le : null };
}
function cdeSauver() { try { localStorage.setItem(cdeCle(), JSON.stringify({ le: new Date().toISOString(), lignes: cdeEtat.lignes })); } catch (e) {} }
async function renderCde() {
  const main = document.getElementById('main');
  if (!achCharge) { main.innerHTML = '<div class="muted">Chargement…</div>'; await achLoad(); }
  if (achManque) { main.innerHTML = '<div class="card banner warn">Le fichier SQL v20.407 (listes de commande) n\'est pas encore lancé.</div>'; return; }
  const sa = achSiteCompte();
  if (sa) cdeSite = sa; else if (!cdeSite) cdeSite = ACH_SITES.find(s => s[0] === ftSite) ? ftSite : 'local';
  if (!cdeEtat || cdeEtat.site !== cdeSite) { cdeInit(false); cdeEtat.site = cdeSite; }
  const nom = (ACH_SITES.find(s => s[0] === cdeSite) || [0, cdeSite])[1];
  let h = '<div class="ach-titre"><div><h2 style="margin:0">🛒 Commande de la semaine</h2><div class="muted">' + esc(nom) + ' · ' + FTC.dateFr(new Date())
    + (cdeEtat.depuis ? ' · brouillon repris (' + new Date(cdeEtat.depuis).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }) + ')' : ' · liste habituelle') + '</div></div><span style="flex:1"></span>'
    + (sa ? '' : '<select onchange="cdeSite=this.value;cdeEtat=null;renderCde()">' + ACH_SITES.map(s => '<option value="' + s[0] + '"' + (s[0] === cdeSite ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select>')
    + '<button class="b sm" onclick="if(confirm(\'Repartir de la liste habituelle ? Le brouillon est effacé.\')){localStorage.removeItem(cdeCle());cdeInit(true);cdeEtat.site=cdeSite;renderCde()}">↩️ Liste habituelle</button>'
    + (achBo() ? '<button class="b sm" onclick="cdeFournisseurs()">⚙️ Fournisseurs</button>' : '') + '</div>';
  h += '<div id="cdeGain"></div><div class="ach-lay"><div><div class="bar" id="cdeFiltres"></div><div id="cdeListe"></div>'
    + '<div class="bar" style="justify-content:center;margin-top:10px"><button class="b" onclick="cdeAjouter()">+ Ajouter une matière</button><button class="b" onclick="cdeGarderHabitude()">💾 Ces quantités deviennent l\'habitude</button></div></div>'
    + '<div class="ach-side"><div class="ach-recap" id="cdeRecap"></div></div></div>';
  main.innerHTML = h; cdeRender();
}
function cdeLignes() { // [{id, m, o (options), s (état)}]
  const soc = socDe(cdeSite);
  return Object.keys(cdeEtat.lignes).map(id => ({ id: id, m: matById(id), o: cdeOptions(id, soc), s: cdeEtat.lignes[id] })).filter(x => x.m)
    .sort((a, b) => norm(a.m.categorie || '').localeCompare(norm(b.m.categorie || '')) || norm(a.m.nom).localeCompare(norm(b.m.nom)));
}
function cdeBest(o) { return o.length ? o.slice().sort((a, b) => a.v - b.v)[0] : null; }
function cdeRender() {
  const L = cdeLignes(), q = norm(cdeQ);
  const pris = L.filter(x => x.s.colis > 0), pasVert = pris.filter(x => { const b = cdeBest(x.o); return b && x.o.length > 1 && x.s.f !== b.k; });
  document.getElementById('cdeFiltres').innerHTML = [['', 'Toute la liste (' + L.length + ')'], ['pris', 'À commander (' + pris.length + ')'], ['orange', 'Pas chez le moins cher (' + pasVert.length + ')']]
    .map(x => '<span class="chip' + (cdeFiltre === x[0] ? ' on' : '') + '" onclick="cdeFiltre=\'' + x[0] + '\';cdeRender()">' + x[1] + '</span>').join('')
    + '<input class="q" placeholder="🔍 Chercher" value="' + esc(cdeQ) + '" oninput="cdeQ=this.value;cdeRender();const i=document.querySelector(\'#cdeFiltres .q\');i.focus();i.setSelectionRange(i.value.length,i.value.length)">';
  let h = '', g = null;
  L.forEach(x => {
    const s = x.s, b = cdeBest(x.o), sel = x.o.find(z => z.k === s.f);
    if (q && norm(x.m.nom).indexOf(q) === -1) return; if (cdeFiltre === 'pris' && !(s.colis > 0)) return; if (cdeFiltre === 'orange' && pasVert.indexOf(x) === -1) return;
    if (x.m.categorie !== g) { g = x.m.categorie; h += '<div class="ach-grp">' + esc(g || 'Autres') + '</div>'; }
    const fs = x.o.length ? x.o.map(z => '<div class="ach-f' + (z === b && x.o.length > 1 ? ' best' : '') + (z.k === s.f ? ' sel' : '') + '" onclick="cdeChoisir(\'' + esc(x.id) + '\',\'' + esc(z.k) + '\')">'
        + (z.var > 0.05 ? '<span class="tg up">▲ ' + achPc(z.var) + '</span>' : '') + (z.lock ? '<span class="tg lk">🔒 prix bloqué</span>' : '')
        + '<span class="ach-dot" style="background:' + z.f.c + '">' + esc(z.f.i) + '</span><span><span class="n">' + esc(z.f.nom) + (z === b && x.o.length > 1 ? ' <span class="vert">✓ le moins cher</span>' : '') + '</span>'
        + '<span class="p">' + achEu(z.v, z.u === 'pièce' ? 3 : 2) + ' / ' + z.u + (z.contenu !== 1 ? ' · ' + achEu(z.prixColis) + ' le ' + esc(z.lib.replace(/^colis de /, 'colis de ')) : '') + '</span></span></div>').join('')
      : '<span class="muted" style="font-size:13px">Pas de prix d\'achat : à noter dans 💶 Prix d\'achat (ou avec une facture). Elle part dans « Sans fournisseur ».</span>';
    const ecart = s.colis > 0 && sel && b && sel !== b ? (sel.v - b.v) * sel.contenu * s.colis : 0;
    const base = sel ? s.colis * sel.contenu : s.colis, ub = sel ? sel.cu : (String(x.m.unite || '').toLowerCase() === 'l' ? 'L' : 'kg');
    h += '<div class="ach-row' + (s.colis > 0 ? ' pris' : ' zero') + '"><div class="ck" onclick="cdeCocher(\'' + esc(x.id) + '\')">' + (s.colis > 0 ? '✓' : '') + '</div>'
      + '<div class="nm"><b>' + esc(x.m.nom) + '</b><span>' + (sel ? esc(sel.lib) : '') + '</span></div>'
      + '<div><div class="qty"><button onclick="cdePas(\'' + esc(x.id) + '\',-1)">−</button><input value="' + s.colis + '" inputmode="decimal" onchange="cdeQte(\'' + esc(x.id) + '\',this.value)"><button onclick="cdePas(\'' + esc(x.id) + '\',1)">+</button></div>'
      + '<div class="muted" style="font-size:12px;margin-top:3px">' + (s.colis > 0 ? (sel && sel.contenu !== 1 ? fq(Math.round(base * 100) / 100) + ' ' + ub : (sel ? ub : '')) : 'rien cette fois') + '</div></div>'
      + '<div class="fs">' + fs + '</div>'
      + (ecart > 0.005 ? '<div class="ach-pourquoi">🟠 Pas chez le moins cher : <b>+' + achEu(ecart) + '</b> sur cette ligne. Pourquoi ? <select onchange="cdeEtat.lignes[\'' + esc(x.id) + '\'].why=this.value;cdeSauver();cdeRecap()"><option value="">— choisir —</option>'
        + ACH_RAISONS.map(r => '<option' + (s.why === r ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select></div>' : '')
      + '<button class="b sm ach-suppr" title="Retirer de la liste" onclick="cdeRetirer(\'' + esc(x.id) + '\')">🗑</button></div>';
  });
  document.getElementById('cdeListe').innerHTML = h || '<div class="card muted">' + (L.length ? 'Rien ici.' : 'La liste de ce site est vide : « + Ajouter une matière », puis « 💾 Ces quantités deviennent l\'habitude ».') + '</div>';
  cdeRecap();
}
function cdeChoisir(id, k) { const s = cdeEtat.lignes[id], o = cdeOptions(id, socDe(cdeSite)), a = o.find(z => z.k === s.f), b = o.find(z => z.k === k); if (!b) return;
  const base = a ? s.colis * a.contenu : 0; s.f = k; s.colis = base > 0 ? Math.ceil(base / b.contenu - 1e-9) : (s.colis || 1); s.why = ''; cdeSauver(); cdeRender(); }
function cdePas(id, d) { const s = cdeEtat.lignes[id]; s.colis = Math.max(0, Math.round(((+s.colis || 0) + d) * 100) / 100); cdeSauver(); cdeRender(); }
function cdeQte(id, v) { const s = cdeEtat.lignes[id]; s.colis = Math.max(0, num(v) || 0); cdeSauver(); cdeRender(); }
function cdeCocher(id) { const s = cdeEtat.lignes[id]; if (s.colis > 0) { s.colisAvant = s.colis; s.colis = 0; } else s.colis = s.colisAvant || 1; cdeSauver(); cdeRender(); }
async function cdeRetirer(id) {
  const m = matById(id); if (!confirm('Retirer « ' + (m ? m.nom : id) + ' » de la liste habituelle de ce site ?')) return;
  const l = achListes.find(z => z.site === cdeSite && z.ingredient_id === id);
  if (l) { const r = await supa.from('ach_listes').delete().eq('id', l.id); if (r.error) { toast('Pas retiré : ' + (r.error.message || '')); return; } achListes = achListes.filter(z => z !== l); }
  delete cdeEtat.lignes[id]; cdeSauver(); cdeRender();
}
function cdeAjouter() {
  const soc = socDe(cdeSite), avec = new Set(cdeDonnees(soc).lignes.map(x => x.id));
  const liste = mats.filter(m => m.actif !== false && !cdeEtat.lignes[m.id] && norm(m.categorie) !== 'eau').sort((a, b) => (avec.has(b.id) - avec.has(a.id)) || norm(a.nom).localeCompare(norm(b.nom)));
  ftOpen('<div class="bar"><h3 style="margin:0;flex:1">+ Ajouter une matière à la liste</h3><button class="b" onclick="ftClose()">✕</button></div>'
    + '<input class="q" id="cdeAjQ" placeholder="🔍 Chercher" oninput="cdeAjFiltre(this.value)" style="width:100%;margin-bottom:8px"><div id="cdeAjL" style="max-height:60vh;overflow:auto">'
    + liste.map(m => '<div class="row" data-n="' + esc(norm(m.nom)) + '" onclick="cdeAjoute(\'' + esc(m.id) + '\')"><div class="n">' + esc(m.nom) + '</div><div class="muted">' + esc(m.categorie || '') + (avec.has(m.id) ? ' · 💶 prix connu' : ' · pas de prix') + '</div></div>').join('') + '</div>');
  setTimeout(() => { const i = document.getElementById('cdeAjQ'); if (i) i.focus(); }, 50);
}
function cdeAjFiltre(v) { const q = norm(v); document.querySelectorAll('#cdeAjL .row').forEach(r => { r.style.display = !q || r.dataset.n.indexOf(q) !== -1 ? '' : 'none'; }); }
function cdeAjoute(id) { const b = cdeBest(cdeOptions(id, socDe(cdeSite))); cdeEtat.lignes[id] = { f: b ? b.k : null, colis: 1, why: '' }; cdeSauver(); ftClose(); cdeRender(); toast('Ajoutée à la commande (💾 pour la garder dans l\'habitude)'); }
async function cdeGarderHabitude() {
  const L = cdeLignes(); if (!L.length) return;
  if (!confirm('Les quantités et fournisseurs affichés deviennent la liste habituelle de ce site (' + L.length + ' matières) ?')) return;
  const rows = L.map((x, i) => { const sel = x.o.find(z => z.k === x.s.f), b = cdeBest(x.o);
    return { site: cdeSite, ingredient_id: x.id, qte: sel ? Math.round(x.s.colis * sel.contenu * 1000) / 1000 : x.s.colis, fournisseur: sel && b && sel !== b ? sel.f.nom : null, position: i + 1, maj_le: new Date().toISOString(), maj_par: compte }; });
  const r = await supa.from('ach_listes').upsert(rows, { onConflict: 'site,ingredient_id' }).select();
  if (r.error) { toast('Pas enregistré : ' + (r.error.message || '')); return; }
  achListes = achListes.filter(z => z.site !== cdeSite).concat(r.data || rows); toast('Liste habituelle enregistrée');
}
function cdeGroupes() { // {k → {f, lignes, total}}
  const G = {};
  cdeLignes().forEach(x => { if (!(x.s.colis > 0)) return; const sel = x.o.find(z => z.k === x.s.f), k = sel ? sel.k : '__sans';
    const g = G[k] = G[k] || { k: k, f: sel ? sel.f : { nom: 'Sans fournisseur', c: '#6A6C75', i: '?' }, lignes: [], total: 0 };
    const mt = sel ? x.s.colis * sel.prixColis : 0; g.lignes.push({ x: x, sel: sel, mt: mt }); g.total += mt; });
  return Object.values(G).sort((a, b) => (a.k === '__sans') - (b.k === '__sans') || b.total - a.total);
}
function cdeTexte(g) {
  const nom = (ACH_SITES.find(s => s[0] === cdeSite) || [0, cdeSite])[1];
  return 'Bonjour,\nVoici la commande des Blés de Demain (' + nom + ') :\n' + g.lignes.map(l => '- ' + fq(l.x.s.colis) + ' × ' + (l.sel ? l.sel.lib : '') + ' ' + l.x.m.nom + (l.x.m.code_fournisseur ? ' (réf. ' + l.x.m.code_fournisseur + ')' : '')).join('\n')
    + '\nMerci de confirmer la livraison.\nPhilippe — Les Blés de Demain';
}
function cdeDejaCommande(g) { const auj = achAuj(); return achCmd.find(c => c.site === cdeSite && achFourCle(c.fournisseur) === g.k && String(c.commande_le || '').slice(0, 10) === auj) || null; }
function cdeRecap() {
  const G = cdeGroupes(), el = document.getElementById('cdeRecap'); if (!el) return;
  let tot = 0, totBest = 0; cdeLignes().forEach(x => { if (!(x.s.colis > 0)) return; const sel = x.o.find(z => z.k === x.s.f), b = cdeBest(x.o); if (sel) { tot += x.s.colis * sel.prixColis; totBest += (b.v / sel.v) * x.s.colis * sel.prixColis; } });
  let h = '<h3>📋 À envoyer</h3><div class="tot">' + G.filter(g => g.k !== '__sans').length + ' fournisseur(s) · ' + achEu(tot) + ' HT estimés</div>';
  if (!G.length) h += '<div class="fc muted">Rien à commander pour l\'instant.</div>';
  G.forEach(g => {
    const fi = g.f.fiche || null, deja = g.k !== '__sans' ? cdeDejaCommande(g) : null;
    h += '<div class="fc"><div class="hd"><span class="ach-dot" style="background:' + g.f.c + '">' + esc(g.f.i) + '</span>' + esc(g.f.nom) + (g.total ? '<span class="m">' + achEu(g.total) + '</span>' : '') + '</div><ul>'
      + g.lignes.map(l => '<li><b>' + fq(l.x.s.colis) + '</b> × ' + (l.sel ? esc(l.sel.lib) + ' · ' : '') + esc(l.x.m.nom) + (l.x.s.why ? ' <span class="muted">(' + esc(l.x.s.why) + ')</span>' : '') + '</li>').join('') + '</ul>'
      + (fi && (fi.livraison || fi.canal) ? '<div class="meta">' + esc((ACH_CANAUX.find(c => c[0] === fi.canal) || [0, ''])[1]) + (fi.livraison ? ' · ' + esc(fi.livraison) : '') + '</div>' : '')
      + (fi && +fi.franco > 0 ? (g.total < +fi.franco ? '<div class="franco ko">⚠️ Franco ' + achEu(+fi.franco, 0) + ' : il manque <b>' + achEu(+fi.franco - g.total) + '</b> (sinon frais de port)</div>' : '<div class="franco ok">✓ Franco de port atteint</div>') : '');
    if (deja) h += '<div class="passe">✓ Commandé ' + new Date(deja.commande_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' · ' + esc(deja.commande_par || '') + '</div>';
    else { const mail = fi && (fi.email || (fi.emails || [])[0]), tel = fi && String(fi.telephone || '').replace(/\D/g, '');
      h += '<div class="fbtn">' + (fi && fi.canal === 'mail' && mail ? '<button class="b sm gold" onclick="cdeEnvoyer(\'' + esc(g.k) + '\',\'mail\')">📧 Mail</button>' : '')
        + (fi && fi.canal === 'whatsapp' && tel ? '<button class="b sm gold" onclick="cdeEnvoyer(\'' + esc(g.k) + '\',\'whatsapp\')">💬 WhatsApp</button>' : '')
        + (!(fi && fi.canal === 'mail' && mail) && mail ? '<button class="b sm" onclick="cdeEnvoyer(\'' + esc(g.k) + '\',\'mail\')">📧</button>' : '')
        + (!(fi && fi.canal === 'whatsapp' && tel) && tel ? '<button class="b sm" onclick="cdeEnvoyer(\'' + esc(g.k) + '\',\'whatsapp\')">💬</button>' : '')
        + '<button class="b sm" onclick="cdeEnvoyer(\'' + esc(g.k) + '\',\'copier\')">📋 Copier</button>'
        + (g.k !== '__sans' ? '<button class="b sm green" onclick="cdeCommande(\'' + esc(g.k) + '\')">✓ Commandé</button>' : '') + '</div>'; }
    h += '</div>';
  });
  el.innerHTML = h;
  const gain = totBest > 0 ? tot - totBest : 0, nOr = cdeLignes().filter(x => { const b = cdeBest(x.o); return x.s.colis > 0 && b && x.o.length > 1 && x.s.f !== b.k; }).length;
  document.getElementById('cdeGain').innerHTML = !tot ? '' : gain < 0.5
    ? '<div class="ach-gain"><div class="ic">🟢</div><div><b>Tout est commandé chez le moins cher.</b><br><span>' + achEu(tot) + ' HT estimés pour cette commande.</span></div></div>'
    : '<div class="ach-gain warn"><div class="ic">🟠</div><div><b>' + nOr + ' ligne(s) pas chez le moins cher</b><br><span>En suivant le vert partout : <b>' + achEu(gain) + ' de moins</b> sur cette commande. Une raison est demandée pour chaque ligne orange.</span></div></div>';
}
function cdeEnvoyer(k, canal) {
  const g = cdeGroupes().find(z => z.k === k); if (!g) return; const t = cdeTexte(g), fi = g.f.fiche || {};
  if (canal === 'mail') { const to = fi.email || (fi.emails || [])[0] || ''; location.href = 'mailto:' + encodeURIComponent(to) + '?subject=' + encodeURIComponent('Commande Les Blés de Demain') + '&body=' + encodeURIComponent(t); }
  else if (canal === 'whatsapp') { let tel = String(fi.telephone || '').replace(/\D/g, ''); if (tel[0] === '0') tel = '33' + tel.slice(1); window.open('https://wa.me/' + tel + '?text=' + encodeURIComponent(t), '_blank'); }
  else { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Commande copiée'), () => { prompt('Copie la commande :', t); }); }
}
async function cdeCommande(k) {
  const g = cdeGroupes().find(z => z.k === k); if (!g) return;
  const sansRaison = g.lignes.filter(l => { const b = cdeBest(l.x.o); return b && l.sel && l.sel !== b && !l.x.s.why; });
  if (sansRaison.length) { toast('Choisis une raison pour : ' + sansRaison.map(l => l.x.m.nom).join(', ')); return; }
  let prenom = ''; try { prenom = localStorage.getItem('lbdd_cde_prenom') || ''; } catch (e) {}
  if (!prenom) { prenom = String(prompt('Ton prénom (pour savoir qui a commandé) ?') || '').trim(); if (!prenom) return; try { localStorage.setItem('lbdd_cde_prenom', prenom); } catch (e) {} }
  const fi = g.f.fiche || {};
  const row = { site: cdeSite, societe: socDe(cdeSite), fournisseur: g.f.nom, total_ht: Math.round(g.total * 100) / 100, canal: fi.canal || null, commande_par: prenom,
    lignes: g.lignes.map(l => ({ ingredient_id: l.x.id, nom: l.x.m.nom, colis: l.x.s.colis, contenu: l.sel.contenu, unite: l.sel.cu, prix_colis: l.sel.prixColis, montant: Math.round(l.mt * 100) / 100, raison: l.x.s.why || null })) };
  const r = await supa.from('ach_commandes').insert(row).select();
  if (r.error) { toast('Pas enregistré : ' + (r.error.message || '')); return; }
  achCmd.push((r.data && r.data[0]) || Object.assign({ commande_le: new Date().toISOString() }, row));
  // la commande passée sort du brouillon
  g.lignes.forEach(l => { l.x.s.colis = 0; }); cdeSauver(); toast('Commande ' + g.f.nom + ' notée'); cdeRender();
}
function cdeFournisseurs() { // BackOffice : franco, livraison, façon de commander, mail, téléphone
  const D = achDonnees(socDe(cdeSite));
  let h = '<div class="bar"><h3 style="margin:0;flex:1">⚙️ Fournisseurs</h3><button class="b" onclick="ftClose()">✕</button></div><div class="muted" style="margin-bottom:8px">Franco = montant HT minimum sans frais de port. La façon de commander choisit le bouton mis en avant.</div>';
  D.fours.forEach(f => { const fi = f.fiche;
    h += '<div class="card" style="padding:10px 12px;margin-bottom:8px"><b><span class="ach-dot" style="background:' + f.c + '">' + esc(f.i) + '</span> ' + esc(f.nom) + '</b>'
      + (fi ? '<div class="grid2" style="margin-top:6px"><div><label>Franco (€ HT)</label><input inputmode="decimal" value="' + esc(fi.franco == null ? '' : fq(fi.franco)) + '" onchange="cdeFourSet(\'' + esc(fi.id) + '\',\'franco\',num(this.value))"></div>'
        + '<div><label>Commande par</label><select onchange="cdeFourSet(\'' + esc(fi.id) + '\',\'canal\',this.value||null)"><option value="">—</option>' + ACH_CANAUX.map(c => '<option value="' + c[0] + '"' + (fi.canal === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select></div>'
        + '<div><label>Livraison</label><input value="' + esc(fi.livraison || '') + '" placeholder="livre le mardi et le vendredi" onchange="cdeFourSet(\'' + esc(fi.id) + '\',\'livraison\',this.value.trim()||null)"></div>'
        + '<div><label>Mail</label><input value="' + esc(fi.email || '') + '" onchange="cdeFourSet(\'' + esc(fi.id) + '\',\'email\',this.value.trim()||null)"></div>'
        + '<div><label>Téléphone (WhatsApp)</label><input value="' + esc(fi.telephone || '') + '" onchange="cdeFourSet(\'' + esc(fi.id) + '\',\'telephone\',this.value.trim()||null)"></div></div>'
        : '<div class="muted" style="margin-top:4px">Pas de fiche fournisseur. <button class="b sm" onclick="cdeFourCreer(\'' + esc(f.nom) + '\')">Créer la fiche</button></div>') + '</div>'; });
  ftOpen(h);
}
async function cdeFourSet(id, k, v) { const o = {}; o[k] = v; const r = await supa.from('ach_fournisseurs').update(o).eq('id', id);
  if (r.error) { toast(/column/.test(r.error.message || '') ? 'Le fichier SQL v20.407 n\'est pas encore lancé' : 'Pas enregistré'); return; }
  const f = achFour.find(z => z.id === id); if (f) f[k] = v; cdeCache = null; toast('Enregistré'); cdeRecap(); }
async function cdeFourCreer(nom) { const id = 'f_' + norm(nom).replace(/[^a-z0-9]+/g, '_').slice(0, 30) + '_' + Date.now().toString(36).slice(-3);
  const r = await supa.from('ach_fournisseurs').insert({ id: id, nom: nom, alias: [], actif: true }).select(); if (r.error) { toast('Pas enregistré : ' + (r.error.message || '')); return; }
  achFour.push((r.data && r.data[0]) || { id: id, nom: nom, alias: [] }); cdeCache = null; cdeFournisseurs(); }
