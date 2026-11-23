# S4.6 — Single authorized H01A retrospective experiment

**Scientific verdict: ECONOMIC_REQUIREMENTS_NOT_MET.** Ini satu eksperimen harga referensi retrospektif, bukan validated alpha atau konfirmasi independen. Tidak ada tuning, eksperimen kedua, paper trading, live feed atau order.

## Executive summary

Conservative primary net return **-1.582%**, CAGR **-0.795%**, maximum hourly drawdown **4.551%**, final equity **9,841.83 USDT** dari 10.000. Completed trades dalam periode: **63**. Return positif sendiri tidak membuktikan keunggulan terhadap benchmark; classification precedence dan semua gates tetap seperti H01A.

## Identitas, otorisasi dan preflight

Protocol `S4-H01A-PROTOCOL-20261118-001`, trial `S4-H01A-RETROSPECTIVE-20261118-001`. Exact hashes/path ada dalam AUTHORIZATION_RECORD.json dan AUTHORIZED_EXECUTION_MANIFEST.json. Frozen S4.5 manifest tetap execution_authorized=false; authorization baru terikat exact frozen-manifest hash, user-request hash dan scope satu eksekusi. Atomic claim mencegah cold rerun. Preflight memverifikasi 97 artifacts, 405 delivery files dan live runtime sebelum fitting. Entry aktual: `btc_research.s45_controller.run_authorized`, guard tidak dibypass.

Controller/model/feature/policy source tidak diubah. Observer CPython monitoring hanya mengarsipkan original producer returns dan input/decision snapshots; tidak mengganti fungsi atau mengirim callback ke policy worker. Worker tetap reviewed fixed-policy di proses terpisah. Actual observer UTC berbeda dari virtual historical availability/production; tidak ada klaim forecast benar-benar diterbitkan pada 2024–2026.

## Coverage, chronology dan data

Kalender [2024-10-01,2026-10-01), 730 hari dan empat fold. Seluruh 92 grid slots mempunyai status. Tail administrative closeout tidak menjadi WAIT atau forecast nol; label yang endpoint-nya di luar sumber tetap unresolved dan hanya dikeluarkan dari predictive diagnostics berlabel jelas. Data/source mask tetap satu rejected dan 13 unresolved close metadata; tidak ada repair/imputation. Terminal overlay resmi menyediakan F dan F+1h. Semua OHLC opens adalah reference transaction prices, bukan historical executable bid/ask/fills.

Accepted controller menyiapkan monthly checkpoints dalam urutan cutoff menaik sebelum replay. Setiap fit dibatasi label mature pada cutoff sendiri; setiap keputusan hanya memilih checkpoint yang diterima nominal sebelum keputusan dan fresh <=35 hari. Jadi urutan proses fisik sekarang bukan bukti actual historical production. Resource progress field `latest_primary_cutoff` adalah latest observed fit cutoff (dapat prequential RM), bukan active checkpoint; inventory dan forecast-bound checkpoint hash merupakan bukti yang otoritatif.

## Delapan benchmark — conservative, kalender sama

| Buku | Net return | CAGR | Max DD | Mean net exposure | Completed by F | Equity at F USDT |
|---|---:|---:|---:|---:|---:|---:|
| primary | -1.582% | -0.795% | 4.551% | 3.82% | 63 | 9,841.83 |
| rm | -2.199% | -1.106% | 4.368% | 3.78% | 91 | 9,780.13 |
| trend | -0.452% | -0.227% | 3.467% | 3.12% | 52 | 9,954.78 |
| cash | 0.000% | 0.000% | 0.000% | 0.00% | 0 | 10,000.00 |
| buy_hold | 37.329% | 17.200% | 53.741% | 99.73% | 1 | 13,732.91 |
| fixed | -5.508% | -2.795% | 18.627% | 21.78% | 91 | 9,449.23 |
| risk_only | -1.491% | -0.749% | 5.221% | 5.31% | 91 | 9,850.93 |
| mean_training | -2.611% | -1.315% | 5.094% | 4.09% | 67 | 9,738.93 |

Full40 perbandingan ada pada ALL_40_BOOK_SCENARIO_METRICS.csv/JSON. Buy-and-hold100% adalah beta context yang tidak risk-matched; dua primary comparators tetap RM dan deterministic trend. Timing buy-hold yang settle F+1h ditampilkan terpisah: nilai utama memakai liquidation mark pada F, bukan tambahan satu jam untuk CAGR. Win rate/profit factor memakai trades completed <=F; bila denominator tidak ada, hasil undefined/NULL, bukan nol atau infinity.

Exposure adalah rata-rata durasi per jam atas net liquidation asset fraction; cash-only marks tetap ada. Fee dan adversity adalah asumsi yang dibekukan, bukan biaya microstructure historis terukur. Modelled cash-cost decomposition bukan counterfactual strategy PnL tanpa biaya karena quantity/compounding dapat berbeda.

## Model diagnostics

