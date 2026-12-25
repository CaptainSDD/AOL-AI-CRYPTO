# F01: Ekspansi informasi pasar berbasis literatur

**Private Quantara Research · 28 November 2026 · Verdict: `TARGETED_DATA_ACQUISITION_JUSTIFIED`**

F01 meninjau empat keluarga informasi pasar yang belum dipakai Quantara (opsi, microstructure buku order, positioning derivatif, cross-venue) dengan memakai literatur publik dan metadata sumber data. Tidak ada model yang di-fit, tidak ada data pasar yang diunduh, dan tidak ada outcome yang diperiksa.

**Kesimpulan:** satu arah layak dipertimbangkan, yaitu **implied volatility opsi BTC sebagai satu fitur tambahan HAR-OLS untuk forecast varians 24 jam**. Datanya gratis (Binance BVOLIndex sejak 2023-06-20, sekitar 0,5 GB) dan tidak membutuhkan collector. Ada dua syarat: metodologi indeks dan semantik timestamp harus diverifikasi lebih dulu, dan setiap uji historis hanya bersifat **eksploratif** dengan power rendah. Rekomendasi ini tidak mengotorisasi langkah apa pun.

## Konteks yang diakui

- Prediksi return dan arah tidak menghasilkan edge di Phase 1.
- HAR-OLS dan HAR-QR90 tetap kandidat risiko eksploratif. E01 tidak menunjukkan keunggulan ekonomi.
- A1: perbedaan RV 15 menit vs hourly material. A2: `PRACTICALLY_EQUIVALENT` untuk forecasting. **Cabang riset resolusi ditutup di A2.**
- Validasi independen tidak tersedia pada power yang bermakna. Periode yang sudah diperiksa tetap eksploratif. Bursa lain pada kalender yang sama bukan bukti independen, dan observasi intraday tambahan bukan sampel independen.

## Apa yang benar-benar baru

[PHASE1_FEATURE_EXPOSURE_REGISTRY.md](PHASE1_FEATURE_EXPOSURE_REGISTRY.md) memetakan lebih dari 35 eksperimen Phase 1. Funding, basis, premium, taker flow, aggTrades, open interest, VIX, dan RV sudah pernah diuji, kebanyakan untuk target arah. Informasi yang belum pernah disentuh: **opsi** (IV, skew, term structure, VRP), **buku order** (spread, depth, imbalance), **likuidasi**, dan **cross-venue**. Carry sebagai prediktor risiko ekor adalah hipotesis baru dengan fitur lama.

## Literatur

13 sumber dicatat di [VERIFIED_BIBLIOGRAPHY.md](VERIFIED_BIBLIOGRAPHY.md) dan [LITERATURE_EVIDENCE_MATRIX.csv](LITERATURE_EVIDENCE_MATRIX.csv): 10 `ABSTRACT_ONLY`, 2 `BIBLIOGRAPHICALLY_VERIFIED`, 1 `UNVERIFIED`. **Tidak ada yang `FULL_TEXT_REVIEWED`**, sehingga tidak ada metodologi yang disimpulkan dari abstrak.

| Keluarga | Bukti utama | Kategori terkuat |
| --- | --- | --- |
| Opsi / IV | Busch et al. 2011 (IV menambah informasi di atas HAR, aset tradisional); Baur & Hoang 2020 (BTC, bibliografis); Alexander & Imeraj (BVIX) | C varians |
| VRP | Bollerslev, Tauchen & Zhou 2009 (ekuitas, kuartalan); Almeida et al. 2024 (preprint, BTC berbeda) | A return, horizon panjang |
| Carry / funding | Schmeling et al. (BIS WP 1087: carry tinggi mendahului crash); He et al. (perpetual) | D kuantil/ekor |
| Order flow | Cont et al. 2014 (OFI, ekuitas, horizon pendek); Dyhrberg et al. 2018 (biaya transaksi BTC) | E biaya |
| Lead-lag / cross-venue | Alexander et al. 2020 (BitMEX memimpin price discovery); Makarov & Schoar 2020 (komponen harga umum antar bursa) | Menit; juga dasar bahwa venue lain tidak independen |
| OI / likuidasi | arXiv 2310.14973 (data OI kripto disinyalir salah kutip); Thurner et al. (tidak terverifikasi) | Lemah |

