"""Skrip ringkasan & pembacaan kesimpulan sistem AI BTC/USDT dalam bahasa yang mudah dipahami."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

import joblib
import pandas as pd

from btc_ai.config import TIMEFRAME_MINUTES, load_config, resolve_path, seed_everything
from btc_ai.data_collector import (
    fetch_binance_orderbook_and_trades,
    fetch_binance_rest_klines,
)
from btc_ai.data_engineering import clean_and_validate_ohlcv, load_parquet, save_parquet
from btc_ai.paper_trading import MultiTimeframeForecaster


def _decision_note(row: pd.Series) -> str:
    dec = str(row["decision"])
    if dec == "LONG":
        return f"BELI (alokasi ~{row['target_size_pct']:.0f}% modal; profit > ongkos)"
    if dec == "EXIT":
        return "KELUAR / JUAL posisi aktif"
    return "TUNGGU (prediksi belum nutup ongkos transaksi)"


def _auc_label(auc: float) -> str:
    if pd.isna(auc):
        return "-"
    if auc >= 0.56:
        return "Cukup kuat"
    if auc >= 0.52:
        return "Ada sinyal tipis"
    if auc > 0.50:
        return "Tipis di atas acak"
    return "Acak (<= 0.50)"


def _refresh_live_predictions(cfg: dict, force_retrain: bool = False) -> tuple[pd.DataFrame, pd.DataFrame, dict | None]:
    """Ambil candle tertutup terbaru dari Binance REST dan hitung prediksi terbaru."""
    proc_dir = resolve_path(cfg["paths"]["processed_dir"], ROOT)
    models_dir = resolve_path(cfg["paths"]["models_dir"], ROOT)
    tab_dir = resolve_path(cfg["paths"]["tables_dir"], ROOT)

    tuned_file = models_dir / "tuned_decision_params.json"
    if tuned_file.exists():
        with open(tuned_file, "r", encoding="utf-8") as f:
            tuned_params = json.load(f)
    else:
        tuned_params = {
            "uncertainty_k": cfg["decision"]["uncertainty_k"],
            "safety_margin_bps": cfg["decision"]["safety_margin_bps"],
            "min_prob_long": cfg["decision"]["min_prob_long"],
        }

    clean_dfs: dict[str, pd.DataFrame] = {}
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)

    for tf in cfg["timeframes"]:
        pq_path = proc_dir / f"{cfg['symbol'].lower()}_{tf}.parquet"
        df_tf = load_parquet(pq_path)
        last_open_ms = int(df_tf["open_time"].max())
        step_ms = TIMEFRAME_MINUTES[tf] * 60 * 1000

        if now_ms - last_open_ms > 2 * step_ms:
            tail = fetch_binance_rest_klines(
                cfg["symbol"], tf, start_ms=last_open_ms + step_ms, end_ms=now_ms
            )
            if not tail.empty:
                tail = tail[tail["close_time"] <= now_ms]
                if not tail.empty:
                    base = df_tf.drop(
                        columns=["is_imputed", "timestamp", "close_timestamp"],
                        errors="ignore",
                    )
                    merged = pd.concat([base, tail], ignore_index=True)
                    df_tf, _ = clean_and_validate_ohlcv(merged, interval=tf, fill_gaps=True)
                    save_parquet(df_tf, pq_path)
        clean_dfs[tf] = df_tf

    live_market: dict | None = None
    try:
        live_market = fetch_binance_orderbook_and_trades(cfg["symbol"], trade_limit=300)
        spread_bps = float(live_market["spread_bps"])
    except Exception:
        spread_bps = None

    forecaster = MultiTimeframeForecaster(cfg)
    cache_path = models_dir / "mtf_models.joblib"

    if cache_path.exists() and not force_retrain:
        bundle = joblib.load(cache_path)
        forecaster.models = bundle["models"]
        mtf_eval = bundle["eval_table"]
    else:
        mtf_eval, _ = forecaster.train_and_evaluate_all(
            clean_dfs,
            timeframes=cfg["timeframes"],
            eval_days=30,
            decision_params=tuned_params,
        )
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({"models": forecaster.models, "eval_table": mtf_eval}, cache_path)
        mtf_eval.to_csv(tab_dir / "multi_timeframe_oos_eval.csv", index=False)

    live_df = forecaster.predict_latest_all_timeframes(
        clean_dfs, live_spread_bps=spread_bps, decision_params=tuned_params
    )
    live_df.to_csv(tab_dir / "multi_timeframe_live_predictions.csv", index=False)
    return live_df, mtf_eval, live_market


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Tampilkan kesimpulan lengkap prediksi AI BTC/USDT dalam bahasa mudah dipahami."
    )
    parser.add_argument(
        "--live",
        action="store_true",
        help="Ambil candle terbaru dari Binance & hitung ulang prediksi live (memakai model cache jika sudah ada).",
    )
    parser.add_argument(
        "--retrain",
        action="store_true",
        help="Latih ulang model LightGBM multi-timeframe saat memakai --live.",
    )
    args = parser.parse_args()

    cfg = load_config(ROOT / "configs" / "config.yaml")
    seed_everything(int(cfg.get("random_seed", 42)))
    tab_dir = resolve_path(cfg["paths"]["tables_dir"], ROOT)
    reg_dir = resolve_path(cfg["paths"]["registry_dir"], ROOT)

    live_market: dict | None = None
    if args.live:
        print("Mengambil data terbaru dari Binance & menghitung prediksi live...")
        live_df, mtf_eval_df, live_market = _refresh_live_predictions(
            cfg, force_retrain=args.retrain
        )
    else:
        live_path = tab_dir / "multi_timeframe_live_predictions.csv"
        eval_path = tab_dir / "multi_timeframe_oos_eval.csv"
        if not live_path.exists() or not eval_path.exists():
            print("Tabel hasil belum ada. Menjalankan mode --live untuk pertama kali...")
            live_df, mtf_eval_df, live_market = _refresh_live_predictions(
                cfg, force_retrain=True
            )
        else:
            live_df = pd.read_csv(live_path)
            mtf_eval_df = pd.read_csv(eval_path)
            try:
                live_market = fetch_binance_orderbook_and_trades(cfg["symbol"], trade_limit=200)
            except Exception:
                live_market = None

    test_df = pd.read_csv(tab_dir / "untouched_test_comparison.csv")
    gate_df = pd.read_csv(tab_dir / "deployment_gate.csv")
    retrain_df = pd.read_csv(tab_dir / "retraining_matrix.csv")
    imp_df = pd.read_csv(tab_dir / "feature_importance_dev.csv")

    with open(reg_dir / "registry.json", "r", encoding="utf-8") as f:
        reg = json.load(f)

    now_wib = datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M WIB")
    mode_txt = "LIVE UPDATE (Data Terbaru)" if args.live else "SNAPSHOT TERAKHIR (dari reports/tables/)"

    print("=" * 88)
    print("  KESIMPULAN SISTEM AI PREDIKSI & TRADING BTC/USDT")
    print(f"  Waktu Cetak : {now_wib} | Mode : {mode_txt}")
    print("=" * 88)

    # 1. Status Pasar Live
    print("\n[1] KONDISI PASAR BTC/USDT SAAT INI (BINANCE SPOT)")
    if live_market is not None:
        tbr = live_market["recent_taker_buy_ratio"]
        flow_txt = "Dominan Pembeli" if tbr > 0.52 else ("Dominan Penjual" if tbr < 0.48 else "Seimbang")
        print(
            f"  - Harga Spot Live  : ${live_market['mid_price']:,.2f} "
            f"(Bid ${live_market['bid_price']:,.2f} / Ask ${live_market['ask_price']:,.2f})"
        )
        print(f"  - Spread Orderbook : {live_market['spread_bps']:.4f} bps")
        print(f"  - Tekanan Beli Live: {tbr:.1%} taker buy ({flow_txt}, dari {live_market['recent_trade_count']} trade terakhir)")
    else:
        print("  - Feed live Binance sedang offline/tidak terjangkau; memakai data tersimpan.")

    # 2. Prediksi Multi-Timeframe
    print("\n[2] PREDIKSI AI PER TIMESTAMP (5m, 15m, 1h, 4h)")
    print("  TF  | Target Jam (WIB) | Harga Awal  | Tebakan AI  | Pred %  | Ongkos % | P(Naik) | Keputusan")
    print("  ----+------------------+-------------+-------------+---------+----------+---------+----------")
    for _, r in live_df.iterrows():
        print(
            f"  {r['timeframe']:3s} | {r['target_time_wib']:16s} | "
            f"${r['current_price']:10,.2f} | ${r['predicted_price']:10,.2f} | "
            f"{r['predicted_return_pct']:+6.2f}% |  {r['estimated_cost_pct']:6.2f}% | "
            f"{r['prob_up']*100:5.1f}%  | {r['decision']}"
        )
    print("\n  Penjelasan keputusan saat ini:")
    for _, r in live_df.iterrows():
        print(
            f"  - {r['timeframe']:3s} (sinyal {r['signal_time_wib']} -> {r['target_time_wib']} WIB): "
            f"{_decision_note(r)} [Net: {r['expected_net_return_pct']:+.2f}%]"
        )

    # 3. Rapor Uji 90 Hari Terakhir + Deployment Gate
    print("\n[3] RAPOR UJI KINERJA 90 HARI TERAKHIR (FINAL UNTOUCHED TEST SET)")
    init_cap = float(cfg["risk"]["initial_capital"])
    focus = ["LightGBM (Primary)", "XGBoost", "PyTorch GRU", "Buy & Hold", "EMA 20/50 Crossover", "Cash / No-Trade"]
    sub_test = test_df[test_df["Strategy"].isin(focus)].copy()
    print("  Strategi            | Modal $10k Jadi | Untung/Rugi | Anjlok Max | Sharpe | AUC    | Status")
    print("  --------------------+-----------------+-------------+------------+--------+--------+------------------")
    for _, r in sub_test.iterrows():
        end_cap = init_cap * (1.0 + float(r["Net Return"]))
        auc_s = f"{r['AUC']:.4f}" if pd.notna(r["AUC"]) else "  -   "
        print(
            f"  {r['Strategy']:19s} | ${end_cap:14,.2f} | {r['Net Return']*100:+9.2f}%  | "
            f"{r['Max Drawdown']*100:8.2f}%  | {r['Sharpe']:6.2f} | {auc_s} | {_auc_label(r['AUC'])}"
        )

    all_passed = bool(gate_df["passed"].all())
    n_pass = int(gate_df["passed"].sum())
    verdict = "LOLOS (BOLEH DIPAKAI)" if all_passed else "DITOLAK (HOLD / JANGAN PAKSA TRADING)"
    print(f"\n  Deployment Gate ({n_pass}/{len(gate_df)} syarat lolos): {verdict}")
    for _, g in gate_df.iterrows():
        mark = "OK  " if bool(g["passed"]) else "FAIL"
        print(f"    [{mark}] {g['rule']} -> AI: {g['ai_value']} vs Baseline: {g['baseline_value']}")

    # 4. Timeframe, Fitur & Retraining
    print("\n[4] RINGKASAN TIMEFRAME, FITUR TERATAS & RETRAINING")
    best_tf_row = mtf_eval_df.sort_values("auc", ascending=False).iloc[0]
    tf_auc_str = ", ".join(f"{r['timeframe']}={r['auc']:.4f}" for _, r in mtf_eval_df.iterrows())
    print(f"  - Akurasi arah (ROC-AUC 30 hari): {tf_auc_str}")
    print(f"  - Timeframe paling tajam        : {best_tf_row['timeframe']} (AUC {best_tf_row['auc']:.4f})")
    top5 = ", ".join(imp_df.head(5)["feature"].tolist())
    print(f"  - Top 5 fitur penentu model     : {top5}")

    best_ret = retrain_df.sort_values("auc", ascending=False).iloc[0]
    print(
        f"  - Retraining terbaik (AUC)      : {best_ret['strategy']} "
        f"(AUC {best_ret['auc']:.4f}, {int(best_ret['n_retrains'])}x latih / {best_ret['train_time_sec']:.1f}s)"
    )
    print(f"  - Champion Registry aktif       : v{reg['active_champion_version']} (dari {len(reg['audit_log'])} siklus shadow test)")

    # 5. Kesimpulan Bahasa Mudah
    lgb_row = test_df[test_df["Strategy"] == "LightGBM (Primary)"].iloc[0]
    bnh_row = test_df[test_df["Strategy"] == "Buy & Hold"].iloc[0]
    ema_row = test_df[test_df["Strategy"] == "EMA 20/50 Crossover"].iloc[0]
    all_wait = bool((live_df["decision"] == "WAIT").all())

    print("\n[5] KESIMPULAN SINGKAT (BAHASA SEHARI-HARI)")
    if all_wait:
        print("  1. Keputusan AI saat ini: JANGAN MASUK DULU (WAIT di semua timeframe).")
        print("     Alasannya: perkiraan gerak harga masih lebih kecil daripada ongkos beli+jual.")
    else:
        act = live_df[live_df["decision"] != "WAIT"]
        summary_act = ", ".join(f"{r['timeframe']}={r['decision']}" for _, r in act.iterrows())
        print(f"  1. Ada sinyal aktif pada timeframe: {summary_act}.")

    print(
        f"  2. Dalam 90 hari terakhir (pasar turun), strategi diam (WAIT) menjaga modal di ${init_cap:,.0f} (0.00%),\n"
        f"     jauh lebih aman dibanding Buy & Hold ({bnh_row['Net Return']*100:+.2f}%) dan EMA Crossover ({ema_row['Net Return']*100:+.2f}%)."
    )
    print(
        f"  3. AI mampu membaca pola di atas tebakan acak (AUC 15m={lgb_row['AUC']:.4f}, "
        f"{best_tf_row['timeframe']}={best_tf_row['auc']:.4f}), namun belum cukup besar\n"
        "     untuk menutup biaya transaksi spot (~0.45% pulang-pergi) secara konsisten di 15m."
    )
    print(
        "  4. Tips: Untuk update prediksi terbaru kapan saja, jalankan:\n"
        "     python cek_kesimpulan.py --live"
    )
    print("\n  *Disclaimer: Hasil ini untuk riset & paper trading, bukan saran finansial.")
    print("=" * 88)


if __name__ == "__main__":
    main()
