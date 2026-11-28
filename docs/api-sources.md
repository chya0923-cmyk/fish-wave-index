# 数据源清单 / API Sources

> **FWI 2.0 补充（2026-11-29）**：新增 `data_status.json` 三态体系（`MODEL_STATUS` / `DATA_COVERAGE` / `HISTORY_STATUS`），
> 每个数据源记录抓取时间、数据时间、状态与完整度。CI 环境 Binance 返回 451（地域封锁），行情自动回退到 OKX 并在
> `latest.json → market.btc.source` 标注，不与 Binance 数据静默混合；Bybit 在 CI 返回 403（本地可用）。
> CoinPaprika 免费历史上限约 90 天、Binance OI 历史约 30 天，均已在页面标注覆盖限制，未伪造补齐。

全部为免费公开接口，**无 API Key，无付费调用**。每个适配器独立运行，单个失败不影响其他数据源。

| 数据源 | 官方文档 | 用途 | 是否需要 Key | 实际限制 |
|---|---|---|---|---|
| Binance Spot | https://developers.binance.com/docs/binance-spot-api-docs | BTC/ETH/TOP-N 1D/4H K线、taker 买卖量 | 否 | K线历史充分（3年+）；有频率限制 |
| Binance USDT-M Futures | https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api | 资金费率、OI、合约成交量 | 否 | **OI 免费历史约 30 天**（用 1h 聚合）；资金费率约 3 年 |
| Bybit v5 | https://bybit-exchange.github.io/docs/v5/market | BTC 行情交叉验证 | 否 | 仅辅助，不与主指标混合 |
| OKX v5 | https://www.okx.com/docs-v5/en/ | BTC 行情/资金费率交叉验证 | 否 | 仅辅助，不与主指标混合 |
| CoinPaprika | https://docs.coinpaprika.com/ | 总市值、成交量、BTC 占比、TOP20 名单、30日表现 | 否 | **历史最多约 90 天**；当前成分回溯有幸存者偏差 |
| Alternative.me | https://api.alternative.me/fng/ | 恐惧贪婪指数及历史 | 否 | 每日更新，有速率限制 |

## 处理策略

- **请求失败**：自动重试 3 次（递增退避）、超时 20 秒、请求频率控制。
- **OI 短历史**：L1 百分位基于可得的约 30 天样本，不伪造 3 年 OI 历史；在 data_status.json 标注。
- **广度历史**：使用 Binance TOP-N 现货 1D K线（3年）计算 EMA50/SMA200，而非 CoinPaprika 的短历史。
- **TOTAL3**：免费接口无法可靠获取，用 TOP20 等权收益相对 BTC 强弱作为代理并标注。
- **MVRV/NUPL**：链上数据需付费，不接入；V4 用长期收益+波动率代理并标注。
- **ETF 净流量**：无可靠免费历史，不伪造，暂不接入。

## 时间单位

- Binance/Bybit/OKX K线时间戳为毫秒（pandas 3.x 需先转数值再解析）。
- CoinPaprika 为 ISO 8601 字符串。
- Alternative.me 为 Unix 秒。
- 所有数据统一为 UTC，按时间排序去重。

## API 状态记录

每次采集写入 `public/data/data_status.json`，包含各数据源状态、最近成功时间、请求数、说明。
