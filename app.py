"""CryptoAI Lab: snapshot exploration only. No legacy imports or execution."""
from pathlib import Path
import html,math
import pandas as pd
import streamlit as st
import lab_data as data
import charts

st.set_page_config(page_title='CryptoAI Lab · BTC Research',layout='wide',initial_sidebar_state='auto')
ROOT=Path(__file__).resolve().parent
PAGES=['Overview','AI Prediction Explorer','AI Model Evaluation','Strategy Comparison','Previous Research V0–V7','Risk and Ethical AI']
st.markdown('''<style>
.stApp{--lab-text:#e8eff8;--lab-muted:#afc0d4;--lab-accent:#41d6c3;--lab-line:#25354a;color-scheme:dark;scrollbar-color:#526781 #0b1220}
.block-container{max-width:1440px;padding-top:4.75rem;padding-bottom:3rem}
h1{font-size:2.25rem!important;letter-spacing:-.025em;line-height:1.2!important;max-width:30ch;text-wrap:balance}
h2{font-size:1.45rem!important;margin-top:1.5rem;line-height:1.3!important;text-wrap:balance}h3{font-size:1.1rem!important;line-height:1.4!important}
[data-testid="stMain"] [data-testid="stMarkdownContainer"]>p{max-width:72ch;line-height:1.65}
[data-testid="stMain"] [data-testid="stCaptionContainer"] p{color:var(--lab-muted);line-height:1.6}
[data-testid="stTable"],[data-testid="stDataFrame"],.js-plotly-plot{font-variant-numeric:tabular-nums}
[data-testid="stSidebar"]{border-right:1px solid #25354a}[data-testid="stMetric"]{background:#111e31;border-radius:12px;padding:16px 18px;min-height:110px}
[data-testid="stMetricLabel"]{color:#afc0d4}[data-testid="stMetricValue"]{font-size:1.8rem;font-variant-numeric:tabular-nums}
.brand{font-size:1.35rem;font-weight:750;color:var(--lab-text);margin-bottom:4px}.brand span{color:var(--lab-accent)}.muted{color:var(--lab-muted);line-height:1.65}.status{color:#b7d9d7;font-size:.85rem;line-height:1.6}
.workflow{display:flex;gap:12px;align-items:center;flex-wrap:wrap;line-height:2.2;color:#c9d8ea}.workflow b{color:#41d6c3}a{color:#72b5ff;text-underline-offset:3px}::selection{background:#255b70;color:white}:focus-visible{outline:2px solid #41d6c3!important;outline-offset:3px}
.status{overflow-wrap:anywhere;max-width:100%;box-sizing:border-box}
[data-baseweb="input"] input,[data-baseweb="select"] input{caret-color:var(--lab-accent)}
[data-testid="stBaseButton-secondary"]:hover,[data-testid="stDownloadButton"] button:hover{border-color:var(--lab-accent);color:var(--lab-text)}
[data-testid="stExpander"] details{border-color:var(--lab-line);border-radius:12px}
[data-testid="stExpander"] summary:hover{color:var(--lab-accent)}
[data-testid="stTabs"] [role="tablist"]{gap:1.5rem}
[data-testid="stTabs"] [role="tab"]{padding:.65rem 0;min-height:44px}
.st-key-kpi_row [data-testid="stHorizontalBlock"]{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:1rem}
.st-key-kpi_row [data-testid="stColumn"]{min-width:0!important;width:100%!important;flex:unset!important}
.st-key-kpi_row [data-testid="stMetricValue"]{font-size:clamp(1.15rem,2vw,1.8rem)}
.st-key-kpi_row [data-testid="stMetricLabel"] p{white-space:normal;overflow-wrap:break-word}
[data-testid="stPlotlyChart"] .modebar{top:56px!important;right:0!important;max-width:100%;display:flex!important;flex-wrap:wrap;justify-content:flex-end;gap:0;background:#111e31!important;border-radius:8px}
[data-testid="stPlotlyChart"] .modebar-group{display:flex!important;float:none!important;padding:0!important}
[data-testid="stPlotlyChart"] .modebar-btn{display:inline-flex!important;align-items:center;justify-content:center;width:44px!important;height:44px!important;padding:0!important}
@media(max-width:1100px){.st-key-kpi_row [data-testid="stHorizontalBlock"]{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.block-container{padding-top:4.5rem}h1{font-size:1.8rem!important}[data-testid="stHorizontalBlock"]{flex-wrap:wrap}[data-testid="stColumn"]{min-width:240px;flex:1 1 100%}}
@media(max-width:760px){[data-testid="stAppViewContainer"] button{min-height:44px;min-width:44px}[data-baseweb="select"]>div{min-height:44px}label[data-baseweb="radio"]{min-height:44px}}
</style>''',unsafe_allow_html=True)
def sync_navigation(source,target):
    value=st.session_state.get(source)
    if value not in PAGES:
        value=st.session_state.get(target,PAGES[1])
        if value not in PAGES:value=PAGES[1]
        st.session_state[source]=value
    st.session_state[target]=value
