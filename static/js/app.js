/**
 * DemandSense AI: app controller
 * ==============================
 * State, API calls, menu, filters, and the Forecast, Stock, What-if and Order screens.
 * The Overview screen is in overview.js and the Ask screen is in agentChat.js.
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
    // Text from the server: no emoji, and numbers grouped the Indian way like the rest of the app. The values stay the same.
    words: s => String(s ?? '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]\s?/gu, '')
      .replace(/(₹?)(\d{1,3}(?:,\d{3})+|\d{4,})(\.\d+)?/g, (m, r, n, dec) => r || n.includes(',')
        ? r + Number(n.replace(/,/g, '') + (dec || '')).toLocaleString('en-IN', { maximumFractionDigits: r ? 0 : 2 }) : m),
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
      if (res?.ok) {
        serverAwake = true;
        if (options.as !== 'file') return res.json();
        const name = /filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') || '')?.[1];
        return { blob: await res.blob(), name: name || 'demandsense' };
      }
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
    setupStockScreen();
    setupWhatIf();
    setupOrderScreen();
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
      $$('#mainNav a').forEach(a => {
        if (a.dataset.tab === view) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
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
    else if (state.activeTab === 'tab6') window.Ask.load();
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
  const FILE_MS = 30 * 60 * 1000 + 2000;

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

    const iDate = head.indexOf('date'), iSku = head.indexOf('sku_id'), iUnits = head.indexOf('units_sold');
    const daysPerCode = {};
    let wrong = '';
    lines.slice(1).forEach((l, n) => {
      const c = cells(l);
      if (!wrong && !/^\d{4}-\d{1,2}-\d{1,2}/.test(c[iDate] || '')) wrong = `Row ${n + 2} has the date "${(c[iDate] || '').slice(0, 20)}". Write every date like 2025-12-31.`;
      if (!wrong && (!c[iUnits] || !Number.isFinite(+c[iUnits]))) wrong = `Row ${n + 2} has "${(c[iUnits] || '').slice(0, 20)}" in units_sold. It must be a number.`;
      const code = (c[iSku] || '').replace(/-/g, '').toUpperCase();
      if (code) (daysPerCode[code] ??= new Set()).add(c[iDate]);
    });
    if (wrong) return { error: wrong };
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
    // The server keeps answering from the first file until it expires, so a second file would show the wrong numbers
    if (state.dataset) {
      const time = new Date(state.dataset.until).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      return uploadMessage(`${state.dataset.name} is in use until ${time}. To use another file before then, open this page in a private window.`, true);
    }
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

      const until = Date.now() + FILE_MS;
      state.dataset = { id: `file-${Date.now()}`, name: file.name, skus: check.skus, range: data.date_range.split(' to ').map(fmt.fullDay).join(' to '), until };
      try { localStorage.setItem(DATASET_KEY, JSON.stringify(state.dataset)); } catch (e) { /* private mode */ }
      setTimeout(dropDataset, until - Date.now());

      state.sku = check.skus[0];
      state.skuPicked = true;
      state.abcData = state.regionalData = null;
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
    showScreenLoading();

    const still = () => key === `${settingsKey()}|${state.sku}`;
    try {
      const data = await getForecast(sku);
      if (!still()) return;
      state.forecastData = data;
      state.loadedKey = key;
      state.simData = null;
      drawActive();
    } catch (e) {
      if (!still()) return;
      console.warn('Forecast failed:', e);
      state.loadedKey = null;
      showScreenProblem();
    }
  }

  function drawActive() {
    const tab = state.activeTab;
    if (tab === 'tab1') renderForecast();
    if (tab === 'tab3') renderStock();
    if (tab === 'tab4') renderWhatIf();
    if (tab === 'tab5') renderOrder();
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

  // Forecast, Stock, What-if and Order share the same loading and error messages
  const SCREENS = { tab1: ['fc', 'the forecast'], tab3: ['st', 'stock'], tab4: ['wi', 'the what-if'], tab5: ['or', 'the order'] };

  function showScreenLoading() {
    const [id, what] = SCREENS[state.activeTab];
    const name = products().find(p => p.sku_id === state.sku)?.name || state.sku;
    el(`${id}Title`).textContent = `Loading ${what} for ${name}`;
    el(`${id}Lead`).textContent = state.dataset ? 'Five methods are being tested on your own file. This can take a minute or more.' : '';
    el(`${id}Problem`).hidden = true;
    el(`${id}Body`).hidden = true;
    if (id === 'st') clearStockHero();
    if (id === 'or') clearOrderHero();
  }

  function showScreenProblem() {
    const [id, what] = SCREENS[state.activeTab];
    el(`${id}Title`).textContent = `${what[0].toUpperCase()}${what.slice(1)} did not load`;
    el(`${id}Lead`).textContent = '';
    el(`${id}Body`).hidden = true;
    if (id === 'st') clearStockHero();
    if (id === 'or') clearOrderHero();
    const box = el(`${id}Problem`);
    box.hidden = false;
    box.innerHTML = `<h2 class="ds-h2">No answer for this product</h2>
      <p>The free server sleeps when nobody is using it, and waking it can take about a minute. Wait a moment, then try again.</p>
      <button type="button" class="ds-btn ds-btn--main" data-retry>Try again</button>`;
    box.querySelector('[data-retry]').addEventListener('click', loadForecast);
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

  // ═══ STOCK SCREEN ═══
  const plural = (n, one, many) => `${fmt.num(n)} ${n === 1 ? one : many}`;
  // Keeps "8 Jan" on one line in a heading
  const joinDates = s => s.replace(new RegExp(`(\\d) (${MONTHS.join('|')})\\b`, 'g'), '$1\u00a0$2');
  const outDay = i => (i.inventory_trajectory || []).find(d => d.projected_stock <= 0)?.date || null;

  function clearStockHero() {
    el('stActions').hidden = true;
    el('stNeeds').innerHTML = '';
    el('stFigs').innerHTML = '';
  }

  function renderStock() {
    const d = state.forecastData;
    const i = d.impact_data;
    const days = i.inventory_trajectory;
    const name = unbroken(productName());
    const place = state.region === 'ALL' ? '' : ` in ${regionName()}`;
    const plan = decide(i);
    const by = orderDate(i);
    const order = i.recommended_po_qty_units;

    el('stProblem').hidden = true;
    el('stBody').hidden = false;
    el('stTitle').textContent = joinDates(i.current_stock_units <= 0 ? `${name} is out of stock${place}`
      : plan.out ? `${name} runs out on ${fmt.day(plan.out)}${place}`
      : by ? `${name} lasts ${days.length} days${place}, but gets low from ${fmt.day(by)}`
      : `${name} has enough stock${place} for the next ${days.length} days`);
    el('stLead').textContent = `${plan.title}. ${plan.why}`;
    el('stActions').hidden = false;
    el('stOrderBtn').hidden = !(order > 0);

    renderNeeds(i);
    el('stFigs').innerHTML = `
      <div><dt>days of stock left</dt><dd>${i.days_of_supply}</dd></div>
      <div><dt>units short in ${days.length} days</dt><dd>${fmt.num(i.stockout_risk_units)}</dd></div>
      <div><dt>units suggested to order</dt><dd>${fmt.num(order)}</dd></div>`;

    renderStockChart();
    el('stDaily').innerHTML = `<table class="ds-table">
      <thead><tr><th scope="col">Day</th><th scope="col" class="ds-num">Expected sales</th><th scope="col" class="ds-num">Stock left</th></tr></thead>
      <tbody>${days.map((x, n) => `<tr><td>${fmt.day(x.date)}</td><td class="ds-num">${fmt.num(d.forecast_res.winning_forecast[n]?.predicted_units)}</td><td class="ds-num ds-strong">${fmt.num(x.projected_stock)}</td></tr>`).join('')}</tbody></table>`;

    if (state.regionalData) renderRegions(); else loadRegions();
    if (state.abcData) renderAbc(); else loadAbc();
  }

  // What is in stock beside what is needed. Every number is from the API or a difference of two of them.
  function renderNeeds(i) {
    const safety = i.safety_stock_units;
    const waiting = i.reorder_point_units - safety;
    const month = i.total_30d_forecast_units;
    const most = Math.max(i.current_stock_units, i.reorder_point_units, month + safety, 1);
    const w = n => `style="width:${n / most * 100}%"`;
    const row = (label, total, bar, note) => `<div class="ds-need">
      <dt>${label}</dt><dd>${fmt.num(total)}</dd>
      <dd class="ds-need__bar" aria-hidden="true">${bar}</dd>
      <dd class="ds-need__note">${note}</dd></div>`;
    el('stNeeds').innerHTML = `<dl>
      ${row('In stock now', i.current_stock_units, `<i class="is-have" ${w(i.current_stock_units)}></i>`, 'Assumed, because the data has no stock counts')}
      ${row('Reorder point', i.reorder_point_units, `<i class="is-sell" ${w(waiting)}></i><i class="is-safe" ${w(safety)}></i>`,
        `${fmt.num(waiting)} to sell while waiting ${plural(i.lead_time_days, 'day', 'days')}, plus ${fmt.num(safety)} safety stock`)}
      ${row('Needed for 30 days', month + safety, `<i class="is-sell" ${w(month)}></i><i class="is-safe" ${w(safety)}></i>`,
        `${fmt.num(month)} to sell, plus ${fmt.num(safety)} safety stock`)}
    </dl>`;
  }

  function renderStockChart() {
    const i = state.forecastData.impact_data;
    const days = i.inventory_trajectory;
    const out = outDay(i);
    el('stGapKey').hidden = !out;
    el('stockChart').setAttribute('aria-label', `Line chart of stock left each day. It starts at ${fmt.num(days[0].projected_stock)} units on ${fmt.day(days[0].date)} and ${out ? `reaches zero on ${fmt.day(out)}` : `ends at ${fmt.num(days[days.length - 1].projected_stock)} units on ${fmt.day(days[days.length - 1].date)}`}. The daily numbers are in the table below.`);
    if (typeof echarts === 'undefined') {
      el('stockChart').innerHTML = '<p class="ds-chart__msg">The chart could not load. The daily numbers are in the table below.</p>';
      return;
    }
    Charts.stockChart('stockChart', days, i.safety_stock_units, i.reorder_point_units, out);
  }

  async function loadRegions() {
    const key = detailsKey;
    el('stRegionNote').textContent = '';
    el('stRegions').innerHTML = '<p class="ds-chart__msg">Loading</p>';
    try {
      const data = await API.get(`/api/regional-summary?sku=${state.sku}`);
      if (key !== detailsKey) return;
      state.regionalData = data;
      renderRegions();
    } catch (e) {
      if (key !== detailsKey) return;
      el('stRegions').innerHTML = '<p>The regions did not load. <button type="button" class="ds-link" data-retry>Try again</button></p>';
      el('stRegions').querySelector('[data-retry]').addEventListener('click', loadRegions);
    }
  }

  const regionRows = () => [...(state.regionalData?.regions || [])].sort((a, b) => b.total_units - a.total_units);

  function renderRegions() {
    const rows = regionRows();
    if (!rows.length) {
      el('stRegionNote').textContent = 'Your file has no region_id and revenue_inr columns, so sales cannot be split by region.';
      el('stRegions').innerHTML = '';
      return;
    }
    const total = rows.reduce((t, r) => t + r.total_units, 0);
    const since = state.forecastData.chart_history?.[0]?.date;
    el('stRegionNote').textContent = `Share of all units sold${since ? ` since ${fmt.fullDay(since)}` : ''}. Choose a region to see more.`;
    el('stRegions').innerHTML = `<ul class="ds-rank">${rows.map(r => {
      const share = r.total_units / total * 100;
      return `<li><button type="button" data-region="${fmt.esc(r.region_id)}"${r.region_id === state.region ? ' class="is-on"' : ''}>
        <span>${fmt.esc(r.region_name)}</span><strong>${share.toFixed(1)}%</strong>
        <span class="ds-rank__bar" aria-hidden="true"><i style="width:${r.total_units / rows[0].total_units * 100}%"></i></span>
      </button></li>`;
    }).join('')}</ul>`;
  }

  const rupees = n => n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)} lakh` : `₹${fmt.num(n)}`;

  function openRegion(id) {
    const rows = regionRows();
    const r = rows.find(x => x.region_id === id);
    const sum = k => rows.reduce((t, x) => t + x[k], 0);
    const here = state.region === id;
    DetailDrawer.open(r.region_name, `<p class="ds-note">Past sales of ${fmt.esc(productName())}.</p>`
      + DetailDrawer.buildMetricTable([
        { label: 'Units sold', value: fmt.num(r.total_units) },
        { label: 'Share of units', value: `${(r.total_units / sum('total_units') * 100).toFixed(1)}%` },
        { label: 'Sales value', value: rupees(r.total_revenue) },
        { label: 'Share of sales value', value: `${(r.total_revenue / sum('total_revenue') * 100).toFixed(1)}%` },
      ]) + `<button type="button" class="ds-btn ds-btn--main" id="drawerDo">${here ? 'Back to All India' : 'See stock for this region'}</button>`);
    el('drawerDo').addEventListener('click', () => {
      DetailDrawer.close();
      state.region = here ? 'ALL' : id;
      syncControls();
      refresh();
      el('stTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }

  async function loadAbc() {
    const id = state.dataset?.id;
    el('stAbcTitle').textContent = 'How much this product matters';
    el('stAbcNote').textContent = '';
    el('stAbc').innerHTML = '<p class="ds-chart__msg">Loading</p>';
    try {
      const data = await API.get('/api/abc-classification');
      if (id !== state.dataset?.id) return;
      state.abcData = data;
      if (state.forecastData) renderAbc();
    } catch (e) {
      if (id !== state.dataset?.id) return;
      if (state.dataset) {
        el('stAbcNote').textContent = 'Products are ranked by sales value, which needs the columns sku_name and revenue_inr. Your file may not have them.';
        el('stAbc').innerHTML = '';
        return;
      }
      el('stAbc').innerHTML = '<p>The ranking did not load. <button type="button" class="ds-link" data-retry>Try again</button></p>';
      el('stAbc').querySelector('[data-retry]').addEventListener('click', loadAbc);
    }
  }

  function renderAbc() {
    const table = state.abcData.table;
    const total = table.reduce((t, r) => t + r.revenue_inr, 0);
    const at = table.findIndex(r => r.sku_id === state.sku);
    const mine = table[at];
    const groups = ['A', 'B', 'C'].map(id => {
      const items = table.filter(r => r.abc_class === id);
      return { id, items, share: items.reduce((t, r) => t + r.revenue_inr, 0) / total * 100 };
    }).filter(g => g.items.length);

    const position = ['highest', 'second highest', 'third highest'][at] || `number ${at + 1}`;
    el('stAbcTitle').textContent = mine ? `This is ${mine.abc_class === 'A' ? 'an A' : `a ${mine.abc_class}`} product` : 'How much this product matters';
    el('stAbcNote').textContent = mine
      ? `It is ${position} of ${table.length} products by past sales value, All India. Choose a product to see more.`
      : 'Products ranked by past sales value, All India.';
    el('stAbc').innerHTML = `
      <div class="ds-share" aria-hidden="true">${groups.map(g => `<i class="is-${g.id.toLowerCase()}" style="flex-grow:${g.share}"></i>`).join('')}</div>
      <ul class="ds-sharekey">${groups.map(g => `<li${mine?.abc_class === g.id ? ' class="is-on"' : ''}><i class="is-${g.id.toLowerCase()}"></i><strong>${g.id}</strong> ${plural(g.items.length, 'product', 'products')}, ${g.share.toFixed(1)}% of sales value</li>`).join('')}</ul>
      <div class="ds-scroll" tabindex="0" role="region" aria-label="All products by sales value"><table class="ds-table">
        <thead><tr><th scope="col">Product</th><th scope="col">Group</th><th scope="col" class="ds-num">Share</th></tr></thead>
        <tbody>${table.map(r => `<tr${r === mine ? ' class="is-on"' : ''}><td><button type="button" class="ds-link" data-abc="${fmt.esc(r.sku_id)}">${fmt.esc(r.sku_name)}</button></td><td>${fmt.esc(r.abc_class)}</td><td class="ds-num">${(r.revenue_inr / total * 100).toFixed(1)}%</td></tr>`).join('')}</tbody>
      </table></div>`;
    // Start the list at this product, without moving the page
    const row = el('stAbc').querySelector('tr.is-on');
    if (row) el('stAbc').querySelector('.ds-scroll').scrollTop = Math.max(0, (row.previousElementSibling || row).offsetTop - 45);
  }

  function openAbc(sku) {
    const table = state.abcData.table;
    const at = table.findIndex(r => r.sku_id === sku);
    const r = table[at];
    const total = table.reduce((t, x) => t + x.revenue_inr, 0);
    const canOpen = sku !== state.sku && products().some(p => p.sku_id === sku);
    DetailDrawer.open(r.sku_name, `<p class="ds-note">Past sales, All India.</p>`
      + DetailDrawer.buildMetricTable([
        { label: 'Product code', value: fmt.esc(r.sku_id) },
        { label: 'Rank by sales value', value: `${at + 1} of ${table.length}` },
        { label: 'Sales value', value: rupees(r.revenue_inr) },
        { label: 'Share of sales value', value: `${(r.revenue_inr / total * 100).toFixed(1)}%` },
        { label: 'Share up to and including this product', value: `${r.cum_pct.toFixed(1)}%` },
        { label: 'Group', value: fmt.esc(r.abc_class) },
      ]) + (canOpen ? '<button type="button" class="ds-btn ds-btn--main" id="drawerDo">See stock for this product</button>' : ''));
    el('drawerDo')?.addEventListener('click', () => {
      DetailDrawer.close();
      openProduct(sku);
      el('stTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }

  function setupStockScreen() {
    el('stOrderBtn').addEventListener('click', () => switchTab('tab5'));
    el('stWhatIfBtn').addEventListener('click', () => switchTab('tab4'));
    el('stRegions').addEventListener('click', e => {
      const btn = e.target.closest('[data-region]');
      if (btn) openRegion(btn.dataset.region);
    });
    el('stAbc').addEventListener('click', e => {
      const btn = e.target.closest('[data-abc]');
      if (btn) openAbc(btn.dataset.abc);
    });
  }

  // ═══ WHAT-IF SCREEN ═══
  // Slider values: extra days, then percentages. Price sensitivity is stored times ten (-12 means -1.2).
  const NO_CHANGE = { simDem: 0, simLt: 0, simPrc: 0, simElast: -12, simPromo: 0 };
  const CASES = {
    none:     NO_CHANGE,
    monsoon:  { simDem: -20, simLt: 10, simPrc: 0,   simElast: -12, simPromo: 0 },
    diwali:   { simDem: 80,  simLt: 3,  simPrc: 10,  simElast: -8,  simPromo: 40 },
    pricecut: { simDem: 0,   simLt: 0,  simPrc: -25, simElast: -20, simPromo: 0 },
  };
  const LEVERS = Object.keys(NO_CHANGE);
  const signed = (n, unit = '%') => n === 0 ? 'No change' : `${n > 0 ? '+' : '\u2212'}${Math.abs(n)}${unit}`;

  const levers = () => Object.fromEntries(LEVERS.map(id => [id, +el(id).value]));
  // Sensitivity does nothing on its own, so it does not count as a change
  const isCurrentPlan = v => !v.simDem && !v.simLt && !v.simPrc && !v.simPromo;

  function showLevers() {
    const v = levers();
    const sens = Math.abs(v.simElast) / 10;
    const text = {
      simDem: signed(v.simDem),
      simLt: v.simLt ? `+${plural(v.simLt, 'day', 'days')}` : 'No change',
      simPrc: signed(v.simPrc),
      simElast: sens ? `\u2212${sens.toFixed(1)}` : '0.0',
      simPromo: signed(v.simPromo),
    };
    LEVERS.forEach(id => {
      const box = el(id);
      const at = n => (n - box.min) / (box.max - box.min);
      el(`${id}Val`).textContent = text[id];
      box.setAttribute('aria-valuetext', text[id]);
      box.style.setProperty('--from', Math.min(at(v[id]), at(NO_CHANGE[id])));
      box.style.setProperty('--to', Math.max(at(v[id]), at(NO_CHANGE[id])));
      box.parentElement.querySelector('[data-by^="-"]').disabled = v[id] <= +box.min;
      box.parentElement.querySelector('[data-by]:not([data-by^="-"])').disabled = v[id] >= +box.max;
    });
    el('simElastNote').textContent = (sens ? `A price cut of 10% lifts demand by ${+(sens * 10).toFixed(0)}%.` : 'Price does not affect demand.')
      + (v.simPrc ? '' : ' Only used when the price changes.');
    const pressed = Object.keys(CASES).find(c => c === 'none' ? isCurrentPlan(v) : LEVERS.every(id => CASES[c][id] === v[id]));
    $$('#wiCases [data-case]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.case === pressed)));
  }

  function setLevers(values) {
    LEVERS.forEach(id => { el(id).value = values[id]; });
    showLevers();
    runCase();
  }

  let caseRun = 0;

  async function runCase() {
    const mine = ++caseRun;
    const v = levers();
    const key = state.loadedKey;
    if (!key) return;
    if (isCurrentPlan(v)) {
      state.simData = null;
      return drawCase();
    }
    const slow = setTimeout(() => { if (mine === caseRun) showWorking(); }, 350);
    try {
      const data = await API.post('/api/simulate', {
        sku: state.sku, region: state.region,
        lead_time: state.leadTime, service_level: state.serviceLevel, stock: state.stock,
        sim_lt_add: v.simLt, sim_demand_mult: v.simDem, sim_price_mult: v.simPrc,
        sim_elasticity: v.simElast / 10, sim_promo: v.simPromo,
      });
      if (mine !== caseRun || key !== state.loadedKey) return;   // a newer change is on its way
      state.simData = data;
      drawCase();
    } catch (e) {
      if (mine !== caseRun) return;
      el('wiHeadline').textContent = 'This case did not load';
      el('wiWhy').innerHTML = 'The server did not answer. <button type="button" class="ds-link" data-retry>Try again</button>';
      el('wiWhy').querySelector('[data-retry]').addEventListener('click', runCase);
      el('wiPairs').innerHTML = '';
      el('wiTable').hidden = true;
      ChartTheme.dispose('caseChart');
      el('caseChart').innerHTML = '<p class="ds-chart__msg">No answer yet</p>';
      el('wiBar').textContent = 'This case did not load';
      el('wiStatus').textContent = 'This case did not load';
    } finally {
      clearTimeout(slow);
    }
  }

  function renderWhatIf() {
    el('wiProblem').hidden = true;
    el('wiBody').hidden = false;
    el('wiTitle').textContent = `What if things change for ${unbroken(productName())}?`;
    el('wiLead').textContent = `Pick a case or move a slider. The result is compared with the current plan${state.region === 'ALL' ? '' : ` for ${regionName()}`}.`;
    showLevers();
    if (state.simData || isCurrentPlan(levers())) return drawCase();
    runCase();   // the product or an assumption changed while a case was set
  }

  // Never leave an old result beside new slider values
  function showWorking() {
    el('wiHeadline').textContent = 'Working out this case';
    el('wiWhy').textContent = '';
    el('wiPairs').innerHTML = '';
    el('wiBar').textContent = 'Working out this case';
  }

  function caseHeadline(now, plan, days) {
    const a = outDay(plan), b = outDay(now);
    if (now.current_stock_units <= 0) return 'There is no stock to sell';
    if (!b) return a ? `Stock now lasts all ${days} days` : `Stock still lasts all ${days} days`;
    if (!a) return `Stock runs out on ${fmt.day(b)} instead of lasting ${days} days`;
    const gap = daysBetween(b, a);
    if (!gap) return `Stock still runs out on ${fmt.day(b)}`;
    return `Stock runs out on ${fmt.day(b)}, ${plural(Math.abs(gap), 'day', 'days')} ${gap > 0 ? 'earlier' : 'later'}`;
  }

  function drawCase() {
    const plan = state.forecastData.impact_data;
    const sim = state.simData;
    const now = sim ? sim.sim_impact : plan;
    const days = plan.inventory_trajectory;
    const same = !sim;
    const date = iso => iso ? fmt.day(iso) : 'Not in 30 days';
    const orderBy = i => i.recommended_po_qty_units > 0 ? date(orderDate(i)) : 'Not needed';
    const price = state.forecastData.sku_info?.base_price;

    const headline = same
      ? (plan.current_stock_units <= 0 ? 'There is no stock to sell' : outDay(plan) ? `In the current plan, stock runs out on ${fmt.day(outDay(plan))}` : `In the current plan, stock lasts all ${days.length} days`)
      : caseHeadline(now, plan, days.length);
    el('wiHeadline').textContent = joinDates(headline);
    el('wiWhy').textContent = `${decide(now).title}. ${decide(now).why}`;

    const pair = (label, was, is) => `<div><dt>${label}</dt><dd>${is}</dd>${same ? '' : `<dd class="ds-pairs__was">${was === is ? 'No change' : `was ${was}`}</dd>`}</div>`;
    el('wiPairs').innerHTML = pair('Runs out', date(outDay(plan)), date(outDay(now)))
      + pair('Units short', fmt.num(plan.stockout_risk_units), fmt.num(now.stockout_risk_units))
      + pair('Order', fmt.num(plan.recommended_po_qty_units), fmt.num(now.recommended_po_qty_units))
      + pair('Order by', orderBy(plan), orderBy(now));
    el('wiBar').innerHTML = `<strong>${outDay(now) ? `Runs out ${fmt.day(outDay(now))}` : `Lasts ${days.length} days`}</strong><span>Order ${fmt.num(now.recommended_po_qty_units)}</span>`;

    // Every measure, side by side
    const number = (label, a, b) => {
      const diff = Math.round(b) - Math.round(a);
      return [label, fmt.num(a), fmt.num(b), diff ? `${diff > 0 ? '+' : '\u2212'}${fmt.num(Math.abs(diff))}` : 'No change'];
    };
    const days1 = (a, b) => { const x = +(b - a).toFixed(1); return x ? signed(x, '') : 'No change'; };
    const nDays = n => `${n} ${n === 1 ? 'day' : 'days'}`;
    const rows = [
      number('Demand in 30 days', plan.total_30d_forecast_units, now.total_30d_forecast_units),
      ['Delivery time', nDays(plan.lead_time_days), nDays(now.lead_time_days), signed(now.lead_time_days - plan.lead_time_days, '')],
      ['Stock lasts', nDays(plan.days_of_supply), nDays(now.days_of_supply), days1(plan.days_of_supply, now.days_of_supply)],
      number('Safety stock', plan.safety_stock_units, now.safety_stock_units),
      number('Reorder point', plan.reorder_point_units, now.reorder_point_units),
      number('Units short', plan.stockout_risk_units, now.stockout_risk_units),
      number('Suggested order', plan.recommended_po_qty_units, now.recommended_po_qty_units),
    ];
    if (price) rows.push(['Selling price', `₹${price}`, `₹${sim ? sim.eff_price : price}`, sim && sim.eff_price !== price ? `${sim.eff_price > price ? '+' : '\u2212'}₹${+Math.abs(sim.eff_price - price).toFixed(2)}` : 'No change']);
    rows.push(['Sales value at risk', rupees(plan.revenue_at_risk_inr), rupees(now.revenue_at_risk_inr), '']);
    el('wiTable').hidden = same;
    el('wiTable').nextElementSibling.hidden = same;
    el('wiTable').innerHTML = `<table class="ds-table ds-compare">
      <thead><tr><th scope="col">In units, unless marked</th><th scope="col" class="ds-num">Current plan</th><th scope="col" class="ds-num">This case</th><th scope="col" class="ds-num ds-only-wide">Change</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="ds-num">${r[1]}</td><td class="ds-num ds-strong">${r[2]}</td><td class="ds-num ds-only-wide">${r[3]}</td></tr>`).join('')}</tbody></table>`;

    drawCaseChart(plan, now, same);
    el('wiStatus').textContent = same ? '' : `${headline}. ${decide(now).title}.`;
  }

  function drawCaseChart(plan, now, same) {
    el('wiCaseKey').hidden = same;
    el('wiPlanKey').className = same ? 'ds-key__forecast' : 'ds-key__plan';
    el('caseChart').setAttribute('aria-label', `Line chart of stock left each day. In the current plan, stock ${outDay(plan) ? `runs out on ${fmt.day(outDay(plan))}` : 'lasts 30 days'}.${same ? '' : ` In this case, it ${outDay(now) ? `runs out on ${fmt.day(outDay(now))}` : 'lasts 30 days'}.`}`);
    if (typeof echarts === 'undefined') {
      el('caseChart').innerHTML = '<p class="ds-chart__msg">The chart could not load. The numbers are shown above.</p>';
      return;
    }
    Charts.simChart('caseChart', plan.inventory_trajectory, same ? null : now.inventory_trajectory);
  }

  function setupWhatIf() {
    // On small screens a thin bar keeps the result in view once the panel has scrolled away
    if ('IntersectionObserver' in window) {
      const seen = new Map();
      const watch = new IntersectionObserver(list => {
        list.forEach(x => seen.set(x.target, x.isIntersecting));
        el('wiBar').hidden = !(seen.get(document.querySelector('.ds-lab__levers')) && !seen.get(el('wiResult')));
      });
      watch.observe(el('wiResult'));
      watch.observe(document.querySelector('.ds-lab__levers'));
    }
    const runSoon = debounce(runCase, 150);
    const levBox = document.querySelector('.ds-levers');
    levBox.addEventListener('input', () => { showLevers(); runSoon(); });
    levBox.addEventListener('click', e => {
      const btn = e.target.closest('[data-step]');
      if (!btn) return;
      el(btn.dataset.step).value = +el(btn.dataset.step).value + +btn.dataset.by;
      showLevers();
      if (btn.disabled) el(btn.dataset.step).focus();   // a disabled button would drop the keyboard focus
      runSoon();
    });
    el('wiCases').addEventListener('click', e => {
      const btn = e.target.closest('[data-case]');
      if (btn) setLevers(CASES[btn.dataset.case]);
    });
  }

  // ═══ ORDER SCREEN ═══
  function clearOrderHero() {
    el('orActions').hidden = true;
    el('orSlip').innerHTML = '';
    el('orDates').innerHTML = '';
    el('orFileNote').textContent = '';
  }


  // An order needs the exact amount, not a rounded one
  const exact = n => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

  function renderOrder() {
    const d = state.forecastData;
    const i = d.impact_data;
    const days = i.inventory_trajectory;
    const name = unbroken(productName());
    const place = state.region === 'ALL' ? '' : ` in ${regionName()}`;
    const plan = decide(i);
    const by = orderDate(i);
    const qty = i.recommended_po_qty_units;

    el('orProblem').hidden = true;
    el('orBody').hidden = false;
    el('orTitle').textContent = joinDates(qty > 0
      ? `Order ${fmt.num(qty)} units of ${name}${place} ${!by || by === days[0].date ? 'now' : `by ${fmt.day(by)}`}`
      : `No order needed${by ? ' yet' : ''} for ${name}${place}`);
    el('orLead').textContent = joinDates(plan.why);

    el('orActions').hidden = false;
    el('exportCsv').hidden = !(qty > 0);
    el('exportPdf').className = `ds-btn ds-btn--${qty > 0 ? 'quiet' : 'main'}`;
    el('exportCsv').href = `/api/export/po-csv?${_qs()}`;
    el('exportPdf').href = `/api/export/brief-pdf?${_qs()}`;
    el('orFileNote').textContent = qty > 0 ? '' : 'There is nothing to order, so there is no order file.';

    renderSlip(i, by, qty);
    renderDates(i, by, qty, plan.out);
    renderSum(i, qty);

    const best = d.forecast_res;
    el('orMethod').textContent = `Five methods were tested on past sales. ${methodName(best.winning_model_name)} had the lowest average error, ${best.winning_metrics.mape.toFixed(2)}%.`;

    if (d.llm_report?.engine) renderSummary(d);
    else loadSummary(d);
  }

  // The order as a document. It holds the same fields as the CSV.
  function renderSlip(i, by, qty) {
    if (!(qty > 0)) {
      el('orSlip').innerHTML = `<dl class="ds-slip">
        <div><dt>Units in stock</dt><dd>${fmt.num(i.current_stock_units)}</dd></div>
        <div><dt>Days of stock left</dt><dd>${i.days_of_supply}</dd></div>
        <div><dt>Reorder point</dt><dd>${fmt.num(i.reorder_point_units)}</dd></div>
        <div class="ds-slip__total"><dt>${by ? 'Check again on' : 'Suggested order'}</dt><dd>${by ? fmt.day(by) : 'None'}</dd></div>
      </dl>`;
      return;
    }
    const cost = i.unit_price_inr * 0.7;
    el('orSlip').innerHTML = `<div class="ds-slip">
      <div class="ds-slip__head"><h2>Purchase order</h2><span class="ds-tag ds-tag--wait">Draft</span></div>
      <p class="ds-note">PO-2026-${fmt.esc(state.sku)}-01</p>
      <dl>
        <div><dt>Product</dt><dd>${fmt.esc(unbroken(productName()))}</dd></div>
        <div><dt>For</dt><dd>${fmt.esc(regionName())}</dd></div>
        <div><dt>Order by</dt><dd>${fmt.day(by)}</dd></div>
        <div><dt>Delivery time</dt><dd>${plural(i.lead_time_days, 'day', 'days')}</dd></div>
        <div><dt>Units</dt><dd>${fmt.num(qty)}</dd></div>
        <div><dt>Selling price</dt><dd>${exact(i.unit_price_inr)}</dd></div>
        <div class="ds-slip__total"><dt>Order value</dt><dd>${exact(i.recommended_po_value_inr)}</dd></div>
      </dl>
      <p class="ds-note">Valued at the selling price. The CSV also lists an assumed cost of ${exact(cost)} a unit, which its total does not use.</p>
    </div>`;
  }

  function renderDates(i, by, qty, out) {
    const days = i.inventory_trajectory;
    const list = new Map();
    const add = (date, text, tone = '') => {
      const was = list.get(date);
      list.set(date, { text: was ? [...was.text, text] : [text], tone: tone || was?.tone || '' });
    };
    if (qty > 0 && by) {
      add(by, 'Place the order', 'do');
      if (out) add(out, i.current_stock_units <= 0 ? 'Already out of stock' : 'Stock runs out', 'risk');
      add(addDays(by, i.lead_time_days), 'The delivery arrives');
    } else if (by) {
      add(by, 'Stock falls to the reorder point. Check again.', 'do');
    }
    el('orDates').hidden = !list.size;
    if (!list.size) return;
    const last = days[days.length - 1].date;
    if (![...list.keys()].some(x => x >= last)) add(last, 'The 30-day forecast ends');
    el('orDates').innerHTML = [...list].sort((a, b) => a[0] < b[0] ? -1 : 1)
      .map(([date, x]) => `<li class="${x.tone ? `is-${x.tone}` : ''}"><strong>${fmt.day(date)}</strong>${x.text.map(t => `<span>${t}</span>`).join('')}</li>`).join('');
  }

  function renderSum(i, qty) {
    const month = i.total_30d_forecast_units;
    const spare = i.current_stock_units - month - i.safety_stock_units;
    const row = (sign, label, n, what = '', cls = '') => `<tr class="${cls}"><td class="ds-sum__sign">${sign}</td><th scope="row">${label}${what ? `<span class="ds-note">${what}</span>` : ''}</th><td class="ds-num">${fmt.num(n)}</td></tr>`;
    el('orSum').innerHTML = `<tbody>
      ${row('', 'Expected sales in 30 days', month, 'From the forecast')}
      ${row('+', 'Safety stock', i.safety_stock_units, 'Extra units for busy days or late deliveries')}
      ${row('\u2212', 'Units in stock now', i.current_stock_units, 'Assumed, because the data has no stock counts')}
      ${row('=', 'Suggested order', qty, '', 'ds-sum__end')}</tbody>`;
    el('orSumNote').textContent = qty > 0 ? '' : `You already have ${fmt.num(spare)} units more than you need for 30 days, so the order is zero.`;
  }

  // The first page load skips the written summary, so it is asked for when this screen opens
  async function loadSummary(d) {
    el('summaryEngineBadge').hidden = true;
    el('orSummary').innerHTML = '<p class="ds-note ds-summary__wait">Writing the summary. This can take a few seconds. The order above is ready to use.</p>';
    if (d.summaryLoading) return;
    d.summaryLoading = true;
    try {
      const fresh = await API.get(`/api/forecast?${_qs(true)}`);
      d.llm_report = fresh.llm_report;
    } catch (e) {
      console.warn('Summary failed:', e);
    }
    d.summaryLoading = false;
    // Skip if the visitor changed the product or settings while waiting
    if (state.forecastData === d) renderSummary(d);
  }

  function setEngine(node, engine) {
    const gemini = engine === 'gemini';
    node.hidden = false;
    node.className = `ds-engine${gemini ? ' ds-engine--gemini' : ''}`;
    node.textContent = gemini ? 'Gemini' : 'Rule-based answer';
  }

  function renderSummary(d) {
    const r = d.llm_report || {};
    const box = el('orSummary');
    if (!r.engine) {
      el('summaryEngineBadge').hidden = true;
      box.innerHTML = '<p>The written summary did not load. The order above does not depend on it.</p><button type="button" class="ds-btn" data-retry>Try again</button>';
      box.querySelector('[data-retry]').addEventListener('click', () => loadSummary(d));
      return;
    }
    setEngine(el('summaryEngineBadge'), r.engine);
    const parts = [
      ['Situation', r.executive_summary], ['What to do', r.recommended_action],
      ['Money', r.financial_risk_narrative], ['Why this forecast method', r.model_rationale],
    ].filter(x => x[1]);
    // The rules can call a product urgent although the daily numbers show no day without stock
    const louder = r.priority_level === 'CRITICAL' && !outDay(d.impact_data);
    box.innerHTML = `
      ${louder ? '<p class="ds-hint">This text sounds more urgent than the plan above. It counts any shortfall below the reorder point at the end of the 30 days as sales at risk, even though stock does not run out.</p>' : ''}
      <dl class="ds-summary">${parts.map(([t, x]) => `<div><dt>${t}</dt><dd>${fmt.esc(fmt.words(x))}</dd></div>`).join('')}</dl>
      <button type="button" class="ds-btn" data-copy>Copy the text</button>`;
    box.querySelector('[data-copy]').addEventListener('click', async () => {
      const text = [`${productName()} (${state.sku}), ${regionName()}`, `Written by: ${r.engine === 'gemini' ? 'Gemini' : 'Rule-based answer'}`,
        ...parts.map(([t, x]) => `${t}\n${fmt.words(x)}`)].join('\n\n');
      try {
        await navigator.clipboard.writeText(text);
        toast('The summary is copied.');
      } catch (e) {
        toast('Your browser did not allow copying. Select the text instead.', true);
      }
    });
  }

  // Fetches the file first, so a sleeping server gives a message and not a broken download
  async function saveFile(link) {
    if (link.getAttribute('aria-disabled') === 'true') return;
    const note = el('orFileNote');
    const what = link.id === 'exportCsv' ? 'the order' : 'the summary';
    link.setAttribute('aria-disabled', 'true');
    note.textContent = `Preparing ${what}`;
    try {
      const { blob, name } = await request(link.href, { as: 'file' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      note.textContent = `Saved ${name}`;
    } catch (e) {
      console.warn('Download failed:', e);
      note.textContent = `The server did not send ${what}. Wait a moment, then try again.`;
    }
    link.removeAttribute('aria-disabled');
  }

  function setupOrderScreen() {
    el('orChangeBtn').addEventListener('click', () => { window.scrollTo(0, 0); toggleSettings(true); });
    ['exportCsv', 'exportPdf'].forEach(id => el(id).addEventListener('click', e => { e.preventDefault(); saveFile(e.currentTarget); }));
  }

  // ═══ REDRAW AFTER A THEME CHANGE ═══
  function reRenderAllCharts() {
    window.ChartTheme?.applyTheme(() => {
      if (state.forecastData && state.loadedKey && state.activeTab !== 'overview' && state.activeTab !== 'tab6') drawActive();
    });
  }

  // ═══ SHARED WITH THE OTHER SCRIPTS ═══
  window.DemandSenseApp = {
    state, fmt, api: API, switchTab, products, setEngine, getForecast, settingsKey, orderDate, openProduct, suggestProduct,
    retryLoad: () => { state.loadedKey = null; refresh(); },
  };

  // ═══ BOOT ═══
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
