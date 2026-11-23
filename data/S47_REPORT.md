# S4.7 — H01A Read-Only Post-Mortem & Alpha Discovery

## Executive verdict

**Hasil asli H01A tetap `ECONOMIC_REQUIREMENTS_NOT_MET`. Tidak ditemukan bukti prediktif stabil yang membenarkan promosi ML.** S4.7 hanya membaca forecast, checkpoint, keputusan, trade dan marks yang sudah diarsipkan. Tidak ada refit, forecast baru, revisi threshold, subset promotion atau strategy replay.

C40: net PnL **-158.169873 USDT**, return **-1.5817%**, DD 4.5508%. Pada **quantity dan trade calendar yang sama**, gross reference accounting PnL 0.668871 − fee 79.260454 − modeled adversity 79.578291 = net -158.169873 USDT. Gross hampir datar; biaya menjelaskan selisih gross-ke-net secara akuntansi. Ini **bukan** backtest strategi no-cost dan tidak membuktikan biaya satu-satunya masalah.

## Integritas dan coverage

284 file delivery S4.6 diverifikasi, 97 frozen artifact pointers dan 16 accepted-code hashes diperiksa, serta 2.327 file dalam historical preservation inventory diperiksa sebelum/sesudah. Detail sumber, hashes, chain head dan keterbatasan di SOURCE_INTEGRITY.json. Database historis hanya dibaca byte untuk hashing, tidak dibuka melalui SQLite dan tidak dimutasi. Tidak ada modifikasi canonical data/protocol/checkpoints/RS1.

92 grid slots = 91 pasangan forecast-label asli + satu administrative closeout 2026-09-30 tanpa forecast dan label unresolved di luar source. Administrative slot tidak menjadi WAIT/nol dan tetap tercatat pada COVERAGE.json. Ada 63 completed LONG, 28 original WAIT. Tahun/fold mengacu signal time; entry/exit aktual tetap ditampilkan. Seluruh tujuh-hari evaluation labels tidak overlap karena grid delapan-hari; training daily labels overlap dan dependency temporal tetap ada.

## Kemampuan prediksi dan calibration

| Model | N | Pearson | Spearman | MAE | MSE | DA | Bias p-y |
|---|---|---|---|---|---|---|---|
| Ridge | 91 | -0.071640 | -0.079185 | 0.041723 | 0.002978 | 46.1538% | 0.006671 |
| zero | 91 | UNDEFINED | UNDEFINED | 0.040478 | 0.002849 | UNDEFINED | -0.000444 |
| mean_training | 91 | -0.188443 | -0.152485 | 0.041831 | 0.002961 | 46.1538% | 0.006590 |

Satuan target/error adalah **log return tujuh hari** (MSE: log-return²). Forecast mean 0.007114, SD 0.006194; actual mean 0.000444, SD 0.053666. SD ratio **0.1154**. Under-dispersion terukur, tetapi tidak otomatis merugikan: zero baseline justru mempunyai MSE lebih rendah. Ridge OOS R² versus zero = -0.045404. Mean-training dihitung dari label mature setiap checkpoint, bukan mean seluruh OOS. Zero predictor correlation/DA tidak terdefinisi; tidak diisi nol.

Calibration deskriptif actual = a+b×stored_forecast: slope **-0.620751**, intercept **0.004860**. Tidak diterbitkan recalibrated forecasts dan tidak ada policy baru.

| Statistik | 95% descriptive block CI |
|---|---|
| Pearson | [-0.261133, 0.126315] |
| Spearman | [-0.257588, 0.103203] |
| bias_prediction_minus_actual | [-0.003560, 0.016811] |
| calibration_slope | [-2.545321, 1.029658] |
| calibration_intercept | [-0.011084, 0.022167] |
| MSE_Ridge_minus_zero | [-0.000051, 0.000322] |
| MSE_Ridge_minus_mean | [-0.000092, 0.000124] |
| MAE_Ridge_minus_zero | [-0.000051, 0.002527] |
| directional_accuracy_nonzero | [0.395604, 0.527473] |

CI memakai 10.000 paired circular moving-block resamples, stratifikasi empat fold asli, seed470119, utama empat slot≈32hari, sensitivitas dua/delapan slot≈16/64hari. Circular boundary dan stationarity lokal adalah asumsi; jumlah fold/episode sedikit. CI ini exploratory dan tidak mengoreksi seluruh trial/subgroup yang pernah dicoba. Tidak ada IID p-value, independent-trial count atau known effective N. Predictive CI tambahan ini tidak mengganti bootstrap/gates S4.6.

