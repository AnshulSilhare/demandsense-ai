/**
 * DemandSense AI: Ask screen
 * ==========================
 * Chat, product review, four cases side by side, and a check of all products.
 * Every answer shows whether Gemini or fixed rules wrote it.
 */
(() => {
  'use strict';

  const el = id => document.getElementById(id);
  const app = () => window.DemandSenseApp;
  const state = () => window.DemandSenseApp.state;
  const num = n => app().fmt.num(n);
  const esc = s => app().fmt.esc(s);
  const rupees = n => `₹${num(n)}`;

  let mode = 'chat';
  let sending = false;
  let wanted = '';            // the check on screen, so a late answer never replaces a newer one

  // ═══ PRODUCTS ═══
  // Ask uses the sample data on the server, so it always lists all 20 products
  const products = () => state().config?.products || [];
  const nameOf = sku => products().find(p => p.sku_id === sku)?.name || sku;

  // The settings chosen on the page. Every answer and check on this screen uses them.
  const settings = () => {
    const s = state();
    return { sku_id: s.sku, region: s.region, current_stock: s.stock, lead_time: s.leadTime, service_level: s.serviceLevel };
  };

  // ═══ SERVER TEXT TO HTML ═══
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  }

  // Headings, lists, tables and paragraphs, as Gemini writes them
  function toHtml(text) {
    const out = [];
    let list = null;
    let rows = [];
    const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const endTable = () => { if (rows.length) { out.push(drawTable({ head: rows[0], rows: rows.slice(1) }, inline)); rows = []; } };

    app().fmt.words(text).split(/\r?\n/).forEach(raw => {
      const line = raw.trim();
      if (/^\|.*\|$/.test(line)) {
        endList();
        if (!/^[|\s:-]+$/.test(line)) rows.push(line.slice(1, -1).split('|').map(c => c.trim()));
        return;
      }
      endTable();
      const head = /^(#{1,6})\s+(.*)$/.exec(line);
      const item = /^(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line);
      if (item) {
        const type = item[1] ? 'ol' : 'ul';
        if (list !== type) { endList(); out.push(`<${type}>`); list = type; }
        out.push(`<li>${inline(item[2])}</li>`);
        return;
      }
      endList();
      const words = head ? head[2].trim() : line;
      if (!words) return;
      out.push(head ? (head[1].length <= 3 ? `<h3>${inline(words)}</h3>` : `<h4>${inline(words)}</h4>`) : `<p>${inline(words)}</p>`);
    });
    endList();
    endTable();
    return out.join('');
  }

  const isNumber = c => /^[₹×]?[\d,.]+( units|%)?$/.test(c.replace(/\*/g, ''));
  function drawTable(t, show = esc) {
    const right = t.head.map((_, n) => n > 0 && t.rows.every(r => isNumber(r[n] || '') || r[n] === 'No order'));
    const cls = n => (right[n] ? ' class="ds-num"' : '');
    return `<div class="ds-ans__table" tabindex="0" role="region" aria-label="Numbers"><table class="ds-table">
      <thead><tr>${t.head.map((c, n) => (c ? `<th scope="col"${cls(n)}>${show(c)}</th>` : '<td></td>')).join('')}</tr></thead>
      <tbody>${t.rows.map(r => `<tr>${r.map((c, n) => (n ? `<td${cls(n)}>${show(c)}</td>` : `<th scope="row">${show(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  // An answer from the fixed rules: the decision, the numbers, the reason
  function drawCard(c) {
    return `<h3>${esc(c.title)}</h3>
      ${c.facts ? `<dl class="ds-ans__facts">${c.facts.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>` : ''}
      ${c.table ? drawTable(c.table) : ''}
      ${(c.why || []).map(w => `<p>${esc(w)}</p>`).join('')}
      ${c.note ? `<p class="ds-note">${esc(c.note)}</p>` : ''}`;
  }

  const badge = engine => (engine === 'gemini'
    ? '<span class="ds-engine ds-engine--gemini">Gemini</span>'
    : '<span class="ds-engine">Rule-based answer</span>');

  // ═══ CHAT ═══
  const TOOLS = {
    check_inventory_status: 'Checked stock and the reorder point',
    run_demand_forecast: 'Read the 30-day forecast',
    run_whatif_scenario: 'Worked out a what-if case',
    get_upcoming_festivals: 'Looked up festival dates',
    rank_products: 'Checked all products',
    compare_products: 'Compared the products',
    compare_regions: 'Compared the regions',
    explain_forecast: 'Looked at past sales, seasons and festivals',
    get_forecast_accuracy: 'Read the test of the five methods',
    list_available_skus: 'Listed the products',
  };

  // The screens that show more about an answer
  const NEXT = {
    check_inventory_status: [['tab5', 'See the order'], ['tab3', 'See the stock']],
    run_demand_forecast: [['tab1', 'See the forecast'], ['tab3', 'See the stock']],
    run_whatif_scenario: [['tab4', 'Try your own what-if']],
    get_upcoming_festivals: [['tab1', 'See the forecast']],
    rank_products: [['overview', 'See the Overview']],
    explain_forecast: [['tab1', 'See the forecast']],
    get_forecast_accuracy: [['tab1', 'See the forecast']],
  };

  // Follow-up questions under a Gemini answer. The fixed rules send their own.
  const FOLLOW = {
    check_inventory_status: [['What if delivery is 5 days late?', 'What if delivery of {it} is 5 days late?'], ['Which products run out first?', 'Which products run out first?']],
    run_whatif_scenario: [['What if demand rises by 20%?', 'What if demand for {it} rises by 20%?'], ['Should I reorder it now?', 'Should I reorder {it}?']],
    run_demand_forecast: [['Why this number?', 'Why is the forecast for {it} like this?'], ['Should I reorder it?', 'Should I reorder {it}?']],
    rank_products: [['Which products sell most?', 'Which products sell the most?']],
  };
  const followUps = (tools, sku) => tools.flatMap(t => FOLLOW[t] || []).slice(0, 3)
    .map(([label, q]) => ({ label, ask: q.replace('{it}', `${nameOf(sku)} (${sku})`) }));
  const askButtons = asks => asks.map(a => `<button type="button" class="ds-btn" data-ask="${esc(a.ask)}">${esc(a.label)}</button>`).join('');

  function drawStarters() {
    const sku = state().sku;
    const name = nameOf(sku);
    const it = `${name} (${sku})`;
    el('askLog').dataset.empty = `What do you want to know about ${name}?`;
    el('askTry').innerHTML = `<p class="ds-note">About ${esc(name)}</p>${askButtons([
      { label: 'Should I reorder it?', ask: `Should I reorder ${it}?` },
      { label: 'What if I cut the price by 10%?', ask: `What if I cut the price of ${it} by 10%?` },
      { label: 'Why is the forecast like this?', ask: `Why is the forecast for ${it} like this?` },
    ])}<p class="ds-note">About all products</p>${askButtons([
      { label: 'Which products run out first?', ask: 'Which products run out first?' },
      { label: 'Compare noodles and biscuits', ask: 'Compare noodles and biscuits' },
    ])}`;
  }

  function addNode(cls, html) {
    const node = document.createElement('div');
    node.className = cls;
    node.innerHTML = html;
    el('askLog').append(node);
    el('askChat').classList.add('has-talk');
    el('askClear').hidden = false;
    return node;
  }

  // Bring the question to the top, so the answer is read from its start
  function showFrom(node) {
    const header = document.querySelector('.ds-header');
    const top = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: node.getBoundingClientRect().top + window.scrollY - top - 16, behavior: calm ? 'auto' : 'smooth' });
  }

  function drawSteps(steps) {
    const calls = steps.filter(s => s.type === 'tool_call');
    if (!calls.length) return '';
    const results = steps.filter(s => s.type === 'tool_result');
    return `<details class="ds-more"><summary>Where the numbers come from</summary>
      <ol class="ds-steps">${calls.map((c, n) => `<li>${esc(TOOLS[c.tool] || c.tool)}
        <pre tabindex="0">${esc(`${c.tool}(${JSON.stringify(c.args || {})})`)}\n${esc(String(results[n]?.result ?? '').slice(0, 600))}</pre></li>`).join('')}</ol></details>`;
  }

  async function ask(text) {
    const question = text.trim();
    if (!question || sending) return;
    sending = true;
    el('askSend').disabled = true;
    el('askInput').value = '';

    const mine = addNode('ds-say', `<p>${esc(question.replace(/ \(SKU\d{3}\)/g, ''))}</p>`);
    const reply = addNode('ds-ans ds-ans--wait', '<p>Working on the answer</p>');
    showFrom(mine);
    const slow = setTimeout(() => { reply.innerHTML = '<p>Still working. The free server can take about a minute to wake up.</p>'; }, 6000);

    try {
      const d = await app().api.post('/api/agent/chat', { query: question, session_context: settings() });
      if (!d.answer) throw new Error(d.error || 'empty answer');
      const used = [...new Set(d.tools_called || [])];
      const sku = d.active_sku || state().sku;
      const asks = d.card ? d.card.asks || [] : followUps(used, sku);
      const next = used.flatMap(t => NEXT[t] || []).filter((x, n, a) => a.findIndex(y => y[0] === x[0]) === n).slice(0, 2);
      reply.className = 'ds-ans';
      reply.innerHTML = `${badge(d.engine)}
        <div class="ds-ans__text">${d.card ? drawCard(d.card) : toHtml(d.answer)}</div>
        ${asks.length ? `<div class="ds-actions" role="group" aria-label="Ask next">${askButtons(asks)}</div>` : ''}
        ${drawSteps(d.steps || [])}
        ${next.length ? `<p class="ds-ans__go">${next
          .map(([tab, label]) => `<button type="button" class="ds-link" data-go="${tab}" data-sku="${esc(sku)}">${label}</button>`).join('')}</p>` : ''}`;
      if (sku !== state().sku) pick(sku);
    } catch (e) {
      console.warn('Chat failed:', e);
      reply.className = 'ds-ans';
      reply.innerHTML = `<h3>No answer</h3><p>The free server may still be waking up. Wait a moment, then try again.</p>
        <button type="button" class="ds-btn" data-ask="${esc(question)}">Try again</button>`;
    }
    clearTimeout(slow);
    showFrom(mine);   // the page is longer now, so there is room to scroll
    sending = false;
    el('askSend').disabled = false;
  }

  async function clearChat() {
    if (sending) return;
    el('askLog').innerHTML = '';
    el('askChat').classList.remove('has-talk');
    el('askClear').hidden = true;
    el('askInput').focus();
    try { await app().api.post('/api/agent/reset', {}); } catch (e) { console.warn('Reset failed:', e); }
  }

  // ═══ READY-MADE CHECKS ═══
  const CHECKS = {
    review: {
      wait: sku => `Reviewing ${nameOf(sku)}`,
      get: sku => app().api.post('/api/agent/warroom', {
        query: `Conduct a cross-functional review for ${sku}`,
        session_context: { ...settings(), sku_id: sku },
      }),
      draw: drawReview,
    },
    cases: {
      wait: sku => `Working out four cases for ${nameOf(sku)}`,
      get: sku => app().api.post('/api/agent/scenarios', { ...settings(), sku_id: sku }),
      draw: drawCases,
    },
    all: { wait: () => 'Checking all products', get: () => app().api.post('/api/agent/brief', { session_context: settings() }), draw: drawAll },
  };

  async function runCheck() {
    const check = CHECKS[mode];
    const sku = state().sku;
    const { sku_id, ...rest } = settings();
    const key = [mode, mode === 'all' ? '' : sku, ...Object.values(rest)].join('|');
    const box = el('askResult');
    if (key === wanted && box.dataset.done === key) return;
    wanted = key;
    box.innerHTML = `<div class="ds-panel ds-block"><p class="ds-ans--wait">${esc(check.wait(sku))}</p></div>`;
    try {
      const d = await check.get(sku);
      if (d.error) throw new Error(d.error);
      if (wanted !== key) return;
      box.dataset.done = key;
      box.innerHTML = check.draw(d, sku);
    } catch (e) {
      if (wanted !== key) return;
      console.warn('Check failed:', e);
      box.dataset.done = '';
      box.innerHTML = `<div class="ds-panel ds-block"><h2 class="ds-h2">This check did not load</h2>
        <p>The free server may still be waking up. Wait a moment, then try again.</p>
        <div class="ds-actions"><button type="button" class="ds-btn ds-btn--main" data-again>Try again</button></div></div>`;
    }
  }

  const defs = rows => `<dl class="ds-list">${rows.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

  function drawReview(d, sku) {
    const by = Object.fromEntries((d.specialist_reports || []).map(r => [r.specialist_id, r]));
    const card = (id, title, view) => {
      const r = by[id];
      if (!r) return '';
      const hasNumbers = r.metrics && Object.keys(r.metrics).length;
      // Fixed rules only repeat the numbers above, so their sentences are shown when there are no numbers
      const text = r.engine === 'gemini' || !hasNumbers ? `<div class="ds-ans__text">${toHtml(r.analysis || '')}</div>` : '';
      return `<div class="ds-panel"><div class="ds-panelhead"><h2 class="ds-h2">${title}</h2>${badge(r.engine)}</div>${hasNumbers ? view(r.metrics) : ''}${text}</div>`;
    };
    const big = (n, what) => `<p class="ds-big"><strong>${n}</strong> ${what}</p>`;
    return `
      <div class="ds-trio">
        ${card('demand_planner', 'Demand', m => big(num(m.total_30d_forecast_units), 'units expected in 30 days') + defs([
          ['Average per day', num(m.avg_daily_forecast)], ['Average error of the forecast', `${m.mape_pct}%`], ['Forecast method', esc(m.winning_model)]]))}
        ${card('inventory_controller', 'Stock', m => big(m.days_of_supply, 'days of stock left') + defs([
          ['Units in stock', num(m.current_stock)], ['Reorder point', num(m.reorder_point_units)], ['Safety stock', num(m.safety_stock_units)]]))}
        ${card('risk_analyst', 'Money', m => big(rupees(m.required_capital_outlay_inr), m.required_capital_outlay_inr > 0 ? 'to place the order' : 'to spend, because no order is needed') + defs([
          ['Units short in 30 days', num(m.stockout_risk_units)],
          ['Sales value of those units', m.stockout_risk_units > 0 ? rupees(m.revenue_at_risk_inr) : 'None']]))}
      </div>
      <div class="ds-panel ds-block">
        <div class="ds-panelhead"><h2 class="ds-h2">What the three views add up to</h2>${badge(d.synthesis_engine)}</div>
        <div class="ds-ans__text">${toHtml(d.synthesis || '')}</div>
        <div class="ds-actions"><button type="button" class="ds-btn ds-btn--main" data-go="tab5" data-sku="${esc(sku)}">See the order</button><button type="button" class="ds-btn" data-go="tab3" data-sku="${esc(sku)}">See the stock</button></div>
      </div>`;
  }

  function caseName(p) {
    if (p.promo_lift_pct) return ['Promotion', `Price ${-p.price_change_pct}% lower, ${p.promo_lift_pct}% extra demand`];
    if (p.lead_time_change_days) return ['Late supplier', `Delivery ${p.lead_time_change_days} days later, demand ${p.demand_change_pct}% higher`];
    if (p.price_change_pct) return ['Higher price', `Price ${p.price_change_pct}% higher, demand ${-p.demand_change_pct}% lower`];
    return ['Current plan', 'No changes'];
  }

  function drawCases(d, sku) {
    return `
      <div class="ds-caselist">${(d.scenarios || []).map(s => {
        const [name, what] = caseName(s.params);
        const top = s.scenario_name === d.recommended_scenario;
        return `<div class="ds-panel${top ? ' is-top' : ''}">
          <div class="ds-panelhead"><h2 class="ds-h2">${name}</h2>${top ? '<span class="ds-tag ds-tag--ok">Lowest risk</span>' : ''}</div>
          <p class="ds-note">${what}</p>
          <p class="ds-big"><strong>${num(s.recommended_po_qty)}</strong> units to order</p>
          ${defs([['Days of stock left', s.days_of_supply], ['Order value', rupees(s.recommended_po_value_inr)], ['Sales value at risk', rupees(s.revenue_at_risk_inr)]])}
        </div>`;
      }).join('')}</div>
      <div class="ds-panel ds-block">
        <div class="ds-panelhead"><h2 class="ds-h2">How to read this</h2>${badge(d.engine)}</div>
        <p>"Lowest risk" is the case with the best mix of many days of stock and little sales value at risk. It does not look at profit, or at customers lost because of a higher price.</p>
        <div class="ds-actions"><button type="button" class="ds-btn ds-btn--main" data-go="tab4" data-sku="${esc(sku)}">Try your own what-if</button></div>
      </div>`;
  }

  function drawAll(d) {
    const out = d.critical_skus || [];
    const low = d.watch_skus || [];
    const enough = d.healthy_skus || [];
    const row = s => {
      const [tone, tag] = s.runs_out ? ['risk', state().stock > 0 ? `Runs out ${app().fmt.day(s.runs_out)}` : 'Out of stock']
        : s.status === 'low' ? ['warn', `Low from ${app().fmt.day(s.low_from)}`] : ['ok', 'Enough stock'];
      return `<tr><th scope="row"><button type="button" class="ds-link" data-review="${esc(s.sku_id)}">${esc(s.name)}</button></th>
        <td><span class="ds-tag ds-tag--${tone}">${tag}</span></td><td class="ds-num">${s.days_of_supply} days</td>
        <td class="ds-num ds-strong"${s.order_units ? ' data-order' : ''}>${s.order_units ? num(s.order_units) : 'No order'}</td></tr>`;
    };
    return `
      <div class="ds-ink ds-block">
        <div class="ds-panelhead"><h2 class="ds-decision__title">${out.length} run out, ${low.length} get low, ${enough.length} have enough</h2>${badge(d.engine)}</div>
        <p class="ds-lead">${d.total_order_units ? `All suggested orders for the next 30 days are ${num(d.total_order_units)} units, worth ${rupees(d.total_order_value_inr)}.` : 'No product needs an order in the next 30 days.'}</p>
        <div class="ds-actions"><button type="button" class="ds-btn ds-btn--main" data-go="overview">See the Overview</button></div>
      </div>
      <div class="ds-panel ds-tablebox">
        <table class="ds-table ds-all"><thead><tr><th scope="col">Product</th><th scope="col">Status</th><th scope="col" class="ds-num">Stock left</th><th scope="col" class="ds-num">Order</th></tr></thead>
        <tbody>${[...out, ...low, ...enough].map(row).join('')}</tbody></table>
      </div>
      <p class="ds-note ds-undernote">Choose a product to see its review.</p>`;
  }

  // ═══ SCREEN ═══
  function drawBasis() {
    const s = state();
    const c = state().config || {};
    const place = s.region === 'ALL' ? 'all-India sales' : `sales in ${(c.regions || []).find(r => r.id === s.region)?.name || s.region}`;
    const level = c.service_levels?.[s.serviceLevel]?.target_pct;
    el('askBasis').textContent = `Uses ${s.dataset ? 'the sample data (not your file), ' : ''}${place}, ${s.leadTime}-day delivery${level ? `, ${level}% service level` : ''} and ${num(s.stock)} units in stock${mode === 'all' ? ' for every product' : ''}.`;
  }

  function load() {
    const list = el('askSku');
    if (!list.options.length) list.innerHTML = products().map(p => `<option value="${esc(p.sku_id)}">${esc(p.name)}</option>`).join('');
    list.value = state().sku;
    el('askModes').querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    el('askSku').parentElement.hidden = mode === 'all';
    el('askChat').hidden = mode !== 'chat';
    el('askResult').hidden = mode === 'chat';
    drawBasis();
    if (mode === 'chat') drawStarters();
    else runCheck();
  }

  function pick(sku) {
    app().openProduct(sku);
    load();
  }

  function onClick(e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    const { ask: question, go, sku, review } = btn.dataset;
    if (question) ask(question);
    else if (go) {
      if (sku && sku !== state().sku) app().openProduct(sku);
      app().switchTab(go);
    } else if (review) {
      mode = 'review';
      pick(review);
      window.scrollTo(0, 0);
      el('askTitle').focus({ preventScroll: true });
    } else if ('again' in btn.dataset) { wanted = ''; runCheck(); }
  }

  document.addEventListener('DOMContentLoaded', () => {
    el('askModes').addEventListener('click', e => {
      const btn = e.target.closest('[data-mode]');
      if (btn) { mode = btn.dataset.mode; load(); }
    });
    el('askSku').addEventListener('change', e => pick(e.target.value));
    el('askForm').addEventListener('submit', e => { e.preventDefault(); ask(el('askInput').value); });
    el('askClear').addEventListener('click', clearChat);
    el('askChat').addEventListener('click', onClick);
    el('askResult').addEventListener('click', onClick);
  });

  window.Ask = { load };
})();