st.session_state.setdefault('page',PAGES[1])
st.session_state.setdefault('accessible_page',st.session_state['page'])
with st.sidebar:
    st.markdown('<div class="brand">CryptoAI <span>Lab</span></div>',unsafe_allow_html=True)
    st.caption('Explain the model. Examine the evidence.')
    st.divider()
    st.radio('Navigasi',PAGES,index=None,key='page',on_change=sync_navigation,args=('page','accessible_page'))
    st.divider()
    st.markdown('**COMP6892051 · BINUS AoL**')
    st.caption('Snapshot historis • BTC/USDT spot\n\nTanpa collector, order, atau koneksi Binance.')
    st.caption('Simulasi retrospektif, bukan nasihat keuangan.')

page=st.selectbox('Halaman aplikasi',PAGES,index=None,key='accessible_page',
    on_change=sync_navigation,args=('accessible_page','page'),
    help='Navigasi berlabel yang tetap tersedia saat sidebar tertutup. Gunakan keyboard atau pilih halaman; tersinkron dengan sidebar.')

def safe_load(reader,*args):
    try:return reader(*args)
    except (OSError,ValueError,KeyError,TypeError,IndexError) as exc:
        st.error('Data tidak dapat ditampilkan dengan aman. Snapshot mungkin hilang, rusak, atau tidak sesuai kontrak.')
        st.info('Periksa paket snapshot dan petunjuk README.md. Jangan mengubah data riset, menghitung ulang forecast, atau mengganti nilai yang hilang dengan nol.')
        with st.expander('Rincian masalah data'):
            st.code(str(exc))
        if st.button('Periksa snapshot lagi',key='retry_snapshot'):st.rerun()
        st.stop()
verified=safe_load(data.verify)

def intro(title,description):
    st.title(title);st.markdown('<p class="muted">'+html.escape(description)+'</p>',unsafe_allow_html=True)
    st.markdown('<div class="status">Snapshot historis · Offline evaluation · BTC/USDT</div>',unsafe_allow_html=True)
def percent(x,digits=2):return 'N/A' if pd.isna(x) else f'{x:+.{digits}f}%'
def source_note(names):
    with st.expander('Sumber dan provenance'):
        byname={r['snapshot']:r for r in data.manifest()['files']}
        for name in names:
            r=byname[name];st.markdown('**'+name+'**');st.code(r['source']);st.caption('SHA-256 '+r['sha256'])
        st.caption('Hash membuktikan kecocokan snapshot lokal dengan file sumber yang disalin, bukan autentikasi independen atau bukti eksekusi pasar.')
def plot(fig):st.plotly_chart(fig,width='stretch',config={'displaylogo':False,'displayModeBar':True,'responsive':True,'scrollZoom':False})
def caveat():st.caption('Forecast dibuat dalam eksperimen retrospektif, bukan terbukti diterbitkan real-time pada tanggal historis. Tidak ada prediksi baru atau confidence score tervalidasi.')
@st.cache_data(show_spinner=False)
def cached_equity(book,sha):return data.equity(book)

