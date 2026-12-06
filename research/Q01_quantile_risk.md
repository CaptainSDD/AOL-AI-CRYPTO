# Q01 — Quantile Regression HAR untuk Varians Terealisasi 24 Jam

**Private Quantara Research · 28 November 2026 (waktu lokal) · Verdict: `EXPLORATORY_QUANTILE_CANDIDATE`**

HAR-QR90 mengalahkan kedua benchmark kuantil pada pinball loss di Binance dan Bitstamp, dan semua gerbang yang disegel sebelum fitting terpenuhi. Hasil ini hanya berstatus eksploratif. Kedua panel sudah dipakai berulang kali, beberapa gerbang lolos dengan margin tipis, dan keunggulan terkonsentrasi pada satu fold per panel. Hasil ini tidak membuktikan generalisasi independen, sizing yang aman, atau profitabilitas.

Yang diprediksi adalah **kuantil bersyarat ke-90 dari varians 24 jam berikutnya**, dan sqrt-nya dilaporkan tanpa annualisasi sebagai volatilitas atas. Ini bukan kuantil return, bukan pergerakan harga maksimum, bukan Value at Risk, dan bukan kerugian maksimum.

## 1. Hasil utama

Panel A: Binance BTC/USDT, Oktober 2024–September 2026, 364 observasi matched. Panel B: Bitstamp BTC/USD, Januari 2016–Juli 2017, 288 observasi matched. Pinball loss dalam unit varians, lebih rendah lebih baik. Gain = loss benchmark − loss HAR-QR90.

| Panel | Metode | Pinball | Coverage | Exceedance | Gain vs B0 | Gain vs B1 | Skill vs B0 | Skill vs B1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | B0 kuantil historis | 1,534e−4 | 93,4% | 24 | — | −1,40e−5 | — | −10,0% |
| A | B1 kuantil berskala RV7 | 1,394e−4 | 90,1% | 36 | +1,40e−5 | — | +9,1% | — |
| A | **HAR-QR90** | **1,213e−4** | 92,0% | 29 | **+3,21e−5** | **+1,81e−5** | **+20,9%** | **+13,0%** |
| B | B0 kuantil historis | 4,525e−4 | 90,6% | 27 | — | −8,63e−5 | — | −23,6% |
| B | B1 kuantil berskala RV7 | 3,662e−4 | 91,7% | 24 | +8,63e−5 | — | +19,1% | — |
| B | **HAR-QR90** | **2,835e−4** | 93,1% | 20 | **+1,69e−4** | **+8,27e−5** | **+37,3%** | **+22,6%** |

Pada unit volatilitas (sqrt), skill score HAR-QR90 adalah +17,4% (vs B0) dan +9,0% (vs B1) di Panel A, serta +35,8% dan +11,1% di Panel B. Rata-rata volatilitas atas yang diprediksi HAR-QR90 adalah 3,46% (A) dan 4,63% (B), atau 2,32× dan 2,60× rata-rata varians aktual, sebagaimana diharapkan untuk kuantil ke-90. Tidak ada forecast yang kena floor 1e−12.

B1 sendiri mengalahkan B0 di kedua panel. Sebagian besar keunggulan HAR-QR90 atas B0 berasal dari penggunaan informasi RV terbaru, dan tambahan di atas B1 adalah 13% (A) dan 23% (B) dari pinball B1.

![Volatilitas aktual dan kuantil atas](ACTUAL_VS_PREDICTED_UPPER_VOLATILITY.png)

## 2. Gerbang verdict

| Gerbang | Hasil |
| --- | --- |
| Semua pemeriksaan data, solver, kausalitas, rekonsiliasi | Lulus (43 checkpoint tersertifikasi) |
| Gain pooled positif atas B0 dan B1 di kedua panel | Lulus, 4 dari 4 |
| Batas bawah Bonferroni (8 kontras) positif | Lulus, 8 dari 8 |
| Mengalahkan kedua benchmark pada ≥3 fold yang sama per panel | Lulus tepat 3 dari 4 di A (fold 1, 3, 4) dan di B (fold 2, 3, 4) |
| Gain positif setelah semua leave-one-out, tanpa terbesar 1 dan tanpa terbesar 5 | Lulus untuk 4 kontras |
| Coverage pooled 85%–95% inklusif | Lulus: A 92,0% (339/364), B 93,1% (268/288) |

### Interval ketidakpastian gain (unit varians)

Interval Bonferroni familywise 95% untuk delapan kontras (kuantil 0,05/16). Blok circular 32 dan 64 hari, 10.000 draw, seed 809027.

