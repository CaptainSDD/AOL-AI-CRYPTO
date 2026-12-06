import {createContext,useContext,useMemo} from 'react';

export type Lang='en'|'id';
export const languages:{value:Lang;label:string}[]=[{value:'en',label:'English'},{value:'id',label:'Bahasa Indonesia'}];

const en={
 'nav.overview':'Overview','nav.prediction':'Risk Forecast','nav.intelligence':'Market Intelligence','nav.simulator':'Trading Simulator','nav.performance':'Model Performance','nav.settings':'Settings',
 'nav.label':'Workspace',
 'title.overview':'Market overview',
 'desc.overview':'BTC/USDT price, market conditions and the 24-hour risk outlook.',
 'desc.prediction':'How much BTC may move in the next 24 hours, and how to read it.',
 'desc.intelligence':'Momentum, volatility and trading activity from public market data.',
 'desc.simulator':'Practice with a virtual BTC/USDT portfolio. No real money is used.',
 'desc.performance':'How the models scored on historical data and on this device.',
 'desc.settings':'Language, display, simulator defaults and the forecast model. Saved on this device.',
 'side.local':'Saved on this device','side.collapse':'Collapse sidebar','side.expand':'Expand sidebar','menu.open':'Open menu','menu.close':'Close menu',
 'top.refresh':'Refresh market data',
 'status.live':'Live price','status.connecting':'Connecting…','status.cached':'Cached snapshot','status.snapshot':'Recent snapshot','status.delayed':'Delayed price','status.down':'Market data unavailable',
 'asof':'Last market update',
 'strip.label':'Market statistics','strip.last':'Last price','strip.change':'24h change','strip.high':'24h high','strip.low':'24h low','strip.volume':'24h trading volume','strip.billions':'{n}B USDT',
 'price.title':'Bitcoin price','price.frames':'Chart timeframe','price.overlays':'Chart overlays','price.loading':'Loading the Bitcoin price chart…','price.down':'Couldn’t load price candles from Binance.','price.delayed':'Candles are delayed','price.note':'Candles · UTC · USDT','price.fetched':'Fetched',
 'retry':'Retry','unavailable':'Unavailable','delayed':'Delayed','contracts':'contracts','loading':'Loading','reconnecting':'Reconnecting','delayedData':'Delayed data','publicSnapshot':'Public snapshot',
 'pulse.title':'Market pulse','pulse.none':'Conditions unavailable','pulse.explain':'Compares the latest close with the close 28 days ago. It describes the past, not the next move.','pulse.needs':'Needs 30 days of hourly prices.','pulse.delayed':' History is delayed.',
 'pulse.vol7':'Daily volatility · 7d avg','pulse.funding':'Funding rate (Gate)','pulse.oi':'Open interest (Gate)','pulse.link':'See market intelligence',
 'intel.title':'Spot market conditions','intel.momentum':'{p} momentum','intel.vol30':'Daily volatility · 30d avg','intel.volume':'24h volume (completed hours)','intel.taker':'24h taker-buy share',
 'intel.waiting':'Waiting for 30 days of hourly prices.','intel.note':'Daily volatility is directly comparable with the 24-hour forecast. Taker-buy share is the part of volume bought at the market price.',
 'intel.funding':'Funding rate (perpetual)','intel.fundingLoading':'Loading Gate funding history…','intel.fundingDown':'Gate funding history is unavailable.','intel.fundingNote':'Gate BTC/USDT perpetual · % per settlement','intel.latest':'Latest {date}',
 'intel.oiTitle':'Price and open interest','intel.spotOnly':'Spot only','intel.historyLoading':'Loading market history…','intel.historyDown':'Price and open interest history are unavailable.',
 'intel.legend':'Green · Binance spot price (USDT). Gold dashed · Gate perpetual open interest (contracts). Open interest alone can’t tell you which way the price will go.',
 'intel.oiChange':'Gate open interest change over 24h · {v}','intel.retryGate':'Retry Gate data','intel.spotDelayed':'Spot history is delayed.',
 'p.4':'4h','p.24':'24h','p.168':'7d','p.672':'28d',
 'sim.title':'Manual simulator','sim.virtual':'Virtual only','sim.qty':'Quantity (BTC)','sim.fee':'Fee per trade (bps, 10 = 0.1%)',
 'sim.preview':'Buy cost ≈ {cost} USDT incl. fee · cash {cash} USDT','sim.short':' · not enough cash for this quantity',
 'sim.buy':'Simulate buy','sim.sell':'Simulate sell','sim.bought':'Simulated buy recorded.','sim.sold':'Simulated sell recorded.',
 'sim.ready':'Trades fill at {price} USDT per BTC, the current market price.','sim.paused':'Trading is paused until a current market price arrives.',
 'sim.newBalance':'New starting balance (USDT)','sim.reset':'Reset portfolio','sim.confirm':'Reset the portfolio to {balance} USDT and delete all simulated trades? This can’t be undone.',
 'sim.cancel':'Cancel','sim.confirmReset':'Reset and delete trades','sim.resetDone':'Portfolio reset.',
 'pf.title':'Virtual portfolio','pf.market':'Valued at market price','pf.stale':'Price delayed or unavailable',
 'pf.equity':'Equity · USDT','pf.cash':'Cash · USDT','pf.holdings':'Holdings · BTC','pf.realized':'Realized PnL · USDT','pf.unrealized':'Unrealized PnL · USDT',
 'pf.emptyChart':'Your equity line starts after the first simulated trade.','pf.note':'Equity is recorded at each simulated trade.',
 'tx.title':'Simulated trades','tx.time':'UTC time','tx.side':'Side','tx.price':'Price (USDT)','tx.fee':'Fee (USDT)','tx.pnl':'Realized PnL','tx.empty':'No simulated trades yet. Use Simulate buy to start.','side.BUY':'Buy','side.SELL':'Sell',
 'set.title':'Preferences','set.language':'Language · Bahasa','set.currency':'Show 24h high, low and volume in','set.tf':'Default chart timeframe',
 'set.refresh':'Price updates','set.refresh5':'Live, with a 5-second backup','set.refresh15':'Every 15 seconds','set.refresh60':'Every 60 seconds',
 'set.balance':'Simulator starting balance (USDT)','set.fee':'Simulator fee per trade (bps)','set.theme':'Theme','set.midnight':'Midnight','set.slate':'Slate (higher contrast)',
 'set.note':'Charts and the simulator always use USDT. New simulator defaults apply the next time you open the Simulator and when you reset the portfolio.',
 'num.invalid':'Enter a valid number.','num.missing':'Enter a value.','num.range':'Enter a number from {min} to {max}.',
 'footer.edu':'Quantara · Risk education, not financial advice','footer.data':'BTC/USDT · Public Binance and Gate data',
 'chart.candles':'Interactive BTC candlestick chart','chart.series':'Interactive time series chart',
 'risk.title':'Next 24 hours · BTC risk','risk.typical':'Typical move','risk.typicalSub':'HAR-OLS volatility, up or down','risk.upper':'Upper bound · 90%','risk.upperSub':'HAR-QR90, exceeded about 1 day in 10',
 'risk.prospective':'Prospective: issued before the 24-hour window opened, so it counts toward the track record.',
 'risk.retrospective':'Retrospective: issued after 01:00 UTC (08:00 WIB), so it is left out of the track record.',
 'risk.loading':'Loading the latest forecast…','risk.down':'Forecast unavailable right now. Retrying automatically.',
 'risk.window':'Window {start} → {end} · model {id}, trained on {rows} past days',
 'guide.title':'How to read these numbers',
 'guide.typical':'The usual size of BTC’s price swing over the next 24 hours, in either direction. 4% on a 40,000 USDT price means swings of around 1,600 USDT are normal.',
 'guide.upper':'A level the day’s volatility should stay under about 9 days in 10. In the Binance backtest it held on 92% of days. It is not a maximum loss.',
 'guide.notTitle':'What it does not tell you','guide.not':'Whether the price will go up or down. Quantara is a risk education tool, not financial advice.',
 'models.title':'Models and benchmarks','col.method':'Method','col.vol':'24h volatility','col.type':'Type','col.issued':'Issued',
 'role.model':'model','role.benchmark':'benchmark','class.prospective':'Prospective · scored','class.retrospective':'Retrospective · not scored',
 'models.note':'Each model is compared with a simple benchmark. A model is only worth using if it beats its benchmark.',
 'mgmt.title':'Forecast model','mgmt.retrain':'Retrain on latest data','mgmt.down':'Can’t reach the model service. Check that the Quantara server is running.','mgmt.checking':'Checking model status…',
 'mgmt.progress':'Retraining progress','mgmt.failed':'The request failed. Try again.',
 'mgmt.active':'Active model {id} · trained on {rows} past days · {validation}','mgmt.tooOldToday':' · too old for today’s forecast','mgmt.none':'No active model yet. Retrain to create one.',
 'mgmt.colModel':'Model','mgmt.colUntil':'Data until','mgmt.colTrained':'Trained','mgmt.colActivated':'Activated','mgmt.colAction':'Action','mgmt.activeTag':'Active',
 'mgmt.use':'Use this model','mgmt.tooOld':'Too old to use','mgmt.historyDown':'Model history unavailable.','mgmt.historyEmpty':'Trained models appear here after the first retrain.',
 'mgmt.window':'Forecasts issued between 07:00 and 08:00 WIB (00:00–01:00 UTC) count as prospective and enter the track record.',
 'journal.title':'Track record on this device','journal.score':'Score finished forecasts','journal.checking':'Checking…','journal.failed':'Scoring failed because Binance couldn’t be reached. Try again later.',
 'journal.down':'Track record unavailable.','journal.loading':'Loading track record…',
 'journal.counts':'{matured} scored · {pending} waiting for their 24 hours to end · {excluded} retrospective, not scored · {missing} missing data',
 'journal.colForecasts':'Forecasts','journal.colPeriod':'Period','journal.colLoss':'Loss','journal.colBench':'Benchmark loss',
 'journal.chart':'{kind} · forecast vs actual','journal.prospective':'Prospective','journal.retrospective':'Retrospective',
 'journal.legend':'Daily volatility (%) · actual in gray, HAR-OLS in teal, HAR-QR90 upper bound in amber.',
 'journal.note':'Only prospective forecasts are scored, and lower loss is better. A few weeks of results is too few to judge a model.',
 'bt.title':'Backtest results','bt.summary':'On recent Binance data, both models beat their simple benchmarks. On older Bitstamp data, only the HAR-QR90 upper bound held up. Predicting price direction did not work, so Quantara does not do it.',
 'bt.note':'Lower QLIKE and pinball loss are better. Coverage is the share of days that stayed under the upper bound; the target is 90%.',
 'bt.down':'Backtest summary unavailable.','bt.coverage':'Coverage','bt.exceeded':'Days exceeded','bt.ofN':'{n} of {total}','bt.more':'Show all metrics',
 'verdict.HAR_CANDIDATE':'HAR-OLS beat its RV7 benchmark.','verdict.TRANSFER_NOT_SUPPORTED':'HAR-OLS did not beat its RV7 benchmark here.','verdict.EXPLORATORY_QUANTILE_CANDIDATE':'HAR-QR90 beat its B1 benchmark.',
};