if page=='AI Prediction Explorer':
    intro('Apa yang sebenarnya diprediksi AI?','Telusuri satu keputusan H01A: input yang diarsipkan, prediksi return tujuh hari, dan hasil yang kemudian terjadi.')
    frame=safe_load(data.explorer)
    c1,c2,c3=st.columns([1,1,1])
    with c1:year=st.selectbox('Tahun', ['Semua']+sorted(frame.year.astype(int).astype(str).unique().tolist()),key='year')
    with c2:action=st.selectbox('Keputusan tercatat',['Semua','LONG','WAIT','N/A / closeout'],key='action')
    with c3:unit=st.selectbox('Satuan return',['Log return','Simple return'],key='unit')
    shown=frame if year=='Semua' else frame[frame.year.eq(int(year))]
    if action=='N/A / closeout':shown=shown[shown.action.isna()]
    elif action!='Semua':shown=shown[shown.action.eq(action)]
    if shown.empty:
        st.info('Tidak ada keputusan untuk kombinasi filter ini. Pilih Semua untuk melihat arsip lain.')
    else:
        dates=shown.signal_UTC.tolist()
        months=('Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des')
        def date_label(value):
            date=pd.Timestamp(value)
            return f'{date.day:02d} {months[date.month-1]} {date.year} · UTC'
        selected=st.selectbox('Tanggal keputusan historis (UTC)',dates,format_func=date_label,key='selected_date')
        row=shown.loc[shown.signal_UTC.eq(selected)].iloc[0]
        pred=safe_load(data.display_return,row.forecast_gross_log_return,unit);actual=safe_load(data.display_return,row.actual_gross_log_return,unit)
        with st.container(key='kpi_row'):
            a,b,c,d=st.columns(4)
            a.metric('Prediksi 7 hari',percent(pred,3));b.metric('Aktual 7 hari',percent(actual,3))
            c.metric('Error · prediksi − aktual','N/A' if pd.isna(pred) or pd.isna(actual) else f'{pred-actual:+.3f} pp')
            d.metric('Keputusan arsip',row.action if pd.notna(row.action) else 'N/A')
        st.caption(f'{len(shown)} keputusan dalam filter · {int(shown.forecast_gross_log_return.notna().sum())} forecast tersedia. Target gross sebelum biaya, bukan return portofolio. Satuan: {unit}; error dalam percentage points pada satuan terpilih.')
        if pd.isna(row.forecast_gross_log_return):st.warning('Administrative closeout: forecast dan outcome tidak tersedia. Bukan WAIT, bukan prediksi nol, dan bukan kerugian nol.')
        time_tab,scatter_tab,raw_tab=st.tabs(['Prediksi vs aktual','Scatter plot','Data arsip'])
        with time_tab:plot(charts.prediction_line(shown,unit,row.date))
        with scatter_tab:plot(charts.scatter(shown,unit))
        with raw_tab:
            st.dataframe(shown[['signal_UTC','fold','action','forecast_gross_log_return','actual_gross_log_return','label_status']],hide_index=True,width='stretch')
            st.download_button('Unduh baris yang ditampilkan',shown.to_csv(index=False).encode('utf-8'),'h01a_selected_archive.csv','text/csv')
        components=safe_load(data.contribution_table,row)
        left,right=st.columns([1,1.35])
        with left:
            st.subheader('Empat fitur saat keputusan')
            values=[row.get(f+'_raw_archived',float('nan')) for f in data.FEATURES]
            st.dataframe(pd.DataFrame({'Fitur':data.FEATURES,'Nilai arsip':['N/A' if pd.isna(v) else f'{v:.6f}' for v in values]}),hide_index=True,width='stretch')
            st.caption('Momentum adalah log-return; vol_ratio adalah rasio tanpa unit. Tidak ada fitur yang dihitung ulang dari data masa depan.')
        with right:
            if components is not None:plot(charts.contributions(row))
            else:st.info('Kontribusi fitur N/A: tidak ada binding checkpoint/feature yang diarsipkan untuk baris ini.')
        st.subheader('Rincian kontribusi prediksi')
        if components is None:
            st.info('N/A — rincian kontribusi tidak tersedia untuk keputusan ini; tidak diganti dengan nol.')
        else:
            st.caption('Alternatif teks untuk grafik. Nilai selalu dalam pp log (titik desimal), termasuk saat memilih Simple return. Jumlah komponen hanya merekonsiliasi forecast yang sudah tersimpan, bukan inference baru.')
            st.table(components)
            st.download_button('Unduh rincian kontribusi',components.to_csv(index=False).encode('utf-8'),
                'h01a_archived_contributions.csv','text/csv')
        with st.expander('Mengapa LONG atau WAIT? Lihat jadwal dan checkpoint'):
            st.write('Keputusan ditampilkan apa adanya. Tidak dihitung ulang dari threshold atau forecast di aplikasi ini.')
            st.write({'status':row.status,'reason':row.reason,'entry_UTC':str(pd.to_datetime(row.entry_time,unit='ms',utc=True)),
                      'scheduled_exit_UTC':str(pd.to_datetime(row.scheduled_exit,unit='ms',utc=True)),
                      'entry_reference':None if pd.isna(row.entry_reference) else row.entry_reference,
                      'exit_reference':None if pd.isna(row.exit_reference) else row.exit_reference,
                      'checkpoint_sha256':None if pd.isna(row.checkpoint_sha256) else row.checkpoint_sha256})
            st.caption('Entry T+1 hari; exit T+8 hari. Harga referensi OHLC bukan executable bid/ask atau fill. Kontribusi linear adalah atribusi model, bukan pengaruh kausal fitur terhadap pasar.')
        caveat();source_note(['forecasts.csv','features.csv','coverage.json'])

