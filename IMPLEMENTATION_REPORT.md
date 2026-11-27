# Quantara implementation report

Quantara runs locally at `http://127.0.0.1:8765`. The React and TypeScript frontend provides Overview, AI Prediction, Market Intelligence, Risk Management, Trading Simulator, and Model Performance, with shared settings. The FastAPI service supplies public market data, model inference, and calculations. User settings and the virtual portfolio stay in the browser. The simulator uses manual trades, weighted-average cost basis, fees, and public reference prices.

## What worked on this machine

| Capability | Verification |
| --- | --- |
| Binance spot REST | Returned BTC/USDT market statistics and candles. On-demand backfill supplied training history. |
| Binance public spot WebSocket | Received live trade updates in the browser. The chart and live-price state were visible. |
| Browser workflows | Inspected the chart at desktop and compact widths. A manual simulated buy and sell recorded fees and PnL. |
| Local service | Dashboard and health responded with HTTP 200. Checkpoint and backend source paths returned 404. An invalid timeframe returned 422. |
| Automated checks | Seven Python tests and three JavaScript tests passed. Type checking and the production build succeeded. Fixtures covered market deduplication, rate limiting, stale cache, model fitting and scoring, stress sizing, and simulator accounting. |
| Derivatives | The Binance USD-M request failed TLS hostname verification in this environment. Funding and Open Interest showed unavailable. A real network interruption was not induced to verify reconnection. |

## Inference

The product refresh produced numeric checkpoints from 1,088 mature training rows per model. The following values verify end-to-end scoring for the tested decision slot. Values change with the model and data eligible at each decision.

| Adapter | Tested result |
| --- | --- |
| Ridge regression | WAIT. Predicted seven-day gross log return −0.84%. |
| Logistic regression | WAIT. Estimated 41.65% probability of exceeding the 40 bps cost threshold. |
| HAR-OLS | Seven-day volatility forecast 7.58%. |
| Deterministic momentum | WAIT. Uses the sign of 28-day momentum. |
| Open Interest | Unavailable. No compatible model checkpoint. |

The first refresh failed while serializing the Logistic intercept. The adapter now converts the single-element intercept to a scalar, and a full fit-and-score fixture covers the failure. Product checkpoints remain experimental. Historical transparency metrics describe separate research evaluations and provide no out-of-sample score for these product checkpoints.

## Run and extend

On this checkout, run `.\start.ps1` from the Quantara directory. For a fresh installation and dependency checks, see [README.md](README.md). Future models register their feature, target, freshness, and checkpoint contracts in `backend/models.py`. Numeric checkpoints and market caches stay inside the application namespace. An adapter with missing dependencies or stale inputs returns unavailable. No continuous market collector or exchange credentials are required.
