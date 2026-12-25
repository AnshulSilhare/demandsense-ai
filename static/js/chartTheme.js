'use strict';

(function(global) {
    // Map to track ECharts instances by container ID
    const _instances = new Map();
    // Map to store ResizeObserver instances by container ID
    const _observers = new Map();

    const ChartTheme = {
        /**
         * Reads CSS custom properties from the document and returns a resolved colors object.
         * @returns {Object} Colors object
         */
        getColors: function() {
            const style = getComputedStyle(document.body);
            const get = name => style.getPropertyValue(name).trim();
            return {
                text: get('--ds-ink'),
                text2: get('--ds-ink2'),
                border: get('--ds-line'),
                accent: get('--ds-accent'),
                amber: get('--ds-warn'),
                red: get('--ds-risk'),
                past: get('--ds-past'),
                tooltipBg: get('--ds-surface'),
                tooltipBorder: get('--ds-control'),
                bodyFont: get('--ds-font')
            };
        },

        /**
         * Builds an ECharts theme object using current CSS variables.
         * @returns {Object} ECharts theme object
         */
        buildTheme: function() {
            const colors = this.getColors();
            return {
                backgroundColor: 'transparent',
                textStyle: {
                    color: colors.text,
                    fontFamily: colors.bodyFont
                },
                legend: {
                    textStyle: {
                        color: colors.text2,
                        fontFamily: colors.bodyFont
                    }
                },
                tooltip: {
                    confine: true,
                    backgroundColor: colors.tooltipBg,
                    borderColor: colors.tooltipBorder,
                    borderWidth: 1,
                    padding: [8, 12],
                    textStyle: { color: colors.text, fontFamily: colors.bodyFont, fontSize: 13 },
                    extraCssText: 'border-radius: 10px; box-shadow: none; padding: 10px 12px; pointer-events: none;',
                    position: function (pos, params, dom, rect, size) {
                        // On mobile / touch screens (< 768px), position cleanly docked at the top
                        // so it NEVER covers the finger, data points, or plot curves!
                        if (window.innerWidth < 768) {
                            const x = Math.max(8, Math.min((size.viewSize[0] - size.contentSize[0]) / 2, size.viewSize[0] - size.contentSize[0] - 8));
                            return [x, 6];
                        }
                        return null;
                    }
                },
                color: [colors.accent, colors.past, colors.amber, colors.red],
                categoryAxis: {
                    axisLine: { lineStyle: { color: colors.border } },
                    splitLine: { lineStyle: { color: colors.border } },
                    axisLabel: { color: colors.text2, fontFamily: colors.bodyFont, fontSize: 11 }
                },
                valueAxis: {
                    axisLine: { lineStyle: { color: colors.border } },
                    splitLine: { lineStyle: { color: colors.border } },
                    axisLabel: { color: colors.text2, fontFamily: colors.bodyFont, fontSize: 11 }
                },
                grid: {
                    left: typeof window !== 'undefined' && window.innerWidth < 768 ? 12 : 44,
                    right: typeof window !== 'undefined' && window.innerWidth < 768 ? 14 : 24,
                    top: typeof window !== 'undefined' && window.innerWidth < 768 ? 32 : 44,
                    bottom: typeof window !== 'undefined' && window.innerWidth < 768 ? 38 : 52,
                    containLabel: true
                },
                line: {
                    smooth: false,
                    symbolSize: 4
                },
                bar: {
                    barMaxWidth: 28
                }
            };
        },

        /**
         * Registers the 'demandsense' theme with ECharts.
         */
        register: function() {
            if (typeof echarts !== 'undefined') {
                const theme = this.buildTheme();
                echarts.registerTheme('demandsense', theme);
            } else {
                console.warn('ECharts is not loaded yet.');
            }
        },

        /**
         * Creates or recreates an ECharts instance for the given container ID.
         * @param {string} containerId - The ID of the DOM element
         * @param {Object} [opts] - Additional init options
         * @returns {echarts.ECharts|null} The initialized ECharts instance
         */
        init: function(containerId, opts) {
            if (typeof echarts === 'undefined') {
                console.error('ECharts is not loaded.');
                return null;
            }

            const dom = document.getElementById(containerId);
            if (!dom) {
                console.error(`Container with id "${containerId}" not found.`);
                return null;
            }

            if (_instances.has(containerId)) {
                this.dispose(containerId);
            }

            // Clear any loading shimmer/spinner HTML before initializing ECharts canvas
            dom.innerHTML = '';
            this.register();
            this.attachOrientationListener();

            const instance = echarts.init(dom, 'demandsense', opts);
            _instances.set(containerId, instance);

            let resizeTimer;
            const observer = new ResizeObserver(() => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    if (instance && !instance.isDisposed()) {
                        instance.resize();
                    }
                }, 80);
            });
            observer.observe(dom);
            _observers.set(containerId, observer);

            return instance;
        },

        /**
         * Attaches a window orientationchange listener to automatically resize charts on mobile rotation.
         */
        attachOrientationListener: function() {
            if (this._orientationAttached) return;
            this._orientationAttached = true;
            window.addEventListener('orientationchange', () => {
                setTimeout(() => {
                    for (const inst of _instances.values()) {
                        if (inst && !inst.isDisposed()) inst.resize();
                    }
                }, 300);
            });
        },

        /**
         * Sets options on a chart instance.
         * @param {string} containerId - The container ID
         * @param {Object} option - The ECharts option object
         * @param {boolean} [merge=false] - Whether to merge with existing options
         */
        setOption: function(containerId, option, merge = false) {
            const instance = _instances.get(containerId);
            if (instance) {
                instance.setOption(option, { notMerge: !merge });
            } else {
                console.warn(`Chart instance for "${containerId}" not found.`);
            }
        },

        /**
         * Returns an existing chart instance.
         * @param {string} containerId - The container ID
         * @returns {echarts.ECharts|null}
         */
        getInstance: function(containerId) {
            return _instances.get(containerId) || null;
        },

        /**
         * Disposes a chart instance and cleans up its resources.
         * @param {string} containerId - The container ID
         */
        dispose: function(containerId) {
            const instance = _instances.get(containerId);
            if (instance) {
                instance.dispose();
                _instances.delete(containerId);
            }

            const observer = _observers.get(containerId);
            if (observer) {
                observer.disconnect();
                _observers.delete(containerId);
            }
        },

        /**
         * Re-applies the theme to active charts efficiently.
         * @param {Function} [renderActiveTabFn] - Optional function to re-render the visible tab
         */
        applyTheme: function(renderActiveTabFn) {
            this.register();

            // Cleanly dispose all existing instances to release old theme canvases
            const ids = Array.from(_instances.keys());
            for (const containerId of ids) {
                this.dispose(containerId);
            }

            // Immediately re-render the active tab
            if (typeof renderActiveTabFn === 'function') {
                renderActiveTabFn();
            }
        }
    };

    global.ChartTheme = ChartTheme;

})(window);