elif page=='AI Model Evaluation':
    intro('Model yang bisa dijelaskan. Hasil yang bisa diperiksa.','Metrik asli H01A untuk 91 pasangan forecast–label. Filter visual tidak mengubah metrik evaluasi yang dibekukan.')
    stats=safe_load(data.read_json,'predictive_metrics.json');r=stats['Ridge']
    with st.container(key='kpi_row'):
        a,b,c,d=st.columns(4)
        a.metric('Pearson',f'{r["Pearson"]:.5f}');b.metric('Spearman',f'{r["Spearman"]:.5f}');c.metric('Directional accuracy',f'{r["directional_accuracy_nonzero"]*100:.2f}%');d.metric('Forecast berlabel',str(r['N']))
    st.warning('ECONOMIC_REQUIREMENTS_NOT_MET · Hasil ini tidak membuktikan alpha yang dapat diperdagangkan.')
    st.subheader('Bandingkan dengan prediksi sederhana')
    table=[]
    for key,label in [('Ridge','Ridge Regression'),('zero','Prediksi nol'),('mean_training','Rata-rata training kausal')]:
        x=stats[key];table.append({'Model / baseline':label,'N':x['N'],'MAE (log)':x['MAE'],'MSE (log²)':x['MSE'],'Pearson':x['Pearson'],'Spearman':x['Spearman'],'Direction accuracy':x['directional_accuracy_nonzero']})
    st.dataframe(pd.DataFrame(table),hide_index=True,width='stretch',column_config={'Direction accuracy':st.column_config.NumberColumn(format='percent')})
    st.caption('MAE dan MSE berasal dari arsip: 0.04172 log-return dan 0.002978 log-return². Bukan error harga USDT. Korelasi/akurasi arah prediktor nol tidak terdefinisi, ditampilkan N/A.')
    left,right=st.columns([1.1,1])
    with left:
        st.subheader('Apa itu Ridge Regression?')
        st.write('Model memberi bobot pada empat fitur numerik, lalu menjumlahkannya dengan intercept untuk memprediksi return. Penalti L2 menahan koefisien agar tidak terlalu besar; ini mengurangi kompleksitas, tanpa menjamin generalisasi.')
        st.latex(r'\hat r=b+\sum_{j=1}^{4}\beta_j z_j,\quad z_j=(x_j-\mu_{j,train})/\sigma_{j,train}')
        st.latex(r'\min_{b,\beta}\;\frac{1}{N}\sum_i(r_i-b-z_i^T\beta)^2+0.1\|\beta\|_2^2')
        st.caption('Protokol H01A: alpha scikit-learn = 0.1 × N, solver SVD, intercept tidak dipenalti. Bukan alpha=0.1 tetap pada objective sum-of-squares.')
    with right:
        st.subheader('Apakah prediksi terlalu dekat nol?')
        st.metric('SD prediksi / SD aktual',f'{r["SD_ratio"]:.3f}×')
        st.write('Variasi prediksi hanya sekitar 11,5% variasi outcome. Penyusutan tidak otomatis buruk: prediksi nol memiliki MSE lebih rendah di arsip ini. Memperbesar prediksi tanpa bukti tidak menciptakan informasi.')
        st.caption('Korelasi negatif dan calibration slope negatif tidak membenarkan membalik sinyal setelah melihat hasil. Itu akan menjadi eksperimen baru yang belum diotorisasi.')
    for title,text in [
      ('Training, testing, dan waktu','Model historis di-fit monthly pada rolling tiga tahun, minimal 800 label mature. StandardScaler hanya di-fit pada training. Split berurutan dengan purge label; random shuffle berisiko membocorkan masa depan.'),
      ('Feature engineering','mom_7d, mom_28d, mom_90d merangkum momentum 7/28/90 hari; vol_ratio_7_30 membandingkan volatilitas pendek dengan panjang. Raw inputs dan kontribusi yang ditampilkan berasal dari arsip checkpoint.'),
      ('Mengapa akurasi tidak sama dengan keuntungan?','Akurasi arah tidak mengukur besarnya rugi/laba, biaya, jumlah transaksi, atau exposure. Model bisa benar sedikit lebih sering tetapi tetap rugi setelah biaya.'),
      ('Batas inferensi statistik','91 pasangan bukan otomatis 91 observasi IID. Ketergantungan waktu, empat fold, dan riwayat pemilihan hipotesis membatasi signifikansi. Metrik ini deskriptif; ketidakpastian ekonomi asli memakai calendar-block bootstrap. Periode sudah ditinjau, bukan untouched holdout.')]:
        with st.expander(title):st.write(text)
    caveat();source_note(['predictive_metrics.json','H01A_AMENDED_PROTOCOL.md','uncertainty.json'])

