# H04 — Exploratory Open Interest Signal Discovery

**26 November 2026 · H04-OI-20261126-001 · Verdict: NO_CONVINCING_SIGNAL.**

**Evidence classification: CONDITIONAL_EXPLORATORY_ONLY.** Penambahan OI tidak memberi peningkatan prediktif yang meyakinkan atas B0 dalam eksperimen tetap ini. Pada lag1jam, Brier/log loss memburuk; pada lag24jam, gain sangat kecil, tidak signifikan dan tidak konsisten lintas fold. H02 tetap **NO-GO**; unit/timestamp/publication blockers tidak diselesaikan oleh H04.

## Sumber dan asumsi, bukan sertifikasi historis

Pertama-tama diperiksa H02-D01:1.829 ZIP terverifikasi checksum saat download,526.552 observasi current vintage; registry dibuka read-only dan hash cocok. Ini memverifikasi **bytes/observasi arsip sekarang**, bukan ketersediaan atau versi yang benar-benar terlihat di masa lalu.

Pemeriksaan tanpa target mendukung interpretasi numerik **quantity-like stock hingga faktor unit konstan yang tidak diketahui**: median `(notional/quantity)/spot_hour_open`≈0,99970; rentang0,1–99,9 percentile≈0,9751–1,0244; tidak ada lonjakan kuantitas faktor2 pada observasi positif5menit berurutan. BTC/contract units, UTC label, snapshot start/end, first publication dan revisi historis tetap **diasumsikan/tidak diketahui**. Log growth hanya menghapus pengali unit yang konstan; tidak mengatasi perubahan unit/vintage yang tidak terdokumentasi.

Screen otomatis awal terlalu luas:12 nilai notional nol pada2023-04-10 memicu flag stop meskipun kuantitas positif dan kontinu. **Flag/rencana awal dipertahankan**, lalu adjudikasi field-specific dilakukan **sebelum target, fit, dan seal**. Kolom notional tidak dipakai model; tidak mengisi nilai, mengubah kuantitas atau membuang baris berdasarkan return. `SEMANTICS_ADJUDICATION.json` mengarsipkan konteks dan alasan. Ini izin interpretasi bersyarat H04, bukan PASS data-readiness H02. Rincian ada di [DATA_ASSUMPTIONS.md](DATA_ASSUMPTIONS.md).

Empat skenario sama-sama dipraregistrasi: E1/E24 mengasumsikan raw label sebagai snapshot-end; S1/S24 sebagai start dengan end+5menit. Angka1/24 berarti cutoff lag1/24jam. Tidak ada clock yang dipilih sebagai kebenaran/hasil utama. Kedua lag dilaporkan walau buruk. **Lag tidak membuktikan point-in-time availability**. Actual historical receipt/production tetap NULL.

## Eksperimen yang dijalankan

Satu konfigurasi Logistic L2 C=1, lbfgs, scaler training-only, p>0,5; B0 memakai r4h/r24h log, RV30 dan funding terakhir terealisasi; B1 menambah logOI24h dan interaksi beku. Funding source milliseconds dipertahankan, tidak estimated funding. RV30 adalah sqrt(sum720 squared completed close returns), bukan estimasi σ RS1; σ RS1 terpisah untuk sizing. Kalimat ringkas “no momentum covariate” pada spec berarti tidak menambah momentum multi-day H01A; **short-return controls4/24h memang termasuk**, sesuai daftar eksplisit/kode/permintaan. Tidak ada perubahan fit atau seal untuk klarifikasi istilah ini.

Spesifikasi/kode/asumsi disegel sebelum membangun target associations atau fit: SHA-256 execution manifest **79c75ac87a149a4bd5ee21e7bab331e6f9c57841150d065695dee2160e7a94f1**. Periode tetap [2024-10-01,2026-10-01), grid48jam,4 fold6bulan, rolling3tahun, daily training signals, monthly refits, minimum800 labels mature. Minimum primary **970**; minimum RM71slots (syarat40). Terdapat **232 fit checkpoint**:192 primary dan40 warm-up prequential; semuanya konfigurasi yang sama, bukan232 hypothesis trials. B0/B1 pada setiap case/cutoff mempunyai training IDs identik.

Fitur hanya candle selesai tersedia nominalT+5s. Entry referenceT+1h, exitT+25h, target `1[ln(Oexit/Oentry)>−ln(.996)]`; full25 hourly source candles wajib valid, maturityT+26h+5s termasuk terminal candle finalization. Tidak short/leverage/stop/TP. Forecast disimpan sebelum evaluasi outcome di-attach. Seluruh hasil adalah **reference simulation**, bukan fills/latency historis nyata.