Ridge predictive metrics: `{"N": 91, "MAE_log_return": 0.04172273721331708, "MSE_log_return_squared": 0.0029779236266899633, "Pearson": -0.07164001765818902, "Spearman": -0.07918458353240963, "directional_accuracy_nonzero_predictions": 0.46153846153846156, "directional_N": 91, "zero_prediction_fraction": 0.0, "uncertainty": "point diagnostic only; no IID significance or model selection"}`. Baseline zero dan causal mean-training di PREDICTIVE_METRICS.json; distribusi/forecast rows/regime/fold/year diagnosis disertakan. Zero predictor directional accuracy undefined, bukan model arah dengan akurasi palsu. Semua prediksi dibaca dari original producer receipts; missing forecasts tidak diregenerasi. Target log-return tujuh hari, bukan prediksi harga level.

Regime memakai mom90 sign dan causal vol30 versus median trailing365 prior vol30, membutuhkan396 complete daily closes. Grouping diagnosis tidak memilih strategi/subset baru. Point predictive metrics tidak dianggap IID significance atau bukti profit; keputusan inferensi utama memakai frozen economic block bootstrap.

## Statistical acceptance — unchanged gates

| Gate | Result |
|---|---|
| CAGR_difference1pp_both | FAIL |
| adversity_net_and_diff_nonnegative | FAIL |
| at_least50trades | PASS |
| conservative_net5pct | FAIL |
| drawdown15pct | PASS |
| drawdown_vs_risk_only2pp | PASS |
| leave_year_positive_both | FAIL |
| no_fold_over50pct_positive_mass | FAIL |
| paired_lower_positive_both | FAIL |
| precision1pp_both | FAIL |
| sensitivity_means_positive | FAIL |
| stress_net_and_diff_nonnegative | FAIL |
| three_of_four_joint_positive | FAIL |
| timing_net_and_diff_nonnegative | FAIL |

Paired calendar bootstrap 10.000, seed170417, within four folds, main32hari, sensitivitas16/64hari. Lower bound one-sided97.5% tiap differential harus positif; halfwidth95% annualized **log-growth differential** <=1pp/tahun. Ini berbeda dari point CAGR difference >=1pp/tahun; jangan menukar unit. Full CI/fold contributions/leave-year-out tersedia. Empat fold bukan empat independent trials;20 full32day partitions bukan known effectiveN. Data reused history dan global research selection bias tidak terkoreksi. CI conditional pada fitted path tidak mengintegrasikan seluruh model/search uncertainty.

## Integritas, resources dan hasil yang dapat diulang

Accepted scorer dievaluasi ulang dari journal yang sama dan identik; ini bukan eksekusi strategi kedua. Semua40 journal direstore dan direkonsiliasi; authoritative JSONL hashes tidak berubah. Seluruh biaya/quantity/cash/BTC dapat ditelusuri per trade. 2,327 historical files byte-identik; registry/manifest/protocol/results lama tidak diubah. Code/data/runtime/authorization/journal/receipt hashes tersedia dalam delivery manifest dan preservation verification.

Resource metrics asli ada pada EXECUTION_COMPLETED.json, EXECUTION_EVENTS.jsonl dan RESOURCE_SAMPLES.jsonl; semua budget dibekukan sebelum hasil. Additional observation overhead dihitung dalam runtime, bukan disembunyikan. Pelanggaran mandatory evidence atau budget akan menghasilkan UNVERIFIED dan partial evidence dipertahankan, tanpa rerun/ID baru.

## Kesimpulan dan residual risks

Verdict mengikuti classification precedence protokol: **ECONOMIC_REQUIREMENTS_NOT_MET**. Kegagalan minimum aktivitas, keunggulan ekonomi, atau precision bukan pernyataan bahwa Bitcoin tidak mungkin diprediksi. Hasil harga referensi ini tidak membuktikan executable alpha: actual historical receipt/quotes/fills/market impact belum tersedia, biaya diasumsikan, data pernah dilihat, serta sample kecil/temporal dependence membatasi inferensi.

Trial ini ditutup sesuai hasil. Rekomendasi penelitian berikutnya harus berupa desain terpisah setelah membaca diagnosis, bukan otomatis menurunkan threshold, mengubah fitur/model/periode, memilih champion atau memperpanjang pengujian. Tidak ada forward/paper/live readiness yang diberikan.

## Bukti kuantitatif tambahan dan pemeriksaan pengiriman final

Hasil ekonomi negatif: primary kalah terhadap cash dan deterministic trend. Primary lebih baik daripada RM sebesar 0,6170 poin persentase return kumulatif, tetapi peningkatan CAGR hanya 0,3117 poin persentase/tahun (syarat 1), serta tertinggal 0,5680 poin persentase/tahun terhadap trend. Tidak ada dasar memilih konfigurasi ini sebagai pemenang.

### Aktivitas, ledger dan biaya

