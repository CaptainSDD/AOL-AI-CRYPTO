# Data Sources and Units

## Local evidence

The application reads only its `data/` copies. `data/snapshot_manifest.json` lists **every original absolute source path, byte length and SHA-256**, including28files. Source files were read/copy-hashed; no original script was executed or imported. Source preservation is checked again by the new app tests. This is local consistency evidence, not third-party archive authentication.

| UI item | Snapshot / original stage | Meaning |
|---|---|---|
|92decision statuses,91forecast-label pairs|forecasts.csv / S4.6 analysis_final|Canonical final export; administrative closeout stays unresolved|
|Raw4features and contributions|features.csv / S4.7|Original checkpoint-bound feature inventory; no new inference|
|Pearson, Spearman, MAE, MSE, direction accuracy|predictive_metrics.json / S4.7|Pooled91pair descriptive diagnostics; zero and causal mean baselines included|
|Return, DD, trades, final equity|strategy_metrics.csv + verdict.json / S4.6 analysis_final|Original40book/scenario results; default conservative40|
|Equity/drawdown chart|equity_[book].csv / S4.6 analysis_final|Original hourly marks for8books, conservative40; F+1h settlement excluded from primary period|
|V0–V7|Audited canonical JSON snapshots|All recorded model summaries; no new winner selection|
|V4/V5 paired replay|v4_v5_corrected_summary/replay.json|2020-01-01–2024-10-01, conservative; V5+149.8993%, same-period V4+174.6259%|

H01A period2024-10-01–2026-10-01, initial10,000USDT. Ridge conservative net−1.5816987%, hourly maximum drawdown4.5508361%,63completed trades, final equity9841.8301265USDT. Other cost scenarios are archived table rows; curves are explicitly conservative40 only. Daily chart resampling does not replace original hourly risk statistics.

Prediction values are gross log-return; strategy net returns are ordinary cumulative portfolio returns. Risk exposure differs substantially across books; Buy&Hold is beta context, not risk-matched. OHLC reference prices are not bid/ask or actual fills. Fee/adversity estimates are simulation assumptions.

All historical periods have already been inspected. No period is labeled untouched holdout. There is no connection to S4.10 roots, keys, operations directories, journal, or collector; no live provenance claim. The current app does not use those potentially exposed sources. V6 has no valid PnL in its readiness audit; missing outcomes are N/A. Data availability/provenance limitations of earlier experiments remain.

## Primary/reference reading (checked2026-11-19)

1. [scikit-learn — Ridge](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html):objective and L2 regression.
2. [scikit-learn — StandardScaler](https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html):training statistics and scaling.
3. [scikit-learn — TimeSeriesSplit](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html):temporal ordering; this general reference does not prove the archive implemented purge correctly.
4. [Hyndman & Athanasopoulos — Forecasting: Principles and Practice](https://otexts.com/fpp3/toolbox.html):forecast evaluation, errors and baselines.
5. [NIST — AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework):AI trustworthiness and risk; not an endorsement of this model.
6. [Binance — Public Data](https://github.com/binance/binance-public-data):historical data format/checksum documentation; not executable-fill evidence.

These references explain methodology and data origin. They are not citations for our numerical results; those come from the exact local artifacts above. Current stable documentation may differ from the frozen research library version. Student authors must read, select, cite and interpret sources themselves and verify the official AoL guide with the lecturer.
