"""Focused app/snapshot acceptance only. No training or strategy execution."""
from pathlib import Path
import sys,os,unittest,json,math,hashlib,socket,time,ast,tempfile,copy,argparse
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
executable=Path(sys.executable).resolve()
env_root=executable.parent.parent if executable.parent.name.lower()=='scripts' else executable.parent
sys.path[:0]=[str(ROOT),str(env_root/'Lib/site-packages')]
os.chdir(ROOT);os.environ['STREAMLIT_BROWSER_GATHER_USAGE_STATS']='false'
import pandas as pd
import lab_data as data
import charts

class DataAcceptance(unittest.TestCase):
    def test_snapshot_hashes(self):self.assertEqual(data.verify(),28)
    def test_coverage_and_missing_are_not_zero(self):
        x=data.explorer();self.assertEqual(len(x),92);self.assertEqual(x.forecast_gross_log_return.notna().sum(),91)
        missing=x[x.forecast_gross_log_return.isna()];self.assertEqual(len(missing),1)
        self.assertTrue(missing.action.isna().all());self.assertTrue(missing.actual_gross_log_return.isna().all())
        self.assertEqual(missing.reason.iloc[0],'ADMINISTRATIVE_CLOSEOUT')
    def test_feature_binding_and_archived_decomposition(self):
        x=data.explorer().dropna(subset=['stored_forecast'])
        self.assertEqual(len(x),91)
        contribution=x[[f+'_stored_linear_contribution' for f in data.FEATURES]].sum(axis=1)
        self.assertLess((x.archived_intercept+contribution-x.stored_forecast).abs().max(),1e-12)
        self.assertTrue(x[[f+'_raw_archived' for f in data.FEATURES]].notna().all().all())
    def test_archived_predictive_numbers_reconcile(self):
        x=data.explorer().dropna(subset=['forecast_gross_log_return','actual_gross_log_return'])
        p=x.forecast_gross_log_return;y=x.actual_gross_log_return;r=data.read_json('predictive_metrics.json')['Ridge']
        self.assertAlmostEqual(p.corr(y),r['Pearson'],12)
        self.assertAlmostEqual(p.rank().corr(y.rank()),r['Spearman'],12)
        self.assertAlmostEqual((p-y).abs().mean(),r['MAE'],12)
        self.assertAlmostEqual(((p-y)**2).mean(),r['MSE'],12)
        self.assertAlmostEqual(((p>0)==(y>0)).mean(),r['directional_accuracy_nonzero'],12)
    def test_all_eight_archived_equity_endpoints_and_hourly_drawdown(self):
        metrics=data.strategies()
        for book in data.BOOKS:
            with self.subTest(book=book):
                e=data.equity(book);m=metrics[metrics.book.eq(book)].iloc[0]
                self.assertAlmostEqual(e.equity.iloc[0],10000,8)
                self.assertAlmostEqual(e.equity.iloc[-1],m.final_equity_at_F,7)
                self.assertAlmostEqual(e.equity.iloc[-1]/10000-1,m.net_return,12)
                self.assertAlmostEqual(-(e.equity/e.equity.cummax()-1).min(),m.maximum_drawdown,10)
                self.assertEqual(e.date.iloc[-1],pd.Timestamp('2026-10-01T00:00:00Z'))
    def test_negative_scientific_verdict_unchanged(self):
        v=data.read_json('verdict.json');self.assertEqual(v['classification'],'ECONOMIC_REQUIREMENTS_NOT_MET')
        self.assertAlmostEqual(v['conservative_primary']['net_return'],-0.015816987346310984,12)
        self.assertEqual(v['completed_primary_trades'],63)
    def test_v5_always_has_same_period_v4_and_v6_not_zero(self):
        h=data.research_history();v4=h[h.Versi.eq('V4')].iloc[0];v5=h[h.Versi.eq('V5')].iloc[0]
        self.assertEqual(v4['Periode evaluasi UTC'],v5['Periode evaluasi UTC'])
        self.assertAlmostEqual(v5['Return konservatif'],1.4989928188905024,12)
        self.assertAlmostEqual(v4['Return konservatif'],1.7462585588896649,12)
        self.assertTrue(h[h.Versi.eq('V6')]['Return konservatif'].isna().all())
        self.assertEqual(set(h.Versi),{f'V{i}' for i in range(8)})
    def test_chart_alignment_units_and_no_fake_rows(self):
        x=data.explorer();fig=charts.prediction_line(x,'Log return')
        self.assertEqual(len(fig.data[0].x),92);self.assertTrue(pd.isna(fig.data[0].y[-1]))
        self.assertAlmostEqual(data.display_return(.1,'Simple return'),math.expm1(.1)*100)
        self.assertTrue(math.isnan(data.display_return(float('nan'),'Simple return')))
    def test_runtime_never_imports_research_or_exchange_packages(self):
        for name in ('app.py','lab_data.py','charts.py','launch.py'):
            tree=ast.parse((ROOT/name).read_text())
            for node in ast.walk(tree):
                if isinstance(node,ast.Import):names=[n.name for n in node.names]
                elif isinstance(node,ast.ImportFrom):names=[node.module or '']
                else:continue
                self.assertFalse(any(n.startswith(('btc_research','ccxt','binance')) for n in names))

