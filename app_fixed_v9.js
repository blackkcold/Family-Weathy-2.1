const { createApp } = Vue;

const ParamInput = {
    props: ['label', 'modelValue', 'step', 'min', 'max', 'tip'],
    template: '#param-input-tpl'
};

const app = createApp({
    components: { ParamInput },
    data() {
        return {
            appConfig: JSON.parse(JSON.stringify(defaultConfig)),
            uiState: {
                themeMode: 'system',
                panelOpen: window.innerWidth >= 1024,
                helpOpen: false
            },
            viewportWidth: window.innerWidth || 1440,
            quickPresets: uiSchema.quickPresets || [],
            activePresetId: 'custom',
            simulationSeed: null,
            lastComputedConfig: null,
            simulationResults: null,
            assetComposition: null,
            scenarioResults: null,
            crisisDistribution: null,
            portfolioAllocation: null,
            costComparison: null,
            decisionMetrics: null,
            isDirty: false,
            isSimulating: false,
            simProgress: 0,
            simError: '',
            simTimeoutId: null,
            simTimerId: null,
            simChunkTimerId: null,
            activeTab: 'base',
            moduleTabs: uiSchema.moduleTabs,
            tableRows: uiSchema.tableRows,
            scenarioLabels: uiSchema.scenarioLabels,
            availableScenarios: ['base', 'high_inflation', 'housing_downturn', 'low_growth', 'job_loss', 'bull_market', 'double_shock'],
            draggingKey: null,
            sliderValues: { cash: 0, bond: 0, equity: 0, gold: 0, overseas: 0 },
            uiStorageKey: 'familyWealth.ui.v2',
            themeMediaQuery: null,
            _themeMediaHandler: null,
            _resizeHandler: null
        };
    },
    computed: {
        isAdvancedMode() {
            return this.appConfig.meta.model_complexity_mode === 'advanced';
        },
        isDualIncome() {
            return this.appConfig.meta.household_mode === 'dual_income';
        },
        isDesktopLayout() {
            return this.viewportWidth >= 1024;
        },
        workspaceLayoutClass() {
            return this.isDesktopLayout && this.uiState.panelOpen
                ? 'workspace-grid workspace-grid--panel-open'
                : 'workspace-grid workspace-grid--results-only';
        },
        panelToggleLabel() {
            return this.uiState.panelOpen ? '隐藏配置 / Hide Settings' : '显示配置 / Show Settings';
        },
        activePresetLabel() {
            if (this.activePresetId === 'custom') return '自定义 / Custom';
            const preset = this.quickPresets.find(p => p.id === this.activePresetId);
            return preset ? preset.label : '自定义 / Custom';
        },
        incomeTaxModule() { return this.appConfig.income_tax_module; },
        pfModule() { return this.appConfig.pf_module; },
        housingModule() { return this.appConfig.housing_module; },
        mortgageModule() { return this.appConfig.mortgage_module; },
        portfolioModule() { return this.appConfig.portfolio_module; },
        crisisModule() { return this.appConfig.crisis_module; },
        lifeEventsModule() { return this.appConfig.life_events_module; },
        insuranceModule() { return this.appConfig.insurance_module; },
        analysisModule() { return this.appConfig.analysis_module; },
        hasResults() {
            return !!(this.simulationResults && this.simulationResults.buy_house && this.simulationResults.rent_house);
        },
        showLoadingResults() {
            return this.isSimulating && !this.hasResults;
        },
        allocTotalPct() {
            return this.sliderValues.cash + this.sliderValues.bond + this.sliderValues.equity + this.sliderValues.gold + this.sliderValues.overseas;
        },
        allocTotalClass() {
            return this.allocTotalPct === 100 ? 'ok' : 'warn';
        },
        allocPcts() {
            return this.sliderValues;
        },
        helpButtonItems() {
            return [
                { label: '开始计算 / Run', tip: this.getButtonTip('run') },
                { label: '刷新 / Refresh', tip: this.getButtonTip('refresh') },
                { label: '重置 / Reset', tip: this.getButtonTip('reset') },
                { label: '恢复 / Restore', tip: this.getButtonTip('restore') },
                { label: '导出配置 / Export CFG', tip: this.getButtonTip('export_cfg') },
                { label: '导入配置 / Import CFG', tip: this.getButtonTip('import_cfg') },
                { label: '导出结果 / Export RS', tip: this.getButtonTip('export_rs') },
                { label: '配置面板 / Panel Toggle', tip: this.getButtonTip('panel_toggle') },
                { label: '说明书 / Guide', tip: this.getButtonTip('help_manual') }
            ];
        },
        helpToggleItems() {
            const items = [
                { label: '家庭结构 / Household', tip: this.getFieldTip('household_mode') },
                { label: '模型复杂度 / Complexity', tip: this.getFieldTip('complexity_mode') },
                { label: 'UI 模式 / Theme', tip: this.getFieldTip('theme_mode') },
                { label: '仿真次数 / Sims', tip: this.getFieldTip('sims') }
            ];

            for (const tab of this.moduleTabs) {
                items.push({
                    label: `${tab.icon} ${tab.label}`,
                    tip: this.getFieldTip(tab.id + '_tab') || (uiSchema.moduleTips && uiSchema.moduleTips[tab.label]) || ''
                });
            }

            for (const preset of this.quickPresets) {
                items.push({
                    label: `预设：${preset.label}${preset.badge ? ' · ' + preset.badge : ''}`,
                    tip: preset.description
                });
            }

            return items;
        },
        helpParameterSections() {
            const makeItems = (entries) => Object.entries(entries || {}).map(([label, tip]) => ({ label, tip }));
            return [
                {
                    title: '界面与总控 / UI & Control',
                    subtitle: '全局开关、仿真次数与模块入口',
                    items: makeItems(uiSchema.uiFieldTips).concat([
                        { label: '模块页签 / Module Tabs', tip: '按顶部页签切换不同模块的参数。建议先在一个模块内调完，再切换到下一个模块。' }
                    ])
                },
                {
                    title: '基础设定 / Base',
                    subtitle: '时间轴、通胀、现金缓冲',
                    items: makeItems(uiSchema.baseFieldTips)
                },
                {
                    title: '收入税务 / Income Tax',
                    subtitle: '工资、奖金、个税与扣除',
                    items: makeItems(uiSchema.incomeFieldTips)
                },
                {
                    title: '公积金 / PF',
                    subtitle: '缴存、提取与冲抵逻辑',
                    items: makeItems(uiSchema.pfFieldTips)
                },
                {
                    title: '房产住房 / Housing',
                    subtitle: '买房、租房与城市修正',
                    items: makeItems(uiSchema.housingFieldTips)
                },
                {
                    title: '房贷 / Mortgage',
                    subtitle: '月供、年限、提前还款',
                    items: makeItems(uiSchema.mortgageFieldTips)
                },
                {
                    title: '投资 / Portfolio',
                    subtitle: '收益、波动、配置与再平衡',
                    items: makeItems(uiSchema.portfolioFieldTips)
                },
                {
                    title: '危机宏观 / Crisis',
                    subtitle: '冲击概率、失业月份与宏观状态',
                    items: makeItems(uiSchema.crisisFieldTips)
                },
                {
                    title: '生命周期 / Life Events',
                    subtitle: '育儿、进修、养老等现金流事件',
                    items: makeItems(uiSchema.lifeEventFieldTips)
                },
                {
                    title: '保险 / Insurance',
                    subtitle: '保费与极端冲击缓冲',
                    items: makeItems(uiSchema.insuranceFieldTips)
                },
                {
                    title: '分析 / Analysis',
                    subtitle: '破产判定、情景分析与目标求解',
                    items: makeItems(uiSchema.analysisFieldTips)
                },
                {
                    title: '结果指标 / Results',
                    subtitle: '读结果时建议优先看的指标',
                    items: makeItems(uiSchema.metricTips)
                }
            ];
        }
    },
    watch: {
        'appConfig.housing_module.params.loan_balance': function() { this.autoCalcEMI(); },
        'appConfig.mortgage_module.params.mortgage_annual_rate': function() { this.autoCalcEMI(); },
        'appConfig.mortgage_module.params.loan_term_years': function() { this.autoCalcEMI(); },
        'appConfig.mortgage_module.params.auto_calculate_emi': function() { this.autoCalcEMI(); },
        'appConfig.income_tax_module.params.main_monthly_salary': function() { this.syncProvidentFundFromRates(); },
        'appConfig.income_tax_module.params.spouse_monthly_salary': function() { this.syncProvidentFundFromRates(); },
        'uiState.themeMode': function() {
            this.persistUiState();
            this.applyTheme();
        },
        'uiState.panelOpen': function() {
            this.persistUiState();
        }
    },
    methods: {

        getFieldTip(key) {
            return (uiSchema.fieldTips && uiSchema.fieldTips[key]) || '';
        },
        getButtonTip(key) {
            return (uiSchema.buttonTips && uiSchema.buttonTips[key]) || '';
        },
        getPresetById(id) {
            return this.quickPresets.find(p => p.id === id) || null;
        },
        createSimulationSeed() {
            return `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
        },
        openHelpModal() {
            this.uiState.helpOpen = true;
        },
        closeHelpModal() {
            this.uiState.helpOpen = false;
        },
        normalizeSelectedScenarios() {
            const selected = this.appConfig.analysis_module.params.selected_scenarios || [];
            const allowed = new Set(this.availableScenarios);
            return [...new Set(selected)].filter(s => allowed.has(s));
        },
        
        // 资产配置滑块方法
        initSliderValues() {
            const p = this.appConfig.portfolio_module.params;
            this.sliderValues = {
                cash: Math.round(Number(p.cash_alloc || 0) * 100),
                bond: Math.round(Number(p.bond_alloc || 0) * 100),
                equity: Math.round(Number(p.equity_alloc || 0) * 100),
                gold: Math.round(Number(p.gold_alloc || 0) * 100),
                overseas: Math.round(Number(p.overseas_alloc || 0) * 100)
            };
        },
        startDrag(key) {
            this.draggingKey = key;
        },
        onDrag(key) {
            if (this.draggingKey !== key) return;
            const val = Math.max(0, Math.min(100, this.sliderValues[key]));
            const others = ['cash', 'bond', 'equity', 'gold'].filter(k => k !== key);
            const othersSum = others.reduce((a, k) => a + this.sliderValues[k], 0);
            const maxAllowed = 100 - othersSum;
            if (val > maxAllowed) {
                this.sliderValues[key] = maxAllowed;
            }
            this.sliderValues.overseas = Math.max(0, 100 - this.sliderValues.cash - this.sliderValues.bond - this.sliderValues.equity - this.sliderValues.gold);
        },
        endDrag(key) {
            this.draggingKey = null;
            this.commitAlloc(key);
        },
        commitAlloc(key) {
            const val = Math.max(0, Math.min(100, this.sliderValues[key]));
            const others = ['cash', 'bond', 'equity', 'gold'].filter(k => k !== key);
            const othersSum = others.reduce((a, k) => a + this.sliderValues[k], 0);
            const maxAllowed = 100 - othersSum;
            this.sliderValues[key] = Math.min(val, maxAllowed);
            this.sliderValues.overseas = Math.max(0, 100 - this.sliderValues.cash - this.sliderValues.bond - this.sliderValues.equity - this.sliderValues.gold);
            const p = this.appConfig.portfolio_module.params;
            p.cash_alloc = this.sliderValues.cash / 100;
            p.bond_alloc = this.sliderValues.bond / 100;
            p.equity_alloc = this.sliderValues.equity / 100;
            p.gold_alloc = this.sliderValues.gold / 100;
            p.overseas_alloc = this.sliderValues.overseas / 100;
            this.markDirty();
        },
        setMaxAlloc(key) {
            this.sliderValues.cash = 0;
            this.sliderValues.bond = 0;
            this.sliderValues.equity = 0;
            this.sliderValues.gold = 0;
            this.sliderValues[key] = 100;
            this.sliderValues.overseas = 0;
            this.commitAlloc(key);
        },
        setHouseholdMode(mode) {
            this.appConfig.meta.household_mode = mode;
            this.syncProvidentFundFromRates(false);
            this.markDirty();
        },
        toggleHouseholdMode() {
            this.appConfig.meta.household_mode = this.appConfig.meta.household_mode === 'dual_income' ? 'single_income' : 'dual_income';
            this.syncProvidentFundFromRates(false);
            this.markDirty();
        },
        setComplexityMode(mode) {
            this.appConfig.meta.model_complexity_mode = mode;
            this.normalizeCoreModules();
            if (mode === 'advanced') {
                this.appConfig.income_tax_module.mode = 'advanced';
                this.appConfig.pf_module.mode = 'advanced';
                this.appConfig.housing_module.mode = 'advanced';
                this.appConfig.mortgage_module.mode = 'advanced';
                this.appConfig.portfolio_module.mode = 'advanced';
                this.appConfig.crisis_module.mode = 'advanced';
                this.appConfig.analysis_module.mode = 'advanced';
            } else {
                this.appConfig.income_tax_module.mode = 'simple';
                this.appConfig.pf_module.mode = 'simple';
                this.appConfig.housing_module.mode = 'simple';
                this.appConfig.mortgage_module.mode = 'simple';
                this.appConfig.portfolio_module.mode = 'simple';
                this.appConfig.crisis_module.mode = 'simple';
                this.appConfig.analysis_module.mode = 'simple';
            }
            this.markDirty();
        },
        toggleComplexityMode() {
            const newMode = this.appConfig.meta.model_complexity_mode === 'simple' ? 'advanced' : 'simple';
            this.setComplexityMode(newMode);
        },
        toggleOptionalModuleEnabled(moduleName) {
            const module = this.appConfig[moduleName];
            if (!module || !Object.prototype.hasOwnProperty.call(module, 'enabled')) return;
            module.enabled = !module.enabled;
            this.markDirty();
        },
        normalizeCoreModules() {
            const coreModules = [
                'income_tax_module',
                'pf_module',
                'housing_module',
                'mortgage_module',
                'portfolio_module',
                'crisis_module',
                'analysis_module'
            ];
            for (const name of coreModules) {
                const module = this.appConfig[name];
                if (module && Object.prototype.hasOwnProperty.call(module, 'enabled')) {
                    module.enabled = true;
                }
            }
            if (this.appConfig.base && Object.prototype.hasOwnProperty.call(this.appConfig.base, 'enabled')) {
                delete this.appConfig.base.enabled;
            }
            if (this.appConfig.housing_module?.params && Object.prototype.hasOwnProperty.call(this.appConfig.housing_module.params, 'decision_mode')) {
                delete this.appConfig.housing_module.params.decision_mode;
            }
        },
        markDirty() {
            this.isDirty = true;
            if (this.activePresetId !== 'custom') {
                this.activePresetId = 'custom';
            }
        },

        loadUiState() {
            try {
                const raw = localStorage.getItem(this.uiStorageKey);
                if (!raw) return;
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    if (parsed.themeMode === 'light' || parsed.themeMode === 'dark' || parsed.themeMode === 'system') {
                        this.uiState.themeMode = parsed.themeMode;
                    }
                    if (typeof parsed.panelOpen === 'boolean') {
                        this.uiState.panelOpen = parsed.panelOpen;
                    }
                }
            } catch (err) {
                console.warn('loadUiState failed:', err);
            }
        },

        persistUiState() {
            try {
                localStorage.setItem(this.uiStorageKey, JSON.stringify({
                    themeMode: this.uiState.themeMode,
                    panelOpen: this.uiState.panelOpen
                }));
            } catch (err) {
                console.warn('persistUiState failed:', err);
            }
        },

        resolveThemeMode(mode = this.uiState.themeMode) {
            if (mode === 'light' || mode === 'dark') return mode;
            const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            return prefersDark ? 'dark' : 'light';
        },

        applyTheme(updateCharts = true) {
            const resolved = this.resolveThemeMode();
            const root = document.documentElement;
            root.dataset.theme = resolved;
            root.style.colorScheme = resolved;
            if (document.body) {
                document.body.dataset.theme = resolved;
            }
            if (typeof chartBuilder !== 'undefined' && chartBuilder.setTheme) {
                chartBuilder.setTheme(resolved);
            }
            if (updateCharts && this.hasResults) {
                this.$nextTick(() => this.updateCharts());
            }
        },

        toggleConfigPanel() {
            this.uiState.panelOpen = !this.uiState.panelOpen;
        },

        clearResults() {
            this._clearAllTimers();
            this.isSimulating = false;
            this.simProgress = 0;
            this.simError = '';
            this.simulationResults = null;
            this.assetComposition = null;
            this.scenarioResults = null;
            this.crisisDistribution = null;
            this.portfolioAllocation = null;
            this.costComparison = null;
            this.decisionMetrics = null;
            chartBuilder.destroyAll();
        },

        applyPreset(presetId) {
            const preset = this.getPresetById(presetId);
            if (!preset) return;

            const nextConfig = this.deepMerge(JSON.parse(JSON.stringify(defaultConfig)), JSON.parse(JSON.stringify(preset.config || {})));
            this.appConfig = nextConfig;
            this.uiState.panelOpen = true;
            this.normalizeCoreModules();
            this.syncProvidentFundFromRates(false);
            this.normalizePortfolioAllocations();
            this.autoCalcEMI(false);
            this.initSliderValues();
            this.activeTab = preset.focusTab || 'base';
            this.activePresetId = preset.id;
            this.lastComputedConfig = null;
            this.clearResults();
            this.isDirty = true;
        },

        resetParams() {
            this.appConfig = JSON.parse(JSON.stringify(defaultConfig));
            this.activePresetId = 'custom';
            this.lastComputedConfig = null;
            this.isDirty = false;
            this.uiState.panelOpen = true;
            this.clearResults();
            this.normalizeCoreModules();
            this.syncProvidentFundFromRates(false);
            this.normalizePortfolioAllocations();
            this.autoCalcEMI(false);
            this.initSliderValues();
        },
        restoreLastParams() {
            if (this.lastComputedConfig) {
                this.appConfig = JSON.parse(JSON.stringify(this.lastComputedConfig));
                this.isDirty = false;
                this.normalizeCoreModules();
                this.syncProvidentFundFromRates(false);
                this.autoCalcEMI(false);
                this.initSliderValues();
            }
        },

        validateConfig() {
            const cfg = this.appConfig;
            const errs = [];
            const m = cfg.meta, b = cfg.base, h = cfg.housing_module.params, p = cfg.portfolio_module.params, mt = cfg.mortgage_module.params;
            if (!m.n_sims || m.n_sims < 100) errs.push('Sims >= 100');
            if (!m.years || m.years < 5 || m.years > 50) errs.push('Years 5-50');
            if (b.start_cash == null || b.start_cash < 0) errs.push('Start Cash >= 0');
            if (h.house_price == null || h.house_price < 0) errs.push('House Price >= 0');
            if (h.loan_balance < 0) errs.push('Loan >= 0');
            if (h.loan_balance > h.house_price * 1.5) errs.push('Loan <= 1.5x Price');
            if (!b.annual_living_cost || b.annual_living_cost <= 0) errs.push('Living Cost > 0');
            if (p.invest_mu == null || p.invest_mu < -0.3 || p.invest_mu > 0.5) errs.push('Return -30%~50%');
            if (p.invest_sigma == null || p.invest_sigma < 0 || p.invest_sigma > 1) errs.push('Sigma 0~100%');
            if (!mt.loan_term_years || mt.loan_term_years < 1 || mt.loan_term_years > 40) errs.push('Loan Term 1-40');
            if (!mt.auto_calculate_emi && mt.monthly_emi <= h.loan_balance * mt.mortgage_annual_rate / 12) errs.push('Monthly EMI too low');
            return errs;
        },

        autoCalcEMI(mark = true) {
            const p = this.appConfig.mortgage_module.params;
            if (!p.auto_calculate_emi || typeof mortgageEngine === 'undefined') return;
            const principal = Number(this.appConfig.housing_module.params.loan_balance || 0);
            const emi = mortgageEngine.calculateMonthlyEMI(principal, p.mortgage_annual_rate, p.loan_term_years);
            if (emi > 0 && Number.isFinite(emi)) {
                const next = Math.round(emi);
                if (p.monthly_emi !== next) {
                    p.monthly_emi = next;
                    if (mark) this.markDirty();
                }
            }
        },

        cancelSimulation() {
            this._clearAllTimers();
            this.isSimulating = false;
            this.simProgress = 0;
            this.simError = 'Cancelled / 已取消';
        },

        _clearAllTimers() {
            if (this.simTimeoutId) { clearTimeout(this.simTimeoutId); this.simTimeoutId = null; }
            if (this.simTimerId) { clearInterval(this.simTimerId); this.simTimerId = null; }
            if (this.simChunkTimerId) { clearTimeout(this.simChunkTimerId); this.simChunkTimerId = null; }
        },

        runSimulation() {
            if (this.isSimulating) return;

            this.syncProvidentFundFromRates(false);
            const errs = this.validateConfig();
            if (errs.length > 0) {
                this.simError = errs[0];
                return;
            }

            this._clearAllTimers();
            this.simError = '';
            this.autoCalcEMI(false);
            this.isSimulating = true;
            this.isDirty = false;
            this.simProgress = 0;
            this.simulationSeed = this.createSimulationSeed();

            const years = this.appConfig.meta.years;
            const n_sims = this.appConfig.meta.n_sims;
            const dualIncome = this.appConfig.meta.household_mode === 'dual_income';
            this.lastComputedConfig = JSON.parse(JSON.stringify(this.appConfig));

            const CHUNK = 25;
            let pairIdx = 0;
            const buyArr = [], rentArr = [];

            const totalItems = n_sims;
            const updateProgress = () => {
                const done = pairIdx;
                this.simProgress = Math.min(99, Math.round(done / totalItems * 100));
            };

            const runChunk = () => {
                if (!this.isSimulating) return;

                try {
                    const endPair = Math.min(pairIdx + CHUNK, n_sims);
                    for (let i = pairIdx; i < endPair; i++) {
                        const pathRandom = simulationEngine.createPathRandom(this.simulationSeed, i);
                        buyArr.push(simulationEngine.simulateOnePath(this.appConfig, true, dualIncome, pathRandom));
                        rentArr.push(simulationEngine.simulateOnePath(this.appConfig, false, dualIncome, pathRandom));
                    }
                    pairIdx = endPair;

                    updateProgress();

                    if (pairIdx < n_sims) {
                        this.simChunkTimerId = setTimeout(runChunk, 0);
                    } else {
                        this._finalize(buyArr, rentArr, years);
                    }
                } catch (e) {
                    this._clearAllTimers();
                    this.isSimulating = false;
                    this.simProgress = 0;
                    this.simError = 'Error: ' + e.message;
                }
            };

            this.simChunkTimerId = setTimeout(runChunk, 0);

            this.simTimeoutId = setTimeout(() => {
                if (this.isSimulating) {
                    this._clearAllTimers();
                    this.isSimulating = false;
                    this.simProgress = 0;
                    this.simError = 'Timeout 30s. Reduce sims or refresh / 超时请减少仿真次数';
                }
            }, 30000);
        },

        _finalize(buyArr, rentArr, years) {
            this._clearAllTimers();
            this.simProgress = 100;

            try {
                const buySummary = simulationEngine.summarizeResults(buyArr, years);
                const rentSummary = simulationEngine.summarizeResults(rentArr, years);
                const composition = simulationEngine.computeAssetComposition(buyArr, rentArr, years, this.appConfig.base.inflation);
                const crisisDist = simulationEngine.computeCrisisDistribution(buyArr);
                const decisionMetrics = simulationEngine.computeDecisionMetrics(buyArr, rentArr, years);

                this.simulationResults = {
                    buy_house: buySummary,
                    rent_house: rentSummary,
                    summary: { buy_house: buySummary, rent_house: rentSummary },
                    traces: { buy_house: buyArr, rent_house: rentArr },
                    composition,
                    crisisDistribution: crisisDist,
                    decisionMetrics,
                    diagnostics: {
                        ruin_prob_buy: buySummary.ruin_probability,
                        ruin_prob_rent: rentSummary.ruin_probability
                    }
                };
                this.assetComposition = composition;
                this.crisisDistribution = crisisDist;
                this.decisionMetrics = decisionMetrics;

                const p = this.appConfig.portfolio_module.params;
                this.portfolioAllocation = {
                    cash: p.cash_alloc, bond: p.bond_alloc, equity: p.equity_alloc,
                    gold: p.gold_alloc, overseas: p.overseas_alloc
                };
                this.costComparison = simulationEngine.computeCostComparison
                    ? simulationEngine.computeCostComparison(this.appConfig, years)
                    : null;

                if (this.isAdvancedMode && this.analysisModule.params.selected_scenarios?.length) {
                    this.runScenariosAsync(this.simulationSeed);
                } else {
                    this.scenarioResults = null;
                }

                this.isSimulating = false;
                this.simProgress = 0;

                setTimeout(() => {
                    try { this.updateCharts(); } catch(e) { console.error('Chart:', e); this.simError = 'Chart render error: ' + e.message; }
                }, 0);

            } catch (e) {
                this.isSimulating = false;
                this.simProgress = 0;
                this.simError = 'Summary error: ' + e.message;
            }
        },

        updateCharts() {
            if (!this.simulationResults) return;

            const { buy_house, rent_house } = this.simulationResults.summary || this.simulationResults;

            try { chartBuilder.createMainChart('mainChart', buy_house.median_trace, rent_house.median_trace); } catch(e) { console.error('Main chart:', e); }

            if (this.isAdvancedMode) {
                try {
                    chartBuilder.createRangeChart('rangeChart',
                        buy_house.p10_trace, buy_house.median_trace, buy_house.p90_trace,
                        rent_house.p10_trace, rent_house.median_trace, rent_house.p90_trace
                    );
                } catch(e) { console.error('Range chart:', e); }
            }

            if (this.assetComposition) {
                const comp = this.assetComposition;
                try {
                    chartBuilder.createPieChart('pieBuyChart',
                        [parseFloat(comp.buy.cashWan) || 0, parseFloat(comp.buy.pfWan) || 0, parseFloat(comp.buy.equityWan) || 0],
                        ['Cash / 现金', 'PF / 公积金', 'House Equity / 房产净值'],
                        ['#3b82f6', '#14b8a6', '#818cf8']
                    );
                } catch(e) { console.error('Buy pie:', e); }
                try {
                    chartBuilder.createPieChart('pieRentChart',
                        [parseFloat(comp.rent.cashWan) || 0, parseFloat(comp.rent.pfWan) || 0],
                        ['Cash / 现金', 'PF / 公积金'],
                        ['#10b981', '#14b8a6']
                    );
                } catch(e) { console.error('Rent pie:', e); }
            }

            if (this.isAdvancedMode && this.crisisDistribution) {
                try { chartBuilder.createCrisisChart('crisisChart', this.crisisDistribution); } catch(e) { console.error('Crisis chart:', e); }
            }

            if (this.isAdvancedMode && this.portfolioAllocation) {
                try { chartBuilder.createPortfolioChart('portfolioChart', this.portfolioAllocation); } catch(e) { console.error('Portfolio chart:', e); }
            }

            if (this.isAdvancedMode && this.costComparison) {
                try { chartBuilder.createCostChart('costChart', this.costComparison); } catch(e) { console.error('Cost chart:', e); }
            }
        },

        runScenariosAsync(runSeed = this.simulationSeed) {
            const selected = this.normalizeSelectedScenarios();
            const { years, n_sims } = this.appConfig.meta;
            const scenarioSims = Math.min(n_sims, this.appConfig.analysis_module.params.scenario_n_sims_cap || 1000);
            if (!selected.length) {
                this.scenarioResults = null;
                return;
            }

            this.scenarioResults = {};
            chartBuilder.destroyOne && chartBuilder.destroyOne('scenarioChart');
            let idx = 0;

            const runOne = () => {
                if (idx >= selected.length) {
                    setTimeout(() => {
                        try {
                            const scenarios = selected.map(s => this.scenarioResults[s]);
                            chartBuilder.createScenarioChart('scenarioChart', scenarios);
                        } catch(e) { console.error('Scenario chart:', e); }
                    }, 0);
                    return;
                }
                const scenarioName = selected[idx++];
                try {
                    this.scenarioResults[scenarioName] = scenarioRunner.runScenario(
                        this.appConfig, scenarioName, years, scenarioSims, runSeed
                    );
                } catch(e) { console.error('Scenario ' + scenarioName + ':', e); }
                setTimeout(runOne, 0);
            };

            setTimeout(runOne, 0);
        },

        exportConfig() { exportHelpers.exportConfig(this.appConfig); },
        exportResults() {
            if (this.simulationResults) exportHelpers.exportResults(this.simulationResults, this.appConfig);
        },
        importConfig(event) {
            const file = event.target.files[0];
            if (!file) return;
            exportHelpers.importConfig(file, (config) => {
                if (config) {
                    this.appConfig = this.deepMerge(this.appConfig, config);
                    this.uiState.panelOpen = true;
                    this.normalizeCoreModules();
                    this.syncProvidentFundFromRates(false);
                    this.normalizePortfolioAllocations();
                    this.autoCalcEMI(false);
                    this.initSliderValues();
                    this.clearResults();
                    this.lastComputedConfig = null;
                    this.markDirty();
                }
            });
            event.target.value = '';
        },

        addLifeEvent() {
            this.appConfig.life_events_module.params.events.push({
                id: 'event_' + Date.now(),
                type: 'custom',
                start_year: 5,
                duration_years: 3,
                amount_annual: 50000,
                growth_rate: 0.03,
                probability: 1.0,
                inflation_linked: true
            });
            this.markDirty();
        },
        removeLifeEvent(idx) {
            this.appConfig.life_events_module.params.events.splice(idx, 1);
            this.markDirty();
        },

        clampPfRate(value) {
            const n = Number(value || 0);
            if (!Number.isFinite(n)) return 0;
            return Math.max(0, Math.min(0.12, n));
        },
        normalizeProvidentFundParams() {
            const p = this.appConfig.pf_module.params;
            const deriveHalfRate = (monthlyPf, monthlySalary) => {
                const salary = Number(monthlySalary || 0);
                if (salary <= 0) return 0;
                return this.clampPfRate((Number(monthlyPf || 0) / salary) / 2);
            };

            if (p.main_employee_pf_rate == null) {
                p.main_employee_pf_rate = deriveHalfRate(p.main_monthly_pf, this.pfBaseMonthly('main'));
            }
            if (p.main_employer_pf_rate == null) {
                p.main_employer_pf_rate = deriveHalfRate(p.main_monthly_pf, this.pfBaseMonthly('main'));
            }
            if (p.spouse_employee_pf_rate == null) {
                p.spouse_employee_pf_rate = deriveHalfRate(p.spouse_monthly_pf, this.pfBaseMonthly('spouse'));
            }
            if (p.spouse_employer_pf_rate == null) {
                p.spouse_employer_pf_rate = deriveHalfRate(p.spouse_monthly_pf, this.pfBaseMonthly('spouse'));
            }

            for (const key of ['main_employee_pf_rate', 'main_employer_pf_rate', 'spouse_employee_pf_rate', 'spouse_employer_pf_rate']) {
                p[key] = this.clampPfRate(p[key]);
            }
        },
        pfBaseMonthly(person) {
            const params = this.appConfig.income_tax_module.params;
            return person === 'spouse'
                ? Number(params.spouse_monthly_salary || 0)
                : Number(params.main_monthly_salary || 0);
        },
        pfRate(person, side) {
            const key = `${person}_${side}_pf_rate`;
            return this.clampPfRate(this.appConfig.pf_module.params[key]);
        },
        pfMonthlyEmployee(person) {
            return this.pfBaseMonthly(person) * this.pfRate(person, 'employee');
        },
        pfMonthlyEmployer(person) {
            return this.pfBaseMonthly(person) * this.pfRate(person, 'employer');
        },
        pfMonthlyTotal(person) {
            return this.pfMonthlyEmployee(person) + this.pfMonthlyEmployer(person);
        },
        syncProvidentFundFromRates(mark = true) {
            this.normalizeProvidentFundParams();
            const p = this.appConfig.pf_module.params;
            p.main_monthly_pf = Math.round(this.pfMonthlyTotal('main'));
            p.spouse_monthly_pf = Math.round(this.pfMonthlyTotal('spouse'));
            if (mark) this.markDirty();
        },
        rateToPercent(rate) {
            return Number((this.clampPfRate(rate) * 100).toFixed(2));
        },
        setPfRate(key, percentValue) {
            this.appConfig.pf_module.params[key] = this.clampPfRate(Number(percentValue || 0) / 100);
            this.syncProvidentFundFromRates();
        },
        formatRate(rate) {
            return `${this.rateToPercent(rate).toFixed(2).replace(/\.?0+$/, '')}%`;
        },

        allocationControlledKeys() {
            return ['cash_alloc', 'bond_alloc', 'equity_alloc', 'gold_alloc'];
        },
        allocationLabels() {
            return {
                cash_alloc: '现金 / Cash',
                bond_alloc: '债券 / Bond',
                equity_alloc: '股票 / Equity',
                gold_alloc: '黄金 / Gold',
                overseas_alloc: '海外 / Overseas'
            };
        },
        portfolioSliderTip(label) {
            const tips = {
                '现金 / Cash': '建议值：10%–30%。原因：承担应急与低波动缓冲，比例过低会削弱抗风险能力，过高会拖累长期回报。',
                '债券 / Bond': '建议值：10%–30%。原因：用于降低组合波动、平滑回撤，适合作为股票资产的稳定器。',
                '股票 / Equity': '建议值：40%–70%。原因：承担长期增长的核心收益来源，但波动最高，应结合风险承受能力控制比例。',
                '黄金 / Gold': '建议值：0%–15%。原因：主要对冲通胀、地缘与极端波动，不宜过高，否则会压低长期复合收益。',
                '海外 / Overseas': '建议值：0%–20%。原因：用于分散单一市场风险，剩余比例自动分配到该项，便于精确控制前四类资产。'
            };
            return tips[label] || '';
        },
        getAllocationPercent(key) {
            const v = Number(this.appConfig.portfolio_module.params[key] || 0);
            return Math.round(v * 100);
        },
        getAllocationRemaining(excludeKey = null) {
            const p = this.appConfig.portfolio_module.params;
            let used = 0;
            for (const key of this.allocationControlledKeys()) {
                if (key === excludeKey) continue;
                used += Number(p[key] || 0) * 100;
            }
            return Math.max(0, Math.round((100 - used) * 100) / 100);
        },
        normalizePortfolioAllocations() {
            const p = this.appConfig.portfolio_module.params;
            const keys = this.allocationControlledKeys();
            let vals = keys.map(k => Math.max(0, Number(p[k] || 0)));
            let sum = vals.reduce((a,b)=>a+b,0);
            if (sum > 1) {
                vals = vals.map(v => v / sum);
                sum = 1;
            }
            keys.forEach((k,i) => {
                p[k] = Number(vals[i].toFixed(4));
            });
            p.overseas_alloc = Number(Math.max(0, 1 - keys.reduce((a,k)=>a+Number(p[k]||0),0)).toFixed(4));
        },
        setControlledAllocation(key, value) {
            const p = this.appConfig.portfolio_module.params;
            const raw = Math.max(0, Number(value || 0));
            const max = this.getAllocationRemaining(key);
            const next = Math.min(raw, max);
            p[key] = Number((next / 100).toFixed(4));
            const controlledSum = this.allocationControlledKeys().reduce((a,k)=>a + Number(p[k] || 0), 0);
            p.overseas_alloc = Number(Math.max(0, 1 - controlledSum).toFixed(4));
            this.markDirty();
        },

        formatCurrency(val) {
            const n = Number(val || 0);
            if (!Number.isFinite(n)) return '-';
            return `${Math.round(n).toLocaleString('zh-CN')} 元`;
        },
        formatWan(val) {
            if (val === undefined || val === null || isNaN(val)) return '-';
            return val.toFixed(2) + ' 万';
        },
        formatPct(val) {
            if (val === undefined || val === null || isNaN(val)) return '-';
            return (val * 100).toFixed(2) + ' %';
        },
        formatVal(val, type) {
            if (val === undefined || val === null || isNaN(val)) return '-';
            if (type === 'pct') return (val * 100).toFixed(2) + ' %';
            if (type === 'year') return val.toFixed(1) + ' 年';
            if (type === 'count') return val.toFixed(2) + ' 次';
            return val.toFixed(2) + ' 万';
        },
        formatYear(val) {
            if (val === undefined || val === null || isNaN(val)) return '未交汇';
            return Number(val).toFixed(1) + ' 年';
        },
        medianCrossoverNote(metrics) {
            const year = metrics ? Number(metrics.median_crossover_year) : NaN;
            if (!Number.isFinite(year)) {
                return '当前仿真年限内未交汇：买房中位路径未达到租房中位路径。';
            }
            return `约 ${this.formatYear(year)} 时，买房中位路径首次达到或超过租房。`;
        },
        diffColor(diff, reverseColor) {
            if (isNaN(diff)) return '';
            let good = diff > 0;
            if (reverseColor) good = !good;
            return good ? 'text-green-600' : 'text-red-600';
        },

        deepMerge(target, source) {
            if (!source || typeof source !== 'object') return target;
            const output = Array.isArray(target) ? [...target] : { ...target };
            for (const key of Object.keys(source)) {
                const srcVal = source[key];
                const tgtVal = output[key];
                if (srcVal && typeof srcVal === 'object' && !Array.isArray(srcVal) && tgtVal && typeof tgtVal === 'object' && !Array.isArray(tgtVal)) {
                    output[key] = this.deepMerge(tgtVal, srcVal);
                } else {
                    output[key] = srcVal;
                }
            }
            return output;
        }
    },
    beforeUnmount() {
        if (this.themeMediaQuery && this._themeMediaHandler) {
            if (this.themeMediaQuery.removeEventListener) {
                this.themeMediaQuery.removeEventListener('change', this._themeMediaHandler);
            } else if (this.themeMediaQuery.removeListener) {
                this.themeMediaQuery.removeListener(this._themeMediaHandler);
            }
        }
        if (this._resizeHandler) {
            window.removeEventListener('resize', this._resizeHandler);
        }
    },
    mounted() {
        this.loadUiState();
        this.viewportWidth = window.innerWidth || this.viewportWidth;
        if (!this.isDesktopLayout && typeof this.uiState.panelOpen !== 'boolean') {
            this.uiState.panelOpen = false;
        }

        this.themeMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        this._themeMediaHandler = () => {
            if (this.uiState.themeMode === 'system') {
                this.applyTheme();
            }
        };
        if (this.themeMediaQuery) {
            if (this.themeMediaQuery.addEventListener) {
                this.themeMediaQuery.addEventListener('change', this._themeMediaHandler);
            } else if (this.themeMediaQuery.addListener) {
                this.themeMediaQuery.addListener(this._themeMediaHandler);
            }
        }

        let wasDesktop = this.isDesktopLayout;
        this._resizeHandler = () => {
            const isDesktopNow = (window.innerWidth || this.viewportWidth) >= 1024;
            this.viewportWidth = window.innerWidth || this.viewportWidth;
            if (isDesktopNow && !wasDesktop) {
                this.uiState.panelOpen = true;
            }
            wasDesktop = isDesktopNow;
        };
        window.addEventListener('resize', this._resizeHandler, { passive: true });

        this.applyTheme(false);
        this.normalizeCoreModules();
        this.syncProvidentFundFromRates(false);
        this.normalizePortfolioAllocations();
        this.autoCalcEMI(false);
        this.initSliderValues();
    }
});

try {
    app.mount('#app');
    document.documentElement.dataset.vueStatus = 'ready';
} catch (err) {
    console.error('[App Mount Error]', err);
    if (window.familyWealthBootNotice) {
        window.familyWealthBootNotice(['app_fixed_v9.js 初始化']);
    } else {
        document.documentElement.dataset.vueStatus = 'missing';
    }
}
