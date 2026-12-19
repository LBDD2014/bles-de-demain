/* ============================================================
   MOCK SUPABASE — Les Blés de Demain
   Remplace le vrai SDK supabase-js pendant les tests.
   Base de données EN MÉMOIRE : aucune requête ne part vers
   la vraie base Supabase de production.
   Servi à la place de https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2
   ============================================================ */
(function () {
  'use strict';

  // Base en mémoire : { nomTable: [lignes...] }
  const DB = (window.__mockDB = window.__mockDB || {});
  // Journal des écritures pour les assertions de test
  const LOG = (window.__mockLog = []);
  let idCounter = 1000;

  function tableRows(name) {
    if (!DB[name]) DB[name] = [];
    return DB[name];
  }

  function clone(x) {
    return JSON.parse(JSON.stringify(x === undefined ? null : x));
  }

  function matches(row, filters) {
    return filters.every(function (f) {
      const v = row[f.col];
      switch (f.op) {
        case 'eq':  return String(v) === String(f.val);
        case 'neq': return String(v) !== String(f.val);
        case 'is':  return f.val === null ? (v === null || v === undefined) : v === f.val;
        case 'in':  return f.val.map(String).indexOf(String(v)) !== -1;
        case 'gte': return v >= f.val;
        case 'lte': return v <= f.val;
        case 'gt':  return v > f.val;
        case 'lt':  return v < f.val;
        case 'not': // .not('col','is',null) → v n'est PAS null
          if (f.innerOp === 'is' && f.val === null) return v !== null && v !== undefined;
          return !matches(row, [{ col: f.col, op: f.innerOp, val: f.val }]);
        case 'contains':
          try {
            const arr = Array.isArray(v) ? v : JSON.parse(v || '[]');
            const want = Array.isArray(f.val) ? f.val : [f.val];
            return want.every(function (w) { return arr.indexOf(w) !== -1; });
          } catch (e) { return false; }
        case 'or':
          // 'a.eq.x,b.eq.y'
          return f.val.split(',').some(function (part) {
            const bits = part.split('.');
            const col = bits[0], op = bits[1], val = bits.slice(2).join('.');
            return matches(row, [{ col: col, op: op, val: val }]);
          });
        default: return true;
      }
    });
  }

  function applyOrder(rows, orders) {
    if (!orders.length) return rows;
    return rows.slice().sort(function (a, b) {
      for (let i = 0; i < orders.length; i++) {
        const o = orders[i];
        const av = a[o.col], bv = b[o.col];
        if (av == null && bv == null) continue;
        if (av == null) return o.asc ? -1 : 1;
        if (bv == null) return o.asc ? 1 : -1;
        if (av < bv) return o.asc ? -1 : 1;
        if (av > bv) return o.asc ? 1 : -1;
      }
      return 0;
    });
  }

  function Builder(table) {
    this.table = table;
    this.action = 'select';
    this.payload = null;
    this.filters = [];
    this.orders = [];
    this.limitN = null;
    this.singleMode = null; // 'single' | 'maybeSingle'
    this.selectAfterWrite = false;
    this.upsertConflict = null;
  }

  const proto = Builder.prototype;

  proto.select = function (cols) {
    const self = this;
    if (this.action === 'select') {
      // colonnes ignorées, on renvoie tout — sauf les jointures « table(*) » (v20.257 :
      // `pro_orders.select('*, pro_order_items(*)')`) : les lignes filles sont attachées.
      this.embeds = [];
      String(cols || '').replace(/([a-z_]+)\(\*\)/g, function (_, t) { self.embeds.push(t); return ''; });
    }
    else this.selectAfterWrite = true;
    return this;
  };
  proto.insert = function (rows) { this.action = 'insert'; this.payload = rows; return this; };
  proto.update = function (patch) { this.action = 'update'; this.payload = patch; return this; };
  proto.upsert = function (rows, opts) {
    this.action = 'upsert'; this.payload = rows;
    this.upsertConflict = (opts && opts.onConflict) || 'id';
    return this;
  };
  proto.delete = function () { this.action = 'delete'; return this; };

  ['eq', 'neq', 'gte', 'lte', 'gt', 'lt'].forEach(function (op) {
    proto[op] = function (col, val) { this.filters.push({ col: col, op: op, val: val }); return this; };
  });
  proto.is = function (col, val) { this.filters.push({ col: col, op: 'is', val: val }); return this; };
  proto.in = function (col, arr) { this.filters.push({ col: col, op: 'in', val: arr || [] }); return this; };
  proto.not = function (col, innerOp, val) {
    this.filters.push({ col: col, op: 'not', innerOp: innerOp, val: val }); return this;
  };
  proto.or = function (expr) { this.filters.push({ col: null, op: 'or', val: expr }); return this; };
  proto.contains = function (col, val) { this.filters.push({ col: col, op: 'contains', val: val }); return this; };
  proto.order = function (col, opts) {
    this.orders.push({ col: col, asc: !opts || opts.ascending !== false }); return this;
  };
  proto.limit = function (n) { this.limitN = n; return this; };
  proto.range = function (a, b) { this.rangeAB = [a, b]; return this; };   // v20.264 — pagination 1000 lignes
  proto.single = function () { this.singleMode = 'single'; return this; };
  proto.maybeSingle = function () { this.singleMode = 'maybeSingle'; return this; };

  // v20.373 — comme la règle codes_equipe : les lignes master / backoffice de boutique_codes ne se lisent
  // que depuis les comptes master et backoffice
  function compteSession() { const e = AUTH.session && AUTH.session.user ? String(AUTH.session.user.email || '') : ''; return e.split('@')[0]; }
  function codeVisible(table, r) {
    if (table !== 'boutique_codes' || (r.boutique_id !== 'master' && r.boutique_id !== 'backoffice')) return true;
    const c = compteSession(); return c === 'master' || c === 'backoffice';
  }
  // v20.289 — verrou simulé : sans session, la clé publique n'a plus accès aux tables (comme après migration 289b)
  proto._run = function () {
    if (window.__mockStrict && !AUTH.session) {
      return { data: null, error: { code: '42501', message: 'permission denied for table ' + this.table } };
    }
    const rows = tableRows(this.table);
    let result = [];
    const self = this;

    if (this.action === 'select') {
      result = applyOrder(rows.filter(function (r) { return matches(r, self.filters) && codeVisible(self.table, r); }), this.orders);
      if (this.limitN != null) result = result.slice(0, this.limitN);
      if (this.rangeAB) result = result.slice(this.rangeAB[0], this.rangeAB[1] + 1);
      if (window.__mockMaxRows && result.length > window.__mockMaxRows) result = result.slice(0, window.__mockMaxRows);   // v20.420 — plafond du serveur (1 000), à la demande d'un test
      (this.embeds || []).forEach(function (t) {
        const sing = self.table.replace(/s$/, '');
        // pro_orders → pro_order_id ; fab_recettes → recette_id (v20.268 : préfixe de module ignoré)
        const cands = [sing + '_id', sing.replace(/^[a-z]+_/, '') + '_id'];
        const rows0 = tableRows(t);
        const fk = cands.find(function (k) { return rows0.some(function (c) { return k in c; }); }) || cands[0];
        result = result.map(function (r) {
          const copy = clone(r);
          copy[t] = tableRows(t).filter(function (c) { return String(c[fk]) === String(r.id); }).map(clone);
          return copy;
        });
      });
    } else if (this.action === 'insert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      list.forEach(function (r) {
        const row = clone(r);
        if (row.id === undefined) row.id = 'mock_' + (++idCounter);
        rows.push(row);
        result.push(row);
      });
      LOG.push({ table: this.table, action: 'insert', rows: clone(list) });
    } else if (this.action === 'update') {
      rows.forEach(function (r) {
        if (matches(r, self.filters)) { Object.assign(r, clone(self.payload)); result.push(r); }
      });
      LOG.push({ table: this.table, action: 'update', patch: clone(this.payload), filters: clone(this.filters) });
    } else if (this.action === 'upsert') {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      const keys = this.upsertConflict.split(',').map(function (s) { return s.trim(); });
      list.forEach(function (r) {
        const row = clone(r);
        const existing = rows.find(function (x) {
          return keys.every(function (k) { return String(x[k]) === String(row[k]); });
        });
        if (existing) { Object.assign(existing, row); result.push(existing); }
        else {
          if (row.id === undefined) row.id = 'mock_' + (++idCounter);
          rows.push(row); result.push(row);
        }
      });
      LOG.push({ table: this.table, action: 'upsert', rows: clone(list) });
    } else if (this.action === 'delete') {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (matches(rows[i], self.filters)) result.push(rows.splice(i, 1)[0]);
      }
      LOG.push({ table: this.table, action: 'delete', filters: clone(this.filters) });
    }

    let data = clone(result);
    if (this.singleMode === 'single') {
      if (data.length !== 1) return { data: null, error: { message: 'single() : ' + data.length + ' lignes' } };
      data = data[0];
    } else if (this.singleMode === 'maybeSingle') {
      data = data.length ? data[0] : null;
    }
    return { data: data, error: null };
  };

  // Thenable : `await builder` fonctionne comme avec le vrai SDK
  proto.then = function (onOk, onErr) {
    const self = this;
    return Promise.resolve().then(function () { return self._run(); }).then(onOk, onErr);
  };

  function MockChannel(name) {
    this.name = name;
    this._handlers = [];
  }
  MockChannel.prototype.on = function (type, filter, cb) {
    this._handlers.push({ type: type, filter: filter, cb: cb });
    return this;
  };
  MockChannel.prototype.subscribe = function (cb) {
    if (cb) { try { cb('SUBSCRIBED'); } catch (e) {} }
    (window.__mockChannels = window.__mockChannels || []).push(this);
    return this;
  };
  MockChannel.prototype.unsubscribe = function () { return Promise.resolve('ok'); };
  // Pour simuler un événement realtime depuis un test :
  MockChannel.prototype._emit = function (payload) {
    this._handlers.forEach(function (h) { try { h.cb(payload); } catch (e) {} });
  };

  // ===== v20.289 — connexion équipe simulée : compte <boutique>@lbdd.app, mot de passe = le code (table boutique_codes) =====
  const AUTH = (window.__mockAuth = window.__mockAuth || { session: null });
  function authEmail(b) { return String(b || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '@lbdd.app'; }
  const auth = {
    getSession: function () { return Promise.resolve({ data: { session: AUTH.session }, error: null }); },
    signInWithPassword: function (c) {
      const row = tableRows('boutique_codes').find(function (r) { return authEmail(r.boutique_id) === c.email && String(r.code).trim() === String(c.password).trim(); });
      if (!row) return Promise.resolve({ data: { session: null, user: null }, error: { message: 'Invalid login credentials' } });
      AUTH.session = { user: { email: c.email }, access_token: 'mock_' + row.boutique_id };
      LOG.push({ table: 'auth', action: 'signIn', boutique: row.boutique_id });
      return Promise.resolve({ data: { session: AUTH.session, user: AUTH.session.user }, error: null });
    },
    signOut: function () { AUTH.session = null; return Promise.resolve({ error: null }); },
    onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }
  };

  // ===== v20.289 — fonctions de la page client (pro_page_*), mêmes règles que le SQL : seulement le lien présenté =====
  function proEtabs(token) {
    const pros = tableRows('pros');
    const moi = pros.find(function (p) { return p.magic_token && p.magic_token === token && p.actif; });
    if (!moi) return [];
    // v20.346 — page séparée : la fiche du lien est seule ; un établissement « page séparée » n'apparaît pas chez les autres
    return pros.filter(function (p) { return p.id === moi.id || (moi.groupe && !moi.page_separee && p.groupe === moi.groupe && p.actif && !p.page_separee); })
      .sort(function (a, b) { return (b.magic_token === token) - (a.magic_token === token) || String(a.nom).localeCompare(String(b.nom)); });
  }
  function sansSecret(p) { const c = clone(p); delete c.magic_token; delete c.magic_sent_at; return c; }
  function ordersOf(token, from, to) {
    const ids = proEtabs(token).map(function (p) { return p.id; });
    return tableRows('pro_orders').filter(function (o) { return ids.indexOf(o.pro_id) !== -1 && o.date_livraison >= from && o.date_livraison <= to && o.statut !== 'annule'; })
      .sort(function (a, b) { return String(a.date_livraison).localeCompare(String(b.date_livraison)); })
      .map(function (o) { const c = clone(o); c.pro_order_items = tableRows('pro_order_items').filter(function (i) { return String(i.pro_order_id) === String(o.id); }).map(clone); return c; });
  }
  function allergenesOk(code) {
    return tableRows('boutique_codes').some(function (r) { return r.boutique_id === 'allergenes' && String(r.code || '').trim() !== '' && String(r.code).trim() === String(code || '').trim(); });
  }
  const RPC = {
    pro_page_bootstrap: function (a) {
      const any = tableRows('pros').find(function (p) { return p.magic_token && p.magic_token === a.p_token; });
      if (!any) return null;
      const etabs = proEtabs(a.p_token);
      if (!etabs.length) return { inactif: true };
      return { etabs: etabs.map(sansSecret), products: tableRows('products').filter(function (p) { return p.actif; }).map(clone),
        jours_off: tableRows('fab_jours_off').map(function (j) { return { site: j.site, jours: j.jours }; }) };
    },
    pro_page_orders: function (a) { return ordersOf(a.p_token, a.p_from, a.p_to); },
    pro_page_upsert_order: function (a) {
      const pro = proEtabs(a.p_token).find(function (p) { return p.id === a.p_row.pro_id; });
      if (!pro) throw new Error('lien invalide pour cet établissement');
      let id;
      if (a.p_order_id) {
        const o = tableRows('pro_orders').find(function (x) { return String(x.id) === String(a.p_order_id) && x.pro_id === pro.id; });
        if (!o) throw new Error('commande introuvable');
        Object.assign(o, { date_livraison: a.p_row.date_livraison, boutique_source: a.p_row.boutique_source, statut: a.p_row.statut || 'confirme', notes: a.p_row.notes || null, created_by: a.p_row.created_by || null, creneau: a.p_row.creneau === 'apres_midi' ? 'apres_midi' : 'matin' });
        id = o.id;
        const items = tableRows('pro_order_items');
        for (let i = items.length - 1; i >= 0; i--) if (String(items[i].pro_order_id) === String(id)) items.splice(i, 1);
      } else {
        // v20.362 — garde-fou comme en SQL : même pro, même jour, même boutique, même créneau, créée par la page client
        // il y a moins de 2 minutes et pas annulée → on la REMPLACE au lieu d'en créer une deuxième (double appui)
        const cr = a.p_row.creneau === 'apres_midi' ? 'apres_midi' : 'matin';
        const recent = tableRows('pro_orders').find(function (x) {
          return x.pro_id === pro.id && x.date_livraison === a.p_row.date_livraison && x.boutique_source === a.p_row.boutique_source
            && (x.creneau || 'matin') === cr && x.statut !== 'annule' && String(x.created_by || '').indexOf('pro_self') === 0
            && x.created_at && (Date.now() - new Date(x.created_at).getTime()) < 120000;
        });
        if (recent) {
          Object.assign(recent, { statut: a.p_row.statut || 'confirme', notes: a.p_row.notes || null, created_by: a.p_row.created_by || null });
          id = recent.id;
          const items = tableRows('pro_order_items');
          for (let i = items.length - 1; i >= 0; i--) if (String(items[i].pro_order_id) === String(id)) items.splice(i, 1);
          LOG.push({ table: 'pro_orders', action: 'rpc_upsert_doublon_evite', id: id });
        } else {
          id = 'mock_' + (++idCounter);
          // v20.290 — créneau (matin par défaut, comme la colonne SQL)
          tableRows('pro_orders').push({ id: id, tenant_id: pro.tenant_id, pro_id: pro.id, date_livraison: a.p_row.date_livraison, boutique_source: a.p_row.boutique_source, statut: a.p_row.statut || 'confirme', notes: a.p_row.notes || null, created_by: a.p_row.created_by || null, creneau: cr, created_at: new Date().toISOString() });
        }
      }
      (a.p_items || []).forEach(function (it) { tableRows('pro_order_items').push({ id: 'mock_' + (++idCounter), pro_order_id: id, product_id: it.product_id, qty: Number(it.qty), prix_applique: it.prix_applique == null ? null : Number(it.prix_applique) }); });
      LOG.push({ table: 'pro_orders', action: 'rpc_upsert', id: id });
      return { id: id };
    },
    pro_page_cancel: function (a) {
      const ids = proEtabs(a.p_token).map(function (p) { return p.id; });
      let n = 0;
      tableRows('pro_orders').forEach(function (o) {
        if ((a.p_ids || []).map(String).indexOf(String(o.id)) === -1 || ids.indexOf(o.pro_id) === -1) return;
        if (a.p_delete_items) { const items = tableRows('pro_order_items'); for (let i = items.length - 1; i >= 0; i--) if (String(items[i].pro_order_id) === String(o.id)) items.splice(i, 1); }
        o.statut = 'annule'; n++;
      });
      return n;
    },
    // v20.393 — page Allergènes d'Élodie (mêmes règles que migration-v20.393) : seul le code de la ligne 'allergenes'
    allergenes_page_liste: function (a) {
      if (!allergenesOk(a.p_code)) return { erreur: 'code' };
      const fp = {}; tableRows('ft_produits').forEach(function (r) { fp[r.product_id] = r; });
      return { produits: tableRows('products').filter(function (p) { return p.actif !== false && (p.usage === 'ventes' || p.usage === 'both'); })
        .sort(function (x, y) { return String(x.category).localeCompare(String(y.category)) || String(x.name).localeCompare(String(y.name)); })
        .map(function (p) { const f = fp[p.id] || {}; return { id: p.id, nom: p.name, cat: p.category, allergenes: f.allergenes == null ? null : f.allergenes, source: f.allergenes_source || null, maj_le: f.maj_le || null }; }) };
    },
    allergenes_page_enregistrer: function (a) {
      if (!allergenesOk(a.p_code)) return { erreur: 'code' };
      const p = tableRows('products').find(function (x) { return x.id === a.p_product_id && x.actif !== false && (x.usage === 'ventes' || x.usage === 'both'); });
      if (!p) return { erreur: 'produit' };
      const ordre = ['gluten','crustaces','oeufs','poissons','arachides','soja','lait','fruits_coque','celeri','moutarde','sesame','sulfites','lupin','mollusques'];
      const propre = a.p_allergenes == null ? null : ordre.filter(function (k) { return a.p_allergenes.indexOf(k) !== -1; });
      const rows = tableRows('ft_produits'); let f = rows.find(function (r) { return r.product_id === p.id; });
      const avant = f ? (f.allergenes == null ? null : f.allergenes) : null;
      if (!f) { f = { product_id: p.id }; rows.push(f); }
      f.allergenes = propre; f.allergenes_source = propre == null ? null : 'page_allergenes'; f.maj_le = new Date().toISOString(); f.maj_par = 'page allergènes';
      if (JSON.stringify(avant) !== JSON.stringify(propre)) tableRows('ft_allergenes_journal').push({ product_id: p.id, avant: avant, apres: propre, par: 'page allergènes' });
      LOG.push({ table: 'ft_produits', action: 'rpc_allergenes', id: p.id });
      return { ok: true, allergenes: propre };
    },
    // v20.373 — vérifier un code sans le lire (lbdd_code_ok / lbdd_code_boutique)
    lbdd_code_ok: function (a) {
      if (window.__mockStrict && !AUTH.session) return false;
      return tableRows('boutique_codes').some(function (r) { return r.boutique_id === a.p_id && String(r.code || '').trim() !== '' && String(r.code).trim() === String(a.p_code || '').trim(); });
    },
    lbdd_code_boutique: function (a) {
      if (window.__mockStrict && !AUTH.session) return null;
      const ids = a.p_ids || [];
      const r = tableRows('boutique_codes').filter(function (x) { return ids.indexOf(x.boutique_id) !== -1 && String(x.code || '').trim() !== '' && String(x.code).trim() === String(a.p_code || '').trim(); })
        .sort(function (x, y) { return ids.indexOf(x.boutique_id) - ids.indexOf(y.boutique_id); })[0];
      return r ? r.boutique_id : null;
    },
    // v20.406 — ventes d'un produit / d'une période (même calcul que la migration)
    lbdd_ventes_produit: function (a) { return ventesJours(a.p_d0, a.p_d1, a.p_pid).filter(function (x) { return x.v > 0 || !x.ok; }).map(function (x) { return [x.d, x.s, x.v, x.ok]; }); },
    lbdd_ventes_periode: function (a) {
      const g = {}; ventesJours(a.p_d0, a.p_d1, null).filter(function (x) { return x.ok; }).forEach(function (x) { const k = x.p + '|' + x.c + '|' + x.s; g[k] = (g[k] || 0) + x.v; });
      return Object.keys(g).filter(function (k) { return g[k] > 0; }).map(function (k) { const t = k.split('|'); return [t[0], t[1], t[2], g[k]]; });
    },
    // v20.305 — compteur de numéros de commande du jour (boutique × jour)
    next_order_num: function (a) {
      const rows = tableRows('order_day_counters');
      let c = rows.find(function (x) { return x.shop === a.p_shop && x.jour === a.p_jour; });
      if (!c) { c = { tenant_id: a.p_tenant, shop: a.p_shop, jour: a.p_jour, last: 0 }; rows.push(c); }
      c.last += 1;
      return c.last;
    },
    // v20.412 — renommer un appareil / une tâche d'hygiène (le nom seulement)
    hy_renommer: function (a) {
      const t = a.p_quoi === 'appareil' ? 'hy_appareils' : a.p_quoi === 'tache' ? 'hy_taches' : null;
      if (!t) throw new Error('Type inconnu');
      const n = String(a.p_nom || '').trim(); if (!n || n.length > 80) throw new Error('Nom vide ou trop long');
      const r = tableRows(t).find(function (x) { return String(x.id) === String(a.p_id); });
      if (!r) throw new Error('Pas autorisé pour ce site');
      r.nom = n; LOG.push({ table: t, action: 'rpc_renommer', id: r.id });
      return true;
    },
    pro_page_set_contacts: function (a) {
      const p = proEtabs(a.p_token).find(function (x) { return x.id === a.p_etab; });
      if (!p) return false;
      const row = tableRows('pros').find(function (x) { return x.id === p.id; });
      row.contacts = clone(a.p_contacts || []);
      return true;
    }
  };
  function ventesJours(d0, d1, pid) {
    const prods = tableRows('products'), prev = tableRows('previs'), SORTIE = ['patisserie_petits', 'patisserie_gros', 'traiteur', 'gateaux_secs'];
    return tableRows('sales').filter(function (r) { return r.date >= d0 && r.date <= d1 && (!pid || r.product_id === pid); }).map(function (r) {
      const p = prods.find(function (x) { return x.id === r.product_id; }) || {};
      let m = r.matin != null ? +r.matin : (SORTIE.indexOf(p.category) !== -1 ? 0 : ((prev.find(function (v) { return v.boutique_id === r.boutique_id && v.product_id === r.product_id && v.service_date === r.date; }) || {}).qty || 0));
      const v = Math.max(0, m + (+r.aprem || 0) - (+r.reste_j1 || 0) - (+r.reste_j2 || 0) - (+r.perte || 0));
      return { d: r.date, s: r.boutique_id, p: r.product_id, c: p.category, v: v, ok: r.day_closed === true };
    });
  }
  function rpc(name, args) {
    const run = function () {
      if (!RPC[name]) return { data: null, error: { message: 'function ' + name + ' does not exist' } };
      try { return { data: clone(RPC[name](args || {})), error: null }; }
      catch (e) { return { data: null, error: { message: e.message } }; }
    };
    return { then: function (ok, ko) { return Promise.resolve().then(run).then(ok, ko); } };
  }

  window.supabase = {
    createClient: function () {
      return {
        from: function (table) { return new Builder(table); },
        rpc: rpc,
        auth: auth,
        channel: function (name) { return new MockChannel(name); },
        removeChannel: function (ch) { if (ch && ch.unsubscribe) ch.unsubscribe(); return Promise.resolve('ok'); }
      };
    }
  };
})();