class HardeningAcceptance(unittest.TestCase):
    def test_manifest_rejects_missing_duplicate_unsafe_or_malformed_entries(self):
        baseline=data.manifest();cases=[]
        for change in ('empty','missing','duplicate','path','hash','size','source','schema'):
            m=copy.deepcopy(baseline)
            if change=='empty':m['files']=[]
            elif change=='missing':m['files'].pop()
            elif change=='duplicate':m['files'].append(copy.deepcopy(m['files'][0]))
            elif change=='path':m['files'][0]['snapshot']='../outside.csv'
            elif change=='hash':m['files'][0]['sha256']='not-a-hash'
            elif change=='size':m['files'][0]['bytes']=True
            elif change=='source':m['files'][0].pop('source')
            else:m['schema']=True
            cases.append((change,m))
        with tempfile.TemporaryDirectory(dir=ROOT/'validation',prefix='harden_fixture_') as temp:
            folder=Path(temp)
            with patch.object(data,'DATA',folder):
                for label,m in cases:
                    with self.subTest(case=label):
                        (folder/'snapshot_manifest.json').write_text(json.dumps(m),encoding='utf-8')
                        with self.assertRaises(data.SnapshotError):data.manifest()
    def test_corrupted_snapshot_fails_closed(self):
        with patch.object(data,'digest',return_value='0'*64):
            with self.assertRaises(data.SnapshotError):data.verify()
    def test_csv_missing_columns_and_parser_error_are_readable(self):
        with patch.object(data.pd,'read_csv',return_value=pd.DataFrame({'signal_UTC':[]})):
            with self.assertRaises(data.SnapshotError):data.explorer()
        with patch.object(data.pd,'read_csv',side_effect=pd.errors.ParserError('fixture malformed CSV')):
            with self.assertRaises(data.SnapshotError):data.explorer()
    def test_metrics_json_missing_fields_or_wrong_root_is_rejected(self):
        with tempfile.TemporaryDirectory(dir=ROOT/'validation',prefix='harden_fixture_') as temp:
            folder=Path(temp)
            with patch.object(data,'DATA',folder):
                for content in ('[]','{}','{broken json'):
                    (folder/'predictive_metrics.json').write_text(content,encoding='utf-8')
                    with self.assertRaises(data.SnapshotError):data.read_json('predictive_metrics.json')
    def test_contribution_table_exact_values_and_no_new_inference(self):
        frame=data.explorer();row=frame.iloc[0];table=data.contribution_table(row)
        self.assertEqual(table.Komponen.tolist(),['Intercept',*data.FEATURES,'Jumlah komponen','Forecast arsip'])
        for feature in data.FEATURES:
            actual=float(table.loc[table.Komponen.eq(feature),'Nilai (pp log)'].iloc[0])
            self.assertAlmostEqual(actual,row[feature+'_stored_linear_contribution']*100,7)
        self.assertIsNone(data.contribution_table(frame.iloc[-1]))
        broken=row.copy();broken[data.FEATURES[0]+'_stored_linear_contribution']=float('nan')
        with self.assertRaises(data.SnapshotError):data.contribution_table(broken)
        broken=row.copy();broken['archived_intercept']+=1
        with self.assertRaises(data.SnapshotError):data.contribution_table(broken)
    def test_extreme_numeric_display_and_missing_semantics(self):
        for value in (float('inf'),float('-inf'),'not numeric',10000):
            with self.subTest(value=value):
                with self.assertRaises(data.SnapshotError):data.display_return(value,'Simple return')
        self.assertTrue(math.isnan(data.display_return(None,'Simple return')))
        with self.assertRaises(data.SnapshotError):data.display_return(.1,'unknown unit')