### Konsistensi fold, tahun dan causal regime

#### Fold

| Kelompok | N | Pearson | Spearman | MAE | Bias p-y | Mean p | Mean y |
|---|---|---|---|---|---|---|---|
| 1 | 23 | -0.077408 | -0.052372 | 0.042005 | 0.000916 | 0.005871 | 0.004954 |
| 2 | 23 | 0.072099 | 0.089921 | 0.034780 | -0.001680 | 0.008442 | 0.010122 |
| 3 | 23 | -0.373024 | -0.287549 | 0.050278 | 0.025335 | 0.008345 | -0.016989 |
| 4 | 22 | 0.179951 | 0.051383 | 0.039741 | 0.001904 | 0.005740 | 0.003836 |

#### Tahun

| Kelompok | N | Pearson | Spearman | MAE | Bias p-y | Mean p | Mean y |
|---|---|---|---|---|---|---|---|
| 2024 | 12 | -0.175207 | -0.118881 | 0.041419 | -0.021448 | 0.007000 | 0.028447 |
| 2025 | 45 | 0.004184 | -0.048617 | 0.039888 | 0.013009 | 0.007955 | -0.005053 |
| 2026 | 34 | -0.093999 | -0.113216 | 0.044259 | 0.008206 | 0.006042 | -0.002164 |

#### Regime lama, tidak diubah

| Kelompok | N | Pearson | Spearman | MAE | Bias p-y | Mean p | Mean y |
|---|---|---|---|---|---|---|---|
| mom90_nonpositive__vol_high | 31 | -0.037347 | -0.106855 | 0.039615 | 0.003822 | 0.003609 | -0.000213 |
| mom90_nonpositive__vol_low | 16 | -0.379018 | -0.191176 | 0.043071 | 0.012321 | 0.008994 | -0.003328 |
| mom90_positive__vol_high | 7 | 0.616914 | 0.607143 | 0.031019 | 0.000317 | 0.015102 | 0.014785 |
| mom90_positive__vol_low | 37 | -0.247925 | -0.237079 | 0.044931 | 0.007816 | 0.007727 | -0.000089 |

#### Tanda forecast

| Kelompok | N | Pearson | Spearman | MAE | Bias p-y | Mean p | Mean y |
|---|---|---|---|---|---|---|---|
| positive | 79 | -0.123148 | -0.100000 | 0.042358 | 0.007380 | 0.008803 | 0.001422 |
| negative | 12 | -0.489492 | -0.580420 | 0.037540 | 0.001997 | -0.004002 | -0.005999 |
| zero | 0 | UNDEFINED | UNDEFINED | UNDEFINED | UNDEFINED | UNDEFINED | UNDEFINED |

#### Besar forecast, tercile seluruh91

| Kelompok | N | Pearson | Spearman | MAE | Bias p-y | Mean p | Mean y |
|---|---|---|---|---|---|---|---|
| 1 | 30 | -0.037702 | -0.117241 | 0.036363 | -0.003668 | 0.000410 | 0.004078 |
| 2 | 30 | -0.012281 | 0.174194 | 0.039483 | 0.000137 | 0.007280 | 0.007144 |
| 3 | 31 | 0.137414 | 0.016532 | 0.049077 | 0.022999 | 0.013442 | -0.009557 |

Subgroup N kecil ditampilkan tanpa confidence/promotion claims. Bias per subgroup dan sign mean yang berbeda tidak membuktikan persistent bias di setiap kondisi. Bias rata-rata positif terukur; apakah bertahan pada periode lain **belum terbukti**. Pembagian tercile dibuat untuk diagnosis saja, bukan threshold entry baru.

### Outlier dan perubahan periode

| Metode | N | Pearson | Spearman | MSE Ridge-zero |
|---|---|---|---|---|
| all91 | 91 | -0.071640 | -0.079185 | 0.000129 |
| exclude_top1_abs_actual | 90 | -0.038677 | -0.057052 | 0.000132 |
| exclude_top5_abs_actual | 86 | 0.027368 | -0.006727 | 0.000094 |
| exclude_top5_abs_error | 86 | 0.034401 | 0.000198 | 0.000054 |
| leave_fold_1_out | 68 | -0.061971 | -0.046608 | 0.000148 |
| leave_fold_2_out | 68 | -0.114668 | -0.135359 | 0.000210 |
| leave_fold_3_out | 68 | 0.060967 | 0.026034 | -0.000041 |
| leave_fold_4_out | 69 | -0.159499 | -0.145561 | 0.000200 |
| winsorize_p_y_1_99_independently | 91 | -0.068543 | -0.079185 | 0.000128 |

