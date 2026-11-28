# FISH WAVE INDEX · 鱼波周期指数 (FWI)

> **不预测价格，只识别周期。** READ THE CYCLE. NOT JUST THE PRICE.

一个基于免费公开数据的加密货币市场周期分析系统。通过五大因子量化市场所处的周期阶段，而不是预测价格方向。

## 核心指数

| 指数 | 含义 | 范围 |
|---|---|---|
| **FWI** | 周期温度（五项因子加权） | 0–100 |
| **CM** | 周期动能（改善 / 恶化方向） | -100 – +100 |
| **FRI** | 风险指数（杠杆/波动/回撤/流动性） | 0–100 |

周期阶段：冰封期 (0–20) · 蓄势期 (20–40) · 修复期 (40–60) · 扩张期 (60–80) · 过热期 (80–100)

## 五大因子

| 因子 | 权重 | 主要数据 |
|---|---:|---|
| 趋势结构 Trend | 25% | BTC/ETH EMA/SMA 结构、趋势斜率 |
| 市场广度 Breadth | 20% | TOP20 高于 EMA50/SMA200 比例 |
| 现货资金 Spot Flow | 20% | Binance taker 主动买卖代理 |
| 杠杆风险 Leverage | 15% | OI、资金费率、合约/现货量比 |
| 情绪估值 Valuation | 20% | 恐惧贪婪指数、200周/200日均线偏离 |

## 快速开始

```bash
# 后端：采集 + 计算 + 生成 JSON
cd backend
pip install -r requirements.txt
python scripts/run_pipeline.py
python -m backtest.backtest

# 前端：本地开发
cd frontend
npm install
npm run dev

# 前端：构建（自动把 public/data 的 JSON 复制进 dist）
npm run build
npm run preview
```

## 自动化

- `.github/workflows/update-data.yml`：每 6 小时采集、每日 00:30 UTC 生成日线快照、支持手动触发、数据失败保留上次有效值、自动提交数据并部署 Pages。
- `.github/workflows/deploy.yml`：前端代码变更时重新构建部署。

## 目录结构

```
fish-wave-index/
├── frontend/          React + TS + Vite + Tailwind + ECharts
├── backend/
│   ├── collectors/    Binance / Bybit / OKX / CoinPaprika / FearGreed 适配器
│   ├── indicators/    五大因子 + 标准化
│   ├── engine/        FWI / CM / FRI / 周期阶段
│   ├── backtest/      回测与指标
│   └── scripts/       采集/计算/生成JSON/校验/流水线
├── public/data/       前端读取的真实 JSON 数据
├── docs/              方法论 / 数据源 / 回测 / 部署
└── .github/workflows/ 自动更新与部署
```

## 数据完整性原则

1. 所有指标使用过去 3 年滚动历史百分位（无未来数据）。
2. 数据不足显示 WARMING UP / DATA INSUFFICIENT，不用默认值填零。
3. 前端只展示 Python 生成的 JSON，不自行计算指数。
4. 不同交易所数据标注来源，不静默混合。
5. 代理指标明确标注（见「数据来源」页面）。
6. 页面显示实际数据更新时间，不把定时触发时间冒充数据时间。

## 免责声明

本项目仅供研究参考，不构成任何投资建议。周期阶段描述市场状态，不代表价格必然涨跌。

详细文档见 [`docs/`](docs/)。
