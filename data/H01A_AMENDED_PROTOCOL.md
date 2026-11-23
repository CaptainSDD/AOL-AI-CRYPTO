# H01A — Amended retrospective protocol

Protocol: **S4-H01A-PROTOCOL-20261118-001**, trial: **S4-H01A-RETROSPECTIVE-20261118-001**, version 1.0, 18 November 2026.

**H01A_DESIGN_FEASIBLE untuk evaluasi retrospektif dengan bukti terbatas. EXPERIMENT NOT READY; tidak ada otorisasi eksekusi.** Protokol executable ditentukan oleh `H01A_PROTOCOL.json` beserta kontrak status/data di paket ini setelah implementation acceptance terpisah. File manifest saat ini hanya draft.

## Hipotesis dan status induk

Hipotesis tetap: own-price medium-term trend BTC memberi informasi expected gross return tujuh hari yang menambah nilai ekonomi dibanding RM participation dan tren deterministik, setelah biaya konservatif. H01 lama tetap **ORIGINAL_PROTOCOL_STRUCTURALLY_INFEASIBLE**, bukan economic failure. Protokol, hash, minimum dan denominator 8/12 lama tidak diedit. Ini H01A baru dengan kalender, source-view, ledger semantics dan gerbang bukti yang dinyatakan eksplisit. Pemilihan kalender merespons coverage S4.3 yang sudah diketahui; tidak ada untouched holdout atau independent confirmation.

## Yang tetap dan yang diamendemen

Tetap: Binance BTCUSDT spot long/cash, tanpa leverage/short; empat fitur mom_7d, mom_28d, mom_90d dan vol_ratio_7_30; Ridge objective mean squared residual +0.1 L2 (intercept tidak dipenalti, sklearn alpha=0.1*N, SVD); StandardScaler training-only; minimum 800 mature daily labels; rolling tiga tahun kalender; refit monthly cutoff tanggal 1 00:00 UTC, nominal selesai <=R+6h dan checkpoint age <=35 hari. Tanpa tuning/feature mining/model search/threshold selection. Model null/stale bukan zero forecast.

Amendment: konservatif source mask S4.3 dijadikan **derived view baru**; periode menjadi [2024-10-01,2026-10-01), 4 fold enam bulan Oktober/April; penolakan operasional yang terjelaskan dipisah dari unknown execution/outcome; gerbang 8/12 dan minimum 24 blok lama **tidak dipakai untuk H01A**. Tidak ada klaim H01 lama lulus dengan aturan baru. Gate statistik diganti assessment kelengkapan + precision, bukan menjadikan 20 blok sebagai bukti cukup.

## Data, waktu dan label

Source canonical dan semua 110 ZIP tidak ditulis ulang. Derived view mengarantina 14 retained anomalies: satu invalid close-before-open dan 13 close nonstandar unresolved. Tidak ada imputasi, perbaikan harga atau pembulatan timestamp ke depan. Harga open adalah harga transaksi referensi; actual historical receipt, bid/ask dan fill tetap tidak terbukti.

Fitur pada T memerlukan 91 contiguous daily closes dari 2.184 hourly candles yang valid di [T−91d,T); daily UTC tepat 24 jam; return log dan sample stdev ddof=1, denominator volatility positif. Risk terpisah memakai 721 contiguous hourly closes/720 returns sampai sebelum T. Nominal availability T+5s, decision sesudahnya; actual timestamps tidak diisi dari nominal. Nominal latest-bar receipt deadline 30s, decision deadline 60s dan forecast freshness 30s tetap deklarasi simulasi, bukan bukti historical latency.

Grid tetap 2020-01-01+k×8 hari; **tidak rephase** pada start H01A. Entry E=T+1 hari; scheduled exit X=T+8 hari; target gross ln(O_X/O_E), holding tepat 168 jam. Label tersedia nominal X+5s dan dilampirkan terpisah setelah keputusan. Training rows hanya di [R−3 tahun,R), feature valid dan label endpoint valid/mature pada cutoff; no future corridor filtering pada historical decision. Prioritas EXIT → finalisasi/receipts → feature → forecast receipt → decision → eligible entry. Tidak ada SL/TP/early exit.