elif page=='Strategy Comparison':
    intro('Prediksi yang baik harus bertahan setelah biaya.','Perbandingan arsip S4.6 pada kalender yang sama: 1 Oktober 2024–1 Oktober 2026. Modal simulasi 10.000 USDT; skenario konservatif 40 bps round-trip.')
    metrics=safe_load(data.strategies);primary=metrics[metrics.book.eq('primary')].iloc[0]
    with st.container(key='kpi_row'):
        a,b,c,d=st.columns(4)
        a.metric('Net return H01A',percent(primary.net_return*100));b.metric('Maximum drawdown',f'{primary.maximum_drawdown*100:.2f}%');c.metric('Completed trades',str(int(primary.completed_trades_by_F)));d.metric('Equity akhir (USDT)',f'{primary.final_equity_at_F:,.2f}')
    selected=st.multiselect('Buku pembanding',list(data.BOOKS),default=['primary','rm','trend'],format_func=lambda k:data.BOOKS[k],key='books')
    left,right=st.columns(2)
    with left:mode=st.radio('Grafik',['Equity','Drawdown'],horizontal=True,key='curve_mode')
    with right:resolution=st.radio('Resolusi tampilan',['Harian','Hourly'],horizontal=True,key='resolution')
    if selected:
        hashes={r['snapshot']:r['sha256'] for r in data.manifest()['files']}
        frames={b:safe_load(cached_equity,b,hashes['equity_'+b+'.csv']) for b in selected}
        plot(charts.equity_curves(frames,resolution,mode))
    else:st.info('Pilih minimal satu buku untuk melihat grafik. Tidak ada seri pengganti yang dibuat.')
    st.caption('Resolusi harian hanya menyederhanakan tampilan mark arsip; KPI maximum drawdown tetap memakai evaluasi hourly asli. Endpoint F dipakai; settlement F+1h tidak dicampur ke return periode.')
    table=metrics[['book','net_return','maximum_drawdown','average_net_exposure','completed_trades_by_F','final_equity_at_F']].copy()
    table['book']=table.book.map(data.BOOKS)
    table.columns=['Buku','Net return','Max drawdown','Rata-rata exposure','Completed trades','Final equity USDT']
    st.dataframe(table,hide_index=True,width='stretch',column_config={k:st.column_config.NumberColumn(format='percent') for k in ['Net return','Max drawdown','Rata-rata exposure']})
    st.info('Buy & Hold memakai exposure sekitar 100%, sedangkan Ridge sekitar 3,82%. Return dan drawdown harus dibaca bersama. RM dan trend adalah comparator utama; hasil ini tidak membuktikan timing alpha.')
    with st.expander('Sensitivitas biaya · hasil yang sudah diarsipkan'):
        full=safe_load(data.strategy_scenarios)
        subset=full[full.book.isin(['primary','rm','trend'])][['scenario','book','net_return','maximum_drawdown']]
        st.dataframe(subset,hide_index=True,width='stretch',column_config={k:st.column_config.NumberColumn(format='percent') for k in ['net_return','maximum_drawdown']})
        st.caption('Biaya adalah asumsi simulasi fee/adversity yang dibekukan, bukan spread atau fill historis terukur. Tidak ada backtest baru di aplikasi.')
    source_note(['strategy_metrics.csv','verdict.json','equity_primary.csv','H01A_REPORT.md'])

