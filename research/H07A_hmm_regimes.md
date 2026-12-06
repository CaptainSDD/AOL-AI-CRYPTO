# H07-A · Regime BTC dari HMM kausal

**Verdict: REGIMES_FOUND_NO_PREDICTIVE_EDGE.** HMM menemukan tiga state yang terpisah terutama menurut volatilitas. Pembacaan probabilitas dari state tidak mengungguli baseline prevalensi training untuk memprediksi apakah return spot BTC 24 jam melampaui biaya 40 bps. Temuan risiko tetap deskriptif pada periode yang sudah digunakan sebelumnya.

## Kualitas prediksi

| Model | Brier ↓ | Log loss ↓ | ROC-AUC | Rata-rata probabilitas | SD probabilitas |
| --- | ---: | ---: | ---: | ---: | ---: |
| HMM + supervised readout | 0,245547 | 0,684316 | 0,4865 | 39,75% | 2,67 poin |
| Prevalensi training per refit | **0,244442** | **0,682010** | **0,5227** | 40,22% | 0,50 poin |
| Logistic L2, tiga fitur sama | 0,247374 | 0,688297 | 0,4948 | 40,02% | 4,52 poin |

Sebanyak 154 dari 364 label positif, atau 42,31%. Angka tersebut berarti gross log return melebihi biaya model, tanpa simulasi eksekusi. HMM memberi probabilitas rata-rata 38,57% pada 283 slot di bawah 40%, dengan kejadian aktual 42,40%. Pada 81 slot di atas atau sama dengan 40%, rata-rata prediksi 43,88% dan frekuensi aktual 41,98%. Dua bin terisi dan pemisahan frekuensi lemah. Probabilitas tersebut belum terkalibrasi.

| Fold asli | N | Brier gain vs prior | Brier gain vs Logistic |
| --- | ---: | ---: | ---: |
| Okt 2024–Mar 2025 | 91 | +0,000763 | +0,000784 |
| Apr–Sep 2025 | 91 | −0,000939 | −0,000222 |
| Okt 2025–Mar 2026 | 91 | −0,004034 | +0,005165 |
| Apr–Sep 2026 | 91 | −0,000210 | +0,001578 |
| **Pooled** | **364** | **−0,001105** | **+0,001827** |

Gain positif berarti HMM lebih baik. HMM unggul terhadap kedua pembanding pada **1 dari 4** fold yang sama. Mengeluarkan observasi dengan selisih loss absolut terbesar dari masing-masing perbandingan tidak mengubah tanda pooled gain. Setelah pemeriksaan ini, HMM masih kalah terhadap prior sebesar 0,001354 dan unggul terhadap Logistic sebesar 0,002270. Pada fold pertama, arah kedua gain berubah menjadi negatif saat masing-masing observasi ekstrem dikeluarkan.

| Pembanding | Interval terkoreksi, 32 hari | Interval terkoreksi, 64 hari |
| --- | --- | --- |
| Prevalensi training | [−0,004050, +0,002080] | [−0,003541, +0,001235] |
| Logistic | [−0,002359, +0,006030] | [−0,002185, +0,005682] |

Seluruh 10.000 draw berpasangan per interval memakai slot kalender asli dan blok circular di dalam setiap fold. Keempat interval mencakup nol. Penyesuaian mencakup dua pembanding dan dua panjang blok. Bootstrap ini tidak mengoreksi seleksi riset sebelumnya atau membuat data menjadi holdout independen.

## Apa yang dipisahkan state

Label L, M, H diurutkan ulang pada tiap refit hanya dari rata-rata emisi **log realized variance** di training. Ini membuat perbandingan volatilitas antar-refit bisa dibaca, dengan identitas state lainnya tetap bisa berubah. State memuat campuran momentum dan volatilitas. Contohnya rata-rata emisi momentum tujuh hari H berubah tanda antara checkpoint, dan urutan volatilitas tidak menghasilkan urutan return BTC berikutnya.

| State | Hari dengan posterior tertinggi | Okupansi lunak | Emisi median log RV24 | Persistensi median | Durasi implisit median |
| --- | ---: | ---: | ---: | ---: | ---: |
| L | 183 | 25,88% | −9,191 | 64,48% | 2,82 hari |
| M | 448 | 59,16% | −7,822 | 76,99% | 4,35 hari |
| H | 98 | 14,96% | −6,698 | 72,94% | 3,70 hari |