Setiap case menyimpan365 opportunity:360 matched forecasts/outcomes,4 unresolved input-OI events dan1 administrative slot dengan exit melewati akhir evaluasi. Tidak menyamakan missing inputs dengan outage atau future leakage. Forecast/action yang hilang tetap kosong dengan status reject, **bukan WAIT/zero prediction**. Simulasi flat book menolak entry sesuai rule yang dibekukan; returncash nol pada rejection adalah perilaku simulasi, bukan rekonstruksi forecast atau estimasi counterfactual trade yang hilang. Semua364 nonadministrative price labels tersedia. Common intersection empat case adalah356, bukan data konfirmasi baru.

## Prediksi B0 vs B1

| Case | Model | Brier ↓ | Log loss ↓ | AUC | Precision | Recall | LONG |
|---|---|---:|---:|---:|---:|---:|---:|
| E1 | B0 | 0.245359 | 0.684119 | 0.4773 | 100.0% | 0.667% | 1 |
| E1 | B1 | 0.245996 | 0.685388 | 0.4684 | 50.0% | 0.667% | 2 |
| E24 | B0 | 0.246479 | 0.686358 | 0.4705 | 100.0% | 0.658% | 1 |
| E24 | B1 | 0.246468 | 0.686349 | 0.4718 | 100.0% | 0.658% | 1 |
| S1 | B0 | 0.245359 | 0.684119 | 0.4773 | 100.0% | 0.667% | 1 |
| S1 | B1 | 0.246040 | 0.685481 | 0.4683 | 50.0% | 0.667% | 2 |
| S24 | B0 | 0.246438 | 0.686269 | 0.4708 | 100.0% | 0.658% | 1 |
| S24 | B1 | 0.246425 | 0.686255 | 0.4720 | 100.0% | 0.658% | 1 |

Precision100% berarti **satu prediksi LONG** yang kebetulan benar, bukan akurasi100% sistem. Recall hanya≈0,66%; AUC seluruh model/case sekitar0,47. B0/B1 hampir selalu menolak LONG pada threshold tetap. Tidak mengubah threshold agar lebih aktif.

Gain=lossB0−lossB1, positif mendukung OI. Primary32hari circular calendar blocks (16slots),10.000replicate, seed404026; required sensitivity64hari (32slots). Keempat case memakai indeks bootstrap yang sama; missing scores dimask, bukan diberi nol. Bonferroni4 contrasts memakai per-comparison98,75% intervals, approximate family95%.

| Case | Brier gain | Adjusted CI32hari | Log-loss gain |
|---|---:|---|---:|
| E1 | -0.00063701 | [-0.0019793; +0.0007161] | -0.00126925 |
| E24 | +0.00001112 | [-0.0006637; +0.0008208] | +0.00000914 |
| S1 | -0.00068153 | [-0.0019599; +0.0005884] | -0.00136256 |
| S24 | +0.00001236 | [-0.0007318; +0.0008971] | +0.00001310 |

Semua adjusted intervals pada **kedua panjang blok** melintasi nol. Pada secondary356-slot common intersection, tidak ada sampel/clock yang dipilih untuk menggantikan primary. Seluruh angka ada di `COMMON_INTERSECTION_SCORES.csv`.

| Case, Brier gain | Fold1 | Fold2 | Fold3 | Fold4 |
|---|---:|---:|---:|---:|
| E1 | -0.0022361 | +0.0009105 | +0.0001004 | -0.0012893 |
| E24 | -0.0005499 | -0.0001565 | +0.0012868 | -0.0005563 |
| S1 | -0.0021394 | +0.0007780 | +0.0000893 | -0.0014220 |
| S24 | -0.0005670 | -0.0001754 | +0.0014274 | -0.0006567 |

Lag1jam hanya2 fold positif, lag24jam hanya1 fold positif; tidak memenuhi minimal3/4. Semua calibration bins tetap0/.2/.4/.6/.8/1 termasuk bin kosong dicatat; bin LONG sangat kecil dan bukan bukti kalibrasi andal.

## Fitur individual dan mekanisme

