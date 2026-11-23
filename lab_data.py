"""Snapshot-only readers. No dependency on the research Python package."""
from pathlib import Path
import hashlib,json,math,re
import pandas as pd

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data'
FEATURES=('mom_7d','mom_28d','mom_90d','vol_ratio_7_30')
BOOKS={'primary':'H01A · Ridge','rm':'Risk-matched participation','trend':'Deterministic trend',
       'risk_only':'Risk-only','buy_hold':'Buy & Hold','cash':'Cash','fixed':'Always-long fixed','mean_training':'Mean-training'}
REQUIRED_SNAPSHOTS=frozenset({
    'forecasts.csv','features.csv','predictive_metrics.json','coverage.json','strategy_metrics.csv','verdict.json',
    'trade_accounting.json','uncertainty.json','H01A_AMENDED_PROTOCOL.md','H01A_REPORT.md','S47_REPORT.md',
    'v0_audited_models_summary.json','v0_audited_models_development.json','v1_audited_models_summary.json',
    'v2_audited_development.json','v3_audited_retrospective_development.json',
    'v4_v5_corrected_summary.json','v4_v5_corrected_replay.json','v6_audited_data_readiness.json','v7_audited_development.json',
    *('equity_'+book+'.csv' for book in BOOKS)})

class SnapshotError(ValueError):
    """Readable data-contract failure; never an instruction to repair originals."""

def digest(path):
    with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def file(name):
    path=(DATA/name).resolve()
    if path.parent!=DATA.resolve():raise SnapshotError('Jalur snapshot harus berada di folder data aplikasi.')
    return path
def read_json(name):
    try:value=json.loads(file(name).read_text(encoding='utf-8'))
    except (OSError,ValueError,UnicodeError) as exc:raise SnapshotError(name+': JSON tidak tersedia atau tidak valid.') from exc
    if type(value) is not dict:raise SnapshotError(name+': struktur JSON harus berupa object.')
    if name=='predictive_metrics.json':
        expected={'N','MAE','MSE','Pearson','Spearman','directional_accuracy_nonzero'}
        for model in ('Ridge','zero','mean_training'):
            item=value.get(model)
            if type(item) is not dict or not expected<=set(item):raise SnapshotError('Metrik '+model+' tidak lengkap.')
            for key in expected:
                number=item[key]
                if number is None and model!='Ridge' and key in ('Pearson','Spearman','directional_accuracy_nonzero'):continue
                if type(number) not in (int,float) or not math.isfinite(number):raise SnapshotError('Metrik '+model+' tidak valid: '+key)
        if type(value['Ridge'].get('SD_ratio')) not in (int,float) or not math.isfinite(value['Ridge']['SD_ratio']):
            raise SnapshotError('Rasio variasi Ridge tidak tersedia atau tidak valid.')
    return value
def manifest():
    value=read_json('snapshot_manifest.json')
    if type(value.get('schema')) is not int or value['schema']!=1 or type(value.get('files')) is not list or not value['files']:
        raise SnapshotError('Manifest snapshot tidak lengkap atau versi tidak didukung.')
    names=[]
    for row in value['files']:
        if type(row) is not dict or type(row.get('snapshot')) is not str or row['snapshot'] not in REQUIRED_SNAPSHOTS:
            raise SnapshotError('Manifest memuat nama file yang tidak diizinkan.')
        if type(row.get('source')) is not str or not row['source'].strip():
            raise SnapshotError('Pointer sumber pada manifest tidak lengkap.')
        if type(row.get('bytes')) is not int or row['bytes']<0 or type(row.get('sha256')) is not str or not re.fullmatch('[0-9a-f]{64}',row['sha256']):
            raise SnapshotError('Ukuran atau hash dalam manifest tidak valid.')
        names.append(row['snapshot'])
    if len(names)!=len(set(names)) or set(names)!=REQUIRED_SNAPSHOTS:
        raise SnapshotError('Daftar snapshot harus lengkap dan tidak berulang.')
    return value
def verify():
    rows=manifest()['files']
    for r in rows:
        p=file(r['snapshot'])
        if not p.is_file() or p.stat().st_size!=r['bytes'] or digest(p)!=r['sha256']:
            raise SnapshotError('Integritas snapshot gagal: '+r['snapshot'])
    return len(rows)
