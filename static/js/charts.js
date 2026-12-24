/**
 * DemandSense AI — Apache ECharts Chart Builders
 * ================================================
 * One builder function per chart. Each uses ChartTheme.init() to create
 * an ECharts instance and ChartTheme.setOption() to configure it.
 *
 * All charts use transparent backgrounds and adapt to the current theme.
 * Click handlers open the shared DetailDrawer for drill-down.
 */

const Charts = (() => {
  'use strict';

  /** Get current theme colors from ChartTheme */
  function _c() {
    return window.ChartTheme ? ChartTheme.getColors() : {
      text: '#0f172a', text2: '#475569', text3: '#94a3b8',
      border: 'rgba(15,23,42,.08)', border2: 'rgba(15,23,42,.15)',
      accent: '#1e3a5f', accentTitle: '#1d4ed8', accent2: '#0d9488',
      teal: '#0d9488', amber: '#d97706', green: '#16a34a', red: '#dc2626',
      surface: '#ffffff', bg: '#f8fafc', bg3: '#f1f5f9',
      glassBg: 'rgba(255,255,255,.08)', glassBorder: 'rgba(15,23,42,.08)',
      displayFont: "'Syne', sans-serif", bodyFont: "'DM Sans', sans-serif",
      monoFont: "'JetBrains Mono', monospace",
    };
  }

  function _isDark() { return document.body.classList.contains('dark'); }
  function _isMobile() { return window.innerWidth < 768; }

  /** Format large numbers compactly */
  function _fmt(v) {
    if (v == null) return '—';
    if (Math.abs(v) >= 1e7) return '₹' + (v / 1e7).toFixed(2) + 'Cr';
    if (Math.abs(v) >= 1e5) return '₹' + (v / 1e5).toFixed(1) + 'L';
    if (Math.abs(v) >= 1000) return v.toLocaleString('en-IN');
    return v.toFixed?.(1) ?? String(v);
  }

  // ═══ 1. DAILY SALES AND FORECAST ═══
  // The range is drawn as an invisible line at the low end plus a filled gap up to the high end.
  function heroChart(containerId, history, forecast, showRange) {
    const c = _c();
    const phone = _isMobile();
    const gap = new Array(history.length).fill(null);
    const dates = [...history.map(d => d.date), ...forecast.map(d => d.date)];
    const units = v => Math.round(v).toLocaleString('en-IN');
    const day = iso => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

    const series = [{
      name: 'Past sales', type: 'line', symbol: 'none', data: history.map(d => d.units_sold),
      lineStyle: { color: c.past, width: 1.6 }, itemStyle: { color: c.past }, z: 2,
    }];

    if (showRange) {
      const hidden = { type: 'line', symbol: 'none', stack: 'range', lineStyle: { opacity: 0 }, silent: true, z: 1 };
      series.push({ ...hidden, name: 'Low', data: [...gap, ...forecast.map(d => d.lower_bound)] });
      series.push({
        ...hidden, name: 'High', data: [...gap, ...forecast.map(d => d.upper_bound - d.lower_bound)],
        areaStyle: { color: c.accent, opacity: 0.18 },
      });
    }

    series.push({
      name: 'Forecast', type: 'line', symbol: 'none', data: [...gap, ...forecast.map(d => d.predicted_units)],
      lineStyle: { color: c.accent, width: 2.4 }, itemStyle: { color: c.accent }, z: 3,
      markLine: {
        silent: true, symbol: 'none',
        data: [{ xAxis: forecast[0].date }],
        lineStyle: { color: c.text2, type: 'dashed', width: 1 },
        label: { formatter: 'Forecast starts', position: 'end', align: 'right', padding: [0, 0, 0, 0], fontSize: 13, fontWeight: 600, fontFamily: c.bodyFont, color: c.text },
      },
    });

    const byDate = new Map([...history, ...forecast].map(d => [d.date, d]));
    const firsts = dates.filter(d => d.endsWith('-01'));
    const step = Math.max(1, Math.ceil(firsts.length / (phone ? 4 : 9)));
    const ticks = new Set(firsts.filter((_, i) => (firsts.length - 1 - i) % step === 0));
    const long = dates.length > 400;

    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, {
      tooltip: {
        trigger: 'axis', confine: true, axisPointer: { type: 'line', lineStyle: { color: c.text2, width: 1 } },
        formatter: ps => {
          const d = byDate.get(ps[0].axisValue);
          if (d.units_sold != null) return `<b>${day(d.date)}</b><br>Sold ${units(d.units_sold)} units`;
          return `<b>${day(d.date)}</b><br>Forecast ${units(d.predicted_units)} units`
            + (showRange ? `<br>Likely range ${units(d.lower_bound)} to ${units(d.upper_bound)}` : '');
        },
      },
      grid: { left: 0, right: phone ? 8 : 16, top: 32, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category', data: dates, boundaryGap: false,
        axisTick: { show: false }, axisLine: { lineStyle: { color: c.border } },
        axisLabel: {
          interval: (i, v) => ticks.has(v), hideOverlap: true, fontSize: 13, fontFamily: c.bodyFont, color: c.text2,
          formatter: v => new Date(v).toLocaleDateString('en-IN', long ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }),
        },
      },
      yAxis: {
        type: 'value', min: 0, splitNumber: 4, name: 'Units a day',
        nameTextStyle: { align: 'left', fontSize: 13, fontFamily: c.bodyFont, color: c.text2 }, nameGap: 14,
        axisLabel: { fontSize: 13, fontFamily: c.bodyFont, color: c.text2, formatter: units },
        splitLine: { lineStyle: { color: c.border } },
      },
      series,
      animation: false,
    });
  }

  // ═══ 2. DECOMPOSITION (3 linked charts) ═══
  function decompChart(trendId, seasonalId, residualId, dates, trend, seasonal, residual) {
    const c = _c();

    const baseOpts = (title, data, color, chartType, showSlider = false) => ({
      grid: { left: 0, right: 16, top: 32, bottom: 4, containLabel: true },
      title: { text: title, left: 4, top: 2, textStyle: { fontSize: 13, fontWeight: 600, color: c.text, fontFamily: c.bodyFont } },
      tooltip: { trigger: 'axis', axisPointer: { type: 'line' }, valueFormatter: v => Math.round(v).toLocaleString('en-IN') },
      xAxis: {
        type: 'category', data: dates, boundaryGap: chartType === 'bar',
        axisLabel: {
          show: showSlider,
          fontSize: 12, fontFamily: c.bodyFont, color: c.text2,
          formatter: v => { const d = new Date(v); return d.toLocaleDateString('en-IN', {month:'short', day:'numeric'}); }
        },
        axisLine: { lineStyle: { color: c.border } },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value', axisLabel: { fontSize: 12, fontFamily: c.bodyFont, color: c.text2 },
        axisLine: { show: false }, splitLine: { lineStyle: { color: c.border, type: 'dashed' } },
      },
      series: [{
        type: chartType || 'line', data, symbol: 'none',
        lineStyle: chartType !== 'bar' ? { color, width: 2 } : undefined,
        itemStyle: { color },
              }],
      animation: false,
    });

    const trendOpts = baseOpts('Trend', trend, c.accent, 'line', false);
    const seasonalOpts = baseOpts('Weekly pattern', seasonal, c.accent, 'line', false);
    seasonalOpts.series[0].markLine = {
      silent: true, symbol: 'none',
      data: [{ yAxis: 0, lineStyle: { color: c.text2, type: 'dotted', width: 1 } }],
    };

    const residualOpts = baseOpts('Not explained by either', residual, c.past, 'bar', true);
    residualOpts.series[0].markLine = {
      silent: true, symbol: 'none',
      data: [{ yAxis: 0, lineStyle: { color: c.text2, type: 'dotted', width: 1 } }],
    };

    ChartTheme.init(trendId);
    ChartTheme.setOption(trendId, trendOpts);

    ChartTheme.init(seasonalId);
    ChartTheme.setOption(seasonalId, seasonalOpts);

    ChartTheme.init(residualId);
    ChartTheme.setOption(residualId, residualOpts);

    // Link all 3 charts for synchronized crosshair
    const t = ChartTheme.getInstance(trendId);
    const s = ChartTheme.getInstance(seasonalId);
    const r = ChartTheme.getInstance(residualId);
    if (t && s && r) {
      echarts.connect([t, s, r]);
    }
  }

  // ═══ 3. WHAT THE XGBOOST METHOD LOOKS AT ═══
  const DRIVER_NAMES = {
    lag_1: 'Sales the day before', lag_7: 'Sales 7 days before', lag_14: 'Sales 14 days before', lag_28: 'Sales 28 days before',
    rolling_mean_7: 'Average of last 7 days', rolling_mean_14: 'Average of last 14 days', rolling_mean_30: 'Average of last 30 days',
    rolling_std_7: 'Ups and downs, last 7 days', is_weekend: 'Weekend', day_of_week: 'Day of the week', day_of_month: 'Day of the month',
    week_of_year: 'Week of the year', month: 'Month', quarter: 'Quarter', is_month_start: 'Start of the month', is_month_end: 'End of the month',
    is_salary_window: 'Days around payday', is_monsoon: 'Monsoon', is_winter: 'Winter', is_summer: 'Summer', is_wedding_season: 'Wedding season',
    is_any_festival_period: 'Festival period', days_to_nearest_festival: 'Days to nearest festival',
  };

  function featureImportanceChart(containerId, features) {
    const c = _c();
    if (!features || !features.length) {
      ChartTheme.dispose(containerId);
      document.getElementById(containerId).innerHTML = '<p class="ds-chart__msg">There is not enough data to work this out.</p>';
      return;
    }
    const rows = [...features].sort((a, b) => a.importance - b.importance);
    const text = { fontSize: 13, fontFamily: c.bodyFont, color: c.text };

    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, {
      grid: { left: 0, right: 48, top: 8, bottom: 8, containLabel: true },
      xAxis: { type: 'value', show: false },
      yAxis: {
        type: 'category', data: rows.map(f => DRIVER_NAMES[f.name] || f.name.replace(/_/g, ' ')),
        axisLabel: text, axisLine: { show: false }, axisTick: { show: false },
      },
      series: [{
        type: 'bar', data: rows.map(f => f.pct), barWidth: 16, silent: true,
        itemStyle: { color: c.accent, borderRadius: [0, 3, 3, 0] },
        label: { show: true, position: 'right', formatter: '{c}%', ...text },
      }],
      animation: false,
    });
  }

  // ═══ 7. INVENTORY TRAJECTORY ═══
  function inventoryChart(containerId, trajectory, safetyStock, rop) {
    const c = _c();
    const isMobile = _isMobile();
    const dates = trajectory.map(d => d.date);
    const stock = trajectory.map(d => d.projected_stock);
    const maxStock = Math.max(...stock) * 1.15;

    // Find stockout point
    const stockoutIdx = stock.findIndex(s => s <= 0);
    const markPoints = [];
    if (stockoutIdx >= 0) {
      markPoints.push({
        coord: [dates[stockoutIdx], 0],
        value: '⚠ STOCKOUT',
        symbolSize: 50,
        symbol: 'pin',
        itemStyle: { color: c.red },
        label: { color: '#fff', fontSize: 9, fontFamily: c.monoFont },
      });
    }

    const markLineData = [];
    if (rop > 0) {
      markLineData.push({
        yAxis: rop, name: 'Reorder Point',
        lineStyle: { color: c.red, type: 'dashed', width: 1.5 },
        label: { formatter: 'ROP: {c}', fontSize: 10, fontFamily: c.monoFont, color: c.red, position: 'insideEndTop' },
      });
    }
    if (safetyStock > 0) {
      markLineData.push({
        yAxis: safetyStock, name: 'Safety Stock',
        lineStyle: { color: c.amber, type: 'dotted', width: 1.5 },
        label: { formatter: 'SS: {c}', fontSize: 10, fontFamily: c.monoFont, color: c.amber, position: 'insideEndTop' },
      });
    }

    // markArea for risk zones
    const markAreaData = [];
    if (safetyStock > 0) {
      markAreaData.push([
        { yAxis: 0, itemStyle: { color: 'rgba(220,38,38,0.06)' } },
        { yAxis: safetyStock }
      ]);
    }
    if (safetyStock > 0 && rop > 0) {
      markAreaData.push([
        { yAxis: safetyStock, itemStyle: { color: 'rgba(217,119,6,0.06)' } },
        { yAxis: rop }
      ]);
    }
    if (rop > 0) {
      markAreaData.push([
        { yAxis: rop, itemStyle: { color: 'rgba(22,163,74,0.04)' } },
        { yAxis: maxStock }
      ]);
    }

    const option = {
      grid: { left: isMobile ? 42 : 56, right: isMobile ? 14 : 24, top: 16, bottom: 56, containLabel: false },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'cross' },
        formatter: params => {
          const p = params[0];
          return `<b>${p.name}</b><br/>Stock: ${p.value?.toLocaleString()} units`;
        },
      },
      dataZoom: [
        { type: 'inside', xAxisIndex: 0 },
        { type: 'slider', xAxisIndex: 0, height: isMobile ? 18 : 20, bottom: 4, borderColor: c.border,
          fillerColor: c.teal + '18', handleStyle: { color: c.teal },
        },
      ],
      xAxis: {
        type: 'category', data: dates, boundaryGap: false,
        axisLabel: { fontSize: isMobile ? 9 : 10, fontFamily: c.monoFont, color: c.text3,
          formatter: v => { const d = new Date(v); return d.toLocaleDateString('en-IN', {month:'short', day:'numeric'}); }
        },
        axisLine: { lineStyle: { color: c.border } },
      },
      yAxis: {
        type: 'value', max: maxStock,
        axisLabel: { fontSize: isMobile ? 9 : 10, fontFamily: c.monoFont, color: c.text3, formatter: v => v >= 1000 ? (v/1000).toFixed(0)+'K' : v },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: c.border, type: 'dashed' } },
      },
      series: [{
        type: 'line', data: stock, smooth: true, symbolSize: 4,
        lineStyle: { color: c.accent, width: 2.5 },
        itemStyle: { color: c.accent },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: c.accent + '18' }, { offset: 1, color: c.accent + '02' }]
        }},
        markLine: markLineData.length ? { silent: true, symbol: 'none', data: markLineData } : undefined,
        markPoint: markPoints.length ? { data: markPoints } : undefined,
        markArea: markAreaData.length ? { silent: true, data: markAreaData } : undefined,
      }],
      animationDuration: 800,
    };

    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, option);
  }

  // ═══ 9. ABC TREEMAP ═══
  function abcTreemap(containerId, abcData) {
    const c = _c();
    if (!abcData || !abcData.length) {
      ChartTheme.init(containerId);
      ChartTheme.setOption(containerId, { title: { text: 'No ABC data', left: 'center', top: 'center', textStyle: { color: c.text3 } } });
      return;
    }

    // Reshape flat table into hierarchical treemap data
    const classes = { A: [], B: [], C: [] };
    const classColors = { A: c.teal, B: c.amber, C: c.text3 };
    abcData.forEach(row => {
      const cls = row.abc_class || 'C';
      if (classes[cls]) {
        classes[cls].push({
          name: row.sku_name || row.sku_id,
          value: row.revenue_inr || 0,
          _raw: row,
        });
      }
    });

    const treeData = Object.entries(classes)
      .filter(([, items]) => items.length > 0)
      .map(([cls, items]) => ({
        name: `Class ${cls}`,
        itemStyle: { color: classColors[cls], borderColor: c.bg3, borderWidth: 2 },
        children: items.map(item => ({
          name: item.name,
          value: item.value,
          _raw: item._raw,
          itemStyle: { color: classColors[cls], borderColor: c.bg3, borderWidth: 1 },
        })),
      }));

    const option = {
      backgroundColor: 'transparent',
      tooltip: {
        formatter: params => {
          if (params.data?.children) {
            const total = params.data.children.reduce((s, c) => s + c.value, 0);
            return `<b>${params.data.name}</b><br/>${params.data.children.length} SKUs<br/>Revenue: ₹${(total/1e5).toFixed(1)}L`;
          }
          return `<b>${params.data.name}</b><br/>Revenue: ₹${(params.data.value/1e5).toFixed(1)}L<br/>Pareto Class: ${params.data._raw?.abc_class || '—'}`;
        },
      },
      series: [{
        type: 'treemap',
        data: treeData,
        roam: false,
        nodeClick: 'zoomToNode',
        breadcrumb: {
          show: true, left: 12, bottom: 8,
          itemStyle: { textStyle: { fontSize: 11, fontFamily: c.bodyFont, color: c.text } },
        },
        label: {
          show: true,
          formatter: '{b}',
          fontSize: 11,
          fontFamily: c.bodyFont,
          color: '#ffffff',
        },
        upperLabel: {
          show: true, height: 26,
          formatter: p => `${p.name} (${p.data?.children?.length || 0} SKUs)`,
          fontSize: 12, fontWeight: 700, fontFamily: c.displayFont,
          color: '#ffffff',
        },
        levels: [
          { itemStyle: { borderWidth: 2, borderColor: c.surface, gapWidth: 2 } },
          { itemStyle: { borderWidth: 1, borderColor: c.surface, gapWidth: 1 } },
        ],
      }],
      animationDuration: 800,
    };

    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, option);

    // Click on leaf SKU → open drawer with detail
    const inst = ChartTheme.getInstance(containerId);
    if (inst) {
      inst.on('click', params => {
        const raw = params.data?._raw;
        if (!raw) return; // clicked a category node, not a leaf
        DetailDrawer.open(`SKU: ${raw.sku_name || raw.sku_id}`, DetailDrawer.buildMetricTable([
          { label: 'SKU ID', value: raw.sku_id },
          { label: 'Revenue', value: '₹' + (raw.revenue_inr / 1e5).toFixed(1) + 'L', highlight: true },
          { label: 'Cumulative Revenue', value: raw.cum_pct ? raw.cum_pct.toFixed(1) + '%' : '—' },
          { label: 'ABC Class', value: raw.abc_class },
        ]));
      });
    }
  }

  // ═══ 10. REGIONAL MAP (Scatter-based) ═══
  function mapChart(containerId, regions) {
    const c = _c();
    if (!regions || !regions.length) {
      ChartTheme.init(containerId);
      ChartTheme.setOption(containerId, { title: { text: 'No regional data', left: 'center', top: 'center', textStyle: { color: c.text3 } } });
      return;
    }

    const maxRev = Math.max(...regions.map(r => r.total_revenue));
    const maxUnits = Math.max(...regions.map(r => r.total_units));

    // Using scatter on a value-based coordinate (lat/lon mapped to x/y)
    // Since ECharts geo requires registered maps, use a clean scatter layout
    const option = {
      grid: { left: 48, right: 24, top: 24, bottom: 40, containLabel: false },
      tooltip: {
        trigger: 'item',
        formatter: p => `<b>${p.data._name}</b><br/>Revenue: ₹${(p.data._rev/1e5).toFixed(1)}L<br/>Units: ${p.data._units.toLocaleString()}`,
      },
      xAxis: {
        type: 'value', name: 'Longitude', min: 68, max: 98,
        axisLabel: { fontSize: 9, fontFamily: c.monoFont, color: c.text3 },
        splitLine: { lineStyle: { color: c.border, type: 'dashed' } },
        nameTextStyle: { fontSize: 10, color: c.text3 },
      },
      yAxis: {
        type: 'value', name: 'Latitude', min: 6, max: 38,
        axisLabel: { fontSize: 9, fontFamily: c.monoFont, color: c.text3 },
        splitLine: { lineStyle: { color: c.border, type: 'dashed' } },
        nameTextStyle: { fontSize: 10, color: c.text3 },
      },
      series: [{
        type: 'scatter',
        data: regions.map(r => ({
          value: [r.lon, r.lat],
          symbolSize: 12 + (r.total_revenue / maxRev) * 36,
          _name: r.region_name, _rev: r.total_revenue, _units: r.total_units,
          itemStyle: {
            color: c.accent,
            opacity: 0.7 + (r.total_revenue / maxRev) * 0.3,
          },
          label: {
            show: true, formatter: r.region_name,
            position: 'right', fontSize: 10, fontFamily: c.bodyFont, color: c.text2,
          },
        })),
        emphasis: {
          itemStyle: { borderColor: c.teal, borderWidth: 3, shadowBlur: 10, shadowColor: c.teal + '40' },
        },
      }],
      animationDuration: 800,
    };

    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, option);

    // Click → open drawer with region detail
    const inst = ChartTheme.getInstance(containerId);
    if (inst) {
      inst.on('click', params => {
        if (params.componentType !== 'series') return;
        const d = params.data;
        if (!d) return;
        DetailDrawer.open(`Region: ${d._name}`, DetailDrawer.buildMetricTable([
          { label: 'Total Revenue', value: '₹' + (d._rev / 1e5).toFixed(1) + 'L', highlight: true },
          { label: 'Total Units', value: d._units.toLocaleString() },
          { label: 'Revenue Share', value: ((d._rev / regions.reduce((s, r) => s + r.total_revenue, 0)) * 100).toFixed(1) + '%' },
          { label: 'Coordinates', value: `${d.value[1].toFixed(2)}°N, ${d.value[0].toFixed(2)}°E` },
        ]));
      });
    }
  }

  // ═══ 11. SCENARIO SIMULATOR (setOption merge for morphing) ═══
  function simChart(containerId, baseTraj, simTraj, baseSS, simSS, simRop, merge) {
    const c = _c();
    const isMobile = _isMobile();
    const baseDates = (baseTraj || []).map(d => d.date);
    const baseStock = (baseTraj || []).map(d => d.projected_stock);
    const simDates = (simTraj || []).map(d => d.date);
    const simStock = (simTraj || []).map(d => d.projected_stock);
    const allDates = baseDates.length >= simDates.length ? baseDates : simDates;

    const markLineData = [];
    if (baseSS > 0) {
      markLineData.push({
        yAxis: baseSS, name: 'Base SS',
        lineStyle: { color: c.amber, type: 'dotted', width: 1 },
        label: { formatter: 'Base SS', fontSize: 9, color: c.amber, position: 'insideEndTop' },
      });
    }
    if (simSS > 0 && simSS !== baseSS) {
      markLineData.push({
        yAxis: simSS, name: 'Sim SS',
        lineStyle: { color: c.red, type: 'dotted', width: 1 },
        label: { formatter: 'Sim SS', fontSize: 9, color: c.red, position: 'insideEndTop' },
      });
    }
    if (simRop > 0) {
      markLineData.push({
        yAxis: simRop, name: 'Sim ROP',
        lineStyle: { color: c.red, type: 'dashed', width: 1 },
        label: { formatter: 'Sim ROP', fontSize: 9, color: c.red, position: 'insideEndTop' },
      });
    }

    // Stockout markPoint + markArea
    const soIdx = simStock.findIndex(s => s <= 0);
    const markPoints = [];
    const markAreaData = [];
    if (soIdx >= 0 && simDates[soIdx]) {
      markPoints.push({
        coord: [simDates[soIdx], 0], value: '⚠ STOCKOUT', symbol: 'pin', symbolSize: 50,
        itemStyle: { color: c.red }, label: { color: '#fff', fontSize: 9, fontFamily: c.monoFont },
      });
      // Shade stockout zone
      markAreaData.push([
        { xAxis: simDates[soIdx], itemStyle: { color: 'rgba(220,38,38,0.08)' } },
        { xAxis: simDates[simDates.length - 1] || simDates[soIdx] }
      ]);
    }

    const option = {
      grid: { left: isMobile ? 42 : 56, right: isMobile ? 14 : 24, top: 16, bottom: isMobile ? 44 : 48, containLabel: false },
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'cross' },
      },
      legend: {
        data: ['Baseline', 'Simulated'],
        bottom: 0,
        itemWidth: isMobile ? 10 : 14,
        itemHeight: isMobile ? 10 : 14,
        itemGap: isMobile ? 8 : 16,
        textStyle: { fontSize: isMobile ? 9 : 11, fontFamily: c.bodyFont },
      },
      xAxis: {
        type: 'category', data: allDates, boundaryGap: false,
        axisLabel: { fontSize: isMobile ? 9 : 10, fontFamily: c.monoFont, color: c.text3,
          formatter: v => { const d = new Date(v); return d.toLocaleDateString('en-IN', {month:'short', day:'numeric'}); }
        },
        axisLine: { lineStyle: { color: c.border } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: isMobile ? 9 : 10, fontFamily: c.monoFont, color: c.text3, formatter: v => v >= 1000 ? (v/1000).toFixed(0)+'K' : v },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: c.border, type: 'dashed' } },
      },
      series: [
        // Baseline (dashed)
        {
          name: 'Baseline', type: 'line', symbol: 'none', smooth: true,
          data: baseStock,
          lineStyle: { color: c.text3, width: 2, type: 'dashed' },
          itemStyle: { color: c.text3 },
          z: 2,
        },
        // Simulated (solid accent)
        {
          name: 'Simulated', type: 'line', smooth: true, symbolSize: 4,
          data: simStock,
          lineStyle: { color: c.accent, width: 3 },
          itemStyle: { color: c.accent },
          areaStyle: { color: c.accent + '0A' },
          markLine: markLineData.length ? { silent: true, symbol: 'none', data: markLineData } : undefined,
          markPoint: markPoints.length ? { data: markPoints } : undefined,
          markArea: markAreaData.length ? { silent: true, data: markAreaData } : undefined,
          z: 5,
        },
      ],
      animationDuration: merge ? 600 : 800,
      animationEasing: 'cubicInOut',
    };

    if (merge && ChartTheme.getInstance(containerId)) {
      // Merge mode: morphing animation via setOption
      ChartTheme.setOption(containerId, option, true);
    } else {
      ChartTheme.init(containerId);
      ChartTheme.setOption(containerId, option);
    }
  }

  // ── Public API ──
  return {
    heroChart,
    decompChart,
    featureImportanceChart,
    inventoryChart,
    abcTreemap,
    mapChart,
    simChart,
  };
})();
