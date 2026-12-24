/**
 * DemandSense AI: app controller
 * ==============================
 * State, API calls, menu, filters, the Forecast screen, and the older Stock, What-if and Order screens.
 * The Overview screen is in overview.js.
 */

(() => {
  'use strict';

  // ═══ STATE ═══
  const state = window.state = {
    sku: 'SKU001',
    skuPicked: false,      // true once the visitor chooses a product
    region: 'ALL',
    leadTime: 7,
    serviceLevel: 'A',
    stock: 25000,
    activeTab: 'overview',
    dataset: null,         // set while the visitor's own CSV is in use
    historyRange: 90,      // days of past sales on the chart, 0 = all
    // Cached API responses
    config: null,
    forecastData: null,
    loadedKey: null,       // settings that forecastData belongs to
    decompData: null,
    abcData: null,
    regionalData: null,
    fiData: null,
    simData: null,
  };

  const START = { region: 'ALL', leadTime: 7, serviceLevel: 'A', stock: 25000 };
  const VIEWS = {
    overview: 'Overview', tab1: 'Forecast', tab3: 'Stock', tab4: 'What-if', tab5: 'Order', tab6: 'Ask',
  };

  // ═══ SMALL HELPERS ═══
  function el(id) { return document.getElementById(id); }
  function $$(sel) { return document.querySelectorAll(sel); }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function debounce(fn, ms = 400) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = {
    num: n => Math.round(n || 0).toLocaleString('en-IN'),
    // "2026-01-08" -> "8 Jan"
    day: iso => iso ? `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}` : '',
    fullDay: iso => `${fmt.day(iso)} ${iso.slice(0, 4)}`,
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  };

  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  function addDays(iso, n) { return new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10); }

  // The API sends "24 Jan 2026" or a sentence when no order is needed. Returns "2026-01-24" or null.
  function orderDate(impact) {
    const m = /^(\d{1,2}) (\w{3}) (\d{4})$/.exec(impact?.po_trigger_date || '');
    return m ? `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  }

  let toastTimer;
  function toast(msg, isError = false) {
    const t = el('toastMsg');
    t.textContent = msg;
    t.className = `ds-toast${isError ? ' ds-toast--bad' : ''}`;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }

  // ═══ API ═══
  // The free server may be asleep or restarting, so network errors and 5xx answers are tried again.
  // Once it has answered, a 5xx is more likely a real problem, so one more try is enough.
  let serverAwake = false;

  async function request(path, options = {}) {
    let delay = 1200;
    for (let attempt = 0; ; attempt++) {
      const last = attempt >= (serverAwake ? 1 : 5);
      let res = null;
      try {
        res = await fetch(path, options);
      } catch (err) {
        if (last) throw err;
      }
      if (res?.ok) { serverAwake = true; return res.json(); }
      if (res && (res.status < 500 || last)) {
        const err = new Error(`${path.split('?')[0]} answered ${res.status}`);
        err.status = res.status;
        throw err;
      }
      await sleep(delay);
      delay *= 1.6;
    }
  }

  const API = {
    get: path => request(path),
    post: (path, body) => request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  };

  function _qs(withSummary = state.activeTab === 'tab5', sku = state.sku) {
    return `sku=${sku}&region=${state.region}&lead_time=${state.leadTime}&service_level=${state.serviceLevel}&stock=${state.stock}&include_llm=${withSummary}&_t=${Date.now()}`;
  }

  // One forecast per product and setting, shared by the Overview and the other screens
  const forecasts = new Map();

  function settingsKey() {
    return [state.dataset?.id || 'sample', state.region, state.leadTime, state.serviceLevel, state.stock].join('|');
  }

  function getForecast(sku = state.sku) {
    const key = `${settingsKey()}|${sku}`;
    if (!forecasts.has(key)) {
      if (forecasts.size > 160) forecasts.clear();
      const p = API.get(`/api/forecast?${_qs(false, sku)}`);
      forecasts.set(key, p);
      p.catch(() => forecasts.delete(key));
    }
    return forecasts.get(key);
  }

  // ═══ START ═══
  async function init() {
    restoreDataset();
    setupTheme();
    setupNav();
    setupFilters();
    setupForecastScreen();
    setupModal();
    syncControls();

    try {
      state.config = await API.get('/api/config');
      if (el('appVersion')) el('appVersion').textContent = state.config.version;
      populateFilters(state.config);
    } catch (e) {
      el('ovTitle').textContent = 'The server did not answer';
      el('ovLead').textContent = 'The free server sleeps when nobody is using it, and waking it can take about a minute. Reload the page to try again.';
      return;
    }
    openFromHash();
    refresh();
  }

  // ═══ THEME (light unless the visitor chose dark) ═══
  function setupTheme() {
    updateThemeButton();
    el('themeToggle')?.addEventListener('click', () => {
      const dark = document.body.classList.toggle('dark');
      try { localStorage.setItem('ds-theme', dark ? 'dark' : 'light'); } catch (e) { /* private mode */ }
      updateThemeButton();
      reRenderAllCharts();
    });
  }

  function updateThemeButton() {
    const btn = el('themeToggle');
    if (!btn) return;
    const next = document.body.classList.contains('dark') ? 'Light' : 'Dark';
    btn.textContent = next;
    btn.setAttribute('aria-label', `${next} theme`);
  }

  // ═══ MENU ═══
  // "tab2" was a separate screen. It now opens the method comparison on the Forecast screen.
  function switchTab(target, { push = true } = {}) {
    const wantsMethods = target === 'tab2';
    const view = wantsMethods ? 'tab1' : target;
    if (!VIEWS[view]) return;

    if (push && location.hash !== `#${target}`) window.history.pushState(null, '', `#${target}`);

    if (view !== state.activeTab) {
      if (state.activeTab === 'overview' && state.dataset) window.Overview.stop();
      const focusWasInside = el(state.activeTab)?.contains(document.activeElement);
      state.activeTab = view;
      $$('[data-view]').forEach(v => { v.hidden = v.id !== view; });
      $$('.tab-content').forEach(v => v.classList.toggle('active', v.id === view));
      $$('#mainNav a').forEach(a => {
        if (a.dataset.tab === view) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      document.body.classList.toggle('agent-mode-active', view === 'tab6');
      document.title = view === 'overview' ? 'DemandSense AI - Demand forecast and stock planning' : `${VIEWS[view]} - DemandSense AI`;
      syncControls();
      refresh();
      window.scrollTo(0, 0);
      // The button that was clicked is gone, so move keyboard focus to the new screen
      if (focusWasInside) (el(view)?.querySelector('h1') || el('main'))?.focus({ preventScroll: true });
    }
    if (wantsMethods) showMethods();
  }

  async function showMethods() {
    try { await getForecast(); } catch (e) { return; }
    await sleep(50);
    el('fcMethods').scrollIntoView({ block: 'start' });
    el('fcMethodsTitle').focus({ preventScroll: true });
  }

  function openFromHash() {
    const target = location.hash.slice(1);
    if (target === 'tab2' || VIEWS[target]) switchTab(target, { push: false });
    else if (!target) switchTab('overview', { push: false });
  }

  function setupNav() {
    $$('#mainNav a, .ds-logo').forEach(a => a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // let the browser open a new tab
      e.preventDefault();
      switchTab(a.dataset.tab || 'overview');
    }));
    window.addEventListener('popstate', openFromHash);
    // The portfolio site changes screens with a message
    window.addEventListener('message', e => {
      if (e.data?.type === 'SWITCH_TAB') switchTab(e.data.tab);
    });
  }

  // Load or draw whatever the open screen needs
  function refresh() {
    if (!state.config) return;
    if (state.activeTab === 'overview') window.Overview.load();
    else if (state.activeTab === 'tab6') window.initAgentTab?.();
    else loadForecast();
  }

  // ═══ FILTERS AND ASSUMPTIONS ═══
  function products() {
    const all = state.config?.products || [];
    return state.dataset ? all.filter(p => state.dataset.skus.includes(p.sku_id)) : all;
  }

  function populateFilters(config) {
    fillProducts();

    const region = el('regionSelect');
    region.innerHTML = '<option value="ALL">All India</option>'
      + (config.regions || []).map(r => `<option value="${fmt.esc(r.id)}">${fmt.esc(r.name)}</option>`).join('');

    const levels = Object.entries(config.service_levels || {}).sort((a, b) => a[1].target_pct - b[1].target_pct);
    el('serviceLevelSelect').innerHTML = levels.map(([id, s]) => `<option value="${id}">${s.target_pct}%</option>`).join('');

    if (config.default_lead_time) START.leadTime = state.leadTime = config.default_lead_time;
    syncControls();
  }

  function fillProducts() {
    el('skuSelect').innerHTML = '<option value="">All products</option>'
      + products().map(p => `<option value="${p.sku_id}">${fmt.esc(p.name)}</option>`).join('');
  }

  function regionName() {
    const r = state.config?.regions?.find(x => x.id === state.region);
    return r ? r.name.replace(/ \(.*/, '') : 'All India';
  }

  // Put the current state into every control and note
  function syncControls() {
    const overview = state.activeTab === 'overview';
    el('filterBar').hidden = state.activeTab === 'tab6';
    el('skuSelect').value = overview ? '' : state.sku;
    el('regionSelect').value = state.region;
    el('stockInput').value = state.stock;
    el('leadTimeInput').value = state.leadTime;
    el('serviceLevelSelect').value = state.serviceLevel;

    const pct = state.config?.service_levels?.[state.serviceLevel]?.target_pct;
    el('assumeText').textContent = `Assumes ${fmt.num(state.stock)} units in stock${overview ? ' for each product' : ''}, ${state.leadTime}-day delivery${pct ? `, ${pct}% service level` : ''}`;
    el('dataNote').textContent = state.dataset
      ? `Using your file ${state.dataset.name}: ${state.dataset.skus.length} ${state.dataset.skus.length === 1 ? 'product' : 'products'}, ${state.dataset.range}.`
      : 'Generated sample data, not a real company. Sales history to 31 Dec 2025, forecast for 1 to 30 Jan 2026.';
  }

  const refreshSoon = debounce(refresh, 120);

  function openProduct(sku) {
    state.sku = sku;
    state.skuPicked = true;
    syncControls();
    if (state.activeTab === 'overview') switchTab('tab1');
    else refreshSoon();
  }

  // The Overview suggests its most urgent product, so the next screens open on it
  function suggestProduct(sku) {
    if (!state.skuPicked) state.sku = sku;
  }

  // A number box that ignores empty or impossible values
  function bindNumber(id, key, min, max) {
    el(id).addEventListener('change', e => {
      const n = Math.round(Number(e.target.value));
      if (e.target.value !== '' && Number.isFinite(n)) state[key] = Math.min(max, Math.max(min, n));
      syncControls();
      refreshSoon();
    });
  }

  function toggleSettings(open) {
    el('assumePanel').hidden = !open;
    el('assumeBtn').setAttribute('aria-expanded', String(open));
    if (open) el('stockInput').focus();
    else el('assumeBtn').focus();
  }

  function setupFilters() {
    el('skuSelect').addEventListener('change', e => {
      if (e.target.value) openProduct(e.target.value);
      else switchTab('overview');
    });
    el('regionSelect').addEventListener('change', e => {
      state.region = e.target.value;
      syncControls();
      refreshSoon();
    });
    bindNumber('stockInput', 'stock', 0, 10000000);
    bindNumber('leadTimeInput', 'leadTime', 1, 30);
    el('serviceLevelSelect').addEventListener('change', e => {
      state.serviceLevel = e.target.value;
      syncControls();
      refreshSoon();
    });

    el('assumeBtn').addEventListener('click', () => toggleSettings(el('assumePanel').hidden));
    el('assumeClose').addEventListener('click', () => toggleSettings(false));
    el('assumePanel').addEventListener('keydown', e => { if (e.key === 'Escape') toggleSettings(false); });
    el('resetParamsBtn').addEventListener('click', () => {
      Object.assign(state, START);
      syncControls();
      refreshSoon();
      toast('Back to the starting values');
    });
    el('csvUpload').addEventListener('change', async e => {
      const box = e.target;
      if (box.files[0]) await uploadFile(box.files[0]);
      box.value = '';   // so the same file can be chosen again after it is corrected
    });
  }

  // ═══ YOUR OWN CSV ═══
  const DATASET_KEY = 'ds-dataset';

  // The server keeps an uploaded file for 30 minutes, so remember it for the same time
  function restoreDataset() {
    try {
      const d = JSON.parse(localStorage.getItem(DATASET_KEY));
      if (d && d.until > Date.now()) state.dataset = d;
      else localStorage.removeItem(DATASET_KEY);
    } catch (e) { /* private mode or damaged entry */ }
    if (state.dataset) {
      state.sku = state.dataset.skus[0];
      setTimeout(dropDataset, state.dataset.until - Date.now());
    }
  }

  function dropDataset() {
    if (!state.dataset) return;
    state.dataset = null;
    try { localStorage.removeItem(DATASET_KEY); } catch (e) { /* private mode */ }
    fillProducts();
    syncControls();
    refresh();
    toast('Your file has expired, so the sample data is back.');
  }

  function uploadMessage(text, bad = false) {
    const m = el('uploadMsg');
    m.textContent = text;
    m.classList.toggle('ds-settings__msg--bad', bad);
    m.hidden = !text;
  }

  // Reads the file in the browser first, so a wrong file gets a clear answer before anything is sent
  function checkCsv(text) {
    const cells = line => line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    const head = cells(lines[0] || '');
    const missing = ['date', 'sku_id', 'units_sold'].filter(c => !head.includes(c));
    if (missing.length) return { error: `This file has no column called ${missing.join(', ')}. The first row must hold the column names.` };

    const iDate = head.indexOf('date'), iSku = head.indexOf('sku_id');
    const daysPerCode = {};
    lines.slice(1).forEach(l => {
      const c = cells(l);
      const code = (c[iSku] || '').replace(/-/g, '').toUpperCase();
      if (code) (daysPerCode[code] ??= new Set()).add(c[iDate]);
    });
    const known = (state.config?.products || []).map(p => p.sku_id).filter(id => daysPerCode[id]);
    if (!known.length) return { error: 'None of the product codes match. Use codes SKU001 to SKU020 in the sku_id column.' };
    const skus = known.filter(id => daysPerCode[id].size >= 90);
    if (!skus.length) return { error: 'Each product needs at least 90 days of sales. No product in this file has that many.' };
    const ignored = Object.keys(daysPerCode).length - skus.length;
    return { skus, ignored };
  }

  async function uploadFile(file) {
    if (!state.config) return;
    if (!file.name.endsWith('.csv')) return uploadMessage('Please choose a file that ends in .csv.', true);
    uploadMessage('Checking the file');
    const check = checkCsv(await file.text());
    if (check.error) return uploadMessage(check.error, true);

    uploadMessage('Sending the file');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/upload-csv', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return uploadMessage(typeof data.detail === 'string' ? data.detail : 'The server could not read this file.', true);

      const until = Date.now() + 29 * 60 * 1000;
      state.dataset = { id: `file-${Date.now()}`, name: file.name, skus: check.skus, range: data.date_range.split(' to ').map(fmt.fullDay).join(' to '), until };
      try { localStorage.setItem(DATASET_KEY, JSON.stringify(state.dataset)); } catch (e) { /* private mode */ }
      setTimeout(dropDataset, until - Date.now());

      state.sku = check.skus[0];
      state.skuPicked = true;
      state.abcData = null;
      state.loadedKey = null;
      fillProducts();
      syncControls();
      uploadMessage(`Using ${file.name}: ${data.rows} rows.${check.ignored ? ` ${check.ignored} product ${check.ignored === 1 ? 'code was' : 'codes were'} left out (unknown code or under 90 days of sales).` : ''}`);
      if (state.activeTab === 'overview') switchTab('tab1');
      else refresh();
    } catch (err) {
      uploadMessage('The file could not be sent. Check your connection and try again.', true);
    }
  }

  // ═══ LOADING ═══
  function showLoading(containerId) {
    const c = el(containerId);
    if (!c) return;
    window.ChartTheme?.dispose(containerId);
    c.innerHTML = '<p class="ds-chart__msg">Loading</p>';
  }

  let detailsKey = null;

  async function loadForecast() {
    const sku = state.sku;
    const key = `${settingsKey()}|${sku}`;

    // Trend, drivers and regions belong to one product, so drop them when it changes
    const wanted = [state.dataset?.id, sku, state.region].join('|');
    if (wanted !== detailsKey) {
      detailsKey = wanted;
      state.decompData = state.regionalData = state.fiData = null;
    }

    if (state.loadedKey === key) return drawActive();
    if (state.activeTab === 'tab1') showForecastLoading();

    const still = () => key === `${settingsKey()}|${state.sku}`;
    try {
      const data = await getForecast(sku);
      if (!still()) return;
      state.forecastData = data;
      state.loadedKey = key;
      state.simData = {
        base_trajectory: data.impact_data.inventory_trajectory,
        sim_impact: data.impact_data,
        eff_lt: state.leadTime,
        eff_dem_scale: 1.0,
      };
      drawActive();
    } catch (e) {
      if (!still()) return;
      console.warn('Forecast failed:', e);
      state.loadedKey = null;
      if (state.activeTab === 'tab1') showForecastProblem();
      else toast('The server gave no forecast for this product. Please try again.', true);
    }
  }

  function drawActive() {
    const tab = state.activeTab;
    if (tab === 'tab1') renderForecast();
    if (tab === 'tab3') {
      renderInventory();
      if (state.abcData) Charts.abcTreemap('abcTreemap', state.abcData.table); else loadAbc();
      if (state.regionalData) Charts.mapChart('mapChart', state.regionalData.regions); else loadRegional();
    }
    if (tab === 'tab4') {
      renderSimSliders();
      renderSimMetrics();
      renderSimChart(false);
    }
    if (tab === 'tab5') renderTab5();
  }

  // ═══ FORECAST SCREEN ═══
  const METHOD_NAMES = {
    ExponentialSmoothing: 'Holt-Winters (exponential smoothing)',
    MovingAverage_14d: '14-day moving average',
  };
  // Keeps "4-Pack" on one line in the heading
  const unbroken = s => s.replace(/-/g, '-\u2060');
  const methodName = n => METHOD_NAMES[n] || n;

  function productName() {
    return state.forecastData?.sku_info?.name || products().find(p => p.sku_id === state.sku)?.name || state.sku;
  }

  function showForecastLoading() {
    const name = products().find(p => p.sku_id === state.sku)?.name || state.sku;
    el('fcTitle').textContent = `Loading the forecast for ${name}`;
    el('fcLead').textContent = state.dataset ? 'Five methods are being tested on your own file. This can take a minute or more.' : '';
    el('fcProblem').hidden = true;
    el('fcBody').hidden = true;
  }

  function showForecastProblem() {
    el('fcTitle').textContent = 'The forecast did not load';
    el('fcLead').textContent = '';
    el('fcBody').hidden = true;
    el('fcProblem').hidden = false;
    el('fcProblem').innerHTML = `<h2 class="ds-h2">No answer for this product</h2>
      <p>The free server sleeps when nobody is using it, and waking it can take about a minute. Wait a moment, then try again.</p>
      <button type="button" class="ds-btn ds-btn--main" id="fcRetry">Try again</button>`;
    el('fcRetry').addEventListener('click', loadForecast);
  }

  // Turns the API's stock numbers into one decision in plain words
  function decide(i) {
    const days = i.inventory_trajectory || [];
    const outIdx = days.findIndex(d => d.projected_stock <= 0);
    const out = outIdx >= 0 ? days[outIdx].date : null;
    const by = orderDate(i);
    const start = days[0]?.date;
    const qty = i.recommended_po_qty_units || 0;
    const lead = `Delivery takes ${i.lead_time_days} ${i.lead_time_days === 1 ? 'day' : 'days'}`;
    const when = by === start ? 'now' : `by ${fmt.day(by)}`;

    if (out) {
      const arrives = addDays(by, i.lead_time_days);
      const gap = daysBetween(out, arrives);
      const result = gap < 0 ? `before stock runs out on ${fmt.day(out)}`
        : gap === 0 ? 'the day stock runs out'
        : `${gap} ${gap === 1 ? 'day' : 'days'} after stock runs out`;
      return {
        out, tone: 'risk', tag: i.current_stock_units <= 0 ? 'Out of stock' : `Runs out ${fmt.day(out)}`,
        title: `Order ${fmt.num(qty)} units ${when}`,
        why: `${lead}, so an order placed on ${fmt.day(by)} arrives on ${fmt.day(arrives)}, ${result}.`,
      };
    }
    if (by && qty > 0) return {
      out, tone: 'warn', tag: `Low from ${fmt.day(by)}`,
      title: `Order ${fmt.num(qty)} units ${when}`,
      why: `Stock lasts all ${days.length} days, but falls to the reorder point on ${fmt.day(by)}. ${lead}.`,
    };
    if (by) return {
      out, tone: 'warn', tag: `Low from ${fmt.day(by)}`,
      title: 'No order suggested yet',
      why: `Stock falls to the reorder point on ${fmt.day(by)}, but still covers ${days.length} days of demand plus safety stock.`,
    };
    return {
      out, tone: 'ok', tag: 'Enough stock',
      title: 'No order needed',
      why: `Stock stays above the reorder point for all ${days.length} days.`,
    };
  }

  function renderForecast() {
    const d = state.forecastData;
    const i = d.impact_data;
    const res = d.forecast_res;
    const days = i.inventory_trajectory;
    const name = productName();
    const place = state.region === 'ALL' ? '' : ` in ${regionName()}`;
    const plan = decide(i);

    el('fcProblem').hidden = true;
    el('fcBody').hidden = false;
    el('fcTitle').textContent = `Expect to sell ${fmt.num(i.total_30d_forecast_units)} units of ${unbroken(name)}${place} in the next ${days.length} days`;
    el('fcLead').textContent = `That is about ${fmt.num(i.avg_daily_forecast)} a day over the first ${i.lead_time_days} days. `
      + (i.current_stock_units <= 0 ? 'There is no stock to sell.'
        : plan.out ? `${fmt.num(i.current_stock_units)} units in stock will run out on ${fmt.day(plan.out)}.`
        : `${fmt.num(i.current_stock_units)} units in stock will last past ${fmt.day(days[days.length - 1].date)}.`);

    el('fcDecision').innerHTML = `
      <span class="ds-tag ds-tag--${plan.tone}">${plan.tag}</span>
      <h2 class="ds-decision__title">${plan.title}</h2>
      <p class="ds-decision__why">${plan.why}</p>
      ${i.recommended_po_qty_units > 0 ? '<button type="button" class="ds-btn ds-btn--main" id="fcOrderBtn">Review the order</button>' : ''}
      <dl class="ds-defs">
        <div><dt>Days of stock left</dt><dd>${i.days_of_supply}</dd><dd class="ds-defs__what">Units in stock divided by expected daily sales.</dd></div>
        <div><dt>Reorder point</dt><dd>${fmt.num(i.reorder_point_units)}</dd><dd class="ds-defs__what">Place an order when stock falls to this level.</dd></div>
        <div><dt>Safety stock</dt><dd>${fmt.num(i.safety_stock_units)}</dd><dd class="ds-defs__what">Extra units kept for busy days or late deliveries.</dd></div>
      </dl>`;
    el('fcOrderBtn')?.addEventListener('click', () => switchTab('tab5'));

    renderHeroChart();
    renderDaily(res.winning_forecast);
    renderMethods(res);
    drawOpenDetails();
  }

  // For a single region the API scales the forecast but not its range, so the range would be wrong there
  function rangeIsUsable() { return state.region === 'ALL'; }

  function renderHeroChart() {
    const d = state.forecastData;
    if (!d) return;
    const all = d.chart_history || [];
    const history = state.historyRange > 0 ? all.slice(-state.historyRange) : all;
    const forecast = d.forecast_res.winning_forecast;
    const range = rangeIsUsable();

    el('fcBandKey').hidden = !range;
    el('fcRangeNote').textContent = range
      ? 'The method expects about 19 days in 20 to fall inside the likely range.'
      : `The ${regionName()} forecast is the all-India forecast scaled by the region's share of past sales. No likely range is shown, because it is only worked out for All India.`;

    const peak = forecast.reduce((a, b) => b.predicted_units > a.predicted_units ? b : a);
    el('heroChart').setAttribute('aria-label', `Line chart of daily sales and forecast for ${productName()}. The highest forecast is ${fmt.num(peak.predicted_units)} units on ${fmt.day(peak.date)}. The daily numbers are in the table below.`);
    if (typeof echarts === 'undefined') {
      el('heroChart').innerHTML = '<p class="ds-chart__msg">The chart could not load. The daily numbers are in the table below.</p>';
      return;
    }
    Charts.heroChart('heroChart', history, forecast, range);
  }

  function renderDaily(forecast) {
    const range = rangeIsUsable();
    el('fcDaily').innerHTML = `<table class="ds-table">
      <thead><tr><th scope="col">Day</th><th scope="col" class="ds-num">Forecast</th>${range ? '<th scope="col" class="ds-num">Low</th><th scope="col" class="ds-num">High</th>' : ''}</tr></thead>
      <tbody>${forecast.map(f => `<tr><td>${fmt.day(f.date)}</td><td class="ds-num ds-strong">${fmt.num(f.predicted_units)}</td>${range ? `<td class="ds-num">${fmt.num(f.lower_bound)}</td><td class="ds-num">${fmt.num(f.upper_bound)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  }

  function renderMethods(res) {
    const used = res.winning_model_name;
    const error = res.winning_metrics.mape;
    el('fcError').innerHTML = `When tested on the last 60 days of ${state.region === 'ALL' ? '' : 'all-India '}sales, the daily forecast was off by <strong>${error.toFixed(2)}%</strong> on average. This measure is called MAPE. Lower is better, so the method with the lowest error is used.`;
    el('leaderboardTable').innerHTML = `<table class="ds-table">
      <thead><tr><th scope="col">Method</th><th scope="col" class="ds-num">Average error (MAPE)</th><th scope="col"><span class="ds-sr">Details</span></th></tr></thead>
      <tbody>${res.leaderboard.map((m, n) => `<tr>
        <td>${fmt.esc(methodName(m.model_name))}${m.model_name === used ? ' <span class="ds-tag ds-tag--ok">Used here</span>' : ''}</td>
        <td class="ds-num">${(m.mape ?? 0).toFixed(2)}%</td>
        <td class="ds-num"><button type="button" class="ds-link" data-method="${n}" aria-label="Details for ${fmt.esc(methodName(m.model_name))}">Details</button></td>
      </tr>`).join('')}</tbody></table>`;
  }

  function openMethod(m) {
    DetailDrawer.open(methodName(m.model_name), `<p class="ds-note" style="margin-bottom:12px">Tested on the last 60 days of sales. Lower is better for every measure.</p>`
      + DetailDrawer.buildMetricTable([
        { label: 'Average error in % (MAPE)', value: `${(m.mape ?? 0).toFixed(2)}%` },
        { label: 'Total error as % of total sales (WAPE)', value: `${(m.wape ?? 0).toFixed(2)}%` },
        { label: 'Average error in units (MAE)', value: fmt.num(m.mae) },
        { label: 'Error that counts big misses more (RMSE)', value: fmt.num(m.rmse) },
      ]));
  }

  // The three extra sections load only when somebody opens them
  function drawOpenDetails() {
    if (el('moreTrend').open) drawTrend();
    if (el('moreDrivers').open) drawDrivers();
    if (el('moreFestivals').open) drawFestivals();
    el('moreFestivals').hidden = !!state.dataset;
  }

  async function drawTrend() {
    const ids = ['decompTrend', 'decompSeasonal', 'decompResidual'];
    const key = detailsKey;
    try {
      if (!state.decompData) {
        ids.forEach(showLoading);
        const data = await API.get(`/api/decomposition?sku=${state.sku}&region=${state.region}`);
        if (key !== detailsKey) return;
        state.decompData = data;
      }
      const { dates, trend, seasonal, residual } = state.decompData;
      Charts.decompChart(...ids, dates, trend, seasonal, residual);
    } catch (e) {
      if (key === detailsKey) el(ids[0]).innerHTML = '<p class="ds-chart__msg">The trend did not load. Close and open this section to try again.</p>';
    }
  }

  async function drawDrivers() {
    const key = detailsKey;
    const used = state.forecastData.forecast_res.winning_model_name;
    el('fcDriversNote').textContent = used === 'XGBoost'
      ? 'XGBoost makes the forecast shown above. The bars show how much it uses each piece of information.'
      : `The forecast above comes from ${methodName(used)}, not XGBoost. The bars show how much XGBoost would use each piece of information.`;
    try {
      if (!state.fiData) {
        showLoading('fiChart');
        const data = await API.get(`/api/feature-importance?sku=${state.sku}&region=${state.region}`);
        if (key !== detailsKey) return;
        state.fiData = data;
      }
      Charts.featureImportanceChart('fiChart', state.fiData.features);
    } catch (e) {
      if (key === detailsKey) el('fiChart').innerHTML = '<p class="ds-chart__msg">This chart did not load. Close and open this section to try again.</p>';
    }
  }

  async function drawFestivals() {
    const sku = state.sku;
    try {
      const { festivals } = await API.get(`/api/festival-impact?sku=${sku}`);
      if (sku !== state.sku) return;
      el('festivalTable').innerHTML = `<table class="ds-table">
        <thead><tr><th scope="col">Festival</th><th scope="col" class="ds-num">Effect on daily sales</th></tr></thead>
        <tbody>${festivals.map(f => `<tr><td>${fmt.esc(f.festival)}</td><td class="ds-num">${f.change_pct > 0 ? '+' : ''}${f.change_pct ? `${f.change_pct}%` : 'No change'}</td></tr>`).join('')}</tbody></table>`;
    } catch (e) {
      el('festivalTable').textContent = 'The festival settings did not load. Close and open this section to try again.';
    }
  }

  function setupForecastScreen() {
    el('rangeToggles').addEventListener('click', e => {
      const btn = e.target.closest('[data-range]');
      if (!btn) return;
      state.historyRange = +btn.dataset.range;
      el('rangeToggles').querySelectorAll('[data-range]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderHeroChart();
    });
    el('leaderboardTable').addEventListener('click', e => {
      const btn = e.target.closest('[data-method]');
      if (btn) openMethod(state.forecastData.forecast_res.leaderboard[+btn.dataset.method]);
    });
    [['moreTrend', drawTrend], ['moreDrivers', drawDrivers], ['moreFestivals', drawFestivals]].forEach(([id, draw]) => {
      el(id).addEventListener('toggle', () => { if (el(id).open && state.forecastData) draw(); });
    });
  }

  // ═══ TAB 3: INVENTORY ═══
  function renderInventory() {
    const d = state.forecastData;
    if (!d?.impact_data) return;
    const traj = d.impact_data.inventory_trajectory || [];
    const ss = d.impact_data.safety_stock_units || 0;
    const rop = d.impact_data.reorder_point_units || 0;

    Charts.inventoryChart('inventoryChart', traj, ss, rop);

    // Stockout annotation text
    const soDay = traj.findIndex(d => d.projected_stock <= 0);
    if (soDay >= 0) {
      el('stockoutAnnotation').innerHTML = `⚠ <span style="color:var(--red)">STOCKOUT IN ${soDay + 1} DAYS (${traj[soDay].date})</span>`;
    } else {
      el('stockoutAnnotation').innerHTML = `✓ <span style="color:var(--green)">Stock covers full 30-day horizon</span>`;
    }
  }

  async function loadAbc() {
    showLoading('abcTreemap');
    try {
      state.abcData = await API.get('/api/abc-classification');
      Charts.abcTreemap('abcTreemap', state.abcData.table);
      renderAbcTable();
    } catch (e) {
      el('abcTreemap').innerHTML = '<div style="color:var(--text3);padding:20px">ABC data unavailable</div>';
    }
  }

  function renderAbcTable() {
    if (!state.abcData?.table) return;
    const rows = state.abcData.table.map(r => {
      const cls = (r.abc_class || '').toUpperCase();
      const isSel = r.sku_id === state.sku;
      let trClass = '';
      if (isSel) trClass = 'selected-sku';
      else if (cls === 'A') trClass = 'abc-a';
      else if (cls === 'B') trClass = 'abc-b';
      else if (cls === 'C') trClass = 'abc-c';

      return `<tr class="${trClass}">
        <td>${r.sku_id || ''}</td>
        <td>${r.sku_name || ''}</td>
        <td>₹${(r.revenue_inr || 0).toLocaleString()}</td>
        <td>${(r.cum_pct || 0).toFixed(1)}%</td>
        <td><span class="badge ${cls === 'A' ? 'critical' : cls === 'B' ? 'warning' : 'healthy'}">${cls}</span></td>
      </tr>`;
    }).join('');

    el('abcTable').innerHTML = `<table class="data-table">
      <thead><tr><th>SKU ID</th><th>Name</th><th>Revenue</th><th>Cum %</th><th>Class</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  async function loadRegional() {
    showLoading('mapChart');
    try {
      state.regionalData = await API.get(`/api/regional-summary?sku=${state.sku}`);
      Charts.mapChart('mapChart', state.regionalData.regions);
    } catch (e) {
      el('mapChart').innerHTML = '<div style="color:var(--text3);padding:20px">Regional data unavailable</div>';
    }
    // Also render inventory chart
    renderInventory();
  }

  // ═══ TAB 4: WHAT-IF SIMULATOR ═══
  const PRESETS = {
    monsoon: { simLt: 10, simDem: -20, simPrc: 0, simElast: -12, simPromo: 0 },
    diwali:  { simLt: 3,  simDem: 80,  simPrc: 10, simElast: -8,  simPromo: 40 },
    pricewar:{ simLt: 0,  simDem: 0,   simPrc: -25,simElast: -20, simPromo: 0 },
    reset:   { simLt: 0,  simDem: 0,   simPrc: 0,  simElast: -12, simPromo: 0 },
  };

  let simReady = false;

  function renderSimSliders() {
    updateSimLabels();
    if (simReady) return;   // attach the handlers only once
    simReady = true;

    ['simLt', 'simDem', 'simPrc', 'simElast', 'simPromo'].forEach(id => {
      const slider = el(id);
      slider.addEventListener('input', () => updateSimLabels());
      slider.addEventListener('change', debounce(runSimulation, 500));
    });

    // Preset buttons
    $$('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = PRESETS[btn.dataset.preset];
        if (!p) return;
        $$('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        el('simLt').value = p.simLt;
        el('simDem').value = p.simDem;
        el('simPrc').value = p.simPrc;
        el('simElast').value = p.simElast;
        el('simPromo').value = p.simPromo;
        updateSimLabels();
        runSimulation();
      });
    });
  }

  function updateSimLabels() {
    el('simLtVal').textContent = `${el('simLt').value > 0 ? '+' : ''}${el('simLt').value} days`;
    el('simDemVal').textContent = `${el('simDem').value > 0 ? '+' : ''}${el('simDem').value}%`;
    el('simPrcVal').textContent = `${el('simPrc').value > 0 ? '+' : ''}${el('simPrc').value}%`;
    el('simElastVal').textContent = (parseInt(el('simElast').value) / 10).toFixed(1);
    el('simPromoVal').textContent = `${el('simPromo').value}%`;
  }

  async function runSimulation() {
    try {
      const body = {
        sku: state.sku, region: state.region,
        lead_time: state.leadTime, service_level: state.serviceLevel, stock: state.stock,
        sim_lt_add: parseInt(el('simLt').value),
        sim_demand_mult: parseInt(el('simDem').value),
        sim_price_mult: parseInt(el('simPrc').value),
        sim_elasticity: parseInt(el('simElast').value) / 10,
        sim_promo: parseInt(el('simPromo').value),
      };

      state.simData = await API.post('/api/simulate', body);
      renderSimChart(true);
      renderSimMetrics();
    } catch (e) {
      toast('Simulation error: ' + e.message, true);
    }
  }

  function renderSimChart(merge = false) {
    const d = state.simData;
    if (!d) return;
    const baseTraj = d.base_trajectory || [];
    const simTraj = d.sim_impact?.inventory_trajectory || [];
    const baseSS = state.forecastData?.impact_data?.safety_stock_units || 0;
    const simSS = d.sim_impact?.safety_stock_units || 0;
    const simRop = d.sim_impact?.reorder_point_units || 0;

    Charts.simChart('simChart', baseTraj, simTraj, baseSS, simSS, simRop, merge);
  }

  function renderSimMetrics() {
    const d = state.simData;
    const base = state.forecastData?.impact_data;
    if (!d?.sim_impact || !base) return;

    const s = d.sim_impact;
    if (el('simMetricLt')) el('simMetricLt').textContent = `${d.eff_lt} Days`;
    if (el('simMetricSs')) el('simMetricSs').textContent = `${(s.safety_stock_units || 0).toLocaleString()} Units`;
    if (el('simMetricRop')) el('simMetricRop').textContent = `${(s.reorder_point_units || 0).toLocaleString()} Units`;
    const rarLakhs = ((s.revenue_at_risk_inr || 0) / 100000);
    if (el('simMetricRar')) el('simMetricRar').textContent = `₹${rarLakhs >= 0.01 ? rarLakhs.toFixed(2) : '0.00'} Lakhs`;
    if (el('simMetricPo')) el('simMetricPo').textContent = `${(s.recommended_po_qty_units || 0).toLocaleString()} Units`;
    if (el('simMetricScale')) el('simMetricScale').textContent = `${d.eff_dem_scale?.toFixed(2)}× Multiplier`;
  }

  // ═══ TAB 5: AI PRESCRIPTIVE CONTROL ROOM ═══
  async function loadSummary(d) {
    if (d.summaryLoading) return;
    d.summaryLoading = true;
    for (let i = 0; i < 4; i++) el(`aiCard${i}`).innerHTML = '<div class="loading-spinner"></div>';
    if (el('summaryEngineBadge')) el('summaryEngineBadge').hidden = true;
    try {
      const fresh = await API.get(`/api/forecast?${_qs(true)}`);
      d.llm_report = fresh.llm_report;
    } catch (e) {
      console.warn('Summary fetch failed:', e);
    }
    d.summaryLoading = false;
    d.summaryFailed = !d.llm_report?.engine; // then show the saved rule-based text
    // Skip if the user changed product or settings while waiting
    if (state.forecastData === d) renderTab5();
  }

  function renderTab5() {
    const d = state.forecastData;
    if (!d) return;

    const impact = d.impact_data || {};
    // The first page load skips the summary, so ask for it when this tab opens.
    const summaryPending = !d.llm_report?.engine && !d.summaryFailed;
    if (summaryPending) loadSummary(d);

    const llm = d.llm_report || {};
    const statusStr = impact.po_trigger_status || 'STABLE';
    const priority = llm.priority_level || 'INFO';

    // Alert banner
    let cls, icon, title, sub;
    const skuName = d.sku_info?.name || state.sku;
    if (statusStr.includes('CRITICAL') || priority === 'CRITICAL') {
      cls = 'critical'; icon = '🚨'; title = 'CRITICAL STOCKOUT RISK DETECTED';
      sub = `Immediate procurement action required for ${skuName} — stock below safety threshold.`;
    } else if (statusStr.includes('WARNING') || priority === 'WARNING') {
      cls = 'warning'; icon = '⚠️'; title = 'REORDER POINT BREACH IMMINENT';
      sub = `Stock approaching reorder point for ${skuName} — review procurement pipeline.`;
    } else {
      cls = 'healthy'; icon = '✅'; title = 'HEALTHY — INVENTORY BALANCED';
      sub = `Stock levels healthy for ${skuName} — no immediate action needed.`;
    }

    el('alertBanner').className = `alert-banner ${cls}`;
    el('alertBanner').innerHTML = `
      <span class="alert-icon">${icon}</span>
      <div>
        <div class="alert-title" style="color:var(--${cls === 'critical' ? 'red' : cls === 'warning' ? 'amber' : 'green'})">${title}</div>
        <div class="alert-sub">${sub}</div>
      </div>
    `;

    // Update Model Provenance Badge
    const wm = d.forecast_res?.winning_model_name || 'Auto-ML Winner';
    const wmape = d.forecast_res?.winning_metrics?.mape != null ? d.forecast_res.winning_metrics.mape.toFixed(2) : '—';
    if (el('modelProvenanceBadge')) {
      el('modelProvenanceBadge').innerHTML = `🏆 Model Provenance: <strong>${wm}</strong> (Backtest MAPE: ${wmape}%)`;
    }

    // Who wrote the four cards below
    if (el('summaryEngineBadge') && !summaryPending) {
      const byGemini = llm.engine === 'gemini';
      el('summaryEngineBadge').hidden = !llm.executive_summary;
      el('summaryEngineBadge').className = `engine-badge ${byGemini ? 'engine-gemini' : 'engine-rules'}`;
      el('summaryEngineBadge').textContent = byGemini ? 'Gemini' : 'Rule-based answer';
    }

    // AI Action Cards
    const cards = [
      { chip: 'AI', chipColor: 'indigo', label: 'Executive Summary', text: llm.executive_summary, icon: '📊' },
      { chip: 'PO', chipColor: 'gold', label: 'Procurement Directive', text: llm.recommended_action || llm.procurement_directive, icon: '📦' },
      { chip: '₹', chipColor: 'red', label: 'Financial Risk & Rupee Impact', text: llm.financial_risk_narrative || llm.financial_risk, icon: '💰' },
      { chip: 'ML', chipColor: 'teal', label: 'AI Model Selection Rationale', text: llm.model_rationale, icon: '🧠' },
    ];

    if (!summaryPending) cards.forEach((card, i) => {
      const bullets = textToBullets(card.text || 'No data available.', card.icon);
      el(`aiCard${i}`).innerHTML = `
        <div class="kpi-icon-chip ${card.chipColor}">${card.chip}</div>
        <div class="kpi-label" style="text-transform:none;letter-spacing:0">${card.label}</div>
        <ul class="ai-bullets">${bullets}</ul>
      `;
    });

    // PO Preview
    const rec = impact.recommended_po_qty_units || 0;
    const poVal = impact.recommended_po_value_inr || rec * (d.sku_info?.base_price || 100) * 0.7;
    const poPriority = statusStr.includes('CRITICAL') ? 'URGENT' : (statusStr.includes('WARNING') ? 'HIGH' : 'NORMAL');
    const prioColor = poPriority === 'URGENT' ? 'var(--red)' : poPriority === 'HIGH' ? 'var(--amber)' : 'var(--green)';

    el('poPreview').innerHTML = `
      <div style="font-weight:700;font-size:0.85rem;color:var(--accent);margin-bottom:10px">📋 PURCHASE ORDER PREVIEW</div>
      <div class="po-row"><span class="po-label">PO ID</span><span class="po-val">PO-2026-${state.sku}-01</span></div>
      <div class="po-row"><span class="po-label">SKU</span><span class="po-val">${skuName} (${state.sku})</span></div>
      <div class="po-row"><span class="po-label">Order Qty</span><span class="po-val">${rec.toLocaleString()} units</span></div>
      <div class="po-row"><span class="po-label">Unit Cost</span><span class="po-val">₹${((d.sku_info?.base_price || 100) * 0.7).toLocaleString()}</span></div>
      <div class="po-row"><span class="po-label">Total Value</span><span class="po-val">₹${poVal.toLocaleString()}</span></div>
      <div class="po-row"><span class="po-label">Lead Time</span><span class="po-val">${state.leadTime} days</span></div>
      <div class="po-row"><span class="po-label">Priority</span><span class="po-val" style="color:${prioColor};font-weight:700">${poPriority}</span></div>
    `;

    // Export links
    el('exportCsv').href = `/api/export/po-csv?${_qs()}`;
    el('exportPdf').href = `/api/export/brief-pdf?${_qs()}`;

    // Raw brief
    el('rawBrief').textContent = `DEMANDSENSE AI — EXECUTIVE PROCUREMENT BRIEF
Generated for SKU: ${skuName} (${state.sku})
Region: ${state.region === 'ALL' ? 'National Aggregation' : state.region}
Written by: ${llm.engine === 'gemini' ? 'Gemini' : 'Rule-based answer'}

EXECUTIVE SUMMARY:
${llm.executive_summary || 'N/A'}

RECOMMENDED PROCUREMENT DIRECTIVE:
${llm.recommended_action || llm.procurement_directive || 'N/A'}

FINANCIAL RISK & RUPEE IMPACT:
${llm.financial_risk_narrative || llm.financial_risk || 'N/A'}

AI MODEL SELECTION RATIONALE:
${llm.model_rationale || 'N/A'}`;
  }

  function textToBullets(text, defaultIcon) {
    if (!text || text === 'N/A') return `<li><span style="color:var(--text3);font-style:italic">No data available.</span></li>`;
    const sentences = text.replace(/\. /g, '.\n').split('\n').filter(s => s.trim()).slice(0, 5);
    return sentences.map(s => {
      let icon = defaultIcon;
      const lower = s.toLowerCase();
      if (/recommend|order|procure|action|should|must/.test(lower)) icon = '✅';
      else if (/risk|warn|critical|stockout|loss|danger/.test(lower)) icon = '⚠️';
      else if (/₹|revenue|cost|margin|profit|lakh|crore/.test(lower)) icon = '💰';
      return `<li><span style="flex-shrink:0">${icon}</span><span>${s.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></li>`;
    }).join('');
  }


  // ═══ FOCUS MODAL ═══
  function setupModal() {
    const overlay = el('focusModal');
    el('modalClose').addEventListener('click', () => overlay.classList.remove('active'));
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.remove('active'); });

    // Escape key
    document.addEventListener('keydown', e => { if (e.key === 'Escape') overlay.classList.remove('active'); });

    // Expand buttons
    $$('.expand-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const chartId = btn.dataset.chart;
        openFocusModal(chartId);
      });
    });
  }

  function openFocusModal(chartId) {
    const overlay = el('focusModal');
    const titles = {
      inventory: 'Projected Stock Trajectory',
      map: 'Regional Demand Hubs',
      sim: 'Baseline vs. Simulated Trajectory',
      abcTreemap: 'ABC Revenue Classification Matrix',
    };

    el('modalTitle').textContent = titles[chartId] || chartId;
    overlay.classList.add('active');

    // Render chart in modal at larger size
    setTimeout(() => {
      const d = state.forecastData;
      if (!d) return;

      switch (chartId) {
        case 'inventory':
          Charts.inventoryChart('modalChart', d.impact_data.inventory_trajectory, d.impact_data.safety_stock_units, d.impact_data.reorder_point_units);
          break;
        case 'map':
          if (state.regionalData) Charts.mapChart('modalChart', state.regionalData.regions);
          break;
        case 'abcTreemap':
          if (state.abcData) Charts.abcTreemap('modalChart', state.abcData.table);
          break;
        case 'sim':
          if (state.simData) {
            const baseTraj = state.simData.base_trajectory || [];
            const simTraj = state.simData.sim_impact?.inventory_trajectory || [];
            Charts.simChart('modalChart', baseTraj, simTraj,
              d.impact_data.safety_stock_units, state.simData.sim_impact?.safety_stock_units, state.simData.sim_impact?.reorder_point_units);
          }
          break;
      }
    }, 100);
  }

  // ═══ REDRAW AFTER A THEME CHANGE ═══
  function reRenderAllCharts() {
    window.ChartTheme?.applyTheme(() => {
      if (state.forecastData && state.loadedKey && state.activeTab !== 'overview' && state.activeTab !== 'tab6') drawActive();
    });
  }

  // ═══ SHARED WITH THE OTHER SCRIPTS ═══
  window.DemandSenseApp = {
    state, fmt, switchTab, products, getForecast, settingsKey, orderDate, openProduct, suggestProduct,
    retryLoad: () => { state.loadedKey = null; refresh(); },
  };

  // ═══ BOOT ═══
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