def read_csv(name,required):
    try:frame=pd.read_csv(file(name))
    except (OSError,ValueError,UnicodeError) as exc:raise SnapshotError(name+': CSV tidak tersedia atau tidak dapat dibaca.') from exc
    missing=set(required)-set(frame.columns)
    if missing:raise SnapshotError(name+': kolom wajib hilang: '+', '.join(sorted(missing)))
    return frame
def numeric(frame,columns,name):
    for column in columns:
        try:frame[column]=pd.to_numeric(frame[column],errors='raise')
        except (ValueError,TypeError) as exc:raise SnapshotError(name+': nilai bukan numerik pada '+column) from exc
        if frame[column].dtype==bool or frame[column].dropna().map(lambda v:not math.isfinite(float(v))).any():
            raise SnapshotError(name+': nilai non-finite pada '+column)
    return frame
def explorer():
    forecast=read_csv('forecasts.csv',{'signal_UTC','checkpoint_sha256','year','fold','action','status','reason',
        'forecast_gross_log_return','actual_gross_log_return','entry_time','scheduled_exit','entry_reference','exit_reference','label_status'})
    numeric(forecast,['forecast_gross_log_return','actual_gross_log_return','year','entry_time','scheduled_exit'],'forecasts.csv')
    features=read_csv('features.csv',{'signal_UTC','checkpoint_sha256','stored_forecast','archived_intercept',
        *(f+'_raw_archived' for f in FEATURES),*(f+'_stored_linear_contribution' for f in FEATURES)})
    numeric(features,['stored_forecast','archived_intercept',*(f+'_raw_archived' for f in FEATURES),
        *(f+'_stored_linear_contribution' for f in FEATURES)],'features.csv')
    if forecast['signal_UTC'].duplicated().any() or features['signal_UTC'].duplicated().any():raise ValueError('Duplicate decision key')
    frame=forecast.merge(features,on=['signal_UTC','checkpoint_sha256'],how='left',validate='one_to_one',indicator=True)
    frame['date']=pd.to_datetime(frame['signal_UTC'],utc=True)
    if frame['year'].isna().any() or not frame['date'].dt.year.eq(frame['year']).all():
        raise SnapshotError('Tahun keputusan tidak cocok dengan timestamp UTC.')
    if not ((frame['stored_forecast']-frame['forecast_gross_log_return']).dropna().abs()<1e-12).all():raise ValueError('Forecast binding mismatch')
    return frame.sort_values('date').reset_index(drop=True)
def strategy_scenarios():
    frame=read_csv('strategy_metrics.csv',{'scenario','book','net_return','maximum_drawdown','average_net_exposure','completed_trades_by_F','final_equity_at_F'})
    return numeric(frame,['net_return','maximum_drawdown','average_net_exposure','completed_trades_by_F','final_equity_at_F'],'strategy_metrics.csv')
def strategies(scenario='conservative40'):
    df=strategy_scenarios();selected=df.loc[df.scenario.eq(scenario)].copy()
    if selected.empty or selected.book.duplicated().any() or set(selected.book)!=set(BOOKS):
        raise SnapshotError('Tabel skenario '+str(scenario)+' tidak lengkap atau berulang.')
    return selected
def equity(book):
    if book not in BOOKS:raise ValueError('Unknown book')
    frame=read_csv('equity_'+book+'.csv',{'in_main_window','equity','source_UTC'})
    numeric(frame,['equity'],'equity_'+book+'.csv')
    # Original endpoint F is included. The separate F+1h settlement tail is not.
    frame=frame[frame['in_main_window'].astype(str).str.lower().eq('true')].copy()
    if frame.empty:raise SnapshotError('Tidak ada mark equity yang tersedia di dalam periode utama.')
    frame['date']=pd.to_datetime(frame['source_UTC'],utc=True)
    return frame
def display_return(value,unit):
    if unit not in ('Simple return','Log return'):raise SnapshotError('Satuan return tidak dikenali.')
    if pd.isna(value):return float('nan')
    try:
        raw=float(value)
        if not math.isfinite(raw):raise ValueError('Non-finite')
        result=(math.expm1(raw) if unit=='Simple return' else raw)*100
        if not math.isfinite(result):raise ValueError('Out of range')
        return result
    except (TypeError,ValueError,OverflowError) as exc:raise SnapshotError('Return di luar rentang tampilan; nilai arsip tidak diubah.') from exc