| Case | Fitur | Pearson vs gross24h | Spearman | Pearson CI95% deskriptif |
|---|---|---:|---:|---|
| E1 | OI_growth_24h | -0.0556 | -0.0824 | [-0.1435; +0.0221] |
| E1 | crowding_interaction | -0.0307 | -0.0724 | [-0.1546; +0.0784] |
| E24 | OI_growth_24h | -0.0665 | -0.0505 | [-0.1497; +0.0200] |
| E24 | crowding_interaction | +0.1406 | -0.0543 | [-0.0905; +0.3224] |
| S1 | OI_growth_24h | -0.0556 | -0.0852 | [-0.1437; +0.0225] |
| S1 | crowding_interaction | -0.0318 | -0.0783 | [-0.1537; +0.0757] |
| S24 | OI_growth_24h | -0.0673 | -0.0519 | [-0.1526; +0.0211] |
| S24 | crowding_interaction | +0.1406 | -0.0533 | [-0.0885; +0.3211] |

Korelasi growth kecil/negatif; seluruh CI pooled melintasi nol. Interaksi lag24jam menunjukkan Pearson positif tetapi Spearman negatif; tidak dapat dijual sebagai hubungan monotonic yang stabil atau dipakai memilih fitur/subset.

| Case | Fitur B1 | Mean standardized beta | CP positif/negatif | Sign changes |
|---|---|---:|---:|---:|
| E1 | OI_growth_24h | -0.01560 | 12 / 12 | 1 |
| E1 | crowding_interaction | +0.13038 | 24 / 0 | 0 |
| E24 | OI_growth_24h | -0.01975 | 5 / 19 | 4 |
| E24 | crowding_interaction | +0.03170 | 18 / 6 | 4 |
| S1 | OI_growth_24h | -0.01952 | 11 / 13 | 3 |
| S1 | crowding_interaction | +0.11836 | 24 / 0 | 0 |
| S24 | OI_growth_24h | -0.02207 | 5 / 19 | 4 |
| S24 | crowding_interaction | +0.03436 | 19 / 5 | 4 |

Interaksi yang dihipotesiskan menurunkan peluang profit justru mempunyai koefisien **positif24/24 checkpoint pada lag1h**, serta positif18/24 atau19/24 pada lag24h. Mekanisme unwinding yang diajukan tidak didukung oleh arah koefisien ini. Growth sendiri tidak stabil pada lag1h. Ini conditional regression associations, bukan efek kausal; scaler berubah dan rolling training windows overlap. Raw coefficients/checkpoints serta seluruh fold summaries tetap disediakan, tanpa refit/sign reversal/feature removal.

## Hasil ekonomi historis bersyarat

Modal10.000USDT; RS1 modeled stress risk1%, cap25%, σ-floor0,0025, multiplier3 dan holding24h. Angka1% **bukan jaminan kerugian maksimum**. Risk-matched λ dihitung prequential/training-only dari participation×modeled risk, tidak outcome sendiri, minimum800training/40calibration slots. Ini tidak menjamin nominal exposure, realized risk atau jumlah transaksi OOS identik.

| Case | Model | Net26bps | Net40bps | Net70bps | Trade |
|---|---|---:|---:|---:|---:|
| E1 | B0 | +1.196% | +1.177% | +1.137% | 1 |
| E1 | B1 | -0.167% | -0.203% | -0.280% | 2 |
| E24 | B0 | +1.196% | +1.177% | +1.137% | 1 |
| E24 | B1 | +1.196% | +1.177% | +1.137% | 1 |
| S1 | B0 | +1.196% | +1.177% | +1.137% | 1 |
| S1 | B1 | -0.167% | -0.203% | -0.280% | 2 |
| S24 | B0 | +1.196% | +1.177% | +1.137% | 1 |
| S24 | B1 | +1.196% | +1.177% | +1.137% | 1 |

Return positif+1,177% berasal dari **satu transaksi yang sama pada B0 dan B1 lag24h**. Jadi tidak ada peningkatan trading dari OI pada case tersebut. Lag1h menambah satu transaksi merugi sehingga B1 jatuh ke−0,203%. Tidak boleh memilih24h karena hasil uangnya lebih bagus.

Semua kontrol, net40bps:

| Buku | E1 | E24 | S1 | S24 |
|---|---:|---:|---:|---:|
| B0 | +1.177% | +1.177% | +1.177% | +1.177% |
| B1 | -0.203% | +1.177% | -0.203% | +1.177% |
| trend28 | -3.703% | -3.430% | -3.703% | -3.430% |
| cash | +0.000% | +0.000% | +0.000% | +0.000% |
| risk_only | -9.407% | -8.905% | -9.407% | -8.905% |
| B0_RM | -0.005% | -0.005% | -0.005% | -0.005% |
| B1_RM | -0.109% | +0.023% | -0.109% | +0.023% |