Seluruh calendar grid tetap dicatat. Jika X>F=2026-10-01, reason ADMINISTRATIVE_CLOSEOUT, action NULL, tidak membuka posisi; forecast bila valid tetap diarsipkan. Slot terakhir 2026-09-30 bukan WAIT model. Settlement-observation sampai F+1h+5s hanya untuk delayed terminal evidence, bukan tambahan return hari pada kalender utama.

## Kalender yang dibekukan

| Fold | Periode UTC, akhir eksklusif | Hari | Grid | Potential completed trades <= | Partisi penuh 32 hari |
|---|---|---:|---:|---:|---:|
| 1 | 2024-10-01–2025-04-01 | 182 | 23 | 23 | 5 |
| 2 | 2025-04-01–2025-10-01 | 183 | 23 | 23 | 5 |
| 3 | 2025-10-01–2026-04-01 | 182 | 23 | 23 | 5 |
| 4 | 2026-04-01–2026-10-01 | 183 | 23 | 22 | 5 |

Total 730 hari, 92 decision slots, **91 opportunities** sesudah closeout. Fold adalah pelaporan kontinuitas satu ledger; tidak mereset ekuitas/checkpoint atau membuang trade yang melewati boundary. Daily return dipetakan ke fold waktunya, trade diagnostic dimiliki decision fold dan dilampirkan kemudian. Empat fold bukan empat trial independen. Tidak ada within-fold tuning atau pemilihan champion.

## Keputusan dan sizing

LONG hanya dengan valid forecast mu > C40+0.001; C40=−ln(1−40/10000). Selain itu policy WAIT yang valid adalah KNOWN_NO_ENTRY/POLICY_WAIT. Eligibility, risk invalid atau checkpoint unavailable tidak diganti forecast nol. Kontrak status di dokumen tersendiri bersifat normatif.

Modal awal 10.000 USDT, satu posisi maksimum. RS1 sama: sigma=max(historical hourly sigma,0.0025); L=1−exp(−3*sigma*sqrt(168)−C70); w=min(0.25,0.01/L), C70=−ln(1−70/10000). Exposure cash debit termasuk fee <=25% current decision equity dan estimated stress risk wL<=1%. Ini **target risiko estimasi, bukan jaminan kerugian maksimum**. Tidak membuka posisi bila risk invalid. Fixed25 diagnostic tidak mengganti primary yang gagal. Tidak rebalance dalam holding; tidak menambah stop.

## Biaya dan evaluasi ekonomi

Flat-reference roundtrip loss 26/40/70 bps. Fee f=0.001 tiap sisi; A=(1−f)/(1+f), v=(1−bps/10000)/A, a=(1−v)/(1+v). Buy cash/unit=O_E*(1+a)*(1+f); sell cash/unit=O_X*(1−a)*(1−f). Jangan menambah fee dua kali. Angka adversity bukan spread/slippage historis terukur. Cash/BTC ledger menjadi sumber PnL, bukan penjumlahan prediksi.

Satu forecast/action mask C40 untuk ketiga skenario; risk memakai C70. Sensitivitas dibekukan: a×1.5 pada adversity C40, serta entry/exit reference +1 jam dengan biaya C40. Keduanya dijalankan terpisah, bukan combined-search dan tidak mengubah original scheduled eligibility; sama pada comparator dan tidak memilih hasil terbaik. Total lima kelompok skenario ×8 buku dijalankan sequential, bukan 40 buku aktif bersamaan. Model/forecast/RM calibration hanya dibuat sekali dan immutable untuk seluruh kelompok. Main CAGR tetap memakai 730/365.25 tahun. Reference marks hourly diperlukan bila ada BTC exposure; known flat cash dapat dimark dari cash tanpa mengarang quote. Dua terminal opens untuk buy-hold dan stress diambil hanya lewat contract overlay terpisah.

Primary comparators tetap **RM participation** dan **deterministic trend mom_28d>0**. RM training-only: setiap outer monthly cutoff R, prequential forecast pada trailing365d grid, checkpoint lokal hanya dengan label mature, fit minimum 365d history / 300 labels pada anchor [R−3y,cut), minimal40 slots; lambda=sum(I*w*L)/sum(w*L), I menggunakan threshold yang sama. Denominator invalid atau <40 tidak boleh fallback; lambda=0 yang dihitung dari evidence valid adalah cash sah. Actual fit dan lambda belum dijalankan. Baseline tren tidak dibuat menunggu checkpoint Ridge palsu. Common source/risk/calendar rules sama; kegagalan primary inference tidak boleh dipakai menghapus tanggal buruk atau membuat comparator ikut WAIT.