| Panel | Benchmark | Gain | Adjusted 32 hari | Adjusted 64 hari |
| --- | --- | ---: | --- | --- |
| A | B0 | +3,21e−5 | [+0,96e−5, +6,09e−5] | [+1,04e−5, +5,68e−5] |
| A | B1 | +1,81e−5 | [+0,47e−5, +3,53e−5] | [+0,61e−5, +3,26e−5] |
| B | B0 | +1,69e−4 | [+0,89e−4, +2,69e−4] | [+0,96e−4, +2,52e−4] |
| B | B1 | +8,27e−5 | [+1,87e−5, +1,54e−4] | [+2,22e−5, +1,44e−4] |

Pada kontras yang paling ketat (A vs B1), batas bawah adjusted hanya +4,7e−6, atau sekitar 26% dari gain titik.

### Robustness

| Panel | Benchmark | Gain pooled | Min leave-one-out | Tanpa terbesar 1 | Tanpa terbesar 5 |
| --- | --- | ---: | ---: | ---: | ---: |
| A | B0 | 3,21e−5 | 2,48e−5 | 3,09e−5 | 1,61e−5 |
| A | B1 | 1,81e−5 | 1,64e−5 | 1,79e−5 | 1,56e−5 |
| B | B0 | 1,69e−4 | 1,43e−4 | 1,52e−4 | 9,59e−5 |
| B | B1 | 8,27e−5 | 7,77e−5 | 8,65e−5 | 9,08e−5 |

## 3. Per fold dan konsentrasi gain

Gain HAR-QR90 per fold (unit varians, ×10⁻⁵):

| Panel | Pembanding | Fold 1 | Fold 2 | Fold 3 | Fold 4 |
| --- | --- | ---: | ---: | ---: | ---: |
| A | vs B0 | +5,55 | +3,55 | +2,24 | +1,50 |
| A | vs B1 | +4,91 | **−0,23** | +1,40 | +1,15 |
| B | vs B0 | +16,7 | +9,79 | +8,69 | +32,4 |
| B | vs B1 | **−3,86** | +8,84 | +7,98 | +20,1 |

- Di Panel A fold 2 HAR-QR90 kalah tipis dari B1. Di Panel B fold 1 HAR-QR90 kalah dari B1. Verdict lolos karena syarat hanya meminta tiga dari empat fold.
- Terhadap B1, fold 1 menyumbang sekitar 68% dari jumlah gain per fold di Panel A, dan fold 4 sekitar 61% di Panel B. Keunggulan tidak tersebar merata.
- Di Bitstamp fold 4 (musim semi–panas 2017, volatilitas naik), B0 hanya mencakup 73,6% dan HAR-QR90 87,5%. Fold ini menjadi sumber utama gain atas B0.

## 4. Kalibrasi dan exceedance

Coverage nominal 90%. Interval bootstrap blok 95% bersifat deskriptif dan tidak disesuaikan.

| Panel | Metode | Coverage | Interval 32 hari | Interval 64 hari | Episode exceedance | Maks. episode berurutan | P(exceed │ exceed sebelumnya) |
| --- | --- | ---: | --- | --- | ---: | ---: | ---: |
| A | B0 | 93,4% | [90,96, 95,62] | [91,48, 95,32] | 19 | 3 | 20,8% |
| A | B1 | 90,1% | [87,91, 92,29] | [88,43, 91,78] | 34 | 2 | 5,6% |
| A | HAR-QR90 | 92,0% | [89,86, 94,21] | [90,14, 93,94] | 26 | 2 | 10,3% |
| B | B0 | 90,6% | [86,41, 94,46] | [87,50, 93,77] | 16 | 5 | 40,7% |
| B | B1 | 91,7% | [88,89, 94,43] | [89,24, 94,08] | 22 | 2 | 8,3% |
| B | HAR-QR90 | 93,1% | [90,63, 95,16] | [91,29, 94,79] | 20 | 1 | 0,0% |

HAR-QR90 sedikit konservatif (coverage di atas 90%) di kedua panel. Di Panel B interval 64 hari berada di atas 90%. Per fold, coverage HAR-QR90 berkisar 90,1%–96,7% di A dan 87,5%–97,2% di B. Fold 2 di kedua panel mencapai 96,7% dan 97,2%, sedangkan fold 4 di B hanya 87,5%. Coverage pooled yang tampak baik menyembunyikan variasi antar fold. Exceedance HAR-QR90 tidak berkelompok kuat: episode terpanjang 2 slot di A dan 1 slot di B.

![Rolling coverage](ROLLING_COVERAGE.png)

### Kondisi pasar (kelompok volatilitas historis H08-D, pooled)