92 keputusan: 63 LONG, 28 WAIT, satu KNOWN_NO_ENTRY administratif. Entry/exit/completed masing-masing 63. Win rate 38.0952%; rata-rata winning trade 32.889714 USDT; losing trade -24.295462 USDT; profit factor 0.833070. Waktu memegang posisi 60.4110%; exposure rata-rata 3.8196%. Cash fees 79.260454 + adversity model 79.578291 = 158.838745 USDT.

Risk budget 1% adalah estimasi kerugian skenario stres termasuk biaya, bukan jaminan kerugian maksimum. Tidak ada stop-loss tambahan.

### Statistik: unit annualized log-differential

| Comparator | Batas bawah 97,5% satu sisi (pp/tahun) | Batas atas 95% dua sisi (pp/tahun) | Halfwidth 95% (pp/tahun; syarat ≤1) |
|---|---:|---:|---:|
| RM | -0.8008 | 1.4725 | 1.1367 |
| trend | -2.3901 | 1.3220 | 1.8561 |

Batas bawah di atas juga merupakan endpoint bawah interval equal-tail 95%; bukan confidence bound untuk CAGR differential.
Joint-positive folds 2/4 (syarat ≥3). Kontribusi terbesar pada positive fold mass RM/trend: 64.2130%/62.7173% (masing-masing harus ≤50%). Leave-one-year-out gagal terhadap trend ketika 2025 atau 2026 dihilangkan. Sensitivitas block 16/64 hari tidak memperbaiki kegagalan gerbang.

### Lima skenario, primary dan dua comparator

| Skenario | Net primary | Net RM | Net trend |
|---|---:|---:|---:|
| base26 | -1.0303% | -1.6568% | 0.0033% |
| conservative40 | -1.5817% | -2.1987% | -0.4522% |
| stress70 | -2.7530% | -3.3499% | -1.4215% |
| conservative_adversity_x1_5 | -1.9735% | -2.5838% | -0.7762% |
| conservative_timing_plus1h | -1.7303% | -2.2283% | -0.7345% |

### Training, resources dan reproducibility

24 checkpoint primary; minimum 821 mature training rows; 314 successful fit receipts termasuk RM prequential; 91 unique original forecasts, diobservasi 455 kali dengan forecast hash identik pada lima skenario. Checkpoint validity dan label maturity lulus. Nominal chronology tetap dibedakan dari actual historical production.

Runtime satu eksekusi 1395.63 detik (budget 9000). Combined OS peak upper bound 241.75 MiB (budget 768 MiB). Throughput per skenario 438.86–615.43 events/s (minimum 300). Seluruh 40 journal berhasil deterministic restore. Numeric QA tambahan memeriksa 40 equity curves, endpoint, return, drawdown dan posisi non-overlap; primary PnL/fee direkonsiliasi dari 63 transaksi masing-masing skenario.

Postprocessing pertama berhenti karena reader delta belum menginisialisasi cash book dari modal awal protokol; ini bukan kegagalan eksekusi strategi. Artefak parsial dipertahankan. Perbaikan hanya pada reader laporan; ekspor final ditulis ke direktori baru analysis_final. Tidak ada refit, forecast regenerasi, atau strategi ulang. ANALYSIS_ATTEMPT1_FAILURE.json menyimpan penjelasannya.

Seluruh 280 file dalam manifest delivery sebelumnya diverifikasi ulang tanpa mismatch. Preservasi 2.327 artefak historis telah lulus. Frozen manifest asli tetap false, hash `943900a56d27057a9c778c7a05798cdc5365915ed429d2628cb0214457ef9f6c`. FINAL_DELIVERY_QA.json dan FINAL_DELIVERY_MANIFEST.json melengkapi bukti.

### Berkas otoritatif dan rekomendasi

Laporan ini adalah laporan pengiriman lengkap. Ekspor hasil final berada di **analysis_final/**; ekspor parsial di root fase dipertahankan hanya untuk audit. Raw journals/checkpoints berada di direktori h01a_execution_20261118_001.

- [Perbandingan 40 buku/skenario](analysis_final/ALL_40_BOOK_SCENARIO_METRICS.csv)
- [Forecast, keputusan dan label](analysis_final/FORECAST_DECISION_LABEL_DIAGNOSTICS.csv)
- [Ledger transaksi](analysis_final/ALL_TRADES.csv)
- [Ringkasan per fold/tahun](analysis_final/FOLD_YEAR_PERFORMANCE.csv)
- [Checkpoint inventory](analysis_final/CHECKPOINT_INVENTORY.csv)

![Equity konservatif seluruh buku](analysis_final/EQUITY_ALL_BOOKS_CONSERVATIVE.png)

![Prediksi versus aktual](analysis_final/PREDICTION_VS_ACTUAL_TIME.png)

![Scatter dan distribusi](analysis_final/PREDICTION_ACTUAL_SCATTER_DISTRIBUTION.png)

Rekomendasi tunggal: tutup H01A sebagai hasil negatif dan lakukan review desain hipotesis terpisah sebelum mengotorisasi penelitian baru. Bukti ini tidak mendukung promosi ke forward observation atau paper trading. Tidak ada eksperimen lanjutan yang dijalankan.