Supporting cash, buy-hold100% (beta unmatched), always-long fixed25, risk-only w, training-mean policy; prediksi nol dan eligible-training mean untuk diagnosis. Buy-hold masuk pada first common calendar eligibility dan keluar terminal F; tidak diulang setiap grid. Mean-training punya dependency label mature yang sama; cash tidak memerlukan model atau quote jika flat. Seluruh dependency per policy harus eksplisit, tidak mensyaratkan packet model palsu untuk baseline deterministik.

## Gerbang dan keluaran, dibekukan sebelum hasil

1. Integritas/coverage lengkap seluruh 92 slots dan 730 hari, semua empat paired folds evaluable; RM valid setiap applicable refit; tidak ada unresolved price/exit/ledger atau missing required forecast/dependency yang tidak terjelaskan. Missing source/required inference dapat membuat operational cash known, tetapi tidak meluluskan scientific coverage.
2. Primary completed trades >=50. Jika kurang: INSUFFICIENT_ACTIVITY, bukan bukti gagal finansial. Batas 91 peluang tidak menjamin 50 trade.
3. Conservative net return >=5% dan **CAGR difference >=1 pp/tahun terhadap masing-masing comparator**.
4. Paired calendar-block bootstrap, dalam fold, 10.000 replika seed170417, blok32hari, sensitivitas16/64. One-sided97.5% lower bound mean daily net log-difference >0 untuk kedua comparator (local Bonferroni family2). Main two-sided95% CI **annualized log-difference halfwidth <=1 pp/tahun** pada keduanya, yaitu (upper−lower)*365.25/2<=0.01. Gate ini menilai precision yang tercapai, bukan asumsi 20 blok independen. CAGRs point dan log-difference statistik berbeda; jangan menukar unit.
5. Minimal3/4 reporting folds joint-positive; tidak ada satu fold >50% positive differential contribution mass masing-masing; leave-one-calendar-year-out mean log-difference tetap positif keduanya. Ini robustness screens, **bukan sign test signifikan**. Empty/all-cash confirmed fold tetap ada; exact zero bukan positif. Unresolved fold tidak dieksklusi atau dimasukkan nol.
6. Stress70 net return dan differential kedua comparator >=0. Sensitivitas16/64 bootstrap mean differential tetap positif; timing+1h dan adversity×1.5 net/differential nonnegatif. Tidak memilih stress termudah. Hourly reference DD<=15% dan tidak >2pp lebih buruk risk-only. DD hanya gate evaluasi, bukan stop-loss baru.

Classification precedence: UNVERIFIED bila integrity/outcome/mandatory comparator tidak lengkap; INSUFFICIENT_ACTIVITY bila <50; ECONOMIC_REQUIREMENTS_NOT_MET bila point economics/risk/stability yang dibekukan tidak tercapai (tetap bukan bukti tidak ada predictability); INCONCLUSIVE_PRECISION_OR_DIFFERENTIAL bila point screens tercapai tetapi CI mengandung nol/terlalu lebar; **LIMITED_RETROSPECTIVE_SUPPORT** hanya jika semua lulus. Bahkan hasil terakhir tidak membuktikan alpha, tidak meloloskan forward/paper otomatis. Jika data lengkap menghasilkan upper confidence bound differential<0, boleh dilaporkan sebagai evidence negatif kondisional dengan selection caveat, tanpa tuning atau mengganti model.

## Batas inferensi dan stop penelitian

Window hanya dua tahun: 44/20/8 full nonoverlap calendar partitions untuk16/32/64hari dalam empat fold, bukan effectiveN yang diketahui. Minimal24 blok H01 bukan diganti angka20 untuk mengejar PASS; H01A menerima kemungkinan hasil **inconclusive** dan mensyaratkan CI precision. Power aktual belum diketahui. Tidak ada data period yang dipilih dari return model.

Satu eksekusi nanti hanya setelah instruksi terpisah dan safety/data acceptance. Tidak ada tuning ulang kalender, biaya, mask, horizon atau thresholds setelah hasil; failure/inconclusive menutup trial ini. Evaluasi interim untuk mengubah parameter dilarang. Statistik conditional pada path model dan recycled history, tidak mengoreksi seluruh pencarian V0–V7; jumlah independent historical trials UNKNOWN.
