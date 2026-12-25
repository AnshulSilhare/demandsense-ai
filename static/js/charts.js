/**
 * DemandSense AI — Apache ECharts Chart Builders
 * ================================================
 * One builder function per chart. Each uses ChartTheme.init() to create
 * an ECharts instance and ChartTheme.setOption() to configure it.
 *
 * All charts use transparent backgrounds and adapt to the current theme.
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
      lineStyle: { color: c.past, width: 1.8 }, itemStyle: { color: c.past }, z: 2,
    }];

    if (showRange) {
      const hidden = { type: 'line', symbol: 'none', stack: 'range', lineStyle: { opacity: 0 }, silent: true, z: 1 };
      series.push({ ...hidden, name: 'Low', data: [...gap, ...forecast.map(d => d.lower_bound)] });
      series.push({
        ...hidden, name: 'High', data: [...gap, ...forecast.map(d => d.upper_bound - d.lower_bound)],
        areaStyle: { color: c.accent, opacity: 0.14 },
      });
    }

    series.push({
      name: 'Forecast', type: 'line', symbol: 'none', data: [...gap, ...forecast.map(d => d.predicted_units)],
      lineStyle: { color: c.accent, width: 2.6 }, itemStyle: { color: c.accent }, z: 3,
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
        axisTick: { show: false }, axisLine: { show: false },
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

  // ═══ 4. STOCK LEFT EACH DAY (Stock and What-if screens) ═══
  const _units = v => Math.round(v).toLocaleString('en-IN');
  const _day = iso => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  function _stockAxes(c, dates) {
    const every = _isMobile() ? 9 : 4;
    return {
      grid: { left: 0, right: _isMobile() ? 8 : 16, top: 28, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category', data: dates, boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: c.border } },
        axisLabel: { interval: i => i % (every + 1) === 0, fontSize: 13, fontFamily: c.bodyFont, color: c.text2, formatter: _day, align: 'left', margin: 10 },
      },
      yAxis: {
        type: 'value', min: 0, splitNumber: 4,
        axisLabel: { fontSize: 13, fontFamily: c.bodyFont, color: c.text2, formatter: _units },
        splitLine: { lineStyle: { color: c.border } },
      },
      animation: false,
    };
  }

  // A thin upright line on the day stock reaches zero, with its label above the plot
  function _outLine(c, dates, date, text, color) {
    const late = dates.indexOf(date) > dates.length / 2;
    return {
      xAxis: date, lineStyle: { color, type: 'solid', width: 1 },
      label: { formatter: text, position: 'end', align: late ? 'right' : 'left', fontSize: 13, fontWeight: 600, fontFamily: c.bodyFont, color },
    };
  }

  function stockChart(containerId, days, safety, reorder, out) {
    const c = _c();
    const dates = days.map(d => d.date);
    const level = (value, name, color, type) => ({ yAxis: value, name, lineStyle: { color, type, width: 1.5 }, label: { show: false } });
    const lines = [level(reorder, 'Reorder point', c.amber, 'dashed'), level(safety, 'Safety stock', c.text2, 'dotted')];
    if (out) lines.push(_outLine(c, dates, out, `Runs out ${_day(out)}`, c.red));
    const top = Math.max(reorder, ...days.map(d => d.projected_stock));

    const axes = _stockAxes(c, dates);
    ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, {
      ...axes,
      yAxis: { ...axes.yAxis, max: v => Math.max(v.max, top * 1.04) },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: c.text2, width: 1 } },
        formatter: ps => `<b>${_day(ps[0].axisValue)}</b><br>Stock left ${_units(ps[0].value)} units<br>Reorder point ${_units(reorder)}<br>Safety stock ${_units(safety)}`,
      },
      series: [{
        type: 'line', symbol: 'none', data: days.map(d => d.projected_stock),
        lineStyle: { color: c.accent, width: 2.6 }, itemStyle: { color: c.accent }, areaStyle: { color: c.accent, opacity: 0.08 },
        markLine: { silent: true, symbol: 'none', data: lines },
        markArea: { silent: true, itemStyle: { color: c.red, opacity: 0.05 }, data: out ? [[{ xAxis: out }, { xAxis: dates[dates.length - 1] }]] : [] },
      }],
    });
  }

  // The current plan stays on the chart as a dashed line, so every case is read against it
  function simChart(containerId, plan, now) {
    const c = _c();
    const dates = plan.map(d => d.date);
    const zero = list => list.find(d => d.projected_stock <= 0)?.date;
    const out = now ? zero(now) : zero(plan);
    const line = (name, list, style) => ({
      name, type: 'line', symbol: 'none', data: list.map(d => d.projected_stock),
      lineStyle: style, itemStyle: { color: style.color },
      markLine: { silent: true, symbol: 'none', data: [] },
    });
    const series = [line('Current plan', plan, now ? { color: c.past, width: 2.2, type: 'dashed' } : { color: c.accent, width: 2.6, type: 'solid' })];
    series.push({ ...line('This case', now || [], { color: c.accent, width: 2.6 }), areaStyle: { color: c.accent, opacity: 0.08 }, z: 3 });
    if (!now) series[0].areaStyle = { color: c.accent, opacity: 0.08 };
    if (out) series[now ? 1 : 0].markLine.data = [_outLine(c, dates, out, `Runs out ${_day(out)}`, c.red)];

    if (!ChartTheme.getInstance(containerId)) ChartTheme.init(containerId);
    ChartTheme.setOption(containerId, {
      ..._stockAxes(c, dates),
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: c.text2, width: 1 } },
        formatter: ps => `<b>${_day(ps[0].axisValue)}</b>` + ps.map(p => `<br>${p.seriesName} ${_units(p.value)} units`).join(''),
      },
      series,
    });
  }

  // ── Public API ──
  return {
    heroChart,
    decompChart,
    featureImportanceChart,
    stockChart,
    simChart,
  };
})();