| Panel | Kelompok | n | B0 | B1 | HAR-QR90 |
| --- | --- | ---: | ---: | ---: | ---: |
| A | Rendah (sqrt RV7 < 2%) | 166 | 98,8% | 88,6% | 92,2% |
| A | Sedang | 185 | 89,7% | 91,4% | 91,9% |
| A | Tinggi (≥ 4%) | 13 | 76,9% | 92,3% | 92,3% |
| B | Rendah | 122 | 100,0% | 90,2% | 97,5% |
| B | Sedang | 94 | 93,6% | 88,3% | 89,4% |
| B | Tinggi | 72 | 70,8% | 98,6% | 90,3% |

Kelompok tinggi di Panel A hanya 13 observasi (12 tercakup), sehingga interval Wilson 95% lebar [66,7%; 98,6%]. Di Bitstamp, B0 yang tidak bergantung pada kondisi mencakup 100% di pasar rendah dan hanya 70,8% di pasar tinggi. HAR-QR90 jauh lebih seimbang (97,5% dan 90,3%), tetapi tetap terlalu konservatif di pasar rendah Bitstamp. Rincian per fold dan fase ada di CSV, dan kelompok dengan n < 30 ditandai.

![Coverage menurut kondisi pasar](COVERAGE_BY_MARKET_CONDITION.png)

## 5. Risiko ekstrem

Grup top 10% varians terealisasi (A: 37, B: 29) dipilih berdasarkan outcome, identik dengan grup H08-D. Ini bukan uji kalibrasi bersyarat, dan forecast ke-90 yang terkalibrasi memang diharapkan terlampaui pada sebagian observasi.

| Panel | Metode | Fraksi di atas forecast | Exceedance rata-rata (poin vol) | Shortfall volatilitas terburuk | Pinball di grup | Pinball di luar grup |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| A | B0 | 64,9% | 1,05 | 3,48 pp | 5,94e−4 | 1,04e−4 |
| A | B1 | 56,8% | 1,06 | 3,00 pp | 5,10e−4 | 9,75e−5 |
| A | HAR-QR90 | 54,1% | 0,92 | 2,91 pp | 4,40e−4 | 8,52e−5 |
| B | B0 | 82,8% | 2,23 | 9,17 pp | 2,29e−3 | 2,47e−4 |
| B | B1 | 31,0% | 2,06 | 4,48 pp | 1,17e−3 | 2,76e−4 |
| B | HAR-QR90 | 41,4% | 1,83 | 5,09 pp | 1,29e−3 | 1,71e−4 |

HAR-QR90 masih dilampaui oleh 54% (A) dan 41% (B) outcome ekstrem. Di Panel B, B1 justru lebih baik di grup ekstrem (pinball lebih rendah dan fraksi exceedance lebih kecil), dan keunggulan HAR-QR90 di panel itu muncul di luar grup ekstrem. Shortfall terburuk HAR-QR90 adalah 2,91 poin persentase volatilitas (A) dan 5,09 poin (B). Hasil ini tidak mendukung klaim bahwa forecast ini menangkap risiko ekor atau menetapkan batas kerugian.

## 6. Koefisien dan stabilitas

![Koefisien QR90](QR_COEFFICIENT_TRAJECTORIES.png)

Koefisien skala asli tetap berubah antar checkpoint. Pada Panel A, RV1 berkisar 0,56–0,82 dan RV7 0,70–0,94, tanpa perubahan tanda. Koefisien RV30 berkisar −0,38 sampai +0,10 dengan satu perubahan tanda. Pada Panel B, RV1 berkisar 0,70–1,64, RV7 −0,17 sampai +0,72 (satu perubahan tanda), RV30 0,01–0,62, dan intersep 3,3e−4 sampai 1,19e−3. Ketidakstabilan koefisien yang didiagnosis di H08-D belum hilang, walau tidak lagi menghasilkan underestimation level rata-rata pada pasar tenang.

## 7. Verifikasi

