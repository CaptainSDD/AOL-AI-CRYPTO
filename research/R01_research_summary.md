# R01 — Konsolidasi Riset dan Audit Bukti

**Private Quantara Research · 28 November 2026 · Rekomendasi: `RESEARCH_PAUSE_INSUFFICIENT_EVIDENCE`**

R01 merangkum seluruh bukti Quantara Research sampai Q01. Audit ini hanya membaca artefak. Tidak ada fitting model, eksperimen prediktif, backtest, unduhan data, atau perubahan pada artefak beku. Navigasi dibantu graph Graphify (`graphify-out/graph.json`), tetapi semua angka diambil dari spesifikasi, laporan, manifest, CSV dan JSON asli.

## Ringkasan

1. **Tidak ada komponen dengan nilai ekonomi tervalidasi.** V4 berverdict `NO_CONVINCING_BASE_EDGE` (S05-A). Semua interval ekonomi S05-A dan S05-B mencakup nol, dan peringkat V4 terhadap kontrol kausal berbalik antar jendela.
2. **Prediksi arah dan return gagal secara konsisten.** V0–V3, V5, V7, H01A, LC01, H04, H05 dan H06 gagal gerbang atau tidak memberi sinyal meyakinkan. V6 terblokir data sebelum PnL.
3. **Forecast varians rata-rata hanya didukung sebagian.** HAR-OLS mengalahkan persistence di Binance 2024–2026 dengan margin tipis (`HAR_CANDIDATE`), tetapi tidak transfer ke Bitstamp 2016–2017 (`TRANSFER_NOT_SUPPORTED`). HAR-WLS `MIXED_OR_INCONCLUSIVE`.
4. **Forecast kuantil atas menjanjikan secara eksploratif.** HAR-QR90 `EXPLORATORY_QUANTILE_CANDIDATE` lolos semua gerbang pada dua panel yang sudah dipakai berulang kali, dengan margin tipis dan gain terkonsentrasi. Forecast-nya berkorelasi 0,98 dengan HAR-OLS × ~2,09 di Binance, sehingga kontribusi inkrementalnya belum diketahui.
5. **HMM hanya deskriptif.** `REGIMES_FOUND_NO_PREDICTIVE_EDGE`.
6. **Tidak ada peluang validasi historis independen yang kredibel di arsip lokal.** Satu-satunya periode yang belum dievaluasi untuk forecast varians, Binance 2020-01–2021-09, hanya mencapai 640 dari minimum 800 label matang di bawah kontrak beku.

## Errata Q01

Tabel gerbang di `REPORT.md` Q01 menulis `339/364`. Arsip numerik menunjukkan **335/364** (29 exceedance). Ini kesalahan dokumentasi saja: gerbang dan verdict dihitung dari CSV dan tidak berubah. Koreksi sempat diterapkan langsung ke laporan, lalu dikembalikan ke teks asli dan dicatat terpisah. Dry-run sebelum seal tidak membaca outcome evaluasi dan menghasilkan forecast yang identik byte-per-byte dengan arsip tersegel. Rincian ada di [Q01_ERRATA.md](Q01_ERRATA.md).

## Status kandidat

| Status | Kandidat |
| --- | --- |
| `RETAIN_FOR_RESEARCH` | HAR-OLS 24 jam, HAR-QR90 |
| `RETAIN_AS_BENCHMARK` | RV7 (utama), RV1, RV30, B1, B0, V4, causal risk-managed exposure S05-A, buy-and-hold, static 25%, cash |
| `DESCRIPTIVE_ONLY` | HMM rezim H07-A, RS1 sizing |
| `INSUFFICIENT_EVIDENCE` | HMM variance readout, HAR 7 hari (H03), V6, S4.8, H02 OI |
| `ARCHIVE` | HAR-WLS, V0–V3, V5, V7, H01A Ridge, LC01, H04–H06 |

Retain tidak mengotorisasi deployment, sizing, paper trading atau trading nyata.

## Arsitektur

Usulan empat komponen **tidak didukung sebagai sistem**. Timing: unsupported (benchmark saja). Varians rata-rata: partially supported. Kuantil atas: partially supported (eksploratif). Manajemen risiko: belum tervalidasi. Detail di [ARCHITECTURE_ASSESSMENT.md](ARCHITECTURE_ASSESSMENT.md).

## Rekomendasi

**`RESEARCH_PAUSE_INSUFFICIENT_EVIDENCE`.** Validasi historis beku tidak memiliki periode yang layak dan belum terpapar. Evaluasi ekonomi eksploratif hanya dapat dilakukan pada outcome yang sudah diperiksa berulang kali, sehingga nilai buktinya rendah. Rekomendasi ini tidak dieksekusi. Alasan dan batasannya ada di [NEXT_RESEARCH_RECOMMENDATION.md](NEXT_RESEARCH_RECOMMENDATION.md).

## Jenis klaim

- **Fakta terverifikasi:** verdict, angka metrik dan hitungan ketersediaan yang dibaca atau dihitung ulang dari arsip (rujukan ada di registry).
- **Temuan deskriptif:** korelasi HAR-QR90 dengan HAR-OLS, konsentrasi gain per fold, peta paparan.
- **Bukti statistik:** hanya interval dan gerbang yang disegel dalam eksperimen asli.
- **Asumsi:** waktu ketersediaan nominal, harga referensi, kelengkapan catatan riset.
- **Belum terselesaikan:** paparan informal sebelum arsip, asal ambang V4 legacy, status penghapusan scheduled task S4.10.

## Berkas

- [EXPERIMENT_REGISTRY.csv](EXPERIMENT_REGISTRY.csv) (34 entri, termasuk yang negatif, inkonklusif dan terblokir data) · [CANDIDATE_REGISTRY.csv](CANDIDATE_REGISTRY.csv) (22 kandidat)
- [EVIDENCE_MATRIX.md](EVIDENCE_MATRIX.md) · [HISTORICAL_DATA_EXPOSURE_MAP.md](HISTORICAL_DATA_EXPOSURE_MAP.md) · [RESEARCH_TIMELINE.png](RESEARCH_TIMELINE.png)
- [REMAINING_VALIDATION_FEASIBILITY.md](REMAINING_VALIDATION_FEASIBILITY.md) · [FEASIBILITY_COUNTS.json](FEASIBILITY_COUNTS.json)
- [Q01_ERRATA.md](Q01_ERRATA.md) · [FROZEN_CANDIDATE_SPECIFICATIONS.md](FROZEN_CANDIDATE_SPECIFICATIONS.md) · [ARCHITECTURE_ASSESSMENT.md](ARCHITECTURE_ASSESSMENT.md)
- [RESEARCH_LIMITATIONS.md](RESEARCH_LIMITATIONS.md) · [NEXT_RESEARCH_RECOMMENDATION.md](NEXT_RESEARCH_RECOMMENDATION.md) · [VERIFICATION.json](VERIFICATION.json)
- Skrip reproduksi: `build_registries.py`, `feasibility_counts.py` (hanya ketersediaan), `timeline.py`

R01 selesai di sini. Tidak ada tahap riset berikutnya yang dimulai.
