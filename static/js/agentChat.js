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

  // Finds the product a question is about. The server looks at one word at a time and can mix up
  // "Premium Chips" and "Premium Detergent", so the product code is added to every question.
  const VAGUE = ['premium', 'pure', 'fresh', 'instant', 'traditional', 'pack'];
  function productIn(text) {
    const code = /\bsku[\s\-#]?(\d{1,3})\b/i.exec(text);
    if (code) return `SKU${code[1].padStart(3, '0')}`;
    const words = new Set(text.toLowerCase().split(/[^a-z]+/));
    let best = null;
    products().forEach(p => {
      const hits = p.name.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && words.has(w));
      if (hits.some(w => !VAGUE.includes(w)) && hits.length > (best?.n || 0)) best = { sku: p.sku_id, n: hits.length };
    });
    return best?.sku || null;
  }
  const aboutAll = text => /\b(all|every|each|which|what|most) (of the )?(\w+ )?(products?|skus?|items?)\b|\bportfolio\b/i.test(text);

  // ═══ SERVER TEXT TO HTML ═══
  // The fixed rules use long headings. These say the same in plain words. Gemini's words are never changed.
  const PLAIN = [
    [/^Key Operational Metrics$/i, 'Key numbers'],
    [/^(Executive Action|Production & Sourcing|Strategic Contingency|Procurement) Directive$/i, 'What to do'],
    [/^(Financial|Scenario Capital) & .*Summary$/i, 'Money'],
    [/^Scenario Baseline Comparison$/i, 'Compared with the current plan'],
    [/^Upcoming Peak Windows$/i, 'Dates'],
    [/^Inventory & Procurement Analysis:/i, 'Stock and order:'],
    [/^Operational Diagnostic:/i, 'Stock check:'],
    [/^Upcoming Indian Festival Demand Windows/i, 'Festivals coming up'],
    [/^Unified SCM Directive & Action Plan$/i, ''],
    [/^\**Consensus Action Plan:?\**$/i, ''],
  ];

  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  }

  function toHtml(text, engine) {
    const out = [];
    let list = null;
    let boxed = false;
    const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    const plain = s => (engine === 'gemini' ? s : PLAIN.reduce((t, [from, to]) => t.replace(from, to), s));

    app().fmt.words(text).split(/\r?\n/).forEach(raw => {
      const line = raw.trim();
      const block = /^:::\s*(\w*)/.exec(line);
      if (block) {
        endList();
        if (boxed) out.push('</div>');
        boxed = !!block[1];
        if (boxed) out.push(`<div class="ds-ans__part${block[1].toLowerCase() === 'directive' ? ' ds-ans__do' : ''}">`);
        return;
      }
      const head = /^(#{1,6})\s+(.*)$/.exec(line);
      const item = /^(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line);
      if (item) {
        const type = item[1] ? 'ol' : 'ul';
        if (list !== type) { endList(); out.push(`<${type}>`); list = type; }
        out.push(`<li>${inline(item[2])}</li>`);
        return;
      }
      endList();
      const words = plain(head ? head[2].trim() : line);
      if (!words) return;
      out.push(head ? (head[1].length <= 3 ? `<h3>${inline(words)}</h3>` : `<h4>${inline(words)}</h4>`) : `<p>${inline(words)}</p>`);
    });
    endList();
    if (boxed) out.push('</div>');
    return out.join('');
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
    generate_portfolio_brief: 'Checked all products',
    list_available_skus: 'Listed the products',
    run_warroom: 'Reviewed demand, stock and money',
  };

  // The screens that show more about an answer
  const NEXT = {
    check_inventory_status: [['tab5', 'See the order'], ['tab3', 'See the stock']],
    run_warroom: [['tab5', 'See the order'], ['tab3', 'See the stock']],
    run_demand_forecast: [['tab1', 'See the forecast'], ['tab3', 'See the stock']],
    run_whatif_scenario: [['tab4', 'Try your own what-if']],
    get_upcoming_festivals: [['tab1', 'See the forecast']],
    generate_portfolio_brief: [['overview', 'See all products']],
  };

  function drawStarters() {
    const sku = state().sku;
    const name = nameOf(sku);
    const ask = [
      ['Should I reorder it?', `Should I reorder ${name} (${sku})?`],
      ['How much will it sell?', `What is the 30-day forecast for ${name} (${sku})?`],
      ['What if I run a promotion?', `What if I run a 15% promotion on ${name} (${sku}) and delivery is 3 days late?`],
    ];
    el('askLog').dataset.empty = `What do you want to know about ${name}?`;
    el('askTry').innerHTML = `<p class="ds-note">About ${esc(name)}</p>`
      + ask.map(([label, q]) => `<button type="button" class="ds-btn" data-ask="${esc(q)}">${label}</button>`).join('');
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

    const named = productIn(question);
    const all = !named && aboutAll(question);
    const sku = named || state().sku;
    // The server remembers the last product it talked about, so say which one is meant now
    const sent = all || /\bsku[\s\-#]?\d/i.test(question) ? question : `${question} (${sku})`;

    const mine = addNode('ds-say', `<p>${esc(question)}</p>`);
    const reply = addNode('ds-ans ds-ans--wait', '<p>Working on the answer</p>');
    showFrom(mine);
    const slow = setTimeout(() => { reply.innerHTML = '<p>Still working. The free server can take about a minute to wake up.</p>'; }, 6000);

    try {
      const s = state();
      const d = await app().api.post('/api/agent/chat', {
        query: sent,
        session_context: { sku_id: sku, region: s.region, current_stock: s.stock, lead_time: s.leadTime },
      });
      if (!d.answer) throw new Error(d.error || 'empty answer');
      reply.className = 'ds-ans';
      const used = d.tools_called || [];
      const next = used.flatMap(t => NEXT[t] || []).filter((x, n, a) => a.findIndex(y => y[0] === x[0]) === n).slice(0, 2);
      const oneOnly = all && d.engine !== 'gemini' && !used.includes('generate_portfolio_brief');
      reply.innerHTML = `${badge(d.engine)}
        ${oneOnly ? '<p class="ds-hint">The fixed rules answer about one product at a time. The Overview ranks all 20 products.</p>' : ''}
        <div class="ds-ans__text">${toHtml(d.answer, d.engine)}</div>
        ${drawSteps(d.steps || [])}
        ${next.length || oneOnly ? `<div class="ds-actions">${(oneOnly ? [['overview', 'See all products']] : next)
          .map(([tab, label]) => `<button type="button" class="ds-btn" data-go="${tab}" data-sku="${esc(d.active_sku || sku)}">${label}</button>`).join('')}</div>` : ''}`;
      if (d.active_sku && !all && d.active_sku !== state().sku) pick(d.active_sku);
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
        session_context: { sku_id: sku, current_stock: state().stock },
      }),
      draw: drawReview,
    },
    cases: {
      wait: sku => `Working out four cases for ${nameOf(sku)}`,
      get: sku => app().api.post('/api/agent/scenarios', { sku_id: sku, current_stock: state().stock }),
      draw: drawCases,
    },
    all: { wait: () => 'Checking all products', get: () => app().api.post('/api/agent/brief', {}), draw: drawAll },
  };

  async function runCheck() {
    const check = CHECKS[mode];
    const sku = state().sku;
    const key = [mode, mode === 'all' ? '' : sku, state().stock].join('|');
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
      const text = r.engine === 'gemini' || !hasNumbers ? `<div class="ds-ans__text">${toHtml(r.analysis || '', r.engine)}</div>` : '';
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
        <div class="ds-ans__text">${toHtml(d.synthesis || '', d.synthesis_engine)}</div>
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

  // "Pongal (1.5x in 20d), Pongal (1.5x in 21d)" becomes one short sentence
  function reason(s) {
    const found = new Map([...String(s.risk_reason).replace(/^[^:]*:/, '').matchAll(/([^,(]+) \(([\d.]+)x in \d+d\)/g)].map(m => [m[1].trim(), m[2]]));
    return found.size ? `Sells more before ${[...found].map(([f, x]) => `${esc(f)} (${x} times)`).join(', ')}` : 'Low stock';
  }

  function drawAll(d) {
    const urgent = d.critical_skus || [];
    const watch = [...(d.watch_skus || [])].sort((a, b) => a.days_of_supply - b.days_of_supply);
    const row = (s, tone, tag) => `<tr><th scope="row"><button type="button" class="ds-link" data-review="${esc(s.sku_id)}">${esc(s.name)}</button></th>
      <td><span class="ds-tag ds-tag--${tone}">${tag}</span></td><td class="ds-num ds-strong">${s.days_of_supply} days</td><td class="ds-all__why">${reason(s)}</td></tr>`;
    return `
      <div class="ds-ink ds-block">
        <div class="ds-panelhead"><h2 class="ds-decision__title">${urgent.length} urgent, ${watch.length} to watch, ${d.healthy_count} fine</h2>${badge(d.engine)}</div>
        <p class="ds-lead">This quick check assumes 1,500 units in stock for every product. The Overview uses your own stock number, ${num(state().stock)}, so its days are different.</p>
        <div class="ds-actions"><button type="button" class="ds-btn ds-btn--main" data-go="overview">See the Overview</button></div>
      </div>
      <div class="ds-panel ds-tablebox">
        <table class="ds-table ds-all"><thead><tr><th scope="col">Product</th><th scope="col">Status</th><th scope="col" class="ds-num">Stock left</th><th scope="col">Why</th></tr></thead>
        <tbody>${urgent.map(s => row(s, 'risk', 'Urgent')).join('')}${watch.map(s => row(s, 'warn', 'Watch')).join('')}</tbody></table>
      </div>
      <p class="ds-note ds-undernote">Urgent: less than 20 days of stock and a festival within 45 days that lifts sales by 1.3 times or more. Watch: less than 15 days of stock.</p>`;
  }

  // ═══ SCREEN ═══
  function drawBasis() {
    const s = state();
    el('askBasis').textContent = mode === 'all' ? ''
      : `Uses ${s.dataset ? 'the sample data (not your file), ' : ''}all-India sales, 7-day delivery, 99% service level and ${num(s.stock)} units in stock.`;
  }

  function load() {
    const list = el('askSku');
    if (!list.options.length) list.innerHTML = products().map(p => `<option value="${esc(p.sku_id)}">${esc(p.name)}</option>`).join('');
    list.value = state().sku;
    el('askModes').querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    el('askPick').hidden = mode === 'all';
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
