# Quantara

Quantara is a local BTC/USDT risk intelligence workspace. The overview shows public spot quotes, interactive candles and experimental 24-hour risk forecasts. Other tabs cover market context, risk interpretation, a manual virtual portfolio and model performance.

## Start on Windows

Prerequisites are Python 3.12 and Node.js 24. In PowerShell:

```powershell
Set-Location 'D:\AOL AI\quantara'
npm ci
python -m pip install --target .vendor -r requirements.txt
.\start.ps1
```

Open http://127.0.0.1:8765. For this checkout dependencies and the frontend build are already present. Use `python -B run.py` to start an existing build. Use `npm run build` after frontend changes. Ctrl+C stops the server. Each instance works from on-demand public reads.

## Market data

The server requests Binance spot 24-hour ticker and candles. Gate supplies public settled funding rates and hourly Open Interest for its BTC/USDT perpetual contract. Open Interest uses Gate contract counts. Market Intelligence overlays the two venues' series and shows the Binance spot line when the OI feed is unavailable. The browser can subscribe to Binance's public aggregate trade and candle streams. A live badge requires a recent validated trade event. REST responses carry exchange timestamp and local retrieval time. SQLite holds bounded-lookback public responses in `runtime`. Snapshot fallbacks retain their original age. Offline simulation orders are disabled when a fresh price is unavailable.

Official references are [Binance spot REST market data](https://developers.binance.com/en/docs/catalog/core-trading-spot-trading/api/rest-api/market), [Binance spot market streams](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams), and [Gate Futures market data](https://www.gate.com/docs/developers/apiv4/en/futures/).

## Models

In **Settings → Model management**, click **Refresh Product Models** to build a bundle of HAR-OLS, RV7 persistence, HAR-QR90 and B1. The refresh uses a rolling three-year training window, at least 800 mature labels, and 721 hourly candles of warm-up. A compatible active bundle is reused. The progress indicator reports downloading, fitting and technical validation. Complete historical cache blocks can be reused. Training is manual.

Quantara records bundle history in the local `runtime/risk-registry.sqlite3` database. A single transaction saves a complete bundle and updates the active pointer. The **Checkpoint** table shows training completion, promotion and current eligibility. Use **Rollback** on an eligible previous record to switch the active pointer. A record from a previous cutoff stays visible and is ineligible for current inference. The original `runtime/product-checkpoints.json` supplies the separate legacy inference section. Its Ridge, Logistic and seven-day HAR checkpoints keep their original meaning. Open Interest model inference remains unavailable.

The V2 methods follow the H08 and Q01 equations. Version `rv24-spot-product-2` uses a spot completeness cohort. It has no H07 HMM eligibility dependency or historical research source mask. Training parameters and performance therefore belong to the product. The 48-hour research grid anchors at 2020-01-01 UTC. Decision eligibility starts at T+5 seconds, target open references run from T+1 to T+25 hours, and labels mature at T+26 hours plus five seconds.

**Risk Forecasting** shows the four methods. If the app generates a score after target start it is retrospective. **Model Performance** separates archived 24-hour research metrics from product journal results. **Check matured outcomes** fetches open references for previously generated records. Outcome values are stored separately. The local clock supplies timestamps. A model's technical validation covers numerical and temporal eligibility. Historical evidence for economic value remains inconclusive.

## Storage and testing

Portfolio state and preferences stay in browser local storage. The manual simulator tracks fees and weighted-average cost basis, and uses a public quote as the simulation reference. Risk Management explains volatility forecasts and quantiles. See [the V2 implementation report](QUANTARA_V2_IMPLEMENTATION_REPORT.md) for the verification scope.

```powershell
npm run check
npm test
$env:PYTHONPATH = "$PWD/.vendor"
python -B -m unittest discover -s tests
python -B tests/browser_fixture.py
```

The server exposes only the product API and the built frontend. Application runtime files and training data are outside the static root.