Leave-one-observation-out Pearson range [-0.128732, -0.027615]. Semua91 penghapusan disimpan, bukan hanya yang memperbaiki metrik. Exclusion top1/top5 dan winsorization 1/99 telah ditulis dalam diagnostic plan sebelum kalkulasi S4.7; hasil agregat S4.6 sudah diketahui, sehingga ini bukan independent preregistration. Tidak ada baris dihapus dari hasil trading.

Pengaruh observasi pada covariance Pearson dan MSE differential disimpan per baris. Spearman tidak aditif; pengaruhnya dinilai dengan leave-one-out/trim, bukan pembagian covariance palsu. ACF lags1/2/4/8 disimpan untuk errors, forecasts, outcomes dan loss differential. Ketidakpastian model/search dan perubahan regime tidak hilang dengan block bootstrap.

## Trading: keputusan, risiko dan biaya

63 entry dari91 forecast (69.23%), 28 WAIT. Threshold biaya C40 log = 0.004008021; mean forecast entry 0.010248, mean actual entry -0.001716. Forecast-minus-cost entry min/median/mean = 0.001178/0.005399/0.006240. Actual entry outcomes mengalahkan gross-log-cost pada 24/63 entry. Ini realized diagnosis, bukan syarat keputusan yang dipakai ulang.

Win rate 38.0952%; profit factor 0.833070; average winner 32.889714 USDT, average loser -24.295462 USDT. Holding 168–168 jam. Mean exposure 3.8196%, time-in-position 60.4110%, original allocation weight min/max 3.9583%/9.0909% (cap25%). Estimated RS1 risk-budget fraction max 1.0000%; bukan jaminan maksimum loss.

Frekuensi LONG tinggi relatif terhadap 91 peluang, tetapi kata “terlalu tinggi” memerlukan pembanding counterfactual yang belum diotorisasi. Yang terkonfirmasi: banyak prediksi melewati biaya ex-ante, namun realized accounting gross hampir nol dan net rugi. Mengurangi frekuensi memakai realized outcomes akan menjadi tuning post-hoc yang dilarang.

**A — accounting cost decomposition:** gross=q_recorded×(reference_exit−reference_entry); adversity=q_recorded×(reference_entry+reference_exit)×a; fee dari ledger. Seluruh63 identitas gross−fee−adversity=net direkonsiliasi, termasuk original capital path.

**B — hypothetical no-cost strategy:** tidak dihitung. Tanpa biaya, cash/equity, quantity dan mungkin allocation path berubah; menjumlah gross A bukan B. Fee/adversity adalah asumsi simulasi, bukan measured historical spread/slippage.

| Kelompok | N | Gross q tetap | Biaya | Net USDT | Win rate |
|---|---|---|---|---|---|
| year:2024 | 7 | 95.601445 | 14.258066 | 81.343380 | 57.1429% |
| year:2025 | 37 | -80.084049 | 94.690470 | -174.774519 | 35.1351% |
| year:2026 | 19 | -14.848525 | 49.890209 | -64.738734 | 36.8421% |
| fold:1 | 13 | 0.359866 | 25.201131 | -24.841265 | 38.4615% |
| fold:2 | 20 | 169.357461 | 57.471870 | 111.885590 | 50.0000% |
| fold:3 | 18 | -293.738362 | 42.800306 | -336.538668 | 27.7778% |
| fold:4 | 12 | 124.689906 | 33.365438 | 91.324469 | 33.3333% |
| forecast_tercile:1 | 2 | -14.778775 | 4.288540 | -19.067315 | 0.0000% |
| forecast_tercile:2 | 30 | 178.762753 | 75.033755 | 103.728998 | 36.6667% |
| forecast_tercile:3 | 31 | -163.315107 | 79.516450 | -242.831557 | 41.9355% |

Best1/best5 PnL 124.218069/397.911291 USDT; worst1/worst5 -82.483602/-327.251507 USDT. Best5 menyumbang 50.41% dari positive PnL; worst5 34.54% dari negative PnL. Tidak dihitung strategi setelah membuang transaksi ini.

## Benchmark dan manfaat marginal