class AdaptAcceptance(unittest.TestCase):
    def test_hourly_layout_preserves_every_archived_trace(self):
        frames={book:data.equity(book) for book in data.BOOKS}
        fig=charts.equity_curves(frames,'Hourly')
        self.assertEqual([t.name for t in fig.data],list(data.BOOKS.values()))
        for trace,(book,frame) in zip(fig.data,frames.items()):
            with self.subTest(book=book):
                self.assertEqual(pd.to_datetime(trace.x,utc=True).tolist(),frame.date.tolist())
                self.assertEqual(list(trace.y),frame.equity.tolist())
    def test_titles_toolbar_and_legend_have_reserved_bands(self):
        row=data.explorer().iloc[0]
        candidates=[charts.prediction_line(data.explorer(),'Log return'),charts.scatter(data.explorer(),'Simple return'),
                    charts.contributions(row),charts.paired_v5(1.7462585588896649,1.4989928188905024),
                    charts.equity_curves({book:data.equity(book) for book in data.BOOKS},'Hourly')]
        for figure in candidates:
            with self.subTest(title=figure.layout.meta['presentation_title']):
                self.assertTrue(all(len(line)<=30 for line in figure.layout.title.text.split('<br>')))
                self.assertGreaterEqual(figure.layout.margin.t,160)
                self.assertLess(figure.layout.legend.y,0)
                self.assertEqual(figure.layout.legend.xref,'container')
                self.assertGreaterEqual(figure.layout.height-figure.layout.margin.t-figure.layout.margin.b,150)
    def test_daily_display_keeps_first_last_and_risk_series(self):
        frame=data.equity('primary')
        for mode in ('Equity','Drawdown'):
            fig=charts.equity_curves({'primary':frame},'Harian',mode)
            trace=fig.data[0]
            self.assertEqual(pd.Timestamp(trace.x[0]),frame.date.iloc[0])
            self.assertEqual(pd.Timestamp(trace.x[-1]),frame.date.iloc[-1])
            expected=frame.equity if mode=='Equity' else (frame.equity/frame.equity.cummax()-1)*100
            self.assertAlmostEqual(trace.y[0],expected.iloc[0],10)
            self.assertAlmostEqual(trace.y[-1],expected.iloc[-1],10)