type Key=keyof typeof en;

const id:Record<Key,string>={
 'nav.overview':'Ringkasan','nav.prediction':'Prakiraan Risiko','nav.intelligence':'Analisis Pasar','nav.simulator':'Simulator Trading','nav.performance':'Kinerja Model','nav.settings':'Pengaturan',
 'nav.label':'Ruang kerja',
 'title.overview':'Ringkasan pasar',
 'desc.overview':'Harga BTC/USDT, kondisi pasar, dan prakiraan risiko 24 jam ke depan.',
 'desc.prediction':'Seberapa besar harga BTC bisa bergerak dalam 24 jam ke depan, dan cara membacanya.',
 'desc.intelligence':'Momentum, volatilitas, dan aktivitas trading dari data pasar publik.',
 'desc.simulator':'Berlatih dengan portofolio BTC/USDT virtual. Tidak ada uang sungguhan yang dipakai.',
 'desc.performance':'Hasil uji model pada data historis dan di perangkat ini.',
 'desc.settings':'Bahasa, tampilan, default simulator, dan model prakiraan. Tersimpan di perangkat ini.',
 'side.local':'Tersimpan di perangkat ini','side.collapse':'Ciutkan sidebar','side.expand':'Perluas sidebar','menu.open':'Buka menu','menu.close':'Tutup menu',
 'top.refresh':'Muat ulang data pasar',
 'status.live':'Harga live','status.connecting':'Menghubungkan…','status.cached':'Snapshot tersimpan','status.snapshot':'Snapshot terbaru','status.delayed':'Harga tertunda','status.down':'Data pasar tidak tersedia',
 'asof':'Update pasar terakhir',
 'strip.label':'Statistik pasar','strip.last':'Harga terakhir','strip.change':'Perubahan 24 jam','strip.high':'Tertinggi 24 jam','strip.low':'Terendah 24 jam','strip.volume':'Volume trading 24 jam','strip.billions':'{n} miliar USDT',
 'price.title':'Harga Bitcoin','price.frames':'Rentang waktu grafik','price.overlays':'Lapisan grafik','price.loading':'Memuat grafik harga Bitcoin…','price.down':'Gagal memuat data candle dari Binance.','price.delayed':'Data candle tertunda','price.note':'Candle · UTC · USDT','price.fetched':'Diambil',
 'retry':'Coba lagi','unavailable':'Tidak tersedia','delayed':'Tertunda','contracts':'kontrak','loading':'Memuat','reconnecting':'Menghubungkan ulang','delayedData':'Data tertunda','publicSnapshot':'Snapshot publik',
 'pulse.title':'Denyut pasar','pulse.none':'Kondisi belum tersedia','pulse.explain':'Membandingkan harga penutupan terakhir dengan 28 hari lalu. Ini menggambarkan masa lalu, bukan arah berikutnya.','pulse.needs':'Butuh 30 hari data harga per jam.','pulse.delayed':' Riwayat data tertunda.',
 'pulse.vol7':'Volatilitas harian · rata-rata 7 hari','pulse.funding':'Funding rate (Gate)','pulse.oi':'Open interest (Gate)','pulse.link':'Lihat analisis pasar',
 'intel.title':'Kondisi pasar spot','intel.momentum':'Momentum {p}','intel.vol30':'Volatilitas harian · rata-rata 30 hari','intel.volume':'Volume 24 jam (jam yang selesai)','intel.taker':'Porsi taker-buy 24 jam',
 'intel.waiting':'Menunggu 30 hari data harga per jam.','intel.note':'Volatilitas harian bisa dibandingkan langsung dengan prakiraan 24 jam. Porsi taker-buy adalah bagian volume yang dibeli pada harga pasar.',
 'intel.funding':'Funding rate (perpetual)','intel.fundingLoading':'Memuat riwayat funding Gate…','intel.fundingDown':'Riwayat funding Gate tidak tersedia.','intel.fundingNote':'Perpetual BTC/USDT Gate · % per settlement','intel.latest':'Terakhir {date}',
 'intel.oiTitle':'Harga dan open interest','intel.spotOnly':'Hanya spot','intel.historyLoading':'Memuat riwayat pasar…','intel.historyDown':'Riwayat harga dan open interest tidak tersedia.',
 'intel.legend':'Hijau · harga spot Binance (USDT). Emas putus-putus · open interest perpetual Gate (kontrak). Open interest saja tidak bisa menunjukkan arah harga.',
 'intel.oiChange':'Perubahan open interest Gate dalam 24 jam · {v}','intel.retryGate':'Muat ulang data Gate','intel.spotDelayed':'Riwayat spot tertunda.',
 'p.4':'4 jam','p.24':'24 jam','p.168':'7 hari','p.672':'28 hari',
 'sim.title':'Simulator manual','sim.virtual':'Hanya virtual','sim.qty':'Jumlah (BTC)','sim.fee':'Fee per transaksi (bps, 10 = 0,1%)',
 'sim.preview':'Biaya beli ≈ {cost} USDT termasuk fee · kas {cash} USDT','sim.short':' · kas tidak cukup untuk jumlah ini',
 'sim.buy':'Simulasikan beli','sim.sell':'Simulasikan jual','sim.bought':'Simulasi beli tercatat.','sim.sold':'Simulasi jual tercatat.',
 'sim.ready':'Transaksi memakai harga pasar saat ini: {price} USDT per BTC.','sim.paused':'Transaksi dijeda sampai harga pasar terbaru masuk.',
 'sim.newBalance':'Saldo awal baru (USDT)','sim.reset':'Reset portofolio','sim.confirm':'Reset portofolio ke {balance} USDT dan hapus semua transaksi simulasi? Tindakan ini tidak bisa dibatalkan.',
 'sim.cancel':'Batal','sim.confirmReset':'Reset dan hapus transaksi','sim.resetDone':'Portofolio sudah direset.',
 'pf.title':'Portofolio virtual','pf.market':'Dinilai dengan harga pasar','pf.stale':'Harga tertunda atau tidak tersedia',
 'pf.equity':'Ekuitas · USDT','pf.cash':'Kas · USDT','pf.holdings':'Kepemilikan · BTC','pf.realized':'PnL terealisasi · USDT','pf.unrealized':'PnL belum terealisasi · USDT',
 'pf.emptyChart':'Grafik ekuitas muncul setelah transaksi simulasi pertama.','pf.note':'Ekuitas dicatat di setiap transaksi simulasi.',
 'tx.title':'Transaksi simulasi','tx.time':'Waktu UTC','tx.side':'Jenis','tx.price':'Harga (USDT)','tx.fee':'Fee (USDT)','tx.pnl':'PnL terealisasi','tx.empty':'Belum ada transaksi simulasi. Mulai dengan Simulasikan beli.','side.BUY':'Beli','side.SELL':'Jual',
 'set.title':'Preferensi','set.language':'Bahasa · Language','set.currency':'Tampilkan tertinggi, terendah, dan volume 24 jam dalam','set.tf':'Rentang waktu grafik default',
 'set.refresh':'Pembaruan harga','set.refresh5':'Live, cadangan tiap 5 detik','set.refresh15':'Setiap 15 detik','set.refresh60':'Setiap 60 detik',
 'set.balance':'Saldo awal simulator (USDT)','set.fee':'Fee simulator per transaksi (bps)','set.theme':'Tema','set.midnight':'Midnight','set.slate':'Slate (kontras lebih tinggi)',
 'set.note':'Grafik dan simulator selalu memakai USDT. Default simulator yang baru berlaku saat Simulator dibuka lagi dan saat portofolio direset.',
 'num.invalid':'Masukkan angka yang valid.','num.missing':'Isi nilainya.','num.range':'Masukkan angka dari {min} sampai {max}.',
 'footer.edu':'Quantara · Edukasi risiko, bukan nasihat keuangan','footer.data':'BTC/USDT · Data publik Binance dan Gate',
 'chart.candles':'Grafik candlestick BTC interaktif','chart.series':'Grafik deret waktu interaktif',
 'risk.title':'Risiko BTC · 24 jam ke depan','risk.typical':'Pergerakan wajar','risk.typicalSub':'Volatilitas HAR-OLS, naik atau turun','risk.upper':'Batas atas · 90%','risk.upperSub':'HAR-QR90, terlampaui sekitar 1 dari 10 hari',
 'risk.prospective':'Prospektif: terbit sebelum jendela 24 jam dimulai, jadi ikut dinilai dalam rekam jejak.',
 'risk.retrospective':'Retrospektif: terbit setelah 01.00 UTC (08.00 WIB), jadi tidak ikut dinilai dalam rekam jejak.',
 'risk.loading':'Memuat prakiraan terbaru…','risk.down':'Prakiraan belum tersedia. Mencoba lagi secara otomatis.',
 'risk.window':'Jendela {start} → {end} · model {id}, dilatih dengan {rows} hari data',
 'guide.title':'Cara membaca angka ini',
 'guide.typical':'Besarnya ayunan harga BTC yang biasa terjadi dalam 24 jam ke depan, ke arah mana pun. 4% pada harga 40.000 USDT berarti ayunan sekitar 1.600 USDT masih tergolong normal.',
 'guide.upper':'Level yang seharusnya tidak dilampaui volatilitas harian pada sekitar 9 dari 10 hari. Pada backtest Binance, batas ini bertahan di 92% hari. Ini bukan kerugian maksimum.',
 'guide.notTitle':'Yang tidak ditunjukkan','guide.not':'Apakah harga akan naik atau turun. Quantara adalah alat edukasi risiko, bukan nasihat keuangan.',
 'models.title':'Model dan benchmark','col.method':'Metode','col.vol':'Volatilitas 24 jam','col.type':'Jenis','col.issued':'Terbit',
 'role.model':'model','role.benchmark':'benchmark','class.prospective':'Prospektif · dinilai','class.retrospective':'Retrospektif · tidak dinilai',
 'models.note':'Setiap model dibandingkan dengan benchmark sederhana. Model hanya layak dipakai jika mengalahkan benchmark-nya.',
 'mgmt.title':'Model prakiraan','mgmt.retrain':'Latih ulang dengan data terbaru','mgmt.down':'Layanan model tidak terjangkau. Pastikan server Quantara sedang berjalan.','mgmt.checking':'Memeriksa status model…',
 'mgmt.progress':'Progres pelatihan ulang','mgmt.failed':'Permintaan gagal. Coba lagi.',
 'mgmt.active':'Model aktif {id} · dilatih dengan {rows} hari data · {validation}','mgmt.tooOldToday':' · terlalu lama untuk prakiraan hari ini','mgmt.none':'Belum ada model aktif. Latih ulang untuk membuatnya.',
 'mgmt.colModel':'Model','mgmt.colUntil':'Data hingga','mgmt.colTrained':'Dilatih','mgmt.colActivated':'Diaktifkan','mgmt.colAction':'Aksi','mgmt.activeTag':'Aktif',
 'mgmt.use':'Pakai model ini','mgmt.tooOld':'Terlalu lama','mgmt.historyDown':'Riwayat model tidak tersedia.','mgmt.historyEmpty':'Model yang sudah dilatih muncul di sini setelah pelatihan ulang pertama.',
 'mgmt.window':'Prakiraan yang terbit antara 07.00 dan 08.00 WIB (00.00–01.00 UTC) dihitung prospektif dan masuk rekam jejak.',
 'journal.title':'Rekam jejak di perangkat ini','journal.score':'Nilai prakiraan yang sudah selesai','journal.checking':'Memeriksa…','journal.failed':'Penilaian gagal karena Binance tidak dapat dijangkau. Coba lagi nanti.',
 'journal.down':'Rekam jejak tidak tersedia.','journal.loading':'Memuat rekam jejak…',
 'journal.counts':'{matured} dinilai · {pending} menunggu 24 jamnya selesai · {excluded} retrospektif, tidak dinilai · {missing} data hilang',
 'journal.colForecasts':'Prakiraan','journal.colPeriod':'Periode','journal.colLoss':'Loss','journal.colBench':'Loss benchmark',
 'journal.chart':'{kind} · prakiraan vs aktual','journal.prospective':'Prospektif','journal.retrospective':'Retrospektif',
 'journal.legend':'Volatilitas harian (%) · aktual abu-abu, HAR-OLS hijau toska, batas atas HAR-QR90 kuning.',
 'journal.note':'Hanya prakiraan prospektif yang dinilai, dan loss yang lebih rendah lebih baik. Hasil beberapa minggu masih terlalu sedikit untuk menilai model.',
 'bt.title':'Hasil backtest','bt.summary':'Pada data Binance terbaru, kedua model mengalahkan benchmark sederhananya. Pada data Bitstamp yang lebih lama, hanya batas atas HAR-QR90 yang bertahan. Memprediksi arah harga tidak berhasil, jadi Quantara tidak melakukannya.',
 'bt.note':'QLIKE dan pinball loss yang lebih rendah lebih baik. Coverage adalah porsi hari yang tetap di bawah batas atas; targetnya 90%.',
 'bt.down':'Ringkasan backtest tidak tersedia.','bt.coverage':'Coverage','bt.exceeded':'Hari terlampaui','bt.ofN':'{n} dari {total}','bt.more':'Tampilkan semua metrik',
 'verdict.HAR_CANDIDATE':'HAR-OLS mengalahkan benchmark RV7.','verdict.TRANSFER_NOT_SUPPORTED':'Di data ini, HAR-OLS tidak mengalahkan benchmark RV7.','verdict.EXPLORATORY_QUANTILE_CANDIDATE':'HAR-QR90 mengalahkan benchmark B1.',
};

