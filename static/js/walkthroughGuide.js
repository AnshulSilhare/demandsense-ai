/**
 * DemandSense AI: guide
 * =====================
 * Four short steps for each screen, shown in the side panel.
 */
(() => {
  'use strict';

  const GUIDE = {
    overview: {
      title: 'Overview',
      about: 'Start here. The first line gives the main answer. The table lists every product, with the most urgent at the top.',
      steps: [
        ['Read the headline', 'It counts the products that run out in the next 30 days and names the one to order first.'],
        ['Scan the stock bars', 'The blue part shows the days your stock covers. The red part shows the days without stock.'],
        ['Check the assumptions', 'The data has no stock counts, so every product starts with the same stock. Press <strong>Change</strong> to set your own stock, delivery time and service level.'],
        ['Open a product', 'Press a product name to see its forecast and the reason for the suggested order.'],
      ],
      tip: 'All sales are generated sample data for Indian grocery and household products, not a real company.',
    },
    tab1: {
      title: 'Forecast',
      about: 'The chart shows past sales in grey and the 30-day forecast in blue. The panel beside it turns the forecast into an order.',
      steps: [
        ['Read the chart', 'The shaded area is the likely range. The method expects about 19 days in 20 to fall inside it. Use the buttons to show more or less history.'],
        ['Read the decision', 'It shows how much to order and by when. The three numbers under it explain why.'],
        ['Check how far off it could be', 'Five methods were tested on the last 60 days of sales. The one with the lowest average error is used.'],
        ['Look deeper if you need to', 'The last panel has the trend, the weekly pattern and the festival settings behind the sample data.'],
      ],
      tip: 'MAPE is the average error as a percentage of actual sales. Lower is better.',
    },
    tab3: {
      title: 'Stock',
      about: 'The top panel compares the units you have with the units you need. The chart shows the stock left each day if nothing is ordered.',
      steps: [
        ['Compare have and need', 'If stock is close to the reorder point, it is time to order. The gap up to the 30-day bar is the suggested order.'],
        ['Read the chart', 'The dashed line is the reorder point and the dotted line is safety stock. The shaded part shows the days with no stock left.'],
        ['See where it sells', 'Choose a region for its past sales, or to see the stock plan for that region only.'],
        ['See how much it matters', 'A products make up about the first 80% of sales value, B products the next 15% and C products the rest.'],
      ],
      tip: 'Reorder point = expected sales during the delivery time + safety stock.',
    },
    tab4: {
      title: 'What-if',
      about: 'Nothing you change here is saved. Every case is compared with the current plan.',
      steps: [
        ['Pick a case', 'Monsoon delay, Diwali rush and Price cut set all the sliders for you. Current plan sets them back.'],
        ['Move one slider at a time', 'Use the minus and plus buttons for small steps. The result changes as you go.'],
        ['Read the result', 'The blue panel says when stock runs out and how much to order. The dashed line on the chart is the current plan.'],
        ['Compare every number', 'The table at the bottom shows both plans side by side.'],
      ],
      tip: 'A price sensitivity of \u22121.2 means a price cut of 10% lifts demand by 12%.',
    },
    tab5: {
      title: 'Order',
      about: 'The blue panel is the decision: how much to order, when, and what it is worth.',
      steps: [
        ['Check the draft order', 'The white sheet holds the same fields as the CSV file. It is a draft. Nothing is sent to a supplier.'],
        ['Check the dates', 'See if the delivery arrives before stock runs out.'],
        ['Follow the sum', 'Expected sales plus safety stock, minus the units you have, gives the order.'],
        ['Save the files', 'The CSV holds the order line. The PDF is a one-page summary to share.'],
      ],
      tip: 'The label on the written summary says whether Gemini or fixed rules wrote it. The order itself is always calculated.',
    },
    tab6: {
      title: 'Ask',
      about: 'Ask in your own words, or run a ready-made check.',
      steps: [
        ['Choose a product', 'Questions are about this product unless you name another one.'],
        ['Ask a question', 'Try one of the ready-made questions first. Each answer has a button to the screen with the details.'],
        ['Check the source', 'Open <strong>Where the numbers come from</strong> to see which numbers an answer used.'],
        ['Run a check', 'Product review, Compare cases and All products need no typing.'],
      ],
      tip: 'If Gemini is not available, fixed rules answer. They know stock, orders, expected sales, what-if cases, comparisons and festivals.',
    },
  };

  let shown = 'overview';

  const body = () => {
    const g = GUIDE[shown];
    const here = window.state?.activeTab === shown;
    return `
      <div class="ds-guidenav" role="group" aria-label="Choose a screen">${Object.entries(GUIDE)
        .map(([id, x]) => `<button type="button" data-guide="${id}" aria-pressed="${id === shown}">${x.title}</button>`).join('')}</div>
      <div id="guideText" aria-live="polite">
        <p>${g.about}</p>
        <ol class="ds-guide">${g.steps.map(([title, text]) => `<li><strong>${title}</strong><p>${text}</p></li>`).join('')}</ol>
        <p class="ds-hint">${g.tip}</p>
      </div>
      <button type="button" class="ds-btn ds-btn--main" data-guide-done>${here ? 'Close the guide' : `Open ${g.title}`}</button>`;
  };

  function open() {
    shown = GUIDE[window.state?.activeTab] ? window.state.activeTab : 'overview';
    window.DetailDrawer.open('Guide', body());
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('tabGuideBtn').addEventListener('click', open);
    const box = document.getElementById('drawerBody');
    box.addEventListener('click', e => {
      const btn = e.target.closest('[data-guide], [data-guide-done]');
      if (!btn) return;
      if (btn.dataset.guide) {
        shown = btn.dataset.guide;
        box.innerHTML = body();
        box.querySelector(`[data-guide="${shown}"]`).focus();
      } else {
        window.DetailDrawer.close();
        window.DemandSenseApp.switchTab(shown);
      }
    });
  });
})();