- 100 seal arsip sebelumnya diverifikasi, 95 file historis di-hash sebelum fitting dan sesudah scoring, dan semuanya identik. Tidak ada file arsip H08, H08-B/C/D/E, H07-A atau data kanonik yang berubah. Quantara Web tidak disentuh.
- Seal spesifikasi dan kode mendahului fitting. Forecast dan checkpoint ditulis dan di-hash dalam proses `fit` terpisah (receipt 17:44:07 UTC), baru kemudian proses `score` (17:44:14 UTC) membaca outcome.
- 43 checkpoint (24 Binance, 19 Bitstamp) memakai cohort identik dengan arsip (jumlah, kedewasaan label, hash ID untuk Binance, mean dan SD scaler). Semuanya lolos sertifikat optimalitas dari vektor dual (gap primal-dual maksimum 5,0e−15, pelanggaran dual maksimum 2,9e−14), dengan 4 titik interpolasi minimum, tanpa floor event.
- Mutasi seluruh data setelah horizon label matang tidak mengubah koefisien atau benchmark pada semua 43 checkpoint (bitwise). Aktual dihitung ulang dari open hourly beku dan identik dengan arsip. Grup H08-D dan keanggotaan tail cocok untuk 364 dan 288 baris.
- Fixture mencakup rumus pinball, indeks kuantil empiris, solver terhadap pencarian vertex eksaustif, ekuivariansi skala, penolakan solusi non-optimal, bootstrap bermask, dan cabang verdict.
- Tidak ada receipt historis aktual untuk fitur dan forecast. Waktu nominal arsip dipakai.
- Pengungkapan: sebelum seal, tahap `fit` dijalankan sekali sebagai dry-run ke folder sementara untuk debugging, tanpa memeriksa forecast, dan jalur scoring diuji hanya pada panel sintetis. Cap waktu receipt dalam UTC. Nama folder memakai tanggal lokal 28 November.

## 8. Batasan

1. Kedua panel sudah diperiksa berulang kali dalam riset sebelumnya (H03, H07, H08–H08-E). Seal forecast memberi integritas implementasi, tetapi tidak menghapus paparan riset sebelumnya. Hasil positif bukan bukti generalisasi independen, dan tidak ada koreksi terhadap pemilihan hipotesis lintas eksperimen.
2. Gain terkonsentrasi pada fold tertentu (fold 1 di A, fold 4 di B terhadap B1), dan HAR-QR90 kalah dari B1 pada satu fold di setiap panel. Verdict lolos dengan tepat tiga dari empat fold.
3. Interval Bonferroni positif tetapi dekat nol pada kontras A vs B1. Sampel hanya 364 dan 288 observasi dengan ketergantungan volatilitas, fitur trailing 30 hari dan training yang sangat tumpang tindih.
4. Rentang coverage 85%–95% adalah layar pragmatis, bukan demonstrasi kalibrasi. Coverage HAR-QR90 cenderung di atas 90% dan bervariasi antar fold dan kondisi pasar. Kelompok kecil (13 observasi) tidak memberi ketelitian.
5. Kuantil ke-90 dilampaui oleh 41%–54% outcome ekstrem. Tidak ada klaim perlindungan ekor, sizing aman, atau estimasi kerugian maksimum.
6. Dua panel berbeda dalam bursa, mata uang kuotasi, era, dan kualitas sumber, sehingga tidak dapat digabung. Keberhasilan di Bitstamp 2016–2017, yang kalah di H08-C untuk HAR rata-rata, tidak menunjukkan penyebab kausal.
7. Tidak ada backtest ekonomi, position sizing, paper trading, live trading, pengumpulan data, atau modifikasi model HAR sebelumnya. Q01 selesai di sini dan tidak ada eksperimen lanjutan yang dimulai.

## 9. Berkas

- [Spesifikasi](EXPERIMENT_SPEC.md) · [Seal](SEALED_MANIFEST.json) · [Verifikasi](VERIFICATION.json) · [Receipt forecast](FORECAST_RECEIPT.json) · [Verdict](VERDICT.json) · [Kode](q01.py)
- [Perbandingan model](MODEL_COMPARISON.csv) · [Per fold](FOLD_COMPARISONS.csv) · [Forecast dan aktual](FORECASTS_AND_ACTUALS.csv) · [Checkpoint](CHECKPOINTS.json) · [Forecast pra-outcome](FORECASTS_PRE_ATTACHMENT.csv)
- [Bootstrap](BOOTSTRAP_INTERVALS.csv) · [Robustness](ROBUSTNESS.csv) · [Kalibrasi](CALIBRATION_DIAGNOSTICS.csv) · [Coverage bersyarat](CONDITIONAL_COVERAGE.csv) · [Peristiwa exceedance](EXCEEDANCE_EVENTS.csv) · [Risiko ekstrem](EXTREME_RISK_DIAGNOSTICS.csv)
- Grafik: [Aktual vs kuantil](ACTUAL_VS_PREDICTED_UPPER_VOLATILITY.png) · [Exceedance](EXCEEDANCE_EVENTS.png) · [Pinball kumulatif](CUMULATIVE_PINBALL.png) · [Rolling coverage](ROLLING_COVERAGE.png) · [Coverage per kondisi](COVERAGE_BY_MARKET_CONDITION.png) · [Koefisien](QR_COEFFICIENT_TRAJECTORIES.png)

Jalankan ulang dengan `python -B q01.py fixtures|seal|fit|score` dari folder ini (Windows non-admin, runtime sesuai manifest). Runner menolak menimpa seal dan receipt yang sudah ada.
