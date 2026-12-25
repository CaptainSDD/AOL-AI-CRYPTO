# H08 · Volatility intelligence benchmark

**Verdict: HAR_CANDIDATE.** HAR-OLS untuk horizon 24 jam lolos gerbang QLIKE terhadap ketiga persistence baseline. HMM memperbaiki ketiga estimasi titik, tetapi tidak lolos gerbang ketidakpastian. Kedua model masih meremehkan varians pada mayoritas kejadian ekstrem. Kesimpulan ini terbatas pada forecast varians rata-rata di riwayat yang sudah diperiksa.

## Perbandingan utama

Seluruh metode dinilai pada 364 dari 365 slot, dengan 91 per fold. Slot terminal tersimpan dengan status administratif karena exit melewati batas. QLIKE lebih rendah lebih baik. MAE dan RMSE pada tabel memakai unit varians desimal.

| Metode | QLIKE | MAE | RMSE | Pearson | Spearman | Mean forecast / aktual | Slope kalibrasi |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| RV1 persistence | −6,270793 | 0,000395 | 0,000652 | 0,491 | 0,465 | 1,006 | 0,501 |
| RV7 persistence | −6,548949 | 0,000382 | 0,000631 | 0,369 | 0,425 | 1,007 | 0,582 |
| RV30 persistence | −6,526964 | 0,000385 | 0,000646 | 0,228 | 0,334 | 1,011 | 0,571 |
| HAR-OLS | **−6,620887** | **0,000365** | **0,000572** | 0,492 | 0,502 | 1,093 | 1,122 |
| HMM variance readout | −6,601314 | 0,000377 | 0,000596 | 0,427 | 0,442 | 1,148 | 1,067 |

Pada unit volatilitas 24 jam tanpa annualisasi, MAE HAR adalah **0,776 poin persentase** dan HMM **0,805 poin**. SD forecast varians HAR 0,000287 dan HMM 0,000262, dibanding SD realisasi 0,000653. Kedua model cenderung lebih halus daripada hasil aktual. Kalibrasi memakai regresi deskriptif atas forecast tetap. Intercept, slope, dispersi dan underestimation tiap metode dan fold ada di CSV untuk kedua unit. Tidak ada forecast yang kena floor 1e−12.

![Volatilitas aktual dan forecast](ACTUAL_VS_PREDICTED_VOLATILITY.png)

## Gerbang ketidakpastian dan stabilitas

| Model | Pembanding | Gain QLIKE | Interval terkoreksi 32 hari | Interval terkoreksi 64 hari |
| --- | --- | ---: | --- | --- |
| HAR | RV1 | +0,350094 | [+0,198920, +0,510921] | [+0,208602, +0,495378] |
| HAR | RV7 | +0,071938 | [+0,002664, +0,173202] | [+0,013385, +0,143016] |
| HAR | RV30 | +0,093923 | [+0,017517, +0,186006] | [+0,028050, +0,164192] |
| HMM | RV1 | +0,330521 | [+0,175936, +0,497225] | [+0,185377, +0,481566] |
| HMM | RV7 | +0,052364 | [−0,033966, +0,171054] | [−0,017267, +0,130293] |
| HMM | RV30 | +0,074349 | [−0,012559, +0,177858] | [+0,006528, +0,147112] |

Gain positif berarti model lebih baik. HAR dan HMM masing-masing mengalahkan ketiga baseline dalam fold **1, 3, dan 4**. HAR tertinggal dari RV30 pada fold 2 sebesar 0,033142 QLIKE. HMM tertinggal dari RV7 dan RV30 pada fold 2. Dibanding HMM, HAR mencatat gain pooled +0,019573. Interval deskriptif tanpa penyesuaian adalah [+0,002849, +0,036296] dan [+0,006635, +0,032987]; perbandingan ini tidak masuk gerbang.

Seluruh gain pooled terhadap persistence tetap positif saat tiap observasi dikeluarkan bergantian, saat observasi varians terbesar dikeluarkan, dan saat lima terbesar dikeluarkan. Batas bawah HAR terhadap RV7 pada blok 32 hari hanya +0,002664. Keberhasilan ini memenuhi aturan yang dibekukan, dengan margin tipis pada satu uji dan tanpa konfirmasi independen.

Bootstrap memakai 10.000 draw dalam fold asli. Penyesuaian Bonferroni mencakup enam pembanding utama pada dua panjang blok. Slot yang tidak dapat dinilai tetap ada di panel kalender dan dimasker, tanpa merapatkan waktu. Horizon 24 jam tidak overlap pada grid 48 jam, tetapi input rolling, model dan kondisi pasar bisa berdependensi. Inferensi bersyarat pada forecast tetap dan tidak mengoreksi pemilihan hipotesis lintas eksperimen.

