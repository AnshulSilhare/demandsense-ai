/**
 * DemandSense AI: Overview screen
 * Asks the forecast route once per product and lists the products by the day they run out.
 * All numbers come from the API. Nothing is calculated here except totals and sorting.
 */
window.Overview = (() => {
  'use strict';

  const AT_ONCE = 5;          // requests running together
  const REDRAW_MS = 400;
  const SLOW_MS = 5000;       // after this, explain the wait

  let run = 0;                // goes up on every load, so late answers are ignored
  let shownKey = null;
  let rows = [];

  const el = id => document.getElementById(id);
  const app = () => window.DemandSenseApp;

  function readRow(product, impact) {
    const days = impact.inventory_trajectory || [];
    const out = days.findIndex(d => d.projected_stock <= 0);
    return {
      product,
      impact,
      days,
      out,
      outDate: out >= 0 ? days[out].date : null,
      lowDate: app().orderDate(impact),
      order: impact.recommended_po_qty_units || 0,
    };
  }

  // Runs out first, then low stock, then enough stock. Products still loading go last.
  function sortRows(list) {
    const group = r => r.failed ? 4 : !r.impact ? 3 : r.outDate ? 0 : r.lowDate ? 1 : 2;
    return [...list].sort((a, b) =>
      group(a) - group(b)
      || (a.outDate || a.lowDate || '').localeCompare(b.outDate || b.lowDate || '')
      || ((a.impact?.days_of_supply ?? 0) - (b.impact?.days_of_supply ?? 0)));
  }

  function statusTag(r) {
    const { day } = app().fmt;
    if (r.failed) return '<span class="ds-tag ds-tag--wait">No answer</span>';
    if (!r.impact) return '<span class="ds-tag ds-tag--wait">Checking</span>';
    if (r.impact.current_stock_units <= 0) return '<span class="ds-tag ds-tag--risk">Out of stock</span>';
    if (r.outDate) return `<span class="ds-tag ds-tag--risk">Runs out ${day(r.outDate)}</span>`;
    if (r.lowDate) return `<span class="ds-tag ds-tag--warn">Low from ${day(r.lowDate)}</span>`;
    return '<span class="ds-tag ds-tag--ok">Enough stock</span>';
  }

  function rowHtml(r) {
    const { num, day, esc } = app().fmt;
    const ready = !!r.impact;
    const covered = ready ? (r.out < 0 ? r.days.length : r.out) : 0;
    const bar = ready
      ? `<div class="ds-cover" role="img" aria-label="Stock covers ${covered} of ${r.days.length} days"><span style="width:${covered / r.days.length * 100}%"></span></div>`
      : '<div class="ds-cover ds-cover--wait"></div>';
    const n = v => ready ? num(v) : '';
    const order = !ready ? '' : r.order > 0
      ? `<span class="ds-only-phone">Order </span><span class="ds-strong">${num(r.order)}</span><span class="ds-only-phone"> units by ${day(r.lowDate)}</span>`
      : '<span class="ds-only-phone">No order needed yet</span><span class="ds-only-wide">0</span>';
    return `<tr role="row" data-open="${esc(r.product.sku_id)}">
      <td role="cell"><button type="button" class="ds-link" data-product="${esc(r.product.sku_id)}">${esc(r.product.name)}</button></td>
      <td role="cell">${statusTag(r)}</td>
      <td role="cell" class="ds-ov-cover">${bar}</td>
      <td role="cell" class="ds-num ds-only-wide">${n(r.impact?.total_30d_forecast_units)}</td>
      <td role="cell" class="ds-num ds-only-wide ds-ov-short">${n(r.impact?.stockout_risk_units)}</td>
      <td role="cell" class="ds-num ds-ov-order">${order}</td>
      <td role="cell" class="ds-only-wide">${ready ? (r.order > 0 ? day(r.lowDate) : '<span aria-label="No date">&ndash;</span>') : ''}</td>
    </tr>`;
  }

  function drawTable() {
    const { day } = app().fmt;
    const days = rows.find(r => r.impact)?.days || [];
    const axis = days.length
      ? `<div class="ds-axis" aria-hidden="true"><span>${day(days[0].date)}</span><span>${day(days[Math.floor((days.length - 1) / 2)].date)}</span><span>${day(days[days.length - 1].date)}</span></div>`
      : '';
    // Redrawing replaces the buttons, so put the keyboard focus back where it was
    const focused = document.activeElement?.dataset?.product;
    el('ovTable').innerHTML = `<table class="ds-table ds-ovtable" role="table" aria-label="Products, most urgent first">
      <thead role="rowgroup"><tr role="row">
        <th role="columnheader">Product</th><th role="columnheader">Status</th>
        <th role="columnheader">Days covered by stock${axis}</th>
        <th role="columnheader" class="ds-num">Demand,<br>30 days</th><th role="columnheader" class="ds-num ds-ov-short">Units<br>short</th>
        <th role="columnheader" class="ds-num">Suggested<br>order</th><th role="columnheader">Order by</th>
      </tr></thead>
      <tbody role="rowgroup">${sortRows(rows).map(rowHtml).join('')}</tbody></table>`;
    if (focused) el('ovTable').querySelector(`[data-product="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  function drawFigures(done) {
    const { num } = app().fmt;
    const ok = rows.filter(r => r.impact);
    const sum = key => done && ok.length ? num(ok.reduce((t, r) => t + (r.impact[key] || 0), 0)) : '&ndash;';
    el('ovFigs').innerHTML = `
      <div><dt>units of demand expected</dt><dd>${sum('total_30d_forecast_units')}</dd></div>
      <div><dt>units short if nothing is ordered</dt><dd>${sum('stockout_risk_units')}</dd></div>
      <div><dt>units suggested to order</dt><dd>${sum('recommended_po_qty_units')}</dd></div>`;
  }

  // How many products are out of stock on each day, counted from the API's daily stock numbers
  function drawDays(done) {
    const { day } = app().fmt;
    const box = el('ovDays');
    const ok = rows.filter(r => r.impact);
    const days = ok[0]?.days || [];
    const counts = days.map((_, i) => ok.filter(r => r.days[i]?.projected_stock <= 0).length);
    const most = Math.max(0, ...counts);
    box.hidden = done && !most;
    if (box.hidden) return;
    if (!done) {
      box.innerHTML = `<p class="ds-hero__label">Products out of stock each day</p><div class="ds-days ds-days--wait" aria-hidden="true">${'<i></i>'.repeat(30)}</div>`;
      return;
    }
    const last = counts.length - 1;
    const mid = Math.floor(last / 2);
    const label = i => `On ${day(days[i].date)}, ${plural(counts[i], 'product is', 'products are')} out of stock`;
    const summary = `Without new orders, ${plural(counts[last], 'product is', 'products are')} out of stock by ${day(days[last].date)}`;
    box.innerHTML = `<p class="ds-hero__label" id="ovDaysText">${summary}</p>
      <div class="ds-days" role="img" aria-label="Column chart of products out of stock each day. ${label(0)}. ${label(mid)}. ${label(last)}.">
        ${counts.map((n, i) => `<i data-day="${i}"${n ? '' : ' class="is-none"'}><b style="height:${n / most * 100}%"></b></i>`).join('')}
      </div>
      <div class="ds-axis" aria-hidden="true"><span>${day(days[0].date)}</span><span>${day(days[mid].date)}</span><span>${day(days[last].date)}</span></div>`;
    const bars = box.querySelector('.ds-days');
    bars.addEventListener('pointerover', e => {
      const bar = e.target.closest('[data-day]');
      if (bar) el('ovDaysText').textContent = label(+bar.dataset.day);
    });
    bars.addEventListener('pointerleave', () => { el('ovDaysText').textContent = summary; });
  }

  function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

  function drawHeadline() {
    const { num, day } = app().fmt;
    const ok = rows.filter(r => r.impact);
    const failed = rows.length - ok.length;
    const sorted = sortRows(ok);
    const out = sorted.filter(r => r.outDate);
    const low = sorted.filter(r => !r.outDate && r.lowDate);
    const nDays = ok[0]?.days.length || 30;
    const first = sorted[0];
    let title, lead;

    if (out.length) {
      const now = first.lowDate === first.days[0].date;
      title = `${out.length} of ${plural(ok.length, 'product runs', 'products run')} out in the next ${nDays} days`;
      if (ok.length === 1) title = `${first.product.name} runs out in the next ${nDays} days`;
      else if (out.length === 1) title = `1 of ${ok.length} products runs out in the next ${nDays} days`;
      lead = `Start with ${first.product.name}. Stock runs out on ${day(first.outDate)}. Order ${num(first.order)} units ${now ? 'now' : `by ${day(first.lowDate)}`}.`;
    } else {
      title = ok.length === 1 ? `${first.product.name} has enough stock for the next ${nDays} days` : `${ok.length === 2 ? 'Both' : `All ${ok.length}`} products have enough stock for the next ${nDays} days`;
      lead = low.length
        ? `${plural(low.length, 'product falls', 'products fall')} to the reorder point in that time. The first is ${low[0].product.name} on ${day(low[0].lowDate)}.`
        : 'No orders are needed yet.';
    }
    el('ovTitle').textContent = title;
    el('ovLead').textContent = lead;
    el('ovStatus').textContent = `${title}. ${lead}`;

    el('ovFirst').hidden = !out.length;
    el('ovFirst').dataset.product = first.product.sku_id;

    el('ovProblem').hidden = !failed;
    if (failed) {
      el('ovProblem').innerHTML = `<h2 class="ds-h2">${plural(failed, 'product is', 'products are')} missing from this list</h2>
        <p>The server gave no forecast for ${failed === 1 ? 'it' : 'them'}. The totals below leave ${failed === 1 ? 'it' : 'them'} out.</p>
        <button type="button" class="ds-btn" data-retry>Try again</button>`;
    }
  }

  function drawFailure() {
    el('ovTitle').textContent = 'The server did not answer';
    el('ovLead').textContent = '';
    el('ovStatus').textContent = 'The server did not answer.';
    el('ovBody').hidden = el('ovDays').hidden = el('ovFigs').hidden = el('ovFirst').hidden = true;
    el('ovProblem').hidden = false;
    el('ovProblem').innerHTML = `<h2 class="ds-h2">No forecasts to show yet</h2>
      <p>The free server sleeps when nobody is using it, and waking it can take about a minute. Wait a moment, then try again.</p>
      <button type="button" class="ds-btn ds-btn--main" data-retry>Try again</button>`;
  }

  async function load({ force = false } = {}) {
    const a = app();
    const key = a.settingsKey();
    if (!force && key === shownKey) return;
    shownKey = key;
    const mine = ++run;
    const products = a.products();
    rows = products.map(product => ({ product }));

    el('ovBody').hidden = el('ovFigs').hidden = false;
    el('ovProblem').hidden = el('ovFirst').hidden = true;
    el('ovTitle').textContent = `Checking stock for ${plural(products.length, 'product', 'products')}`;
    el('ovLead').textContent = a.state.dataset
      ? 'Forecasts for your own file are worked out from scratch, so each product can take a while.'
      : 'This usually takes a few seconds.';
    drawFigures(false);
    drawDays(false);
    drawTable();

    const started = Date.now();
    let checked = 0;
    const tick = setInterval(() => {
      if (mine !== run) return clearInterval(tick);
      if (checked) {
        el('ovLead').textContent = `${checked} of ${products.length} checked.`;
        drawTable();
      } else if (Date.now() - started > SLOW_MS && !a.state.dataset) {
        el('ovLead').textContent = 'Still waiting. The free server sleeps when nobody is using it, and waking it can take about a minute.';
      }
    }, REDRAW_MS);

    // A file of your own needs real model training on a small server, so go one product at a time.
    const queue = rows.map((_, i) => i);
    const worker = async () => {
      while (queue.length && mine === run) {
        const i = queue.shift();
        try {
          const data = await a.getForecast(products[i].sku_id);
          if (mine === run) rows[i] = readRow(products[i], data.impact_data);
        } catch (e) {
          if (mine === run) rows[i] = { product: products[i], failed: true };
        }
        checked++;
      }
    };
    await Promise.all(Array.from({ length: a.state.dataset ? 1 : AT_ONCE }, worker));
    clearInterval(tick);
    if (mine !== run) return;

    if (!rows.some(r => r.impact)) {
      shownKey = null;
      drawFailure();
      return;
    }
    if (rows.some(r => r.failed)) shownKey = null;   // so coming back tries again
    drawTable();
    drawFigures(true);
    drawDays(true);
    drawHeadline();
    a.suggestProduct(sortRows(rows)[0].product.sku_id);
  }

  document.addEventListener('click', e => {
    const link = e.target.closest('#overview [data-product]');
    if (link) return app().openProduct(link.dataset.product);
    // A click anywhere on the row does the same as the product name
    const row = e.target.closest('#ovTable [data-open]');
    if (row && !String(window.getSelection())) return app().openProduct(row.dataset.open);
    if (e.target.closest('#ovProblem [data-retry]')) load({ force: true });
  });

  return { load, stop() { run++; shownKey = null; } };
})();