| Buku | Net | CAGR | Max DD | Mean exposure | Waktu posisi | Trades |
|---|---|---|---|---|---|---|
| primary | -1.5817% | -0.7945% | 4.5508% | 3.8196% | 60.4110% | 63 |
| rm | -2.1987% | -1.1062% | 4.3682% | 3.7756% | 87.2603% | 91 |
| trend | -0.4522% | -0.2265% | 3.4665% | 3.1235% | 49.8630% | 52 |
| risk_only | -1.4907% | -0.7486% | 5.2207% | 5.3092% | 87.2603% | 91 |
| cash | 0.0000% | 0.0000% | 0.0000% | 0.0000% | 0.0000% | 0 |
| buy_hold | 37.3291% | 17.2002% | 53.7409% | 99.7260% | 99.7260% | 1 |
| fixed | -5.5077% | -2.7948% | 18.6265% | 21.7760% | 87.2603% | 91 |
| mean_training | -2.6107% | -1.3149% | 5.0945% | 4.0876% | 64.2466% | 67 |

**Versus rm:** Selisih final equity 61.701081 USDT = shared-slot 40.593005 (63 slot) + primary-only 0.000000 (0) + comparator-only 21.108076 (28).

**Versus trend:** Selisih final equity -112.946074 USDT = shared-slot 4.027911 (41 slot) + primary-only 10.318965 (22) + comparator-only -127.292951 (11).

**Versus risk_only:** Selisih final equity -9.102414 USDT = shared-slot 3.093074 (63 slot) + primary-only 0.000000 (0) + comparator-only -12.195488 (28).

Attribution shared/unique slots bersifat identitas aritmetika original portfolios, bukan efek kausal mengganti strategi. Model selection belum menunjukkan manfaat stabil. Exposure RS1 yang rendah membatasi nominal keuntungan/kerugian; menaikkan exposure tidak membuktikan terciptanya edge dan belum diuji. Buy-and-hold100% mempunyai risk jauh berbeda.

## Fitur dan arah penelitian

Lihat FEATURE_DIAGNOSTICS.md untuk archived coefficient/scaler inventory, pairwise inference-feature correlations, intercept decomposition dan keterbatasan nonlinear/shrinkage. Semua forecast component sums hanya direkonsiliasi terhadap forecast asli; tidak ada inferensi baru.

## Visualisasi diagnosis

![Calibration dan signal groups](CALIBRATION_AND_SIGNAL_GROUPS.png)

![Biaya dan seluruh transaksi](TRADE_COST_AND_CONCENTRATION.png)

![Attribution dan beta tersimpan](BENCHMARK_ATTRIBUTION_AND_COEFFICIENTS.png)

![Komponen forecast tersimpan](ARCHIVED_FORECAST_COMPONENTS.png)

## Kesimpulan yang dibatasi bukti

**Terkonfirmasi:** net ekonomi negatif; biaya yang dimodelkan menghabiskan gross accounting yang hampir datar; Ridge kalah dari zero baseline pada MAE/MSE; dispersion forecast jauh di bawah outcome; average overprediction terukur; keunggulan deskriptif kecil atas RM tidak memenuhi gate dan primary kalah dari trend/risk-only pada kalender ini. Ledger, forecast binding dan original artifacts direkonsiliasi.

**Masih hipotesis:** regularisasi terlalu kuat, feature redundancy sebagai penyebab kausal, nonlinearity yang bermanfaat, regime switch yang stabil, sizing yang optimal, atau frekuensi lain yang profitable. Tidak ada counterfactual yang mengisolasi semua faktor itu; tidak ada tuning yang diizinkan.

**Tidak boleh disimpulkan:** Bitcoin tidak dapat diprediksi; model nonlinear/berita pasti menyelesaikan masalah; trend adalah champion; fees historis benar-benar sebesar asumsi; paper/live execution feasible; seluruh 91 baris independen; atau historical window ini merupakan untouched confirmation. Under-dispersion sendiri bukan kesalahan—conditional mean dapat jauh lebih stabil daripada realized noisy outcomes.

**Satu langkah yang direkomendasikan:** desain A—deterministic trend/regime dengan strict risk/participation matching—untuk menguji kontribusi timing terhadap kontrol yang telah ditentukan. Ini prioritas desain yang murah dan dapat diinterpretasikan, bukan klaim alpha menjanjikan dari subgroup terbaik. Detail tiga kandidat ada di NEXT_HYPOTHESIS_RECOMMENDATION.md. Jangan implementasikan atau jalankan sampai instruksi terpisah.