elif page=='Previous Research V0–V7':
    intro('Riwayat riset, termasuk hasil yang tidak berhasil.','Setiap versi menguji hipotesis berbeda. Periode, horizon, exposure dan kualitas evidence tidak boleh dianggap identik.')
    history=safe_load(data.research_history)
    pair=history[history.Versi.isin(['V4','V5'])]
    plot(charts.paired_v5(float(pair[pair.Versi.eq('V4')]['Return konservatif'].iloc[0]),float(pair[pair.Versi.eq('V5')]['Return konservatif'].iloc[0])))
    st.warning('V5 +149,90% adalah deterministic FOMC overlay, bukan profit model AI. Kontrol V4 pada periode yang sama +174,63%. Risk path belum lengkap dan full V5 protocol belum terpenuhi.')
    chosen=st.selectbox('Versi penelitian',['Semua']+[f'V{i}' for i in range(8)],key='version')
    view=history if chosen=='Semua' else history[history.Versi.eq(chosen)]
    st.dataframe(view,hide_index=True,width='stretch',column_config={'Return konservatif':st.column_config.NumberColumn(format='percent')})
    st.caption('N/A berarti hasil tidak tersedia atau PnL belum dihitung, bukan return nol. Tidak ada ranking return lintas periode. Angka V0–V3 merupakan model yang tercatat, bukan champion baru yang dipilih aplikasi.')
    st.subheader('Apa yang berubah dari satu hipotesis ke berikutnya?')
    st.write('V0: informasi spot/teknikal. V1: tambahan informasi futures untuk spot. V2: aggressive order flow. V3: informasi on-chain retrospektif, dengan historical vintage belum terverifikasi. V4: aturan regime deterministik. V5: overlay kalender FOMC. V6: cross-sectional dan kelayakan coverage. V7: Logistic Regression eksploratori. H01A adalah eksperimen Ridge terpisah, bukan nama baru untuk V7.')
    source_note(['v4_v5_corrected_summary.json','v4_v5_corrected_replay.json','v6_audited_data_readiness.json'])

elif page=='Overview':
    intro('CryptoAI Lab','An Explainable AI-Based Bitcoin Trading Strategy Evaluation System')
    st.write('Bagaimana kita menilai AI ketika prediksinya belum menghasilkan strategi yang layak? MVP ini membuka proses model dan hasil negatifnya, agar penilaian tidak berhenti pada satu angka akurasi.')
    st.markdown('<div class="workflow">Historical BTC Data → <b>Feature Engineering</b> → Ridge Regression → Prediction → Trading Decision → Evaluation</div>',unsafe_allow_html=True)
    st.subheader('Satu alur yang dapat ditelusuri')
    st.write('Pilih tanggal di Prediction Explorer, periksa empat fitur, lihat prediksi dan outcome, lalu bandingkan strategi setelah biaya. Semua angka berasal dari snapshot CSV/JSON yang tersedia lokal. Aplikasi ini tidak melakukan training atau inference baru.')
    a,b,c=st.columns(3);a.metric('Forecast berlabel','91');b.metric('Fitur model','4');c.metric('Buku evaluasi','8')
    st.subheader('Fitur yang dipelajari model')
    st.dataframe(pd.DataFrame({'Fitur':data.FEATURES,'Makna':['Momentum 7 hari','Momentum 28 hari','Momentum 90 hari','Rasio volatilitas 7 vs 30 hari']}),hide_index=True,width='stretch')
    st.subheader('Hasil penelitian tetap terbuka')
    st.warning('H01A: ECONOMIC_REQUIREMENTS_NOT_MET. AI historis memang dilatih, tetapi manfaat ekonomi belum terbukti. Ini sebuah evaluasi AI yang bekerja, bukan sistem trading yang siap memakai uang nyata.')
    st.caption(f'{verified} file snapshot terverifikasi saat halaman dibuka. BINUS COMP6892051. Ringkasan persyaratan akademik berasal dari brief pengguna, belum diverifikasi terhadap panduan resmi dosen.')