Okupansi lunak adalah rata-rata probabilitas state pada 729 hari yang berhasil difilter. Persistensi adalah median probabilitas tetap pada state yang sama. Durasi adalah ekspektasi di bawah matriks transisi checkpoint, bukan durasi aktual yang dijamin. Rentang durasi tersirat antar-refit adalah 2,12–4,35 hari untuk L, 3,21–5,13 untuk M dan 3,33–4,15 untuk H. Seluruh 24 checkpoint memenuhi kriteria struktur, dengan rentang mean log-RV H−L sebesar 2,21–2,30 satuan standar. Median probabilitas state tertinggi 0,913, mean entropi ternormalisasi 0,307, dan 61 hari punya maksimum posterior di bawah 0,60. Nilai tersebut mengukur ketidakpastian state di bawah model yang dipasang, tanpa mencakup ketidakpastian parameter.

| State terpilih pada 48h grid | N | Median gross log return | Label > biaya | Median realized variance berikutnya | RV berikutnya p10–p90 |
| --- | ---: | ---: | ---: | ---: | --- |
| L | 95 | +0,167% | 43,16% | 0,000236 | 0,000070–0,000637 |
| M | 221 | +0,079% | 42,08% | 0,000397 | 0,000092–0,001098 |
| H | 48 | −0,025% | 41,67% | 0,000901 | 0,000310–0,001786 |

Median varians berikutnya pada H sekitar **3,82×** L. Distribusinya tumpang tindih. Temuan ini menunjukkan pemisahan risiko deskriptif, tanpa uji superioritas forecast varians terhadap benchmark khusus. Dari 22 hari yang oleh indikator V4 masuk high-volatility, 18 berada di state H dan 4 di M. Sebaliknya H juga muncul di 23 hari uptrend V4 dan 57 hari down-or-sideways. Tidak ada pemetaan sederhana ke bull, sideways dan bear. V4 hanya dibandingkan sebagai indikator yang tersedia pada hari sinyal, tanpa simulasi strategi.

![BTC dan state hasil filter forward-only](BTC_CAUSAL_REGIMES.png)

## Integritas, cakupan dan reproduksi

- Memakai canonical BTCUSDT 1h dan mask H01A, tanpa unduhan tambahan. Hari fitur membutuhkan 169 close lengkap. Kesenjangan mereset sequence dan tidak dihitung sebagai transisi.
- Seluruh 24 checkpoint konvergen dalam 24–85 iterasi, tanpa mengganti seed atau mengulang initialization. Fit unsupervised memakai 1.076–1.096 observasi. Ketiga readout prediktif memakai matched set 1.073–1.095 label matang. Unsur unsupervised menerima observasi masa lalu tanpa memfilter menurut ketersediaan hasil trade.
- Ada 730 tanggal evaluasi harian dan 729 hasil filter. Tanggal pertama 1 Oktober 2024 pukul 00:00 UTC belum punya checkpoint yang siap secara nominal dan berada di luar grid 48 jam. Semua 365 slot grid mempunyai state. Slot terakhir dikeluarkan dari predictive scoring karena exit melewati akhir periode, menyisakan 364 hasil.
- Semua 24 pemeriksaan historis membandingkan filter dengan ekor dipotong dan ekor yang dimutasi. Probabilitas hingga tanggal pemeriksaan identik. Evaluasi menggunakan daily forward filter, termasuk hari antara dua slot grid. Tidak ada backward smoothing pada scoring. Latihan Baum-Welch hanya mengakses observasi sebelum cutoff. Angka ketersediaan dan receipt historis aktual dibedakan.
- Pemeriksaan independen mengonfirmasi 729 distribusi posterior dan pembacaan probabilitasnya, 15 skor Brier agregat/fold, batas varians, kematangan label, 9 hash tersegel H07-A serta 12 binding S05-B. Eksperimen berjalan di Windows non-admin. Tidak ada strategi yang dibacktest.

Untuk reproduksi, gunakan versi runtime pada manifest dan salinan folder pada kedalaman yang sama. Jalankan `python -B run.py fixtures`, `python -B run.py prepare`, lalu `python -B run.py run`. Runner menolak menimpa arsip hasil yang sudah dibuat.

- [Spesifikasi beku](EXPERIMENT_SPEC.md) · [Manifest](SEALED_MANIFEST.json) · [Runner](run.py) · [Kernel HMM](hmm.py)
- [Probabilitas harian](DAILY_FILTERED_STATES.csv) · [Panel evaluasi](EVALUATION_PANEL.csv) · [Outcome](OUTCOMES.csv)
- [Transisi dan durasi](TRANSITION_PARAMETERS.csv) · [Emisi](EMISSION_PARAMETERS.csv) · [Checkpoint](CHECKPOINTS.json)
- [Skor per fold](PREDICTIVE_COMPARISONS.csv) · [Kalibrasi](CALIBRATION.csv) · [Ketidakpastian](BOOTSTRAP_INTERVALS.csv) · [Outcome per state](STATE_CONDITIONED_OUTCOMES.csv)