def contribution_table(row):
    """Exact signed components of the archived forecast, not new inference."""
    if row.get('_merge')!='both' or pd.isna(row.get('stored_forecast')):return None
    columns=['archived_intercept',*(f+'_stored_linear_contribution' for f in FEATURES)]
    values=[]
    for column in columns:
        value=row.get(column)
        if value is None or pd.isna(value):raise SnapshotError('Komponen kontribusi tidak lengkap; tidak diganti dengan nol.')
        value=float(value)
        if not math.isfinite(value):raise SnapshotError('Komponen kontribusi non-finite.')
        values.append(value)
    total=math.fsum(values);forecast=float(row['stored_forecast'])
    if not math.isfinite(forecast) or abs(total-forecast)>1e-12:
        raise SnapshotError('Jumlah kontribusi tidak cocok dengan forecast arsip.')
    labels=['Intercept',*FEATURES,'Jumlah komponen','Forecast arsip']
    return pd.DataFrame({'Komponen':labels,'Nilai (pp log)':[f'{v*100:+.8f}' for v in [*values,total,forecast]]})
def research_history():
    rows=[]
    def add(version,model,period,value,limitation,source,field):
        rows.append({'Versi':version,'Model / aturan':model,'Periode evaluasi UTC':period,
                     'Return konservatif':value,'Keterbatasan':limitation,'Snapshot':source,'Field':field})
    name='v0_audited_models_summary.json';v=read_json(name)
    for model,x in v.get('summary',{}).items():
        add('V0',model,v.get('window','N/A'),x.get('conservative_return'),
            'Development yang telah ditinjau; bukan holdout independen. OHLC spot; horizon 4 jam.',name,'summary.'+model+'.conservative_return')
    name='v1_audited_models_summary.json';v=read_json(name)
    for model,x in v.get('economics',{}).items():
        add('V1',model,v.get('development_window','N/A'),x.get('conservative_return'),
            'Futures sebagai informasi untuk trading spot; tidak ada kandidat lolos gerbang. Horizon 4 jam.',name,'economics.'+model+'.conservative_return')
    name='v2_audited_development.json';v=read_json(name)
    for model,x in v.get('decision',{}).get('decisions',{}).items():
        add('V2',model,'2022-01-01 – 2024-10-01',x.get('aggregate_conservative_return'),
            'AggTrades 15 menit / holding 30 menit; jumlah trade kecil. Failed development gate.',name,'decision.decisions.'+model+'.aggregate_conservative_return')
    name='v3_audited_retrospective_development.json';v=read_json(name)
    for model,x in v.get('models',{}).items():
        folds=x.get('folds',[])
        period='N/A pada ringkasan; lihat snapshot fold'
        if folds:
            starts=[f.get('start') for f in folds if f.get('start') is not None]
            ends=[f.get('end') for f in folds if f.get('end') is not None]
            if starts and ends:period=pd.to_datetime(min(starts),unit='ms',utc=True).strftime('%Y-%m-%d')+' – '+pd.to_datetime(max(ends),unit='ms',utc=True).strftime('%Y-%m-%d')
        add('V3',model,period,x.get('aggregate_conservative_return'),'; '.join(v.get('limitations',[])) or 'Retrospektif; provenance dan regime coverage terbatas.',name,'models.'+model+'.aggregate_conservative_return')
    name='v4_v5_corrected_summary.json';v=read_json(name)['periods']['v5_original']['scenarios']['conservative']
    for version,key,label in [('V4','regime_baseline','Deterministic regime · replay periode V5'),('V5','fomc_overlay','Deterministic FOMC overlay · bukan ML')]:
        add(version,label,'2020-01-01 – 2024-10-01',v[key]['net_return'],
            'Pasangan same-period. Risk path tidak lengkap; kalender event historis belum terbukti tersedia secara point-in-time. Bukan konfirmasi alpha.',name,'periods.v5_original.scenarios.conservative.'+key+'.net_return')
    name='v6_audited_data_readiness.json';v=read_json(name)
    add('V6','Cross-sectional · data-readiness audit','Development universe; PnL tidak dihitung',None,
        'Tidak ada PnL valid untuk ditampilkan. '+str(v.get('status','')),name,'pnl_calculated')
    name='v7_audited_development.json';v=read_json(name)
    add('V7',v.get('model','Logistic Regression'),'2022-01-01 – 2024-10-01',v['promotion']['aggregate_conservative_return'],
        'Klasifikasi, bukan regresi H01A. '+ '; '.join(v.get('limitations',[])),name,'promotion.aggregate_conservative_return')
    return pd.DataFrame(rows)