![Cumulative QLIKE dan gain terhadap RV1](CUMULATIVE_QLIKE.png)

## Risiko ekstrem

Sebanyak 37 hasil varians terbesar, dipilih berdasarkan outcome untuk diagnostik, memiliki volatilitas aktual 3,44%–7,66%. Tabel menggunakan QLIKE dalam varians dan shortfall terburuk dalam poin persentase volatilitas.

| Metode | QLIKE ekstrem | Prediksi / realisasi varians rata-rata | Underestimate | Shortfall volatilitas terburuk | QLIKE di luar grup |
| --- | ---: | ---: | ---: | ---: | ---: |
| RV1 | −4,054836 | 64,25% | 31/37 | 3,88 poin | −6,521528 |
| RV7 | −3,897799 | 41,14% | 35/37 | 4,70 poin | −6,848927 |
| RV30 | −3,796302 | 33,66% | 37/37 | 5,16 poin | −6,835938 |
| HAR | −4,573338 | 44,78% | **34/37** | 4,45 poin | −6,852567 |
| HMM | −4,659245 | 44,60% | **35/37** | 4,69 poin | −6,821058 |

Pada grup ekstrem, shortfall varians rata-rata ketika underestimate mencapai 0,001231 untuk HAR dan 0,001174 untuk HMM. Shortfall absolut terburuk masing-masing 0,004836 dan 0,004985. Error volatilitas absolut rata-rata 1,51 dan 1,42 poin, dengan rata-rata forecast volatilitas 66,81% dan 67,53% dari realisasi. Di luar grup, HAR dan HMM justru memprediksi rata-rata varians **147,42%** dan **156,22%** dari realisasi. Error volatilitas rata-rata di luar grup adalah 0,693 dan 0,735 poin. Perbaikan skor keseluruhan hidup berdampingan dengan underestimation sistematis pada ekor. Hasil ini tidak mendukung klaim sizing aman, kalibrasi tail-risk, atau estimasi kerugian maksimum.

![Perbandingan forecast pada kejadian ekstrem](EXTREME_RISK_FORECASTS.png)

## Verifikasi dan reproduksi

- Target H08 identik dengan variance H07-A pada 364 label numerik. Clock dan status cocok untuk semua 365 kesempatan. Target adalah jumlah 24 squared hourly open-to-open log returns dengan 25 open valid. Label nominal matang pada T+26 jam+5 detik, setelah finalisasi candle terminal. Receipt aktual tidak diisi.
- Seluruh 24 checkpoint memiliki 1.004–1.095 label matang yang sama untuk HAR dan variance readout HMM. HAR melatih OLS baru untuk 24 jam memakai konvensi H03-A. Forecast tujuh hari H03-A tidak dipakai untuk menilai H08.
- HMM Gaussian **tidak di-refit**. Numeric checkpoint dan probability archive H07-A dipakai ulang. Causal replay mereproduksi 729 probabilitas harian tanpa selisih dan lolos 24 uji mutasi observasi masa depan. Hanya vector rata-rata varians per state yang diestimasi ulang untuk target H08, dari training mature rows.
- Fixture menguji fitur completed-candle, target, gap, OLS, floor dan paired bootstrap. Pemeriksaan akhir memverifikasi 19 hash tersegel dan merekonsiliasi label, clipping, QLIKE serta underestimation ekstrem dari CSV. Run memakai Windows non-admin. Tidak ada backtest, eksperimen sizing, atau perubahan pada riset sebelumnya.

Jalankan `python -B run.py fixtures`, `python -B run.py prepare` dan `python -B run.py run` pada salinan privat di tingkat folder yang sama. Gunakan versi runtime dalam manifest dan pertahankan input H03-A, H07-A, canonical serta mask. Runner menolak menimpa forecast yang sudah dibuat.

- [Spesifikasi](EXPERIMENT_SPEC.md) · [Manifest](SEALED_MANIFEST.json) · [Runner](run.py) · [Evaluator](evaluate.py)
- [Perbandingan model](MODEL_COMPARISON.csv) · [Per fold](FOLD_COMPARISONS.csv) · [Forecast dan aktual](FORECASTS_AND_ACTUALS.csv)
- [Episode ekstrem dan non-ekstrem](EXTREME_RISK_DIAGNOSTICS.csv) · [Bootstrap](BOOTSTRAP_INTERVALS.csv) · [Robustness](ROBUSTNESS.csv)