/* Strings that arrive from the backend or finance.ts in English. Each maps to clearer copy in both languages; unknown strings pass through unchanged. */
const server:Record<string,[string,string]>={
 'No compatible checkpoint. Refresh Product Models.':['No trained model is ready for this forecast. Open Settings and select Retrain on latest data.','Belum ada model terlatih untuk prakiraan ini. Buka Pengaturan lalu pilih Latih ulang dengan data terbaru.'],
 'The prospective window for this slot has closed.':['Today’s scoring window has also closed, so a new forecast won’t count toward the track record.','Jendela penilaian hari ini juga sudah tutup, jadi prakiraan baru tidak masuk rekam jejak.'],
 'Completed hourly history, receipt evidence or a valid checkpoint is unavailable.':['The forecast couldn’t be made: hourly price history or a valid model is missing. Retrying automatically.','Prakiraan belum bisa dibuat: riwayat harga per jam atau model yang valid belum ada. Mencoba lagi secara otomatis.'],
 'Awaiting manual refresh.':['Retrain any time to use the newest data.','Latih ulang kapan saja untuk memakai data terbaru.'],
 'Checking registry':['Checking saved models…','Memeriksa model tersimpan…'],
 'Compatible checkpoint already active':['The active model is already up to date.','Model aktif sudah yang terbaru.'],
 'Retrieving completed hourly candles':['Downloading hourly prices from Binance…','Mengunduh harga per jam dari Binance…'],
 'Fitting and validating all four methods':['Training and checking all four methods…','Melatih dan memeriksa keempat metode…'],
 'Complete bundle passed technical validation':['Retrained. The new model passed all checks and is now active.','Selesai. Model baru lolos semua pemeriksaan dan sudah aktif.'],
 'Checkpoint refresh failed technical validation or storage.':['Retraining failed: the new model didn’t pass its checks or couldn’t be saved. The previous model is still active.','Pelatihan ulang gagal: model baru tidak lolos pemeriksaan atau gagal disimpan. Model sebelumnya tetap aktif.'],
 'The active checkpoint failed its integrity check.':['The active model file is damaged. Retrain, or pick an earlier model below.','File model aktif rusak. Latih ulang, atau pilih model sebelumnya di bawah.'],
 'Technical checks passed':['passed checks','lolos pemeriksaan'],
 'Experimental product model':['experimental','eksperimental'],
 'Above 28-day reference':['Above its price 28 days ago','Di atas harga 28 hari lalu'],
 'Below 28-day reference':['Below its price 28 days ago','Di bawah harga 28 hari lalu'],
 'Starting balance must be 1–1,000,000,000 USDT.':['Starting balance must be 1–1,000,000,000 USDT.','Saldo awal harus 1–1.000.000.000 USDT.'],
 'Enter a positive amount and a cost from 0 to 500 bps.':['Enter a quantity above 0 and a fee from 0 to 500 bps.','Masukkan jumlah di atas 0 dan fee 0–500 bps.'],
 'Insufficient virtual cash.':['Not enough virtual cash. Lower the quantity.','Kas virtual tidak cukup. Kurangi jumlahnya.'],
 'Quantity exceeds virtual holdings.':['You can’t sell more BTC than you hold.','Tidak bisa menjual BTC melebihi yang dimiliki.'],
};