else:
    intro('Risk and Ethical AI','Transparansi berarti menunjukkan batas model, sumber data, ketidakpastian, dan hasil negatif dengan keterbukaan yang sama.')
    subjects=[
       ('Overfitting','Menyesuaikan model pada noise masa lalu. Banyak trial memperbesar selection bias; hasil yang terlihat menarik belum menjadi bukti independen.'),
       ('Look-ahead bias','Memakai informasi yang belum tersedia ketika keputusan dibuat. Feature availability, label maturity, purge dan training-only scaling diperlukan; nominal timestamp bukan bukti receipt historis aktual.'),
       ('Transaction costs','Fee, spread dan slippage dapat menghabiskan edge kecil. OHLC adalah harga referensi; hasil simulasi bukan bukti eksekusi atau biaya historis terukur.'),
       ('Maximum drawdown','Penurunan dari puncak equity sebelumnya. Return tinggi bisa disertai kerugian sementara besar. Mark hourly juga belum menangkap setiap ekstrem intrahour.'),
       ('Model uncertainty','Prediksi return bukan probabilitas untung, confidence score, atau jaminan. Korelasi lemah pada arsip ini tidak membuktikan Bitcoin mustahil diprediksi dalam segala kondisi.'),
       ('Financial risk dan sizing','Budget risiko 1% RS1 adalah estimasi stress loss, bukan batas maksimum kerugian. Volatility floor dan exposure cap membatasi ukuran, tanpa menciptakan alpha atau stop-loss.'),
       ('Transparency and explainability','Tampilkan prediksi tersimpan, kontribusi, baseline, unit dan periode. Koefisien menerangkan model; tidak membuktikan hubungan sebab-akibat ekonomi.'),
       ('Integritas akademik','Mahasiswa bertanggung jawab atas analisis masalah, interpretasi, keputusan akademik dan presentasi. Isi contribution/AI-use templates dengan aktivitas sebenarnya. Batas maksimum AI 50% mengikuti brief; jangan mengarang persentase kepatuhan.')]
    for title,text in subjects:
        st.subheader(title);st.write(text)
    st.error('Seluruh hasil trading yang ditampilkan adalah simulasi historis. Bukan nasihat keuangan, bukan layanan prediksi live, dan bukan jaminan keuntungan.')
    st.subheader('Bahan bacaan')
    for title,url in [
      ('Ridge Regression · scikit-learn','https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Ridge.html'),
      ('StandardScaler · scikit-learn','https://scikit-learn.org/stable/modules/generated/sklearn.preprocessing.StandardScaler.html'),
      ('Time-series validation · scikit-learn','https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.TimeSeriesSplit.html'),
      ('Forecasting: Principles and Practice · Hyndman & Athanasopoulos','https://otexts.com/fpp3/toolbox.html'),
      ('AI Risk Management Framework · NIST','https://www.nist.gov/itl/ai-risk-management-framework'),
      ('Binance Public Data · dokumentasi sumber','https://github.com/binance/binance-public-data')]:st.markdown(f'[{title}]({url})')

st.divider()
st.caption('CryptoAI Lab · Research evidence, explained. Snapshot lokal terverifikasi; tidak terhubung dengan collector atau exchange. Hasil historis bukan jaminan hasil berikutnya.')
