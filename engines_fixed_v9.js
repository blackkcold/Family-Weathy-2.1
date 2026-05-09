// ============================================================
// engines.js - Math utils, tax, housing, mortgage, portfolio,
//             crisis, scenario runner, simulation engine
// ============================================================

function boxMuller() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function getPercentile(arr, p) {
    if (!arr || arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.floor(sorted.length * p);
    return sorted[Math.min(idx, sorted.length - 1)];
}

function mean(arr) {
    if (!arr || arr.length === 0) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function hashStringToUint32(input) {
    let hash = 2166136261 >>> 0;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createPathRandom(seed) {
    const baseSeed = String(seed || 'family-wealth');

    const unit = (key) => {
        const hash = hashStringToUint32(`${baseSeed}|${key}`);
        return (hash + 1) / 4294967297;
    };

    return {
        seed: baseSeed,
        uniform: (key = 'uniform') => unit(key),
        normal: (key = 'normal') => {
            const u1 = Math.max(unit(`${key}|1`), 1e-12);
            const u2 = unit(`${key}|2`);
            return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
        },
        bool: (probability, key = 'bool') => unit(key) < probability,
        pickWeighted: (weights, fallback, key = 'pick') => {
            const entries = Object.entries(weights || {});
            if (entries.length === 0) return fallback;
            const positiveEntries = entries.map(([name, weight]) => [name, Math.max(0, Number(weight) || 0)]);
            const total = positiveEntries.reduce((sum, [, weight]) => sum + weight, 0);
            if (total <= 0) return fallback ?? entries[0][0];
            const roll = unit(key) * total;
            let acc = 0;
            for (const [name, weight] of positiveEntries) {
                acc += weight;
                if (roll <= acc) return name;
            }
            return positiveEntries[positiveEntries.length - 1][0] || fallback;
        }
    };
}

function pickWeighted(weights, fallback) {
    const entries = Object.entries(weights || {});
    if (entries.length === 0) return fallback;
    const roll = Math.random();
    let acc = 0;
    for (const [key, weight] of entries) {
        acc += Number(weight || 0);
        if (roll <= acc) return key;
    }
    return entries[entries.length - 1][0] || fallback;
}

function chinaIndividualIncomeTax(annualTaxableIncome) {
    let taxable = Math.max(0.0, annualTaxableIncome);
    const brackets = [36000, 144000, 300000, 420000, 660000, 960000];
    const rates = [0.03, 0.10, 0.20, 0.25, 0.30, 0.35, 0.45];
    const quick = [0, 2520, 16920, 31920, 52920, 85920, 181920];

    if (taxable <= brackets[0]) return taxable * rates[0] - quick[0];
    if (taxable <= brackets[1]) return taxable * rates[1] - quick[1];
    if (taxable <= brackets[2]) return taxable * rates[2] - quick[2];
    if (taxable <= brackets[3]) return taxable * rates[3] - quick[3];
    if (taxable <= brackets[4]) return taxable * rates[4] - quick[4];
    if (taxable <= brackets[5]) return taxable * rates[5] - quick[5];
    return taxable * rates[6] - quick[6];
}

function chinaAnnualBonusTax(annualBonus) {
    const bonus = Math.max(0, Number(annualBonus || 0));
    if (bonus <= 0) return 0;
    const monthlyEquivalent = bonus / 12;
    const brackets = [3000, 12000, 25000, 35000, 55000, 80000];
    const rates = [0.03, 0.10, 0.20, 0.25, 0.30, 0.35, 0.45];
    const quick = [0, 210, 1410, 2660, 4410, 7160, 15160];

    if (monthlyEquivalent <= brackets[0]) return bonus * rates[0] - quick[0];
    if (monthlyEquivalent <= brackets[1]) return bonus * rates[1] - quick[1];
    if (monthlyEquivalent <= brackets[2]) return bonus * rates[2] - quick[2];
    if (monthlyEquivalent <= brackets[3]) return bonus * rates[3] - quick[3];
    if (monthlyEquivalent <= brackets[4]) return bonus * rates[4] - quick[4];
    if (monthlyEquivalent <= brackets[5]) return bonus * rates[5] - quick[5];
    return bonus * rates[6] - quick[6];
}

function personAfterTaxIncome(annualSalary, annualBonus, annualPf, annualTaxCredit, personalStandardDeduction) {
    const gross = annualSalary + annualBonus;
    const taxableIncome = Math.max(0.0, gross - annualPf - personalStandardDeduction - annualTaxCredit);
    const tax = chinaIndividualIncomeTax(taxableIncome);
    return { afterTax: gross - tax, tax };
}

function personCashIncome(annualSalary, salaryType, annualBonus, bonusType, annualPf, annualTaxCredit, personalStandardDeduction, bonusTaxMode) {
    const afterTaxSalary = salaryType === 'aftertax' ? annualSalary : 0;
    const afterTaxBonus = bonusType === 'aftertax' ? annualBonus : 0;
    const pretaxSalary = salaryType === 'aftertax' ? 0 : annualSalary;
    const pretaxBonus = bonusType === 'aftertax' ? 0 : annualBonus;

    if (pretaxSalary <= 0 && pretaxBonus <= 0) {
        return { afterTax: afterTaxSalary + afterTaxBonus, tax: 0 };
    }

    if (bonusTaxMode === 'separate') {
        const salaryTaxable = Math.max(0, pretaxSalary - annualPf - personalStandardDeduction - annualTaxCredit);
        const salaryTax = chinaIndividualIncomeTax(salaryTaxable);
        const bonusTax = chinaAnnualBonusTax(pretaxBonus);
        return {
            afterTax: afterTaxSalary + afterTaxBonus + pretaxSalary + pretaxBonus - salaryTax - bonusTax,
            tax: salaryTax + bonusTax
        };
    }

    const taxableIncome = Math.max(0, pretaxSalary + pretaxBonus - annualPf - personalStandardDeduction - annualTaxCredit);
    const tax = chinaIndividualIncomeTax(taxableIncome);
    return {
        afterTax: afterTaxSalary + afterTaxBonus + pretaxSalary + pretaxBonus - tax,
        tax
    };
}

const taxEngine = {
    calculate: function(incomeTaxModule, mainSalary, mainBonus, mainPf, spouseSalary, spouseBonus, spousePf, spouseTaxCredit) {
        const params = incomeTaxModule.params;
        const personalDed = params.personal_standard_deduction_annual;

        const mainAfterTax = personCashIncome(
            mainSalary,
            params.main_salary_type || 'pretax',
            mainBonus,
            params.main_bonus_type || 'pretax',
            mainPf,
            params.main_tax_credit_annual,
            personalDed,
            params.bonus_tax_mode
        );
        const spouseAfterTax = spouseSalary > 0 || spouseBonus > 0
            ? personCashIncome(
                spouseSalary,
                params.spouse_salary_type || 'pretax',
                spouseBonus,
                params.spouse_bonus_type || 'pretax',
                spousePf,
                spouseTaxCredit,
                personalDed,
                params.bonus_tax_mode
            )
            : { afterTax: 0, tax: 0 };

        return {
            mainAfterTax,
            spouseAfterTax,
            totalAfterTax: mainAfterTax.afterTax + spouseAfterTax.afterTax
        };
    }
};

function calculateMonthlyPfBreakdown(pfModule, monthlySalary, person) {
    const params = pfModule.params || {};
    const base = Math.max(0, Number(monthlySalary || 0));
    const employeeKey = `${person}_employee_pf_rate`;
    const employerKey = `${person}_employer_pf_rate`;
    const legacyKey = `${person}_monthly_pf`;
    const hasRateInput = params[employeeKey] != null || params[employerKey] != null;

    if (!hasRateInput) {
        const legacyTotal = Math.max(0, Number(params[legacyKey] || 0));
        return {
            employee: legacyTotal / 2,
            employer: legacyTotal / 2,
            total: legacyTotal
        };
    }

    const employeeRate = clamp(Number(params[employeeKey] || 0), 0, 0.12);
    const employerRate = clamp(Number(params[employerKey] || 0), 0, 0.12);
    const employee = base * employeeRate;
    const employer = base * employerRate;
    return {
        employee,
        employer,
        total: employee + employer
    };
}

const housingEngine = {
    getTrendByYear: function(housingModule, yearIndex) {
        const p = housingModule.params;
        const tierAdjustments = {
            tier1_core: 0.006,
            tier1_outer: 0.002,
            tier2_strong: 0,
            tier3_4: -0.006
        };
        const tierAdjustment = tierAdjustments[p.city_tier] || 0;
        if (yearIndex <= 5) {
            return p.early_house_trend + tierAdjustment;
        } else if (yearIndex <= 10) {
            const progress = (yearIndex - 5) / 5;
            return p.early_house_trend + (p.recovery_house_trend - p.early_house_trend) * progress + tierAdjustment;
        } else if (yearIndex <= 15) {
            const matureMid = (p.mature_house_trend_low + p.mature_house_trend_high) / 2;
            const progress = (yearIndex - 10) / 5;
            return p.recovery_house_trend + (matureMid - p.recovery_house_trend) * progress + tierAdjustment;
        } else {
            return (p.mature_house_trend_low + p.mature_house_trend_high) / 2 + tierAdjustment;
        }
    },

    getReturns: function(housingModule, yearIndex, macroContext = {}, pathRandom = null) {
        const z1 = pathRandom && pathRandom.normal ? pathRandom.normal(`housing:${yearIndex}:z1`) : boxMuller();
        const z2 = pathRandom && pathRandom.normal ? pathRandom.normal(`housing:${yearIndex}:z2`) : boxMuller();
        const p = housingModule.params;
        const houseTrend = this.getTrendByYear(housingModule, yearIndex)
            - Number(p.policy_risk_factor || 0) * 0.01
            - Number(p.vacancy_risk_factor || 0) * 0.008
            + Number(macroContext.houseReturnAdjustment || 0);
        const corr = clamp(Number(p.correlation ?? 0), -0.95, 0.95);

        const x1 = z1;
        const x2 = corr * z1 + Math.sqrt(Math.max(0, 1 - corr * corr)) * z2;

        const rawHouseRet = houseTrend + p.house_sigma * x2;
        const houseRet = clamp(houseTrend + (1 - p.house_mean_reversion) * (rawHouseRet - houseTrend), -0.8, 1.5);

        return { houseTrend, houseRet };
    }
};

const mortgageEngine = {
    calculateMonthlyEMI: function(principal, annualRate, termYears) {
        const p = Number(principal || 0);
        const r = Number(annualRate || 0) / 12;
        const n = Math.max(1, Math.round(Number(termYears || 0) * 12));
        if (p <= 0) return 0;
        if (r <= 0) return p / n;
        return p * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
    },

    getScheduledPayment: function(mortgageModule, loanBal, originalLoan, monthsPaid) {
        const p = mortgageModule.params;
        const totalMonths = Math.max(1, Math.round(Number(p.loan_term_years || 30) * 12));
        const remainingMonths = Math.max(1, totalMonths - monthsPaid);
        const monthlyRate = p.mortgage_annual_rate / 12;

        if (p.repayment_type === 'equal_principal') {
            const monthlyPrincipal = Math.max(0, originalLoan) / totalMonths;
            return Math.min(loanBal + loanBal * monthlyRate, monthlyPrincipal + loanBal * monthlyRate);
        }

        if (p.auto_calculate_emi) {
            const basePayment = this.calculateMonthlyEMI(originalLoan, p.mortgage_annual_rate, p.loan_term_years);
            if (p.prepay_strategy === 'reduce_payment' && monthsPaid > 0) {
                return this.calculateMonthlyEMI(loanBal, p.mortgage_annual_rate, remainingMonths / 12);
            }
            return basePayment;
        }

        return Number(p.monthly_emi || 0);
    },

    runOneYear: function(mortgageModule, loanBal, annualBonusRepay, originalLoan, monthsPaid = 0) {
        const p = mortgageModule.params;
        const monthlyRate = p.mortgage_annual_rate / 12;
        let paymentMonths = 0;
        let annualInterestPaid = 0;
        let annualPrincipalPaid = 0;
        let freedCashAfterPayoff = 0;
        let totalMonthsPaid = monthsPaid;
        const freedMonthlyCash = p.auto_calculate_emi
            ? this.calculateMonthlyEMI(originalLoan, p.mortgage_annual_rate, p.loan_term_years)
            : Number(p.monthly_emi || 0);

        for (let m = 0; m < 12; m++) {
            if (loanBal <= 0) {
                freedCashAfterPayoff += freedMonthlyCash * p.post_mortgage_invest_ratio;
            } else {
                const interest = loanBal * monthlyRate;
                const scheduledPayment = Math.min(this.getScheduledPayment(mortgageModule, loanBal, originalLoan, totalMonthsPaid), loanBal + interest);
                const principal = Math.max(0.0, scheduledPayment - interest);
                loanBal = Math.max(0.0, loanBal - principal);
                annualInterestPaid += interest;
                annualPrincipalPaid += principal;
                paymentMonths++;
                totalMonthsPaid++;
            }
        }

        let bonusRepayApplied = 0;
        if (loanBal > 0 && annualBonusRepay > 0) {
            bonusRepayApplied = Math.min(loanBal, annualBonusRepay);
            loanBal -= bonusRepayApplied;
            annualPrincipalPaid += bonusRepayApplied;
        }

        return {
            loanBalEnd: loanBal,
            annualInterestPaid,
            annualPrincipalPaid,
            paymentMonths,
            monthsPaidEnd: totalMonthsPaid,
            freedCashAfterPayoff,
            bonusRepayApplied
        };
    }
};

const portfolioEngine = {
    getReturns: function(portfolioModule, yearIndex, macroContext = {}, pathRandom = null) {
        const p = portfolioModule.params;
        const macroAdjustment = Number(macroContext.investReturnAdjustment || 0);

        if (portfolioModule.mode === 'simple') {
            const z = pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:simple`) : boxMuller();
            return clamp(p.invest_mu + macroAdjustment + p.invest_sigma * z, -0.95, 1.5);
        } else {
            const z1 = pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:z1`) : boxMuller();
            const z2 = pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:z2`) : boxMuller();

            const x1 = z1;
            const corr = clamp(Number(p.correlation || 0), -0.95, 0.95);
            const x2 = corr * z1 + Math.sqrt(Math.max(0, 1 - corr * corr)) * z2;

            const equityRet = p.equity_mu + p.equity_sigma * x1;
            const bondRet = p.bond_mu + p.bond_sigma * x2;
            const cashRet = p.cash_mu + p.cash_sigma * (pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:cash`) : boxMuller());
            const goldRet = p.gold_mu + p.gold_sigma * (pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:gold`) : boxMuller());
            const overseasRet = p.overseas_mu + p.overseas_sigma * (pathRandom && pathRandom.normal ? pathRandom.normal(`portfolio:${yearIndex}:overseas`) : boxMuller());

            const totalRet = (
                equityRet * p.equity_alloc +
                bondRet * p.bond_alloc +
                cashRet * p.cash_alloc +
                goldRet * p.gold_alloc +
                overseasRet * p.overseas_alloc
            );

            return clamp(totalRet + macroAdjustment, -0.95, 1.5);
        }
    },

    rebalance: function(portfolioModule, currentAlloc, totalValue) {
        if (portfolioModule.params.rebalance_mode === 'none') return {};
        const threshold = portfolioModule.params.rebalance_threshold || 0.05;
        return {};
    }
};

const crisisEngine = {
    macroProfiles: {
        normal: { crisisProbMult: 0.8, investReturnAdjustment: 0, houseReturnAdjustment: 0, salaryGrowthAdjustment: 0, bonusRatio: 1 },
        slowdown: { crisisProbMult: 1.25, investReturnAdjustment: -0.015, houseReturnAdjustment: -0.008, salaryGrowthAdjustment: -0.008, bonusRatio: 0.85 },
        recession: { crisisProbMult: 2.25, investReturnAdjustment: -0.055, houseReturnAdjustment: -0.025, salaryGrowthAdjustment: -0.02, bonusRatio: 0.65 },
        recovery: { crisisProbMult: 0.9, investReturnAdjustment: 0.018, houseReturnAdjustment: 0.012, salaryGrowthAdjustment: 0.006, bonusRatio: 1.05 }
    },

    nextMacroState: function(crisisModule, currentState, pathRandom = null, yearIndex = 0) {
        const p = crisisModule.params;
        if (p.macro_state_mode !== 'state_machine') return 'normal';
        const weights = p.state_transition_matrix && p.state_transition_matrix[currentState];
        if (pathRandom && pathRandom.pickWeighted) {
            return pathRandom.pickWeighted(weights, currentState || 'normal', `macro:${currentState}:${yearIndex}`);
        }
        return pickWeighted(weights, currentState || 'normal');
    },

    getYearContext: function(crisisModule, currentState, pathRandom = null, yearIndex = 0) {
        const p = crisisModule.params;
        const macroState = this.nextMacroState(crisisModule, currentState, pathRandom, yearIndex);
        const profile = this.macroProfiles[macroState] || this.macroProfiles.normal;
        const crisisProb = clamp(Number(p.crisis_prob || 0) * profile.crisisProbMult, 0, 0.95);
        const crisis = pathRandom && pathRandom.bool
            ? pathRandom.bool(crisisProb, `crisis:${yearIndex}:${macroState}`)
            : Math.random() < crisisProb;

        return {
            macroState,
            crisis,
            investReturnAdjustment: profile.investReturnAdjustment,
            houseReturnAdjustment: profile.houseReturnAdjustment,
            salaryGrowthAdjustment: profile.salaryGrowthAdjustment,
            bonusRatio: crisis ? p.bonus_cut_ratio_in_crisis : profile.bonusRatio,
            mainUnemploymentMonths: crisis ? Number(p.unemployment_months || 0) : 0,
            spouseUnemploymentMonths: crisis ? Number(p.spouse_unemployment_months || 0) : 0
        };
    },

    applyAssetShock: function(crisisModule, cash, houseVal, buyHouse, yearContext) {
        const p = crisisModule.params;
        let newCash = cash;
        let newHouseVal = houseVal;
        let cashLoss = 0;
        let houseLoss = 0;

        if (yearContext.crisis) {
            const oldCash = newCash;
            const oldHouseVal = newHouseVal;
            newCash *= (1 + p.crisis_cash_drawdown);
            if (buyHouse && newHouseVal > 0) {
                newHouseVal *= (1 + p.crisis_house_drawdown);
            }
            cashLoss = Math.max(0, oldCash - newCash);
            houseLoss = Math.max(0, oldHouseVal - newHouseVal);
        }

        return { newCash, newHouseVal, cashLoss, houseLoss };
    }
};

const scenarioRunner = {
    scenarios: {
        base: { inflation: 0.025, invest_mu: 0.055, crisis_prob: 0.06 },
        high_inflation: { inflation: 0.04, invest_mu: 0.06, crisis_prob: 0.06 },
        housing_downturn: { inflation: 0.03, invest_mu: 0.04, house_sigma: 0.12 },
        low_growth: { inflation: 0.015, invest_mu: 0.035, salary_growth: 0.015 },
        job_loss: { crisis_prob: 0.12, unemployment_months: 9 },
        bull_market: { inflation: 0.025, invest_mu: 0.09, invest_sigma: 0.22 },
        double_shock: { crisis_prob: 0.15, crisis_cash_drawdown: -0.35, inflation: 0.035 }
    },

    runScenario: function(baseConfig, scenarioName, years, nSims, runSeed = null) {
        const scenario = this.scenarios[scenarioName];
        if (!scenario) return null;

        const simConfig = JSON.parse(JSON.stringify(baseConfig));

        for (const [key, value] of Object.entries(scenario)) {
            if (key in simConfig.base) simConfig.base[key] = value;
            if (key in simConfig.portfolio_module.params) simConfig.portfolio_module.params[key] = value;
            if (key in simConfig.crisis_module.params) simConfig.crisis_module.params[key] = value;
            if (key in simConfig.housing_module.params) simConfig.housing_module.params[key] = value;
            if (key === 'salary_growth') {
                simConfig.income_tax_module.params.main_salary_growth = value;
                simConfig.income_tax_module.params.spouse_salary_growth = Math.max(0, value - 0.005);
            }
        }

        const results = simulationEngine.runFullSimulation(simConfig, years, nSims, runSeed);
        return { scenario: scenarioName, results };
    },

    runAllScenarios: function(baseConfig, selectedScenarios, years, nSims, runSeed = null) {
        const results = {};
        for (const scenarioName of selectedScenarios) {
            results[scenarioName] = this.runScenario(baseConfig, scenarioName, years, nSims, runSeed);
        }
        return results;
    }
};

const simulationEngine = {
    createPathRandom: function(runSeed, pathIndex = 0) {
        return createPathRandom(`${runSeed || 'family-wealth'}:${pathIndex}`);
    },

    calculatePfWithdrawal: function(pfModule, pfBalance, buyHouse, mortgageCost, rentCost) {
        if (!pfModule.enabled) return 0;
        const p = pfModule.params;
        const mode = p.pf_withdraw_mode;
        if (mode === 'none') return 0;

        const cap = Math.max(0, Number(p.pf_withdraw_cap_annual || Infinity));
        const available = Math.max(0, pfBalance * clamp(Number(p.pf_available_ratio || 0), 0, 1));
        let eligibleCost = 0;

        if (mode === 'mortgage' && buyHouse) eligibleCost = mortgageCost;
        if (mode === 'rent' && !buyHouse) eligibleCost = rentCost;
        if (mode === 'custom') eligibleCost = available;

        return Math.min(available, cap, Math.max(0, eligibleCost));
    },

    checkRuin: function(cfg, cash, annualIncome, necessaryAnnualCost, debtServiceAnnual) {
        const params = cfg.analysis_module && cfg.analysis_module.params ? cfg.analysis_module.params : {};
        const minCashBuffer = Number(cfg.base.min_cash_buffer || 0);
        if (params.ruin_definition_mode !== 'layered') return cash < minCashBuffer;

        const emergencyMonths = Math.max(0, Number(params.emergency_fund_months_threshold || 0));
        const emergencyThreshold = Math.max(minCashBuffer, (necessaryAnnualCost / 12) * emergencyMonths);
        const debtServiceRatio = annualIncome > 0
            ? debtServiceAnnual / annualIncome
            : (debtServiceAnnual > 0 ? Infinity : 0);
        const debtStress = debtServiceRatio > Number(params.dscr_threshold || 0.4);

        return cash < minCashBuffer || (cash < emergencyThreshold && debtStress);
    },

    applyLiquidReturn: function(cash, investRet, cfg) {
        if (cash >= 0) return cash * (1 + investRet);
        const borrowingRate = Math.max(0.03, Number(cfg.mortgage_module.params.mortgage_annual_rate || 0) + 0.02);
        return cash * (1 + borrowingRate);
    },

    simulateOnePath: function(cfg, buyHouse, dualIncome, pathRandom = null) {
        const { base, income_tax_module, pf_module, housing_module, mortgage_module, portfolio_module, crisis_module, life_events_module, insurance_module } = cfg;
        const randomSource = pathRandom && typeof pathRandom.normal === 'function'
            ? pathRandom
            : createPathRandom(`legacy:${Date.now()}:${Math.random()}`);

        let cash, houseVal, loanBal;
        const originalLoan = Math.max(0, Number(housing_module.params.loan_balance || 0));
        if (buyHouse) {
            cash = base.start_cash;
            houseVal = housing_module.params.house_price;
            loanBal = originalLoan;
            const downPayment = Math.max(0, housing_module.params.house_price - housing_module.params.loan_balance);
            cash -= (downPayment + housing_module.params.purchase_tax_and_fees);
        } else {
            cash = base.start_cash;
            houseVal = 0;
            loanBal = 0;
        }

        let ruined = false;
        let ruinYear = null;
        let crisisCount = 0;
        let trace = [];
        let loanFreeYear = null;
        let cumulativeDiscountedRent = 0;
        let pfBalance = 0;
        let mortgageMonthsPaid = 0;
        let macroState = 'normal';
        let incomeRecoveryLeft = 0;

        for (let y = 1; y <= cfg.meta.years; y++) {
            const yearOffset = y - 1;
            const yearContext = crisisEngine.getYearContext(crisis_module, macroState, randomSource, y);
            macroState = yearContext.macroState;
            const investRet = portfolioEngine.getReturns(portfolio_module, y, yearContext, randomSource);

            const shock = crisisEngine.applyAssetShock(crisis_module, cash, houseVal, buyHouse, yearContext);

            if (yearContext.crisis) crisisCount++;
            cash = shock.newCash;
            if (buyHouse) houseVal = shock.newHouseVal;

            const recoveryLag = Math.max(1, Number(crisis_module.params.income_recovery_lag || 1));
            const recoveryPenalty = incomeRecoveryLeft > 0
                ? Math.max(0.75, 1 - 0.12 * incomeRecoveryLeft / recoveryLag)
                : 1;
            const mainGrowth = Math.max(-0.5, Number(income_tax_module.params.main_salary_growth || 0) + Number(yearContext.salaryGrowthAdjustment || 0));
            const spouseGrowth = Math.max(-0.5, Number(income_tax_module.params.spouse_salary_growth || 0) + Number(yearContext.salaryGrowthAdjustment || 0));
            const salaryFactor = Math.pow(1 + mainGrowth, yearOffset) * recoveryPenalty;
            const spouseSalaryFactor = dualIncome ? Math.pow(1 + spouseGrowth, yearOffset) * recoveryPenalty : 0;
            const bonusFactor = Math.pow(1 + 0.02 + Number(yearContext.salaryGrowthAdjustment || 0) / 2, yearOffset);

            let curSalaryMonthly = income_tax_module.params.main_monthly_salary * salaryFactor;
            const mainPf = calculateMonthlyPfBreakdown(pf_module, income_tax_module.params.main_monthly_salary * salaryFactor, 'main');
            let curBonusTrend = income_tax_module.params.main_annual_bonus * bonusFactor;
            let bonusShockMain = Math.max(-0.95, randomSource.normal(`bonus:main:${y}`) * crisis_module.params.annual_bonus_volatility);
            let curBonus = curBonusTrend * (1 + bonusShockMain) * yearContext.bonusRatio;

            let spouseSalaryMonthly = dualIncome ? income_tax_module.params.spouse_monthly_salary * spouseSalaryFactor : 0;
            const spousePf = dualIncome
                ? calculateMonthlyPfBreakdown(pf_module, income_tax_module.params.spouse_monthly_salary * spouseSalaryFactor, 'spouse')
                : { employee: 0, employer: 0, total: 0 };
            let spouseBonusTrend = dualIncome ? income_tax_module.params.spouse_annual_bonus * bonusFactor : 0;
            let bonusShockSpouse = dualIncome ? Math.max(-0.95, randomSource.normal(`bonus:spouse:${y}`) * crisis_module.params.annual_bonus_volatility) : 0;
            let spouseBonus = spouseBonusTrend * (1 + bonusShockSpouse) * yearContext.bonusRatio;

            const mainUnemploymentFactor = Math.max(0, 12 - yearContext.mainUnemploymentMonths) / 12;
            const spouseUnemploymentFactor = Math.max(0, 12 - yearContext.spouseUnemploymentMonths) / 12;
            curSalaryMonthly *= mainUnemploymentFactor;
            spouseSalaryMonthly *= spouseUnemploymentFactor;

            const mainSalaryAnnual = curSalaryMonthly * 12;
            const mainBonusAnnual = curBonus;
            const spouseSalaryAnnual = spouseSalaryMonthly * 12;
            const spouseBonusAnnual = spouseBonus;
            const mainPfDeductAnnual = pf_module.enabled ? mainPf.employee * 12 : 0;
            const spousePfDeductAnnual = pf_module.enabled ? spousePf.employee * 12 : 0;
            const mainPfAnnual = pf_module.enabled ? mainPf.total * 12 : 0;
            const spousePfAnnual = pf_module.enabled ? spousePf.total * 12 : 0;

            const { totalAfterTax, mainAfterTax, spouseAfterTax } = taxEngine.calculate(
                income_tax_module, mainSalaryAnnual, mainBonusAnnual, mainPfDeductAnnual,
                spouseSalaryAnnual, spouseBonusAnnual, spousePfDeductAnnual,
                dualIncome ? income_tax_module.params.spouse_tax_credit_annual : 0
            );

            const annualPfTotal = mainPfAnnual + spousePfAnnual;
            const activeBonusTotal = mainBonusAnnual + spouseBonusAnnual;
            pfBalance += annualPfTotal;

            const annualLivingCost = base.annual_living_cost * Math.pow(1 + base.living_cost_growth, yearOffset);

            cash = this.applyLiquidReturn(cash, investRet, cfg);

            let annualHousingCost = 0;
            let annualDebtService = 0;
            let pfWithdrawal = 0;
            if (buyHouse) {
                const { houseRet } = housingEngine.getReturns(housing_module, y, yearContext, randomSource);
                houseVal *= (1 + houseRet);
                const annualHouseMaintenance = Math.max(0.0, houseVal) * housing_module.params.annual_house_maintenance_ratio;

                const bonusRepayBudget = (loanBal > 0) ? activeBonusTotal * mortgage_module.params.extra_repay_bonus_ratio : 0;
                const mortgagePack = mortgageEngine.runOneYear(mortgage_module, loanBal, bonusRepayBudget, originalLoan, mortgageMonthsPaid);
                loanBal = mortgagePack.loanBalEnd;
                mortgageMonthsPaid = mortgagePack.monthsPaidEnd;
                annualDebtService = mortgagePack.annualInterestPaid + mortgagePack.annualPrincipalPaid;
                annualHousingCost = annualDebtService + annualHouseMaintenance;
                pfWithdrawal = this.calculatePfWithdrawal(pf_module, pfBalance, true, annualDebtService, 0);
                pfBalance -= pfWithdrawal;

                cash += (
                    totalAfterTax
                    + pfWithdrawal
                    - mortgagePack.annualInterestPaid
                    - mortgagePack.annualPrincipalPaid
                    - annualLivingCost
                    - annualHouseMaintenance
                    + mortgagePack.freedCashAfterPayoff
                );

                if (loanBal <= 0 && loanFreeYear === null) {
                    loanFreeYear = (y - 1) + mortgagePack.paymentMonths / 12;
                }
            } else {
                const rentAnnual = housing_module.params.monthly_rent * Math.pow(1 + housing_module.params.rent_growth_anchor, yearOffset) * 12;
                const discountedRentAnnual = rentAnnual / Math.pow(1 + base.inflation, y);
                cumulativeDiscountedRent += discountedRentAnnual;
                annualHousingCost = rentAnnual;
                pfWithdrawal = this.calculatePfWithdrawal(pf_module, pfBalance, false, 0, rentAnnual);
                pfBalance -= pfWithdrawal;
                const annualCashInflow = totalAfterTax + pfWithdrawal;
                cash += annualCashInflow - rentAnnual - annualLivingCost;
            }

            const { cashImpact: eventImpact } = lifeEventEngine.processYear(life_events_module, y, cash, base.inflation, randomSource);
            cash += eventImpact;

            const { premium: insurancePremium, crisisOffset } = insuranceEngine.processYear(insurance_module, yearContext.crisis);
            if (yearContext.crisis && crisisOffset > 0) {
                cash += shock.cashLoss * crisisOffset;
            }
            cash -= insurancePremium;

            const necessaryAnnualCost = annualLivingCost + annualHousingCost + insurancePremium;
            if (this.checkRuin(cfg, cash, totalAfterTax, necessaryAnnualCost, annualDebtService) && !ruined) {
                ruined = true;
                ruinYear = y;
            }

            if (yearContext.crisis) {
                incomeRecoveryLeft = Math.max(incomeRecoveryLeft, Math.max(0, Number(crisis_module.params.income_recovery_lag || 0)));
            } else if (incomeRecoveryLeft > 0) {
                incomeRecoveryLeft--;
            }

            if (!Number.isFinite(cash) || !Number.isFinite(houseVal) || !Number.isFinite(loanBal) || !Number.isFinite(pfBalance)) {
                throw new Error(`Non-finite state at year ${y}: cash=${cash}, house=${houseVal}, loan=${loanBal}, pf=${pfBalance}`);
            }

            const totalNominal = cash + pfBalance + (buyHouse ? Math.max(0, houseVal - loanBal) : 0);
            const totalReal = totalNominal / Math.pow(1 + base.inflation, y);
            trace.push({ year: y, totalReal, totalNominal, cash, pfBalance, macroState });
        }

        const finalNominal = cash + pfBalance + (buyHouse ? Math.max(0, houseVal - loanBal) : 0);
        const finalInflationFactor = Math.pow(1 + base.inflation, cfg.meta.years);
        const finalReal = finalNominal / finalInflationFactor;

        return {
            finalNominal,
            finalReal,
            ruined,
            ruinYear,
            crisisCount,
            loanFreeYear,
            trace,
            finalCash: cash,
            finalPfBalance: pfBalance,
            finalCashReal: cash / finalInflationFactor,
            finalPfBalanceReal: pfBalance / finalInflationFactor,
            finalHouseVal: houseVal,
            finalLoanBal: loanBal,
            cumulativeDiscountedRent
        };
    },

    summarizeResults: function(results, years) {
        const realVals = results.map(r => r.finalReal);
        const nominalVals = results.map(r => r.finalNominal);
        const cashVals = results.map(r => r.finalCashReal || 0);
        const pfVals = results.map(r => r.finalPfBalanceReal || 0);
        const ruinedFlags = results.map(r => r.ruined ? 1 : 0);
        const ruinYears = results.map(r => r.ruinYear).filter(y => y !== null);
        const crisisCounts = results.map(r => (isNaN(r.crisisCount) || r.crisisCount == null) ? 0 : r.crisisCount);
        const loanFreeYears = results.map(r => r.loanFreeYear).filter(y => y !== null && !isNaN(y));

        realVals.sort((a, b) => a - b);
        nominalVals.sort((a, b) => a - b);
        cashVals.sort((a, b) => a - b);
        pfVals.sort((a, b) => a - b);

        const medianTrace = [];
        const p10Trace = [], p90Trace = [];
        for (let y = 0; y < years; y++) {
            const yearVals = results.map(r => r.trace[y].totalReal / 10000);
            yearVals.sort((a, b) => a - b);
            medianTrace.push(getPercentile(yearVals, 0.5));
            p10Trace.push(getPercentile(yearVals, 0.1));
            p90Trace.push(getPercentile(yearVals, 0.9));
        }

        return {
            mean_nominal_wan: mean(nominalVals) / 10000,
            median_nominal_wan: getPercentile(nominalVals, 0.5) / 10000,
            mean_real_wan: mean(realVals) / 10000,
            median_real_wan: getPercentile(realVals, 0.5) / 10000,
            median_liquid_cash_wan: getPercentile(cashVals, 0.5) / 10000,
            median_pf_balance_wan: getPercentile(pfVals, 0.5) / 10000,
            p10_real_wan: getPercentile(realVals, 0.1) / 10000,
            p25_real_wan: getPercentile(realVals, 0.25) / 10000,
            p75_real_wan: getPercentile(realVals, 0.75) / 10000,
            p90_real_wan: getPercentile(realVals, 0.9) / 10000,
            ruin_probability: mean(ruinedFlags),
            avg_ruin_year: ruinYears.length > 0 ? mean(ruinYears) : NaN,
            avg_crisis_count: mean(crisisCounts),
            avg_loan_free_year: loanFreeYears.length > 0 ? mean(loanFreeYears) : NaN,
            median_trace: medianTrace,
            p10_trace: p10Trace,
            p90_trace: p90Trace
        };
    },

    computeAssetComposition: function(buyResults, rentResults, years, inflation) {
        const inflationFactor = Math.pow(1 + inflation, years);

        const buyCashArr = buyResults.map(r => (r.finalCash || 0) / inflationFactor / 10000).sort((a, b) => a - b);
        const buyPfArr = buyResults.map(r => (r.finalPfBalance || 0) / inflationFactor / 10000).sort((a, b) => a - b);
        const buyEquityArr = buyResults.map(r => Math.max(0, (r.finalHouseVal || 0) - (r.finalLoanBal || 0)) / inflationFactor / 10000).sort((a, b) => a - b);
        const rentCashArr = rentResults.map(r => (r.finalCash || 0) / inflationFactor / 10000).sort((a, b) => a - b);
        const rentPfArr = rentResults.map(r => (r.finalPfBalance || 0) / inflationFactor / 10000).sort((a, b) => a - b);
        const discountedRentArr = rentResults.map(r => (r.cumulativeDiscountedRent || 0) / 10000).sort((a, b) => a - b);

        const buyMedianCash = getPercentile(buyCashArr, 0.5);
        const buyMedianPf = getPercentile(buyPfArr, 0.5);
        const buyMedianEquity = getPercentile(buyEquityArr, 0.5);
        const rentMedianCash = getPercentile(rentCashArr, 0.5);
        const rentMedianPf = getPercentile(rentPfArr, 0.5);
        const discountedRentMedian = getPercentile(discountedRentArr, 0.5);

        return {
            buy: {
                cashWan: (buyMedianCash || 0).toFixed(2),
                pfWan: (buyMedianPf || 0).toFixed(2),
                equityWan: (buyMedianEquity || 0).toFixed(2),
                totalWan: ((buyMedianCash || 0) + (buyMedianPf || 0) + (buyMedianEquity || 0)).toFixed(2)
            },
            rent: {
                cashWan: (rentMedianCash || 0).toFixed(2),
                pfWan: (rentMedianPf || 0).toFixed(2),
                rentCostWan: (discountedRentMedian || 0).toFixed(2),
                totalWan: ((rentMedianCash || 0) + (rentMedianPf || 0)).toFixed(2)
            }
        };
    },

    computeDecisionMetrics: function(buyResults, rentResults, years) {
        const buySummary = this.summarizeResults(buyResults, years);
        const rentSummary = this.summarizeResults(rentResults, years);
        const diffTrace = buySummary.median_trace.map((v, idx) => v - rentSummary.median_trace[idx]);
        let crossoverYear = null;

        for (let i = 0; i < diffTrace.length; i++) {
            if (diffTrace[i] >= 0) {
                if (i === 0 || diffTrace[i - 1] >= 0) {
                    crossoverYear = i + 1;
                } else {
                    const prev = diffTrace[i - 1];
                    const cur = diffTrace[i];
                    const ratio = Math.abs(prev) / (Math.abs(prev) + Math.abs(cur));
                    crossoverYear = Number((i + ratio).toFixed(1));
                }
                break;
            }
        }

        const pairCount = Math.min(buyResults.length, rentResults.length);
        let buyWins = 0;
        for (let i = 0; i < pairCount; i++) {
            if (buyResults[i].finalReal > rentResults[i].finalReal) buyWins++;
        }
        const buyWinProbability = pairCount > 0 ? buyWins / pairCount : 0;
        const finalMedianDiffWan = buySummary.median_real_wan - rentSummary.median_real_wan;

        return {
            median_crossover_year: crossoverYear,
            buy_win_probability: buyWinProbability,
            rent_win_probability: 1 - buyWinProbability,
            final_median_diff_wan: finalMedianDiffWan,
            final_winner: finalMedianDiffWan >= 0 ? 'buy' : 'rent'
        };
    },

    computeCostComparison: function(cfg, years) {
        const buy = [];
        const rent = [];
        const inflation = cfg.base.inflation;
        
        // 首付+税费（第0年，不折现）
        const originalLoan = Math.max(0, Number(cfg.housing_module.params.loan_balance || 0));
        let loanBal = originalLoan;
        let monthsPaid = 0;
        let cumBuy = Math.max(0, cfg.housing_module.params.house_price - cfg.housing_module.params.loan_balance) + cfg.housing_module.params.purchase_tax_and_fees;
        let cumRent = 0;
        
        for (let y = 1; y <= years; y++) {
            const yearOffset = y - 1;
            const discountFactor = Math.pow(1 + inflation, y);
            
            const annualLivingCost = cfg.base.annual_living_cost * Math.pow(1 + cfg.base.living_cost_growth, yearOffset);
            const annualMaintBase = cfg.housing_module.params.house_price * Math.pow(1 + (cfg.housing_module.params.recovery_house_trend || 0), yearOffset);
            const annualMaint = Math.max(0, annualMaintBase) * cfg.housing_module.params.annual_house_maintenance_ratio;
            const mortgagePack = mortgageEngine.runOneYear(cfg.mortgage_module, loanBal, 0, originalLoan, monthsPaid);
            loanBal = mortgagePack.loanBalEnd;
            monthsPaid = mortgagePack.monthsPaidEnd;
            const annualMortgage = mortgagePack.annualInterestPaid + mortgagePack.annualPrincipalPaid;
            
            // 折现到当前购买力
            const discountedBuyCost = (annualMortgage + annualMaint + annualLivingCost) / discountFactor;
            cumBuy += discountedBuyCost;
            
            const annualRent = cfg.housing_module.params.monthly_rent * Math.pow(1 + cfg.housing_module.params.rent_growth_anchor, yearOffset) * 12;
            const discountedRentCost = (annualRent + annualLivingCost) / discountFactor;
            cumRent += discountedRentCost;
            
            buy.push((cumBuy / 10000).toFixed(2) * 1);
            rent.push((cumRent / 10000).toFixed(2) * 1);
        }
        return { buy, rent };
    },

    computeCrisisDistribution: function(results) {
        const counts = {};
        for (const r of results) {
            const count = r.crisisCount || 0;
            counts[count] = (counts[count] || 0) + 1;
        }
        return counts;
    },

    runFullSimulation: function(appConfig, years, nSims, runSeed = null) {
        const buyArr = [], rentArr = [];
        const dualIncome = appConfig.meta.household_mode === 'dual_income';
        const seed = runSeed || `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

        for (let i = 0; i < nSims; i++) {
            const pathRandom = this.createPathRandom(seed, i);
            buyArr.push(this.simulateOnePath(appConfig, true, dualIncome, pathRandom));
            rentArr.push(this.simulateOnePath(appConfig, false, dualIncome, pathRandom));
        }

        const buySummary = this.summarizeResults(buyArr, years);
        const rentSummary = this.summarizeResults(rentArr, years);
        const composition = this.computeAssetComposition(buyArr, rentArr, years, appConfig.base.inflation);
        const crisisDist = this.computeCrisisDistribution(buyArr);
        const decisionMetrics = this.computeDecisionMetrics(buyArr, rentArr, years);

        return {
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
    }
};