class UIAcceptance(unittest.TestCase):
    def setUp(self):
        self.original=socket.socket.connect
        def denied(*a,**k):raise AssertionError('External network forbidden in MVP fixture acceptance')
        socket.socket.connect=denied
    def tearDown(self):socket.socket.connect=self.original
    def app(self):
        from streamlit.testing.v1 import AppTest
        return AppTest.from_file(str(ROOT/'app.py'),default_timeout=60).run()
    def clean(self,app):self.assertFalse(list(app.exception),str(list(app.exception)))
    def test_all_six_pages_render_offline(self):
        app=self.app();self.clean(app)
        pages=app.sidebar.radio[0].options
        self.assertEqual(len(pages),6)
        for page in pages:
            with self.subTest(page=page):app.sidebar.radio[0].set_value(page).run();self.clean(app)
    def test_explorer_filters_closeout_and_return_unit(self):
        app=self.app();app.selectbox(key='unit').set_value('Simple return').run();self.clean(app)
        app.selectbox(key='action').set_value('N/A / closeout').run();self.clean(app)
        self.assertEqual(app.metric[0].value,'N/A');self.assertEqual(app.metric[3].value,'N/A')
        app.selectbox(key='year').set_value('2024').run();self.clean(app)
        self.assertTrue(any('Tidak ada keputusan' in e.value for e in app.info))
    def test_strategy_chart_filters_and_empty_selection(self):
        app=self.app();app.sidebar.radio[0].set_value('Strategy Comparison').run();self.clean(app)
        app.multiselect(key='books').set_value(['primary','buy_hold','cash']).run();self.clean(app)
        app.radio(key='curve_mode').set_value('Drawdown').run();self.clean(app)
        app.radio(key='resolution').set_value('Hourly').run();self.clean(app)
        app.multiselect(key='books').set_value([]).run();self.clean(app)
        self.assertTrue(any('Pilih minimal' in e.value for e in app.info))
    def test_labeled_primary_navigation_syncs_both_directions(self):
        app=self.app()
        app.selectbox(key='accessible_page').set_value('Strategy Comparison').run();self.clean(app)
        self.assertEqual(app.sidebar.radio[0].value,'Strategy Comparison')
        app.sidebar.radio[0].set_value('AI Model Evaluation').run();self.clean(app)
        self.assertEqual(app.selectbox(key='accessible_page').value,'AI Model Evaluation')
    def test_clearing_primary_navigation_preserves_active_page(self):
        app=self.app()
        app.selectbox(key='accessible_page').set_value('Strategy Comparison').run();self.clean(app)
        app.selectbox(key='accessible_page').set_value(None).run();self.clean(app)
        self.assertEqual(app.selectbox(key='accessible_page').value,'Strategy Comparison')
        self.assertEqual(app.sidebar.radio[0].value,'Strategy Comparison')
        self.assertEqual(app.metric[0].label,'Net return H01A')
    def test_accessible_contribution_table_and_units_remain_archived(self):
        app=self.app();self.clean(app)
        original=app.table[0].value.copy()
        self.assertEqual(original.Komponen.tolist(),['Intercept',*data.FEATURES,'Jumlah komponen','Forecast arsip'])
        app.selectbox(key='unit').set_value('Simple return').run();self.clean(app)
        pd.testing.assert_frame_equal(original,app.table[0].value)
        app.selectbox(key='action').set_value('N/A / closeout').run();self.clean(app)
        self.assertEqual(len(app.table),0)
        self.assertTrue(any('rincian kontribusi tidak tersedia' in e.value for e in app.info))
    def test_read_failure_has_recovery_without_traceback_or_imputed_values(self):
        app=self.app()
        with patch.object(data,'verify',side_effect=data.SnapshotError('fixture missing snapshot')):
            app.run();self.clean(app)
            self.assertTrue(any('Data tidak dapat ditampilkan' in e.value for e in app.error))
            self.assertEqual(app.button(key='retry_snapshot').label,'Periksa snapshot lagi')
            self.assertEqual(len(app.metric),0)
        app.button(key='retry_snapshot').click().run();self.clean(app)
        self.assertEqual(len(app.metric),4)
    def test_page_reader_failure_is_guarded(self):
        app=self.app()
        with patch.object(data,'explorer',side_effect=PermissionError('fixture permission denied')):
            app.run();self.clean(app)
            self.assertTrue(len(app.error)>0)
            self.assertEqual(len(app.metric),0)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output-name',default='test_results.json');args=parser.parse_args()
    if Path(args.output_name).name!=args.output_name or not args.output_name.endswith('.json'):raise SystemExit('Output must be a JSON basename')
    start=time.perf_counter();suite=unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    preservation=[]
    for r in data.manifest()['files']:
        source=Path(r['source']);preservation.append({'source':str(source),'sha256_matches':data.digest(source)==r['sha256']})
    out={'tests_run':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),
         'elapsed_seconds':time.perf_counter()-start,'sources_checked':len(preservation),
         'all_selected_sources_unchanged':all(p['sha256_matches'] for p in preservation),
         'source_checks':preservation,'network_disabled_in_ui_tests':True,
         'legacy_modules_imported':any(n=='btc_research' or n.startswith('btc_research.') for n in sys.modules),
         'new_training':False,'new_backtest':False}
    folder=ROOT/'validation';folder.mkdir(exist_ok=True)
    (folder/args.output_name).write_text(json.dumps(out,indent=2),encoding='utf-8')
    sys.exit(0 if result.wasSuccessful() and out['all_selected_sources_unchanged'] and not out['legacy_modules_imported'] else 1)
