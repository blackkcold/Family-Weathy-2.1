# Family Weathy 2.1

> 🏠 基于 Monte Carlo 模拟的家庭资产韧性仿真引擎

**买房 vs 租房决策 | 资产配置 | 风险压力测试**

![Vue 3](https://img.shields.io/badge/Vue-3-42b883)
![Chart.js](https://img.shields.io/badge/Chart.js-4.x-yellow)
![Monte Carlo](https://img.shields.io/badge/Monte%20Carlo-Simulation-red)

**Family Weathy 2.1 — Household Finance Monte Carlo Simulator.** Explore hypothetical buy-vs-rent scenarios, mortgages, cash flows, portfolio allocations and stress tests in a browser. Results depend on assumptions and random paths, not guaranteed outcomes.

> 仅供情景模拟与学习使用。模型、税费和利率预设可能已过时，结果不是个人投资、购房、税务或贷款建议。请独立核对实际规则与数据。

> For educational scenario modeling only; this is not personalized financial, tax, mortgage or investment advice.

## 在线体验 / Try online

**[打开家庭财务模拟器 / Open the browser simulator](https://blackkcold.github.io/Family-Weathy-2.1/index_split_full_fixed_v9.html)**

不需要下载代码即可尝试。选择「均衡对比」等内置假设，点击「开始计算」，查看买房与租房的中位数路径、P10/P90 区间和压力测试表。

No code download is needed for a demo: choose a built-in hypothetical preset (e.g. 均衡对比 / Balanced comparison), then click **开始计算 / Run**. Results are simulated, not financial recommendations. The initial load uses external UI dependencies; use hypothetical inputs rather than real personal financial data.

## 功能

- **Monte Carlo 模拟** - 500~5000 次随机路径，Box-Muller 正态分布
- **买房 vs 租房** - 中位交汇年、跑赢率、累计成本对比
- **中国税务** - 个税7级累进、年终奖计税、专项附加扣除
- **公积金** - 双侧缴存、抵房贷/抵房租
- **投资组合** - 现金/债券/股票/黄金/海外，动态再平衡
- **危机压力测试** - 宏观状态机、7种预设情景
- **高级分析** - 敏感性分析、目标求解

## 本地运行 / Run locally

1. Clone or download the repository.
2. Start a local static server from the repository directory:

```bash
git clone https://github.com/blackkcold/Family-Weathy-2.1.git
cd Family-Weathy-2.1
python3 -m http.server 8080 --bind 127.0.0.1
```

3. Open <http://127.0.0.1:8080/index_split_full_fixed_v9.html>.
4. Select a built-in hypothetical scenario and click **开始计算 / Run**. No real personal financial information is needed to try the simulator.

This is a browser application; first load may need network access for the external UI libraries referenced by the page.

## 文件

```
├── index_split_full_fixed_v9.html  # 主应用
├── style_bundle_v9.css             # 样式
├── config_fixed_v9.js             # 配置 & 预设
├── app_fixed_v9.js                # Vue 逻辑
├── charts_fixed_v9.js             # 图表
└── engines_fixed_v9.js             # 仿真引擎
```

## 预设

| 预设 | 说明 |
|------|------|
| 均衡对比 | 默认参数，了解买租分界 |
| 稳健防守 | 高现金缓冲，低波动 |
| 成长激进 | 高权益配置，尾部风险 |
| 租房优先 | 偏向租房和投资现金流 |

## 模块

- `Base` - 初始资金、通胀、生活成本
- `Income Tax` - 工资、奖金、个税、专项扣除
- `PF` - 公积金缴存与提取
- `Housing` - 房价趋势、租金涨幅
- `Mortgage` - 等额本息/本金、LPR、提前还款
- `Portfolio` - 资产配置、再平衡
- `Crisis` - 危机概率、失业、宏观状态机
- `Life Events` - 教育、育儿、养老等
- `Insurance` - 重疾、医疗、寿险、意外
- `Analysis` - 破产判定、情景、敏感性、目标求解

## 图表

- 买房 vs 租房中位数路径
- P10/P50/P90 区间图
- 净资产组成饼图
- 压力测试表
- 情景对比 / 危机分布 / 资产配置 / 累计成本

## 情景

`基准` `高通胀` `房产下行` `低增长` `失业冲击` `牛市` `双重冲击`

## 输出指标

- 中位数/P10/P90 真实净资产
- 破产概率
- 平均还清房贷年份
- 危机命中次数
- 期末流动现金 / 公积金

## 许可 / License

本项目自有代码、配置和文档采用 [MIT + NO CLAUDE License（MITNC-1.0）](LICENSE)，`LicenseRef-MITNC-1.0`，属于源码可用（source-available）许可。第 2 节排除 Anthropic 及相关 Claude 系统和用途。此前在 MIT 声明下分发的版本仍保留原有授权；外部 Vue、Chart.js 等依赖、字体以及其他第三方材料继续适用各自许可。

Project-owned code, configuration and documentation are now source-available under [MITNC-1.0](LICENSE). Earlier copies distributed under the MIT statement retain their prior grants. External Vue, Chart.js and other third-party materials remain under their own licenses.
