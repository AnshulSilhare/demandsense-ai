/**
 * DemandSense AI — Interactive Tab Walkthrough Guide
 * Provides step-by-step interactive popups and guided walkthroughs for every tab.
 */
(function() {
  'use strict';

  const GUIDE_DATA = {
    overview: {
      id: 'overview',
      badge: 'Screen 1 of 5',
      title: 'Overview',
      subtitle: 'Which products run out, when, and how much to order.',
      heroIcon: '',
      overview: 'Start here. The first line gives the main answer. The table lists every product, with the most urgent at the top.',
      steps: [
        { num: '1', icon: '', badge: '', title: 'Read the headline', text: 'It counts the products that run out in the next 30 days and names the one to order first.' },
        { num: '2', icon: '', badge: '', title: 'Scan the stock bars', text: 'The blue part shows the days your stock covers. The red part shows the days without stock.' },
        { num: '3', icon: '', badge: '', title: 'Check the assumptions', text: 'The data has no stock counts, so every product starts with the same stock. Press <strong>Change</strong> to set your own stock, delivery time and service level.' },
        { num: '4', icon: '', badge: '', title: 'Open a product', text: 'Press a product name to see its forecast and the reason for the suggested order.' },
      ],
      proTip: 'All sales are generated sample data for Indian grocery and household products, not a real company.'
    },

    tab1: {
      id: 'tab1',
      badge: 'Screen 2 of 5',
      title: 'Forecast',
      subtitle: 'How much one product should sell, and what to do about it.',
      heroIcon: '',
      overview: 'The chart shows past sales in grey and the 30-day forecast in blue. The panel beside it turns the forecast into an order.',
      steps: [
        { num: '1', icon: '', badge: '', title: 'Read the chart', text: 'The shaded area is the likely range. The method expects about 19 days in 20 to fall inside it. Use the buttons to show more or less history.' },
        { num: '2', icon: '', badge: '', title: 'Read the decision', text: 'It shows how much to order and by when. The three numbers under it explain why.' },
        { num: '3', icon: '', badge: '', title: 'Check how far off it could be', text: 'Five methods were tested on the last 60 days of sales. The one with the lowest average error is used.' },
        { num: '4', icon: '', badge: '', title: 'Look deeper if you need to', text: 'The last panel has the trend, the weekly pattern and the festival settings behind the sample data.' },
      ],
      proTip: 'MAPE is the average error as a percentage of actual sales. Lower is better.'
    },

    tab3: {
      id: 'tab3',
      badge: 'Screen 3 of 5',
      title: 'Stock',
      subtitle: 'How long the stock lasts, and how much is needed.',
      heroIcon: '',
      overview: 'The top panel compares the units you have with the units you need. The chart shows the stock left each day if nothing is ordered.',
      steps: [
        { num: '1', icon: '', badge: '', title: 'Compare have and need', text: 'If stock is close to the reorder point, it is time to order. The gap up to the 30-day bar is the suggested order.' },
        { num: '2', icon: '', badge: '', title: 'Read the chart', text: 'The dashed line is the reorder point and the dotted line is safety stock. The shaded part shows the days with no stock left.' },
        { num: '3', icon: '', badge: '', title: 'See where it sells', text: 'Choose a region for its past sales, or to see the stock plan for that region only.' },
        { num: '4', icon: '', badge: '', title: 'See how much it matters', text: 'A products make up about the first 80% of sales value, B products the next 15% and C products the rest.' },
      ],
      proTip: 'Reorder point = expected sales during the delivery time + safety stock.'
    },

    tab4: {
      id: 'tab4',
      badge: 'Screen 4 of 5',
      title: 'What-if',
      subtitle: 'See what changes if demand, delivery or price changes.',
      heroIcon: '',
      overview: 'Nothing you change here is saved. Every case is compared with the current plan.',
      steps: [
        { num: '1', icon: '', badge: '', title: 'Pick a case', text: 'Monsoon delay, Diwali rush and Price cut set all the sliders for you. Current plan sets them back.' },
        { num: '2', icon: '', badge: '', title: 'Move one slider at a time', text: 'Use the minus and plus buttons for small steps. The result changes as you go.' },
        { num: '3', icon: '', badge: '', title: 'Read the result', text: 'The dark panel says when stock runs out and how much to order. The dashed line on the chart is the current plan.' },
        { num: '4', icon: '', badge: '', title: 'Compare every number', text: 'The table at the bottom shows both plans side by side.' },
      ],
      proTip: 'A price sensitivity of \u22121.2 means a price cut of 10% lifts demand by 12%.'
    },

    tab5: {
      id: 'tab5',
      badge: 'Screen 5 of 5',
      title: '🚨 AI Prescriptive Insights & Executive Briefing',
      subtitle: 'Automated purchase orders, diagnostic alert banners, and 1-click executive decision downloads.',
      heroIcon: '🚨',
      overview: 'The executive command center synthesizes all forecasting, inventory, and simulation data into clear action items and ready-to-execute purchase orders.',
      steps: [
        {
          num: '1',
          title: 'System Health Diagnostic Banner',
          icon: '🔔',
          text: 'Displays real-time status: <strong>Critical Alert (🔴 Stockout Risk Detected)</strong>, <strong>Warning (🟡 Reorder Approaching)</strong>, or <strong>Healthy (🟢 Buffer Stock Compliant)</strong>.',
          badge: 'Diagnostic Alert'
        },
        {
          num: '2',
          title: '4 AI Recommendation Cards',
          icon: '🤖',
          text: 'Structured AI advice across four operational domains: <strong>Procurement Action</strong>, <strong>Warehouse Logistics</strong>, <strong>Risk Mitigation</strong>, and <strong>Sales Opportunities</strong>.',
          badge: 'Executive Directives'
        },
        {
          num: '3',
          title: 'Automated Purchase Order (PO) Draft',
          icon: '📋',
          text: 'Auto-generates a ready-to-send purchase order with calculated PO Trigger Date, Recommended Units, Total Value in ₹ INR, and Target Supplier Delivery Date.',
          badge: 'Ready to Execute'
        },
        {
          num: '4',
          title: 'Executive PDF & CSV Downloads',
          icon: '📥',
          text: 'Export a single-page <strong>Executive PDF Brief</strong> for management meetings, or download the <strong>PO CSV Spreadsheet</strong> to import directly into your ERP/SAP system.',
          badge: '1-Click Export'
        }
      ],
      proTip: '💡 <strong>Pro Tip:</strong> Review the AI Prescriptive Insights first thing every morning to identify any SKU crossing the reorder threshold before morning supplier dispatch windows close.'
    }
  };

  let activeGuideTab = 'overview';
  let openedFrom = null;

  function el(id) { return document.getElementById(id); }
  function $$(sel) { return document.querySelectorAll(sel); }

  const WalkthroughGuide = {
    /**
     * Open the walkthrough guide popup.
     * @param {string} [tabId] - Optional specific tab ID (defaults to active dashboard tab)
     */
    open: function(tabId) {
      if (!tabId) {
        tabId = window.state?.activeTab;
      }
      activeGuideTab = GUIDE_DATA[tabId] ? tabId : 'overview';
      openedFrom = document.activeElement;

      this.render();

      const overlay = el('guideModalOverlay');
      if (overlay) {
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
        el('guideClose')?.focus();
      }
    },

    /**
     * Close the walkthrough guide popup.
     */
    close: function() {
      const overlay = el('guideModalOverlay');
      if (overlay) {
        overlay.classList.remove('active');
        document.body.style.overflow = '';
        openedFrom?.focus?.();
      }
    },

    /**
     * Switch to a specific tab guide.
     * @param {string} tabId
     */
    switchTab: function(tabId) {
      if (GUIDE_DATA[tabId]) {
        activeGuideTab = tabId;
        this.render();
      }
    },

    /**
     * Navigate to the next tab guide.
     */
    next: function() {
      const tabKeys = Object.keys(GUIDE_DATA);
      const currIdx = tabKeys.indexOf(activeGuideTab);
      const nextIdx = (currIdx + 1) % tabKeys.length;
      this.switchTab(tabKeys[nextIdx]);
    },

    /**
     * Navigate to the previous tab guide.
     */
    prev: function() {
      const tabKeys = Object.keys(GUIDE_DATA);
      const currIdx = tabKeys.indexOf(activeGuideTab);
      const prevIdx = (currIdx - 1 + tabKeys.length) % tabKeys.length;
      this.switchTab(tabKeys[prevIdx]);
    },

    /**
     * Render the guide modal contents.
     */
    render: function() {
      const data = GUIDE_DATA[activeGuideTab];
      if (!data) return;

      // Update header
      const badgeEl = el('guideTabBadge');
      if (badgeEl) badgeEl.textContent = data.badge;

      const titleEl = el('guideTitle');
      if (titleEl) titleEl.textContent = data.title;

      const subEl = el('guideSub');
      if (subEl) subEl.textContent = data.subtitle;

      // Update tab switcher buttons
      $$('.guide-tab-btn').forEach(btn => {
        const t = btn.getAttribute('data-tab');
        const isActive = t === activeGuideTab;
        btn.classList.toggle('active', isActive);
        if (isActive) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      });

      // Build body HTML
      const bodyEl = el('guideBody');
      if (bodyEl) {
        let html = `
          <div class="guide-overview-box">
            ${data.heroIcon ? `<div class="guide-overview-icon">${data.heroIcon}</div>` : ''}
            <div class="guide-overview-text">${data.overview}</div>
          </div>

          <div class="guide-steps-grid">
        `;

        data.steps.forEach(step => {
          html += `
            <div class="guide-step-card">
              <div class="guide-step-header">
                <div class="guide-step-title-row">
                  <span class="guide-step-num">${step.num}</span>
                  ${step.icon ? `<span class="guide-step-icon">${step.icon}</span>` : ''}
                  <span class="guide-step-title">${step.title}</span>
                </div>
                ${step.badge ? `<span class="guide-step-badge">${step.badge}</span>` : ''}
              </div>
              <div class="guide-step-text">${step.text}</div>
            </div>
          `;
        });

        html += `
          </div>

          <div class="guide-protip-box">
            ${data.proTip}
          </div>
        `;

        bodyEl.innerHTML = html;
      }

      // Update dots
      const dotsEl = el('guideDots');
      if (dotsEl) {
        const tabKeys = Object.keys(GUIDE_DATA);
        dotsEl.innerHTML = tabKeys.map(k => `
          <span class="guide-dot ${k === activeGuideTab ? 'active' : ''}" data-tab="${k}" title="${GUIDE_DATA[k].title}"></span>
        `).join('');

        dotsEl.querySelectorAll('.guide-dot').forEach(dot => {
          dot.addEventListener('click', (e) => {
            const t = e.target.getAttribute('data-tab');
            if (t) WalkthroughGuide.switchTab(t);
          });
        });
      }
    },

    /**
     * Initialize event listeners on DOM ready.
     */
    init: function() {
      // Toggle button in navbar
      const guideNavBtn = el('tabGuideBtn');
      if (guideNavBtn) {
        guideNavBtn.addEventListener('click', () => {
          WalkthroughGuide.open();
        });
      }

      // Close button
      const closeBtn = el('guideClose');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          WalkthroughGuide.close();
        });
      }

      // Got it button
      const gotItBtn = el('guideGotItBtn');
      if (gotItBtn) {
        gotItBtn.addEventListener('click', () => {
          // If the guide tab is different from active tab, switch dashboard to it
          WalkthroughGuide.close();
          window.DemandSenseApp?.switchTab(activeGuideTab);
        });
      }

      // Next / Prev buttons
      const nextBtn = el('guideNextBtn');
      if (nextBtn) nextBtn.addEventListener('click', () => WalkthroughGuide.next());

      const prevBtn = el('guidePrevBtn');
      if (prevBtn) prevBtn.addEventListener('click', () => WalkthroughGuide.prev());

      // Tab switcher clicks
      const tabSwitcher = el('guideTabSwitcher');
      if (tabSwitcher) {
        tabSwitcher.addEventListener('click', (e) => {
          const btn = e.target.closest('.guide-tab-btn');
          if (btn) {
            const tabId = btn.getAttribute('data-tab');
            WalkthroughGuide.switchTab(tabId);
          }
        });
      }

      // Backdrop overlay click to close
      const overlay = el('guideModalOverlay');
      if (overlay) {
        overlay.addEventListener('click', (e) => {
          if (e.target === overlay) {
            WalkthroughGuide.close();
          }
        });
      }

      // In-tab guide buttons
      document.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-walkthrough-btn');
        if (btn) {
          const t = btn.getAttribute('data-guide');
          WalkthroughGuide.open(t);
        }
      });

      // Escape key to close
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && overlay && overlay.classList.contains('active')) {
          WalkthroughGuide.close();
        }
      });
    }
  };

  window.WalkthroughGuide = WalkthroughGuide;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => WalkthroughGuide.init());
  } else {
    WalkthroughGuide.init();
  }
})();
