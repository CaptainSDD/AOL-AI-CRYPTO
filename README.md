# BTC/USDT AI Prediction & Cost-Aware Trading System

Sistem riset *end-to-end* untuk prediksi pergerakan BTC/USDT lintas *timeframe* (`5m`, `15m`, `1h`, `4h`) dengan arsitektur *cost-aware trading decision engine*, manajemen risiko berbasis volatilitas & *drawdown*, validasi kronologis bebas *data leakage* (*purged walk-forward*), evaluasi *final untouched test set*, dan *automated retraining pipeline* (perbandingan *rolling window* + *shadow testing* & *model promotion*).

> **Disclaimer**: Proyek ini adalah sistem riset kuantitatif dan *paper trading* edukasional, bukan sinyal trading finansial atau saran investasi aktual.

---

## Arsitektur Sistem

1. **Market Data Collection** (`src/btc_ai/data_collector.py`):
   - Arsip historis `data.binance.vision` (normalisasi otomatis timestamp campuran 13-digit ms & 16-digit µs).
   - Binance Spot REST API (`/api/v3/klines`, `/api/v3/ticker/bookTicker`, `/api/v3/aggTrades`).
   - Streaming WebSocket real-time (`wss://stream.binance.com:9443/stream`) untuk kline OHLCV, `aggTrade`, dan `bookTicker`.
2. **Data Engineering** (`src/btc_ai/data_engineering.py`):
   - Pembersihan & validasi invarian OHLCV, order flow (`taker_buy_base <= volume`), deduplikasi, deteksi gap, grid UTC reguler (`is_imputed`), dan penyimpanan Parquet.
3. **Feature Engineering** (`src/btc_ai/features.py`):
   - 30 fitur kausal dalam 7 kategori (`momentum`, `trend`, `volatility`, `volume`, `market_flow`, `market_regime`, `temporal`) + uji *zero feature leakage*.
4. **Validation & Anti-Leakage** (`src/btc_ai/validation.py`):
   - `chronological_dev_test_split` (mengunci 90 hari terakhir sebagai *Final Untouched Test Set* dengan *label purging*).
   - `PurgedWalkForwardSplit` (5 *expanding folds* dengan *purging* dan *embargo* untuk target horizon tumpang-tindih `H = 4` bar / 1 jam pada `15m`).
5. **Machine Learning Engine** (`src/btc_ai/models.py`):
   - 6 keluarga model dengan estimasi *expected return*, *uncertainty*, dan kalibrasi probabilitas (Platt sigmoid):
     `LogisticRegression`, `RidgeRegression`, `LightGBM` (kandidat utama + quantile `q10/q50/q90`), `XGBoost`, `PyTorch_GRU`, `PyTorch_Transformer`.
6. **Cost-Aware Decision & Risk Management** (`src/btc_ai/decision_engine.py`, `src/btc_ai/risk_management.py`):
   - Alur: `Market Data -> ML Prediction -> Expected Return -> Trading Cost (fee + spread + slippage + latency) -> Uncertainty & Safety Margin -> Risk Evaluation -> LONG / EXIT / WAIT`.
   - Manajemen risiko: *volatility-targeted sizing*, *soft/hard drawdown circuit breaker*, *stop-loss*, *take-profit*, *cooldown*, dan batas transaksi harian.
7. **Backtesting, Deployment Gate & Automated Retraining** (`src/btc_ai/backtest.py`, `src/btc_ai/metrics.py`, `src/btc_ai/retraining.py`, `src/btc_ai/paper_trading.py`):
   - Simulasi eksekusi dengan latensi 1 bar (`open[t+1]`) dan seluruh 10 metrik wajib terhadap 3 *baseline* (*Buy & Hold*, *Cash / No-Trade*, *EMA 20/50 Crossover*).
   - *Deployment Gate* otomatis menolak model jika tidak mengungguli seluruh *baseline* setelah biaya transaksi.
   - Matriks *retraining* (`3m, 6m, 12m, 24m` × `daily, weekly`) + *Champion-Challenger Shadow Evaluation* ke `models/registry/registry.json`.

---

## Struktur Direktori