export type T=((key:Key,vars?:Record<string,string|number>)=>string)&{lang:Lang;locale:string;server:(text?:string|null)=>string};

export function translator(lang:Lang):T{
 const table=lang==='id'?id:en;
 const t=((key:Key,vars?:Record<string,string|number>)=>{
  const text=table[key]??en[key]??key;
  return vars?text.replace(/\{(\w+)\}/g,(m,name)=>name in vars?String(vars[name]):m):text;
 }) as T;
 t.lang=lang;
 t.locale=lang==='id'?'id-ID':'en-US';
 t.server=text=>{
  if(!text)return '';
  const pick=(s:string)=>server[s]?.[lang==='id'?1:0];
  const whole=pick(text);
  if(whole)return whole;
  // The backend may join two known sentences; translate each one.
  const parts=text.match(/[^.]+\.(\s|$)/g)?.map(s=>s.trim());
  if(parts&&parts.length>1&&parts.every(pick))return parts.map(pick).join(' ');
  return text;
 };
 return t;
}

const Context=createContext<Lang>('en');
export const LangProvider=Context.Provider;
export function useT(){const lang=useContext(Context);return useMemo(()=>translator(lang),[lang]);}

export function number(locale:string,v?:number|null,digits=2){
 return v==null||!Number.isFinite(v)?'—':v.toLocaleString(locale,{minimumFractionDigits:digits,maximumFractionDigits:digits});
}
