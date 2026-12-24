# Quantara
<div align="center">
  <img src="frontend/assets/quantara-logo.png" alt="Quantara Logo" width="180">

  <h1>Quantara</h1>
  <p>BTC/USDT Intelligence Workspace</p>
</div>

Quantara is a local BTC/USDT intelligence workspace. The overview shows public spot quotes and interactive candles. The other tabs cover model predictions, market context, position stress sizing, a manual virtual portfolio and historical performance.

## Start on Windows

Prerequisites are Python 3.12 and Node.js 24. In PowerShell:

```powershell
Set-Location '<path-to-your-clone>'
npm ci
python -m pip install --target .vendor -r requirements.txt
.\start.ps1
```

Open http://127.0.0.1:8765. For this checkout dependencies and the frontend build are already present. Use `python -B run.py` to start an existing build. Use `npm run build` after frontend changes. Ctrl+C stops the server. Each instance works from on-demand public reads.

## Market data

The server requests Binance spot 24-hour ticker and klines, plus USD-M funding and open interest endpoints. The browser can subscribe to public aggregate trade and candle streams. A live badge requires a recent validated trade event. REST responses carry exchange timestamp and local retrieval time. SQLite holds bounded-lookback public responses in `runtime`. Snapshot fallbacks retain their original age. Offline simulation orders are disabled when a fresh price is unavailable.

Official references are [Binance spot REST market data](https://developers.binance.com/en/docs/catalog/core-trading-spot-trading/api/rest-api/market), [spot market streams](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams), and [USD-M market data](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data).

## Models

Open AI Prediction and click **Refresh product models**. The bounded refresh requests approximately three years plus warm-up of hourly candles from public Binance spot. The server fits in a background thread and saves numeric JSON in the local runtime. Cached historical requests make repeat refreshes faster. The product records cutoff, model version, source, first and last training signal, mature row count, dataset digest, scaler and coefficients. The current grid slot uses its eligible monthly cutoff and a checkpoint at most 35 days old at that decision.

The three product adapters fit Ridge (alpha equals 0.1 times the number of rows), Logistic (L2, C=1) and HAR (ordinary least squares). They use intercepts and training-only scaling. Ridge and Logistic use 7-, 28-, and 90-day log momentum and the 7/30 daily return volatility ratio. HAR uses completed hourly close-to-close realized variance at 1, 7 and 30 days. Reference outcomes start one day after the signal and end eight days after it. The containing terminal candle must have finalized before training uses the label. The eight-day grid applies to forecasts. The 28-day momentum rule is a non-ML benchmark. Each score is experimental. Archived research performance and product checkpoints correspond to separate runs.

To integrate a model, register its target, horizon, features, lookback and version in `backend/models.py`, add its causal feature transform and validate its numeric checkpoint. A new cadence or data contract requires its own timestamp and compatibility checks. Extend the public API enumeration and selector when the adapter is ready. Runtime loading uses numeric JSON. Open Interest has a reserved unavailable entry.

## Storage and testing

Portfolio state and preferences stay in browser local storage. The simulator tracks fees and weighted-average cost basis, and uses a public quote as the simulation reference. The stress calculator uses the hourly sample standard deviation, a floor, a multiplier, modeled costs and an exposure cap. The modeled risk budget estimates loss in that scenario.

```powershell
npm run check
npm test
$env:PYTHONPATH = "$PWD/.vendor"
python -B -m unittest discover -s tests
```

The server exposes only the product API and the built frontend. Application runtime files and training data are outside the static root.

## Documentation

- [PRODUCT.md](PRODUCT.md): product overview and feature specifications
- [DESIGN.md](DESIGN.md): architecture and design notes
- [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md): implementation summary and details

