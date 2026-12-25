(function() {
  let openedFrom = null;
  let paused = [];   // the rest of the page, switched off while the panel is open

  const DetailDrawer = {
    open(title, contentHTML) {
      openedFrom = document.activeElement;
      paused = [...document.body.children].filter(x => x.id !== 'drawerOverlay' && !x.inert);
      paused.forEach(x => { x.inert = true; });
      const drawerTitle = document.getElementById('drawerTitle');
      const drawerBody = document.getElementById('drawerBody');
      const drawerOverlay = document.getElementById('drawerOverlay');
      const detailDrawer = document.getElementById('detailDrawer');
      const drawerClose = document.getElementById('drawerClose');

      if (drawerTitle) drawerTitle.textContent = title;
      if (drawerBody) drawerBody.innerHTML = contentHTML;
      
      if (drawerOverlay) drawerOverlay.classList.add('open');
      if (detailDrawer) { detailDrawer.classList.add('open'); detailDrawer.inert = false; }
      
      document.body.style.overflow = 'hidden';
      
      if (drawerClose) drawerClose.focus();
    },

    close() {
      const drawerOverlay = document.getElementById('drawerOverlay');
      const detailDrawer = document.getElementById('detailDrawer');
      const drawerBody = document.getElementById('drawerBody');

      if (drawerOverlay) drawerOverlay.classList.remove('open');
      if (detailDrawer) { detailDrawer.classList.remove('open'); detailDrawer.inert = true; }
      paused.forEach(x => { x.inert = false; });
      paused = [];
      openedFrom?.focus?.({ preventScroll: true });
      
      document.body.style.overflow = '';

      // Empty it once it has faded out, unless it was opened again in the meantime
      setTimeout(() => {
        if (drawerBody && !drawerOverlay?.classList.contains('open')) drawerBody.innerHTML = '';
      }, 350);
    },

    buildMetricTable(rows) {
      if (!rows || !rows.length) return '';
      const tableRows = rows.map(row => `
        <tr>
          <th scope="row">${row.label}</th>
          <td class="ds-num ds-strong">${row.value}${row.unit || ''}</td>
        </tr>
      `).join('');
      
      return `
        <table class="ds-table ds-metrics">
          ${tableRows}
        </table>
      `;
    }
  };

  window.DetailDrawer = DetailDrawer;

  document.addEventListener('DOMContentLoaded', () => {
    const drawerClose = document.getElementById('drawerClose');
    const drawerOverlay = document.getElementById('drawerOverlay');

    if (drawerClose) {
      drawerClose.addEventListener('click', () => {
        DetailDrawer.close();
      });
    }

    if (drawerOverlay) {
      drawerOverlay.addEventListener('click', (e) => {
        if (e.target === drawerOverlay) {
          DetailDrawer.close();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerOverlay && drawerOverlay.classList.contains('open')) {
        DetailDrawer.close();
      }
    });
  });
})();