Penilaian mekanisme per kategori A–E ada di [PREDICTIVE_MECHANISM_ASSESSMENT.md](PREDICTIVE_MECHANISM_ASSESSMENT.md). Untuk return dan arah pada horizon 24 jam, **tidak ada keluarga dengan bukti BTC yang kuat dan terverifikasi.**

## Sumber data (metadata saja)

[HISTORICAL_DATA_SOURCE_REGISTRY.csv](HISTORICAL_DATA_SOURCE_REGISTRY.csv), 13 entri:

- **Binance Data Vision (listing terverifikasi):** BVOLIndex BTCBVOLUSDT sejak 2023-06-20; bookDepth sejak 2023-01-01; bookTicker hanya 2023-05-16 – 2024-03-30; metrics, premium, mark, index, dan funding. **liquidationSnapshot kosong**, jadi tidak ada arsip likuidasi.
- **Tardis.dev:** Deribit sejak 2019-03-30, DVOL sejak 2021-04-01. Berbayar, tidak dibeli.
- **Deribit, OKX, Kraken:** docs gagal karena sertifikat TLS kedaluwarsa dari lingkungan ini, jadi `UNVERIFIED`. **Coin Metrics:** redirect ke domain lain tidak diikuti.

## Kelayakan

[STATISTICAL_AND_ECONOMIC_FEASIBILITY.md](STATISTICAL_AND_ECONOMIC_FEASIBILITY.md) memakai angka P02: gain QLIKE 0,05 butuh sekitar 9 tahun observasi grid 48 jam untuk power 80%, dan gain 0,10 sekitar 2,2 tahun. Konsekuensinya:

- Setiap keluarga hanya dapat diuji secara eksploratif pada histori.
- VRP → return tidak layak (sekitar 22 kuartal independen).
- Microstructure dan lead-lag tidak cocok dengan horizon 24 jam.
- OI terblokir semantik data, dan likuidasi tidak punya arsip gratis.

## Peringkat dan rekomendasi

| # | Kandidat | Kategori | Keputusan |
| :-: | --- | :-: | --- |
| 1 | IV level → HAR varians 24 jam | C | **Direkomendasikan** (bersyarat) |
| 2 | Carry → risiko ekor | D | Cadangan; fitur terpapar |
| 3 | Spread/depth → model biaya | E | Pendukung, bukan edge |
| 4–9 | Term structure/skew, VRP, OFI, OI, likuidasi, cross-venue | — | Tidak sekarang |

Rincian lengkap ada di [NEXT_RESEARCH_RECOMMENDATION.md](NEXT_RESEARCH_RECOMMENDATION.md), [CANDIDATE_FEATURE_SPECIFICATIONS.md](CANDIDATE_FEATURE_SPECIFICATIONS.md), dan [DATA_ACQUISITION_REQUIREMENTS.md](DATA_ACQUISITION_REQUIREMENTS.md). Ringkasnya:

- **Hipotesis:** HAR-OLS H08 + IV menurunkan QLIKE Y60 sebesar ≥ 0,05 pada cohort identik. Hipotesis ditolak bila interval terkoreksi di bawah 0,05, dan IV dinyatakan tidak berguna bila interval di dalam ±0,02 atau di bawah nol.
- **Batasan:** periode 2023–2026 sudah terpapar; evaluasi sekitar 182 slot sehingga hasil `INCONCLUSIVE` paling mungkin kecuali efeknya besar; validasi konfirmatif hanya prospektif; perbaikan varians bukan bukti arah atau nilai ekonomi.
- **Urutan (masing-masing butuh otorisasi terpisah):** verifikasi metodologi BVOL → satu file sampel → segel spesifikasi → akuisisi penuh → eksperimen eksploratif.
- **Jika verifikasi metodologi atau skema gagal:** jeda riset.

## Integritas

- Tidak ada fitting, forecast, backtest, unduhan dataset pasar, pembelian, collector, VPS, atau scheduled job.
- A1, A2, dan Kandidat B/C tidak dijalankan atau dibuka kembali. Quantara Web tidak disentuh.
- Hash 11.399 file artefak historis dibandingkan sebelum dan sesudah F01 ([VERIFICATION.json](VERIFICATION.json)).

## Tidak diotorisasi oleh F01

Verifikasi sampel BVOL, unduhan BVOL atau DVOL, eksperimen IV-HAR, D02, Kandidat B/C, pengumpulan data prospektif, dan semua eksperimen ekonomi.
