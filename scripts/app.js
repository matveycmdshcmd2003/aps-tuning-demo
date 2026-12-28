/* APS-tuning — Zero-dependency interactive layer */
(function () {
  'use strict';

  var cfg = window.APS_TUNING_CONFIG;
  if (!cfg) return;

  var serviceMap = new Map();
  for (var i = 0; i < cfg.services.length; i += 1) serviceMap.set(cfg.services[i].id, cfg.services[i]);
  var textureMap = new Map();
  for (var ti = 0; ti < cfg.textures.length; ti += 1) textureMap.set(cfg.textures[ti].id, cfg.textures[ti]);
  var finishMap = new Map();
  for (var fi = 0; fi < cfg.finishes.length; fi += 1) finishMap.set(cfg.finishes[fi].id, cfg.finishes[fi]);
  var boothMap = new Map();
  for (var bi = 0; bi < cfg.boothTabs.length; bi += 1) boothMap.set(cfg.boothTabs[bi].id, cfg.boothTabs[bi]);

  var state = {
    heroIntent: 'aqua',
    activeTextureId: 'twill-carbon',
    activeFinishId: 'gloss',
    areaCm2: 900,
    customAquaItem: null,
    activeBoothId: 'spray-booth',
    category: 'all',
    selectedIds: new Set(['aqua-salon', 'laser-buttons']),
    activeDrawer: null,
    lastFocused: null,
  };

  var fmt = new Intl.NumberFormat('ru-RU');
  var REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rub(n) { return fmt.format(Math.round(n)) + '\u00a0₽'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function plural(n) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' позиция';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' позиции';
    return n + ' позиций';
  }
  function fmtDays(d) {
    if (d <= 0) return 'Отметьте услуги слева';
    if (d <= 0.5) return 'Ориентировочно: 3–5 часов';
    if (d <= 1) return 'Ориентировочно: 1 день';
    if (d <= 2) return 'Ориентировочно: 1–2 дня';
    if (d <= 3) return 'Ориентировочно: 2–3 дня';
    return 'Ориентировочно: 3–5 дней';
  }

  function calcCustomAqua() {
    var tex = textureMap.get(state.activeTextureId) || cfg.textures[0];
    var fin = finishMap.get(state.activeFinishId) || cfg.finishes[0];
    var raw = Math.max(2000, Math.round((state.areaCm2 * tex.ratePerSqCm * fin.multiplier) / 100) * 100);
    return { tex: tex, fin: fin, price: raw };
  }

  function computeSelection() {
    var items = [], total = 0, days = 0;
    if (state.customAquaItem) {
      items.push(state.customAquaItem);
      total += state.customAquaItem.price;
      days += 1.5;
    }
    for (var i = 0; i < cfg.services.length; i += 1) {
      var s = cfg.services[i];
      if (state.selectedIds.has(s.id)) {
        items.push({ id: s.id, name: s.name, price: s.price, isCustom: false });
        total += s.price;
        days += s.days;
      }
    }
    return { items: items, total: total, days: days };
  }

  function buildMessage(opts) {
    var calc = computeSelection();
    var lines = ['Здравствуйте, Сергей! Хочу рассчитать заказ в APS-tuning (1-й Силикатный пр., 25).'];
    if (opts && opts.name) lines.push('Имя: ' + opts.name);
    if (opts && opts.object) lines.push('Деталь / авто: ' + opts.object);
    if (calc.items.length > 0) {
      lines.push('');
      lines.push('Выбранные работы:');
      for (var i = 0; i < calc.items.length; i += 1) {
        lines.push('— ' + calc.items[i].name + ' (от ' + rub(calc.items[i].price) + ')');
      }
      lines.push('Ориентировочно: от ' + rub(calc.total));
    }
    if (opts && opts.note) { lines.push(''); lines.push('Комментарий: ' + opts.note); }
    return lines.join('\n');
  }
  function tgHref(t) { return 'https://t.me/' + cfg.brand.telegramHandle + '?text=' + encodeURIComponent(t); }
  function waHref(t) { return 'https://wa.me/' + cfg.brand.whatsappNumber + '?text=' + encodeURIComponent(t); }

  /* Toast & Copy */
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-open');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-open'); }, 2500);
  }
  function copyText(text, msg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast(msg); }, function () { fallbackCopy(text, msg); });
      return;
    }
    fallbackCopy(text, msg);
  }
  function fallbackCopy(text, msg) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast(msg); } catch (_e) { showToast('Не удалось скопировать'); }
    document.body.removeChild(ta);
  }

  /* Header scroll */
  var siteHeader = document.getElementById('siteHeader');
  function onScrollHeader() { if (siteHeader) siteHeader.classList.toggle('is-scrolled', window.scrollY > 32); }
  window.addEventListener('scroll', onScrollHeader, { passive: true });
  onScrollHeader();

  /* Section 1: Hero intent pills */
  var heroChips = document.querySelectorAll('[data-hero-intent]');
  var heroCalcBtn = document.getElementById('heroCalcBtn');
  for (var hc = 0; hc < heroChips.length; hc += 1) {
    heroChips[hc].addEventListener('click', function () {
      state.heroIntent = this.getAttribute('data-hero-intent');
      for (var j = 0; j < heroChips.length; j += 1) heroChips[j].classList.toggle('is-active', heroChips[j] === this);
      state.selectedIds = new Set(cfg.heroIntentMap[state.heroIntent] || ['aqua-salon']);
      renderAll();
    });
  }
  if (heroCalcBtn) {
    heroCalcBtn.addEventListener('click', function () {
      state.selectedIds = new Set(cfg.heroIntentMap[state.heroIntent] || ['aqua-salon']);
      state.category = 'all';
      renderAll();
      var el = document.getElementById('calculator');
      if (el) el.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
      showToast('Подборка перенесена в калькулятор');
    });
  }

  /* Section 2: Texture & Lacquer Studio */
  var swatchPlate = document.getElementById('swatchPlate');
  var swatchRate = document.getElementById('swatchRate');
  var swatchBase = document.getElementById('swatchBase');
  var swatchWear = document.getElementById('swatchWear');
  var swatchNote = document.getElementById('swatchNote');
  var textureChoices = document.getElementById('textureChoices');
  var finishChoices = document.getElementById('finishChoices');
  var areaSlider = document.getElementById('areaSlider');
  var areaValue = document.getElementById('areaValue');
  var areaPresets = document.getElementById('areaPresets');
  var swatchTotal = document.getElementById('swatchTotal');
  var addCustomAquaBtn = document.getElementById('addCustomAquaBtn');

  function renderTextureStudio() {
    var calc = calcCustomAqua();
    if (swatchPlate) swatchPlate.className = 'swatch-plate swatch-' + calc.tex.id + ' finish-' + calc.fin.id;
    if (swatchRate) swatchRate.textContent = calc.tex.ratePerSqCm + ' ₽/см²';
    if (swatchBase) swatchBase.textContent = calc.tex.baseCoat.split('/')[0].trim();
    if (swatchWear) swatchWear.textContent = calc.tex.wear;
    if (swatchNote) swatchNote.textContent = calc.tex.note + ' Финиш: ' + calc.fin.note + '.';
    if (areaValue) areaValue.textContent = fmt.format(state.areaCm2) + ' см²';
    if (swatchTotal) swatchTotal.textContent = 'от ' + rub(calc.price);

    if (textureChoices) {
      var th = '';
      for (var i = 0; i < cfg.textures.length; i += 1) {
        var tx = cfg.textures[i];
        th += '<button class="pill-choice' + (tx.id === state.activeTextureId ? ' is-active' : '') + '" type="button" data-tex-id="' + esc(tx.id) + '" aria-pressed="' + (tx.id === state.activeTextureId ? 'true' : 'false') + '">' + esc(tx.label) + '</button>';
      }
      textureChoices.innerHTML = th;
    }
    if (finishChoices) {
      var fh = '';
      for (var f = 0; f < cfg.finishes.length; f += 1) {
        var fn = cfg.finishes[f];
        fh += '<button class="pill-choice is-vermilion' + (fn.id === state.activeFinishId ? ' is-active' : '') + '" type="button" data-fin-id="' + esc(fn.id) + '" aria-pressed="' + (fn.id === state.activeFinishId ? 'true' : 'false') + '">' + esc(fn.label) + '</button>';
      }
      finishChoices.innerHTML = fh;
    }
    if (areaPresets) {
      var ah = '';
      for (var p = 0; p < cfg.areaPresets.length; p += 1) {
        var ap = cfg.areaPresets[p];
        ah += '<button class="pill-choice' + (ap.cm2 === state.areaCm2 ? ' is-active' : '') + '" type="button" data-area-set="' + ap.cm2 + '">' + esc(ap.label) + ' · ' + ap.cm2 + ' см²</button>';
      }
      areaPresets.innerHTML = ah;
    }
  }

  if (textureChoices) textureChoices.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tex-id]');
    if (!b) return;
    state.activeTextureId = b.getAttribute('data-tex-id');
    renderTextureStudio();
  });
  if (finishChoices) finishChoices.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fin-id]');
    if (!b) return;
    state.activeFinishId = b.getAttribute('data-fin-id');
    renderTextureStudio();
  });
  if (areaPresets) areaPresets.addEventListener('click', function (e) {
    var b = e.target.closest('[data-area-set]');
    if (!b) return;
    state.areaCm2 = Number(b.getAttribute('data-area-set'));
    if (areaSlider) areaSlider.value = String(state.areaCm2);
    renderTextureStudio();
  });
  if (areaSlider) areaSlider.addEventListener('input', function () {
    state.areaCm2 = Number(areaSlider.value);
    renderTextureStudio();
  });
  if (addCustomAquaBtn) addCustomAquaBtn.addEventListener('click', function () {
    var c = calcCustomAqua();
    state.customAquaItem = {
      id: 'custom-aqua',
      name: 'Аквапринт: ' + c.tex.label + ' (' + c.fin.label.toLowerCase() + ', ' + fmt.format(state.areaCm2) + ' см²)',
      price: c.price,
      isCustom: true,
    };
    renderAll();
    var el = document.getElementById('calculator');
    if (el) el.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
    showToast('Аквапринт добавлен в расчёт');
  });

  /* Section 3: Spray Booth Tabs */
  var boothTabs = document.getElementById('boothTabs');
  var boothPanel = document.getElementById('boothPanel');
  var boothImg = document.getElementById('boothImg');
  var boothHeading = document.getElementById('boothHeading');
  var boothText = document.getElementById('boothText');
  var boothPoints = document.getElementById('boothPoints');
  var boothActions = document.getElementById('boothActions');

  function renderBoothTabs() {
    if (!boothTabs) return;
    var h = '';
    for (var i = 0; i < cfg.boothTabs.length; i += 1) {
      var t = cfg.boothTabs[i];
      var act = t.id === state.activeBoothId;
      h += '<button class="booth-tab' + (act ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + (act ? 'true' : 'false') + '" data-booth-id="' + esc(t.id) + '">' + esc(t.label) + '</button>';
    }
    boothTabs.innerHTML = h;
  }
  function renderBoothActions() {
    var tab = boothMap.get(state.activeBoothId) || cfg.boothTabs[0];
    if (!boothActions) return;
    var ah = '';
    for (var i = 0; i < tab.actions.length; i += 1) {
      var a = tab.actions[i];
      var added = state.selectedIds.has(a.id);
      ah += '<button class="btn ' + (i === 0 ? 'btn-primary' : 'btn-secondary') + ' btn-toggle' + (added ? ' is-added' : '') + '" type="button" data-service-toggle="' + esc(a.id) + '" aria-pressed="' + (added ? 'true' : 'false') + '">' + esc(added ? 'В смете ✓' : a.label) + '</button>';
    }
    boothActions.innerHTML = ah;
  }
  function renderBoothPanel(animate) {
    var tab = boothMap.get(state.activeBoothId) || cfg.boothTabs[0];
    var update = function () {
      if (boothImg) { boothImg.src = tab.image; boothImg.alt = tab.alt; }
      if (boothHeading) boothHeading.textContent = tab.title;
      if (boothText) boothText.textContent = tab.text;
      if (boothPoints) {
        var ph = '';
        for (var i = 0; i < tab.points.length; i += 1) {
          ph += '<div class="booth-point"><span>' + esc(tab.points[i].label) + '</span><strong>' + esc(tab.points[i].price) + '</strong></div>';
        }
        boothPoints.innerHTML = ph;
      }
      renderBoothActions();
      if (boothPanel) boothPanel.classList.remove('is-swapping');
    };
    if (animate && boothPanel && !REDUCED_MOTION) {
      boothPanel.classList.add('is-swapping');
      setTimeout(update, 140);
    } else update();
  }
  if (boothTabs) boothTabs.addEventListener('click', function (e) {
    var b = e.target.closest('[data-booth-id]');
    if (!b) return;
    var nid = b.getAttribute('data-booth-id');
    if (nid === state.activeBoothId) return;
    state.activeBoothId = nid;
    renderBoothTabs();
    renderBoothPanel(true);
  });

  /* Section 4: Specialty Grid */
  var specGrid = document.getElementById('specGrid');
  function renderSpecialties() {
    if (!specGrid) return;
    var h = '';
    for (var i = 0; i < cfg.specialties.length; i += 1) {
      var sp = cfg.specialties[i];
      var added = state.selectedIds.has(sp.id);
      h += '<article class="spec-cell"><div><div class="spec-cell-head"><h3>' + esc(sp.title) + '</h3><span class="spec-cell-price">' + esc(sp.price) + '</span></div><p>' + esc(sp.desc) + '</p></div><div><button class="btn btn-secondary btn-sm btn-toggle' + (added ? ' is-added' : '') + '" type="button" data-service-toggle="' + esc(sp.id) + '" aria-pressed="' + (added ? 'true' : 'false') + '">' + esc(added ? 'В смете ✓' : 'Добавить в смету') + '</button></div></article>';
    }
    specGrid.innerHTML = h;
  }

  /* Delegated toggles */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-service-toggle]');
    if (!btn) return;
    var id = btn.getAttribute('data-service-toggle');
    if (!serviceMap.has(id)) return;
    if (state.selectedIds.has(id)) { state.selectedIds.delete(id); showToast('Убрано: ' + serviceMap.get(id).name); }
    else { state.selectedIds.add(id); showToast('Добавлено: ' + serviceMap.get(id).name); }
    renderAll();
  });

  /* Section 5: Calculator */
  var presetsRow = document.getElementById('presetsRow');
  var catTabs = document.getElementById('catTabs');
  var serviceLedger = document.getElementById('serviceLedger');
  var summaryItems = document.getElementById('summaryItems');
  var summaryTotal = document.getElementById('summaryTotal');
  var summaryDuration = document.getElementById('summaryDuration');
  var calcObjectInput = document.getElementById('calcObjectInput');
  var calcTgLink = document.getElementById('calcTgLink');
  var calcWaLink = document.getElementById('calcWaLink');
  var calcCopyBtn = document.getElementById('calcCopyBtn');
  var calcClearBtn = document.getElementById('calcClearBtn');
  var mobileBar = document.getElementById('mobileBar');
  var mobileBarCount = document.getElementById('mobileBarCount');
  var mobileBarTotal = document.getElementById('mobileBarTotal');
  var mobileBarBtn = document.getElementById('mobileBarBtn');
  var summaryCard = document.querySelector('.summary-card');

  function renderPresets() {
    if (!presetsRow) return;
    var h = '';
    for (var i = 0; i < cfg.presets.length; i += 1) {
      var p = cfg.presets[i];
      var match = !state.customAquaItem && state.selectedIds.size === p.serviceIds.length && p.serviceIds.every(function (id) { return state.selectedIds.has(id); });
      h += '<button class="preset-pill-card' + (match ? ' is-active' : '') + '" type="button" data-preset-id="' + esc(p.id) + '"><strong>' + esc(p.label) + '</strong><span>' + esc(p.summary) + '</span></button>';
    }
    presetsRow.innerHTML = h;
  }
  function renderCatTabs() {
    if (!catTabs) return;
    var h = '';
    for (var i = 0; i < cfg.categories.length; i += 1) {
      var c = cfg.categories[i];
      var act = c.id === state.category;
      h += '<button class="cat-tab' + (act ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + (act ? 'true' : 'false') + '" data-cat-id="' + esc(c.id) + '">' + esc(c.label) + '</button>';
    }
    catTabs.innerHTML = h;
  }
  function renderLedger() {
    if (!serviceLedger) return;
    var h = '';
    for (var i = 0; i < cfg.services.length; i += 1) {
      var s = cfg.services[i];
      if (state.category !== 'all' && s.category !== state.category) continue;
      var sel = state.selectedIds.has(s.id);
      var dur = s.days <= 0.5 ? '3–5 ч' : s.days === 1 ? '1 день' : s.days + ' дн.';
      h += '<button class="service-row' + (sel ? ' is-selected' : '') + '" type="button" data-ledger-id="' + esc(s.id) + '" aria-pressed="' + (sel ? 'true' : 'false') + '"><span class="service-check" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg></span><span><span class="service-name">' + esc(s.name) + '</span><span class="service-desc">' + esc(s.desc) + '</span></span><span class="service-price-col"><span class="service-price">от\u00a0' + esc(rub(s.price)) + '</span><span class="service-dur">' + esc(dur) + '</span></span></button>';
    }
    serviceLedger.innerHTML = h;
  }
  function renderSummary() {
    var calc = computeSelection();
    if (summaryItems) {
      if (calc.items.length === 0) {
        summaryItems.innerHTML = '<p class="summary-empty">Список пуст — отметьте услуги или соберите аквапринт выше.</p>';
      } else {
        var h = '';
        for (var i = 0; i < calc.items.length; i += 1) {
          var it = calc.items[i];
          h += '<div class="summary-item"><span>' + esc(it.name) + '</span><span class="summary-item-right">от\u00a0' + esc(rub(it.price)) + '<button class="summary-remove" type="button" data-remove-id="' + esc(it.id) + '" aria-label="Убрать ' + esc(it.name) + '">×</button></span></div>';
        }
        summaryItems.innerHTML = h;
      }
    }
    var totText = calc.total > 0 ? 'от\u00a0' + rub(calc.total) : '0\u00a0₽';
    if (summaryTotal) summaryTotal.textContent = totText;
    if (summaryDuration) summaryDuration.textContent = fmtDays(calc.days);
    var msg = buildMessage({ object: calcObjectInput ? calcObjectInput.value.trim() : '' });
    if (calcTgLink) calcTgLink.href = tgHref(msg);
    if (calcWaLink) calcWaLink.href = waHref(msg);
    if (calcClearBtn) calcClearBtn.disabled = calc.items.length === 0;
    if (mobileBarCount) mobileBarCount.textContent = plural(calc.items.length);
    if (mobileBarTotal) mobileBarTotal.textContent = totText;
    updateMobileBar();
    syncBookingSummary();
  }
  function renderAll() {
    renderPresets();
    renderCatTabs();
    renderLedger();
    renderBoothActions();
    renderSpecialties();
    renderSummary();
  }

  if (presetsRow) presetsRow.addEventListener('click', function (e) {
    var b = e.target.closest('[data-preset-id]');
    if (!b) return;
    var pid = b.getAttribute('data-preset-id');
    for (var i = 0; i < cfg.presets.length; i += 1) {
      if (cfg.presets[i].id === pid) {
        state.customAquaItem = null;
        state.selectedIds = new Set(cfg.presets[i].serviceIds);
        showToast('Выбран комплекс: ' + cfg.presets[i].label);
        break;
      }
    }
    renderAll();
  });
  if (catTabs) catTabs.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat-id]');
    if (!b) return;
    state.category = b.getAttribute('data-cat-id');
    renderCatTabs();
    renderLedger();
  });
  if (serviceLedger) serviceLedger.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ledger-id]');
    if (!b) return;
    var id = b.getAttribute('data-ledger-id');
    if (state.selectedIds.has(id)) state.selectedIds.delete(id); else state.selectedIds.add(id);
    renderAll();
  });
  if (summaryItems) summaryItems.addEventListener('click', function (e) {
    var b = e.target.closest('[data-remove-id]');
    if (!b) return;
    var rid = b.getAttribute('data-remove-id');
    if (rid === 'custom-aqua') state.customAquaItem = null; else state.selectedIds.delete(rid);
    renderAll();
  });
  if (calcObjectInput) calcObjectInput.addEventListener('input', renderSummary);
  if (calcCopyBtn) calcCopyBtn.addEventListener('click', function () {
    copyText(buildMessage({ object: calcObjectInput ? calcObjectInput.value.trim() : '' }), 'Расчёт скопирован');
  });
  if (calcClearBtn) calcClearBtn.addEventListener('click', function () {
    state.selectedIds.clear();
    state.customAquaItem = null;
    renderAll();
    showToast('Список очищен');
  });
  var copyAddressBtn = document.getElementById('copyAddressBtn');
  if (copyAddressBtn) copyAddressBtn.addEventListener('click', function () {
    copyText(cfg.brand.address, 'Адрес скопирован: 1-й Силикатный пр., 25');
  });

  /* Process & Reviews */
  var processList = document.getElementById('processList');
  if (processList) {
    var ph = '';
    for (var ps = 0; ps < cfg.processSteps.length; ps += 1) {
      var st = cfg.processSteps[ps];
      ph += '<li class="process-step reveal' + (ps % 2 === 1 ? ' reveal-d1' : '') + '"><span class="step-num">' + st.step + '</span><div><h3>' + esc(st.title) + '</h3><p>' + esc(st.desc) + '</p></div></li>';
    }
    processList.innerHTML = ph;
  }
  var reviewThemes = document.getElementById('reviewThemes');
  if (reviewThemes) {
    var rh = '';
    for (var rt = 0; rt < cfg.reviewThemes.length; rt += 1) {
      rh += '<article class="review-theme"><h3>' + esc(cfg.reviewThemes[rt].topic) + '</h3><p>' + esc(cfg.reviewThemes[rt].note) + '</p></article>';
    }
    reviewThemes.innerHTML = rh;
  }

  /* Mobile bar */
  function updateMobileBar() {
    if (!mobileBar) return;
    var calc = computeSelection();
    var summaryVisible = false;
    if (summaryCard) {
      var r = summaryCard.getBoundingClientRect();
      summaryVisible = r.top < window.innerHeight - 60 && r.bottom > 60;
    }
    var show = calc.items.length > 0 && window.scrollY > 420 && !summaryVisible && !state.activeDrawer;
    mobileBar.classList.toggle('is-visible', show);
    mobileBar.setAttribute('aria-hidden', show ? 'false' : 'true');
    document.body.classList.toggle('has-mobile-bar', show);
  }
  window.addEventListener('scroll', updateMobileBar, { passive: true });
  if (mobileBarBtn) mobileBarBtn.addEventListener('click', function () {
    var el = document.getElementById('calculator');
    if (el) el.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
  });

  /* Accessible Drawers */
  var backdrop = document.getElementById('drawerBackdrop');
  var navDrawer = document.getElementById('mobileNavDrawer');
  var bookDrawer = document.getElementById('bookingDrawer');
  var menuToggle = document.getElementById('menuToggle');
  var bookName = document.getElementById('bookName');
  var bookItem = document.getElementById('bookItem');
  var bookNote = document.getElementById('bookNote');
  var bookTgSend = document.getElementById('bookTgSend');
  var bookWaSend = document.getElementById('bookWaSend');
  var drawerSummary = document.getElementById('drawerSelectedSummary');

  function syncBookingSummary() {
    var calc = computeSelection();
    if (drawerSummary) drawerSummary.textContent = calc.items.length === 0 ? 'Уточним по фото' : plural(calc.items.length) + ' · от ' + rub(calc.total);
    var msg = buildMessage({
      name: bookName ? bookName.value.trim() : '',
      object: bookItem ? bookItem.value.trim() : (calcObjectInput ? calcObjectInput.value.trim() : ''),
      note: bookNote ? bookNote.value.trim() : '',
    });
    if (bookTgSend) bookTgSend.href = tgHref(msg);
    if (bookWaSend) bookWaSend.href = waHref(msg);
  }
  [bookName, bookItem, bookNote].forEach(function (inp) { if (inp) inp.addEventListener('input', syncBookingSummary); });

  function getFocusable(el) { return el.querySelectorAll('a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])'); }
  function openDrawer(drawer, trigger) {
    if (!drawer) return;
    if (state.activeDrawer && state.activeDrawer !== drawer) closeDrawer(true);
    state.lastFocused = trigger || document.activeElement;
    state.activeDrawer = drawer;
    if (drawer === bookDrawer && bookItem && calcObjectInput && !bookItem.value && calcObjectInput.value) bookItem.value = calcObjectInput.value;
    syncBookingSummary();
    backdrop.classList.add('is-open'); backdrop.setAttribute('aria-hidden', 'false');
    drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false');
    if (menuToggle && drawer === navDrawer) menuToggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    updateMobileBar();
    var f = getFocusable(drawer);
    if (f.length) setTimeout(function () { f[0].focus(); }, 40);
  }
  function closeDrawer(keepLock) {
    if (!state.activeDrawer) return;
    state.activeDrawer.classList.remove('is-open'); state.activeDrawer.setAttribute('aria-hidden', 'true');
    if (menuToggle && state.activeDrawer === navDrawer) menuToggle.setAttribute('aria-expanded', 'false');
    state.activeDrawer = null;
    if (!keepLock) {
      backdrop.classList.remove('is-open'); backdrop.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (state.lastFocused && typeof state.lastFocused.focus === 'function') state.lastFocused.focus();
      state.lastFocused = null;
      updateMobileBar();
    }
  }
  if (menuToggle) menuToggle.addEventListener('click', function () { openDrawer(navDrawer, this); });
  document.addEventListener('click', function (e) {
    var ob = e.target.closest('[data-open-booking]');
    if (ob) { openDrawer(bookDrawer, ob); return; }
    if (e.target.closest('[data-close-drawer]')) closeDrawer(false);
  });
  if (backdrop) backdrop.addEventListener('click', function () { closeDrawer(false); });
  document.addEventListener('keydown', function (e) {
    if (!state.activeDrawer) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDrawer(false); return; }
    if (e.key === 'Tab') {
      var list = getFocusable(state.activeDrawer);
      if (!list.length) return;
      if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === list[list.length - 1]) { e.preventDefault(); list[0].focus(); }
    }
  });

  /* Scroll reveals */
  var reveals = document.querySelectorAll('.reveal');
  if (REDUCED_MOTION || !('IntersectionObserver' in window)) {
    for (var rv = 0; rv < reveals.length; rv += 1) reveals[rv].classList.add('is-visible');
  } else {
    var io = new IntersectionObserver(function (entries) {
      for (var en = 0; en < entries.length; en += 1) {
        if (entries[en].isIntersecting) { entries[en].target.classList.add('is-visible'); io.unobserve(entries[en].target); }
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' });
    for (var ri = 0; ri < reveals.length; ri += 1) io.observe(reveals[ri]);
  }

  /* Initial render */
  renderTextureStudio();
  renderBoothTabs();
  renderBoothPanel(false);
  renderAll();
})();