```text
AOL-AI/
├── configs/config.yaml
├── data/
│   ├── raw/                  # Cache mentah per timeframe (Parquet)
│   └── processed/            # Data bersih tervalidasi (btcusdt_{5m,15m,1h,4h}.parquet)
├── models/
│   ├── lgbm_15m_primary.joblib
│   ├── tuned_decision_params.json
│   └── registry/             # Champion artifacts + registry.json
├── notebooks/
│   ├── 01_data_collection_and_engineering.ipynb
│   ├── 02_feature_engineering_and_ablation.ipynb
│   ├── 03_model_experiments_and_backtesting.ipynb
│   ├── 04_multi_timeframe_and_paper_trading.ipynb
│   └── 05_automated_retraining_pipeline.ipynb
├── reports/
│   ├── figures/              # Grafik PNG hasil eksekusi seluruh notebook
│   └── tables/               # Tabel metrik CSV (ablation, OOS, untouched test, MTF, retraining)
├── src/btc_ai/               # Modul Python modular
├── tests/test_pipeline.py    # Unit & invariant tests (pytest)
├── requirements.txt
└── README.md
```

---

## Cara Menjalankan

Cetak ringkasan kesimpulan yang mudah dibaca langsung dari terminal:

```powershell
python cek_kesimpulan.py          # Ringkasan dari hasil laporan terakhir + harga spot live
python cek_kesimpulan.py --live   # Ambil candle terbaru dari Binance & hitung ulang prediksi live
```

```powershell
pip install -r requirements.txt
pytest -v tests/test_pipeline.py
```

Eksekusi seluruh notebook secara berurutan (`01` hingga `05`):

```powershell
$env:PYTHONIOENCODING="utf-8"
$env:KMP_DUPLICATE_LIB_OK="TRUE"
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=900 notebooks\01_data_collection_and_engineering.ipynb
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=900 notebooks\02_feature_engineering_and_ablation.ipynb
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=900 notebooks\03_model_experiments_and_backtesting.ipynb
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=900 notebooks\04_multi_timeframe_and_paper_trading.ipynb
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=900 notebooks\05_automated_retraining_pipeline.ipynb
```

---

## Ringkasan Hasil Observasi Utama

- **Data Historis Tervalidasi**:
  - `5m`: 52.703 baris (`2026-05-23` s/d `2026-11-22`), `15m`: 87.839 baris, `1h`: 21.959 baris, `4h`: 5.489 baris (`2024-05-21` s/d `2026-11-22`), seluruhnya 0 gap & 0 baris invalid.
- **Walk-Forward OOS (5-Fold Purged, `15m`, `H=4`)**:
  - `XGBoost`: ROC-AUC `0.5306`, ECE `0.0062`
  - `LightGBM (Primary)`: ROC-AUC `0.5300`, ECE `0.0080`
  - `PyTorch GRU`: ROC-AUC `0.5246`, ECE `0.0034`
  - `LogisticRegression`: ROC-AUC `0.5242`, ECE `0.0049`
  - `PyTorch Transformer`: ROC-AUC `0.5224`, ECE `0.0034`
  - `RidgeRegression`: ROC-AUC `0.5010`, ECE `0.0088`
- **Final Untouched Test Set (90 Hari Terakhir)**:
  - `LightGBM (Primary)` meraih ROC-AUC tertinggi `0.5287` (ECE `0.0095`), dan keputusan *cost-aware* memilih `WAIT` (`0.00%` Net Return, `0.00%` Max Drawdown) karena ekspektasi *return* 1-jam tidak melampaui estimasi biaya transaksi ~45 bps.
  - Dibandingkan *baselines*: `Buy & Hold` (`-23.49%` Net Return, Sharpe `-2.55`, MDD `-36.15%`), `EMA 20/50 Crossover` (`-40.61%` Net Return, Sharpe `-8.44`, MDD `-40.71%`), dan `Cash / No-Trade` (`0.00%`).
  - **Deployment Gate**: `REJECT_USE_BASELINE` — sesuai prinsip ketat sistem (*jika AI tidak mengungguli seluruh baseline termasuk Cash dengan Net Return > 0 setelah biaya transaksi, sistem tidak memaksakan transaksi*).
- **Multi-Timeframe OOS (30 Hari, `H=1`)**:
  - ROC-AUC LightGBM per timeframe: `5m` = `0.5184`, `15m` = `0.5311`, `1h` = `0.5293`, `4h` = `0.5846`.
- **Automated Retraining (`60 Hari OOS`)**:
  - AUC tertinggi pada `6m_weekly` (`0.5434`) dan `12m_daily` (`0.5402`), sedangkan *Shadow Promotion* mempertahankan `champion_v1` sepanjang 78 siklus evaluasi karena tidak ada *challenger* yang melampaui ambang batas profitabilitas bersih setelah biaya transaksi.
