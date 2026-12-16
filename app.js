'use strict';

(function () {
  const STORAGE_KEY = 'caprices-selection-v1';
  const state = {
    catalogue: null,
    products: [],
    selection: [],
    filter: 'tout',
    detailId: null,
  };

  const $ = (sel) => document.querySelector(sel);
  const els = {
    grid: $('#product-grid'),
    filters: Array.from(document.querySelectorAll('.filter')),
    filterStatus: $('#filter-status'),
    count: $('#selection-count'),
    open: $('#open-selection'),
    panel: $('#selection-panel'),
    close: $('#close-selection'),
    list: $('#selection-list'),
    empty: $('#selection-empty'),
    recap: $('#recap'),
    recapNote: $('#recap-note'),
    recapSubtotal: $('#recap-subtotal'),
    recapDiscount: $('#recap-discount'),
    recapTotal: $('#recap-total'),
    compose: $('#compose-message'),
    messagePanel: $('#message-panel'),
    messageText: $('#message-text'),
    copy: $('#copy-message'),
    copyStatus: $('#copy-status'),
    whatsapp: $('#whatsapp-link'),
    demoNote: $('#demo-note'),
    announcer: $('#announcer'),
    productPanel: $('#product-panel'),
    productTitle: $('#product-title'),
    productImage: $('#product-image'),
    productPrice: $('#product-price'),
    productAvailability: $('#product-availability'),
    productCredit: $('#product-credit'),
    productAdd: $('#product-add'),
    closeProduct: $('#close-product'),
  };

  function formatHTG(n) {
    return new Intl.NumberFormat('fr-FR').format(n) + ' HTG';
  }

  function formatMoney(cents, currency) {
    const value = Math.abs(Math.round(cents));
    const units = Math.floor(value / 100);
    const frac = value % 100;
    let out = new Intl.NumberFormat('fr-FR').format(units);
    if (frac !== 0) out += ',' + String(frac).padStart(2, '0');
    return out + ' ' + currency;
  }

  function unitPriceLabel(p) {
    const c = state.catalogue || {};
    const currency = typeof c.currency === 'string' && c.currency.trim() ? c.currency.trim() : null;
    if (typeof p.priceHTG === 'number' && Number.isFinite(p.priceHTG) && p.priceHTG >= 0) {
      return currency
        ? formatMoney(Math.round(p.priceHTG * 100), currency)
        : new Intl.NumberFormat('fr-FR').format(p.priceHTG);
    }
    return 'prix à confirmer';
  }

  function computeQuote() {
    const c = state.catalogue || {};
    const items = state.selection
      .map((row) => ({ row, p: productById(row.id) }))
      .filter((x) => x.p);

    if (items.length === 0) {
      return { status: 'empty', heading: null, lines: [] };
    }

    const currency = typeof c.currency === 'string' && c.currency.trim() ? c.currency.trim() : null;
    const priceOf = (p) => (typeof p.priceHTG === 'number' && Number.isFinite(p.priceHTG) && p.priceHTG >= 0
      ? Math.round(p.priceHTG * 100) : null);
    const allPricesPresent = items.every(({ p }) => priceOf(p) !== null);
    const discountCfg = c.discount;
    const discountConfigured = !!(discountCfg && typeof discountCfg === 'object' && discountCfg.verified === true);

    if (!currency || !allPricesPresent) {
      return {
        status: 'incomplete',
        heading: null,
        lines: [
          'Sous-total estimatif : à confirmer — un article n’a pas de prix',
          discountConfigured ? 'Remise : à confirmer' : 'Remise : aucune remise appliquée',
          'Total estimatif : à confirmer',
        ],
      };
    }

    const currencyConfirmed = c.currencyConfirmed === true;
    const allConfirmed = currencyConfirmed && items.every(({ p }) => p.priceIsExample !== true);
    const subtotalCents = items.reduce((sum, { row, p }) => sum + priceOf(p) * row.qty, 0);

    let discountCents = 0;
    let discountLine = 'Remise : aucune remise appliquée';
    let discountApplied = false;

    if (discountCfg && typeof discountCfg === 'object' && discountCfg.verified === true) {
      const minCents = typeof discountCfg.minSubtotalHTG === 'number' && Number.isFinite(discountCfg.minSubtotalHTG)
        ? Math.round(discountCfg.minSubtotalHTG * 100) : null;
      const eligible = minCents === null || subtotalCents >= minCents;
      if (eligible) {
        if (discountCfg.type === 'percent' && typeof discountCfg.value === 'number' && Number.isFinite(discountCfg.value) && discountCfg.value >= 0) {
          discountCents = Math.min(subtotalCents, Math.round(subtotalCents * discountCfg.value / 100));
          const pct = Number.isInteger(discountCfg.value) ? String(discountCfg.value) : String(discountCfg.value).replace('.', ',');
          discountLine = 'Remise : ' + formatMoney(discountCents, currency) + (discountCfg.value > 0 ? ' (' + pct + ' %)' : '');
          discountApplied = true;
        } else if (discountCfg.type === 'fixed' && typeof discountCfg.amountHTG === 'number' && Number.isFinite(discountCfg.amountHTG) && discountCfg.amountHTG >= 0) {
          discountCents = Math.min(subtotalCents, Math.round(discountCfg.amountHTG * 100));
          discountLine = 'Remise : ' + formatMoney(discountCents, currency);
          discountApplied = true;
        }
      }
    }

    const totalCents = Math.max(0, subtotalCents - discountCents);

    if (allConfirmed) {
      return {
        status: 'confirmed',
        heading: null,
        lines: [
          'Sous-total articles : ' + formatMoney(subtotalCents, currency),
          discountLine,
          'Total articles : ' + formatMoney(totalCents, currency),
        ],
      };
    }

    return {
      status: 'estimate',
      heading: 'Estimation de la maquette, prix à confirmer par la boutique',
      lines: [
        'Sous-total estimatif : ' + formatMoney(subtotalCents, currency),
        discountLine,
        'Total estimatif : ' + formatMoney(totalCents, currency),
      ],
    };
  }

  function renderRecap(empty) {
    const quote = computeQuote();
    const hidden = empty || state.selection.length === 0;
    els.recap.hidden = hidden;
    if (hidden) return;
    if (quote.heading) {
      els.recapNote.textContent = quote.heading;
      els.recapNote.hidden = false;
    } else {
      els.recapNote.textContent = '';
      els.recapNote.hidden = true;
    }
    els.recapSubtotal.textContent = quote.lines[0];
    els.recapDiscount.textContent = quote.lines[1];
    els.recapTotal.textContent = quote.lines[2];
  }

  function announce(text) {
    if (!els.announcer) return;
    els.announcer.textContent = '';
    window.setTimeout(() => { els.announcer.textContent = text; }, 30);
  }

  /* ---------- persistence (localStorage, with in-memory fallback) ---------- */
  function loadSelection() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const byId = new Map(state.products.map((p) => [p.id, p]));
      const seen = new Set();
      return parsed.flatMap((row) => {
        if (!row || typeof row.id !== 'string' || !byId.has(row.id) || seen.has(row.id)) return [];
        const qty = Number(row.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) return [];
        seen.add(row.id);
        return [{ id: row.id, qty }];
      });
    } catch (err) {
      return [];
    }
  }

  function saveSelection() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.selection));
    } catch (err) {
      /* storage unavailable: keep in memory only */
    }
  }

  function productById(id) {
    return state.products.find((p) => p.id === id);
  }

  function selectionTotal() {
    return state.selection.reduce((sum, row) => {
      const p = productById(row.id);
      return p ? sum + p.priceHTG * row.qty : sum;
    }, 0);
  }

  function selectionCount() {
    return state.selection.reduce((sum, row) => sum + row.qty, 0);
  }

  function priceNote() {
    return (state.catalogue && state.catalogue.priceNote) || 'Prix d’exemple';
  }
  function availabilityNote() {
    return (state.catalogue && state.catalogue.availabilityNote) || 'Disponibilité à confirmer';
  }
  function imageCredit() {
    return (state.catalogue && state.catalogue.imageCredit) || 'Photos fournies pour la maquette · Caprices Store';
  }

  /* ---------- catalogue ---------- */
  function renderFilters() {
    const counts = { tout: state.products.length };
    state.products.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    els.filters.forEach((btn) => {
      const key = btn.dataset.filter;
      const countEl = btn.querySelector('.count');
      if (countEl) countEl.textContent = String(counts[key] || 0);
      const active = key === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function makeCard(p) {
    const li = document.createElement('li');
    li.className = 'card';

    const img = document.createElement('img');
    img.src = p.image;
    img.width = 500;
    img.height = 500;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = p.alt || p.name;

    const body = document.createElement('div');
    body.className = 'card-body';

    const h3 = document.createElement('h3');
    h3.id = 'product-title-' + p.id;
    h3.textContent = p.name;

    const hasPrice = typeof p.priceHTG === 'number' && Number.isFinite(p.priceHTG) && p.priceHTG >= 0;

    const price = document.createElement('p');
    price.className = 'price';
    price.textContent = hasPrice ? formatHTG(p.priceHTG) : 'Prix à confirmer';

    const note = document.createElement('p');
    note.className = 'price-note';
    note.textContent = priceNote();
    note.hidden = !hasPrice;

    const avail = document.createElement('p');
    avail.className = 'availability';
    avail.textContent = availabilityNote();

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.className = 'link-btn';
    detailBtn.textContent = 'Voir la fiche';
    detailBtn.dataset.detail = p.id;
    detailBtn.setAttribute('aria-label', 'Voir la fiche : ' + p.name);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary add-btn';
    btn.textContent = 'Ajouter à ma sélection';
    btn.dataset.add = p.id;
    btn.setAttribute('aria-label', 'Ajouter à ma sélection : ' + p.name);

    li.setAttribute('aria-labelledby', h3.id);
    body.append(h3, price, note, avail, detailBtn, btn);
    li.append(img, body);
    return li;
  }

  function renderProducts() {
    const list = state.filter === 'tout'
      ? state.products
      : state.products.filter((p) => p.category === state.filter);
    els.grid.textContent = '';
    const frag = document.createDocumentFragment();
    list.forEach((p) => frag.appendChild(makeCard(p)));
    els.grid.appendChild(frag);

    els.filterStatus.textContent = list.length === 1
      ? '1 article affiché'
      : list.length + ' articles affichés';
    renderFilters();
  }

  /* ---------- selection ---------- */
  function updateCount() {
    els.count.textContent = String(selectionCount());
  }

  function addToSelection(id) {
    const p = productById(id);
    if (!p) return;
    const row = state.selection.find((r) => r.id === id);
    if (row) {
      if (row.qty < 99) row.qty += 1;
    } else {
      state.selection.push({ id, qty: 1 });
    }
    saveSelection();
    onChange();
    announce(p.name + ' ajouté à votre sélection. ' + selectionCount() + ' article(s) au total.');
  }

  function changeQty(id, delta) {
    const row = state.selection.find((r) => r.id === id);
    if (!row) return;
    row.qty = Math.min(99, Math.max(1, row.qty + delta));
    saveSelection();
    onChange();
  }

  function removeFromSelection(id) {
    const p = productById(id);
    state.selection = state.selection.filter((r) => r.id !== id);
    saveSelection();
    onChange();
    if (p) announce(p.name + ' supprimé de votre sélection.');
  }

  function resetMessage() {
    els.messagePanel.hidden = true;
    els.messageText.value = '';
    els.copyStatus.textContent = '';
    els.whatsapp.hidden = true;
    els.whatsapp.removeAttribute('href');
    els.whatsapp.textContent = '';
  }

  function onChange() {
    updateCount();
    renderSelection();
    resetMessage();
  }

  function renderSelection() {
    els.list.textContent = '';
    const empty = state.selection.length === 0;
    els.empty.hidden = !empty;
    els.list.hidden = empty;
    els.compose.disabled = empty;

    const frag = document.createDocumentFragment();
    state.selection.forEach((row) => {
      const p = productById(row.id);
      if (!p) return;
      const li = document.createElement('li');
      li.className = 'selection-item';

      const head = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'item-name';
      name.textContent = p.name;
      const hasPrice = typeof p.priceHTG === 'number' && Number.isFinite(p.priceHTG) && p.priceHTG >= 0;
      const unit = document.createElement('div');
      unit.className = 'item-unit';
      unit.textContent = (hasPrice ? formatHTG(p.priceHTG) + ' · ' + priceNote() + ' · ' : '') + availabilityNote();
      head.append(name, unit);

      const controls = document.createElement('div');
      controls.className = 'item-controls';

      const qtyGroup = document.createElement('div');
      qtyGroup.className = 'qty-group';
      qtyGroup.setAttribute('role', 'group');
      qtyGroup.setAttribute('aria-label', 'Quantité pour ' + p.name);

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'qty-btn';
      minus.textContent = '−';
      minus.setAttribute('aria-label', 'Diminuer la quantité de ' + p.name);
      minus.disabled = row.qty <= 1;
      minus.addEventListener('click', () => changeQty(p.id, -1));

      const qty = document.createElement('span');
      qty.className = 'qty-value';
      qty.textContent = String(row.qty);
      qty.setAttribute('aria-label', 'Quantité : ' + row.qty);

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'qty-btn';
      plus.textContent = '+';
      plus.setAttribute('aria-label', 'Augmenter la quantité de ' + p.name);
      plus.disabled = row.qty >= 99;
      plus.addEventListener('click', () => changeQty(p.id, 1));

      qtyGroup.append(minus, qty, plus);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-btn';
      remove.textContent = 'Supprimer';
      remove.setAttribute('aria-label', 'Supprimer ' + p.name + ' de la sélection');
      remove.addEventListener('click', () => removeFromSelection(p.id));

      controls.append(qtyGroup, remove);
      li.append(head, controls);
      frag.appendChild(li);
    });
    els.list.appendChild(frag);

    renderRecap(empty);
  }

  function isDemo() {
    const c = state.catalogue || {};
    return c.mode !== 'real' || !/^[0-9]{8,15}$/.test(String(c.whatsapp || ''));
  }

  function buildMessage() {
    const lines = [
      'Bonjour Caprices Store,',
      '',
      'Je suis intéressé(e) par :',
    ];
    state.selection.forEach((row) => {
      const p = productById(row.id);
      if (p) lines.push('- ' + p.name + ' : ' + row.qty + ' × ' + unitPriceLabel(p));
    });
    const quote = computeQuote();
    lines.push('');
    if (quote.heading) lines.push(quote.heading);
    lines.push(...quote.lines);
    lines.push('');
    lines.push(quote.status === 'confirmed'
      ? 'Pouvez-vous me confirmer la disponibilité ?'
      : 'Pouvez-vous me confirmer le montant final et la disponibilité ?');
    if (isDemo()) {
      lines.push('');
      lines.push('Message préparé depuis la maquette de démonstration — aucun envoi automatique.');
    }
    return lines.join('\n');
  }

  function composeMessage() {
    const text = buildMessage();
    els.messageText.value = text;
    els.messagePanel.hidden = false;
    els.copyStatus.textContent = '';
    if (isDemo()) {
      els.whatsapp.hidden = true;
      els.whatsapp.removeAttribute('href');
      els.whatsapp.textContent = '';
      els.demoNote.textContent = 'Mode démonstration : aucun numéro WhatsApp n’est configuré, rien n’est envoyé.';
    } else {
      const c = state.catalogue;
      els.whatsapp.href = 'https://wa.me/' + c.whatsapp + '?text=' + encodeURIComponent(text);
      els.whatsapp.textContent = 'Ouvrir WhatsApp (envoi manuel par vous)';
      els.whatsapp.hidden = false;
      els.demoNote.textContent = 'WhatsApp s’ouvre avec le message déjà écrit — c’est vous qui décidez de l’envoyer.';
    }
    els.messageText.focus();
    els.messageText.setSelectionRange(0, 0);
    els.messageText.scrollTop = 0;
  }

  async function copyMessage() {
    const text = els.messageText.value;
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (err) {
      ok = false;
    }
    if (!ok) {
      try {
        els.messageText.focus();
        els.messageText.select();
        ok = document.execCommand('copy');
      } catch (err) {
        ok = false;
      }
    }
    els.copyStatus.textContent = ok
      ? 'Message copié dans le presse-papiers.'
      : 'Copie impossible — sélectionnez le message et copiez-le manuellement.';
  }

  function openPanel() {
    resetMessage();
    renderSelection();
    if (typeof els.panel.showModal === 'function') {
      els.panel.showModal();
    } else {
      els.panel.setAttribute('open', '');
    }
    els.panel.querySelector('h2').focus();
  }

  function closePanel() {
    if (typeof els.panel.close === 'function') {
      els.panel.close();
    } else {
      els.panel.removeAttribute('open');
    }
  }

  /* ---------- product detail ---------- */
  function openProduct(id) {
    const p = productById(id);
    if (!p) return;
    state.detailId = id;
    els.productTitle.textContent = p.name;
    els.productImage.src = p.detailImage || p.image;
    els.productImage.alt = p.alt || p.name;
    const hasPrice = typeof p.priceHTG === 'number' && Number.isFinite(p.priceHTG) && p.priceHTG >= 0;
    els.productPrice.textContent = hasPrice ? formatHTG(p.priceHTG) : 'Prix à confirmer';
    els.productAvailability.textContent = availabilityNote();
    els.productCredit.textContent = imageCredit();
    els.productAdd.setAttribute('aria-label', 'Ajouter à ma sélection : ' + p.name);
    if (typeof els.productPanel.showModal === 'function') {
      els.productPanel.showModal();
    } else {
      els.productPanel.setAttribute('open', '');
    }
    els.productTitle.focus();
  }

  function closeProduct() {
    if (typeof els.productPanel.close === 'function') {
      els.productPanel.close();
    } else {
      els.productPanel.removeAttribute('open');
    }
  }

  /* ---------- events ---------- */
  els.filters.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.filter;
      if (!next) return;
      state.filter = next;
      renderProducts();
    });
  });

  els.grid.addEventListener('click', (event) => {
    const add = event.target.closest('[data-add]');
    if (add) { addToSelection(add.dataset.add); return; }
    const detail = event.target.closest('[data-detail]');
    if (detail) openProduct(detail.dataset.detail);
  });

  els.open.addEventListener('click', openPanel);
  els.close.addEventListener('click', closePanel);
  els.panel.addEventListener('close', () => { els.open.focus(); });
  els.panel.addEventListener('click', (event) => { if (event.target === els.panel) closePanel(); });
  els.compose.addEventListener('click', composeMessage);
  els.copy.addEventListener('click', copyMessage);

  els.closeProduct.addEventListener('click', closeProduct);
  els.productPanel.addEventListener('click', (event) => { if (event.target === els.productPanel) closeProduct(); });
  els.productAdd.addEventListener('click', () => {
    if (state.detailId) {
      addToSelection(state.detailId);
      closeProduct();
    }
  });

  /* ---------- boot ---------- */
  async function boot() {
    try {
      const res = await fetch('media/catalogue-caprices.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !Array.isArray(data.products)) throw new Error('catalogue invalide');
      state.catalogue = data;
      state.products = data.products.filter(
        (p) => p && typeof p.id === 'string' && typeof p.name === 'string'
      );
      state.selection = loadSelection();
      renderProducts();
      renderSelection();
      updateCount();
    } catch (err) {
      els.grid.textContent = '';
      const li = document.createElement('li');
      li.textContent = 'Impossible de charger la collection pour le moment.';
      els.grid.appendChild(li);
      els.filterStatus.textContent = '';
    }
  }

  boot();
})();