B1 terlihat lebih baik daripada trend yang lebih aktif, tetapi time-averaged exposure B1 hanya≈0,017–0,035%, sedangkan trend≈4,30–4,35%. Itu bukan timing alpha yang terisolasi. B1 DD reference≈0,843% lag1h dan0,294% lag24h, tetapi1–2trade tidak cukup untuk reliability. Semua84 book/cost summaries, DD dari hourly open liquidation-value marks, turnover, exposure, fee/adversity dan ledger disimpan. Costs adalah asumsi26/40/70bps dengan fee/adversity multiplikatif, bukan historis spread/slippage terukur; spot tidak membayar funding perpetual.

`ECONOMIC_UNCERTAINTY.csv` memuat B1−B0/trend/B1_RM annualized log-growth differences dengan Bonferroni12-comparison intervals, kedua block lengths. B1−B0 pada lag24h persis0, interval0; profit satu trade tidak membuktikan incremental edge. Ketika reference holding tak terselesaikan, kode menandainya unresolved dan tidak mengisi slot return0; pada data evaluasi ini tidak ada unresolved holding yang sudah dibuka.

## Batas statistik, verifikasi dan verdict

360observasi per case bukan1.440observasi independen; cases mengulang sebagian besar target yang sama. Evaluasi24h pada grid48h tidak overlap; training daily24h berbagi endpoint, fitur dan rolling checkpoints tetap bergantung waktu. Bootstrap within4 folds bersifat conditional pada fitted path/regime mixture. Tidak ada effective N fiktif, untouched holdout, atau global correction terhadap seluruh V0–V7/H01A/LC01/H02/H03. Source revision/PIT bias tidak dapat diperbaiki dengan bootstrap atau lag. Seluruh interpretasi tetap CONDITIONAL_EXPLORATORY_ONLY.

Verifikasi tanpa fit ulang merekonsiliasi232 checkpoints (max normalized L2 gradient 5.30e-08),1.440 valid paired scenario forecasts (max arithmetic error 2.22e-16),96 RM calibrations,11.322 reference trades,84 books dan32 primary bootstrap endpoints (error0). Max cash identity error 1.82e-12USDT. Fixtures biaya/fill-missing/strict threshold/bootstrap lulus. Sepuluh sumber lama terikat hash, H02 verdict dan databaseD01 tetap identik. Tidak mengklaim semua artefak lama di seluruh proyek di-audit ulang.

Windows execution token non-elevated, active-admin=false, integrityRID8192. Tidak ada installer/network/private API, operations/activation script, collector, VPS atau scheduled task. Model/evaluation code dan sealed assumptions tidak diubah setelah fit; tambahan reporting/verification tidak melakukan model atau strategy run baru.

**Final: NO_CONVINCING_SIGNAL.** Tidak ada incremental OI skill yang meyakinkan pada kedua lag dan kedua clock interpretation; mekanisme koefisien tidak mendukung hipotesis, dan ekonomi didominasi1–2transaksi. Hasil ini tidak membuktikan seluruh OI mustahil berguna, tidak memvalidasi unit/waktu/publikasi dan **tidak membatalkan H02 NO-GO**. **Stop setelah H04; tidak memulai fase riset lain.**

## Deliverable

- [EXPERIMENT_SPEC.md](EXPERIMENT_SPEC.md), [DATA_ASSUMPTIONS.md](DATA_ASSUMPTIONS.md), [README.md](README.md): kontrak, batas bukti dan reproduksi.
- `outputs/PREDICTIONS_AND_OUTCOMES.csv`: semua opportunity/status, pB0/pB1, target, risk dan checkpoint bindings; file sebelum-outcome disimpan terpisah.
- `outputs/PREDICTIVE_METRICS.csv`, `CALIBRATION_BINS.csv`, `FOLD_PREDICTIVE_GAIN.csv`, `INDIVIDUAL_OI_CORRELATIONS.csv`, `COEFFICIENT_STABILITY.csv`: semua predefined results.
- `outputs/TRADING_SUMMARY.csv`, `REFERENCE_TRADES.csv`, `CALENDAR_LEDGER.csv`, `RM_CALIBRATIONS.csv`: semua kontrol dan biaya.
- [Brier uncertainty](outputs/BRIER_GAIN_ALL_ASSUMPTIONS.png), [C40 reference equity](outputs/C40_REFERENCE_EQUITY_ALL_ASSUMPTIONS.png), [calibration](outputs/CALIBRATION_ALL_ASSUMPTIONS.png), [coefficient direction](outputs/OI_COEFFICIENT_DIRECTION.png).
