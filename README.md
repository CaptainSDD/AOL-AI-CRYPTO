# CryptoAI Lab

**An Explainable AI-Based Bitcoin Trading Strategy Evaluation System**  
BINUS COMP6892051 Artificial Intelligence AoL — technical MVP.

Six offline pages explore already-trained H01A Ridge predictions, archived feature contributions, original evaluation metrics, eight strategy books, V0–V7 history and ethical AI. **No training, new forecasts, backtests, exchange connection, collector, paper account or orders.** H01A remains `ECONOMIC_REQUIREMENTS_NOT_MET`.

## Run on this Windows machine

Double-click `run_app.cmd`, then open **http://127.0.0.1:8501**. The launcher prefers the application's `.venv`; otherwise it uses the already available `D:\Anaconda\python.exe` environment (Streamlit1.51.0, Pandas2.3.3, Plotly6.3.0). It does not install anything or request administrator rights. Keep its terminal open; Ctrl+C stops only the app.

PowerShell alternative:

```powershell
Set-Location -LiteralPath 'D:\AOL AI\cryptoai_lab_aol'
& 'D:\Anaconda\python.exe' -I -S -B .\launch.py
```

`launch.py` uses explicit environment/app paths and disables automatic site startup hooks. It never adds `D:\AOL AI\src` to imports. The server binds localhost only, telemetry and filesystem watching are disabled. No Windows task/service/power settings are installed or changed.

## Portable project environment

If dependencies are unavailable, create a **new project-only** environment using a trusted Python installation. No global installation or execution-policy changes:

```powershell
Set-Location -LiteralPath 'D:\AOL AI\cryptoai_lab_aol'
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -I -S -B launch.py
```

These install commands are instructions, not actions performed by this delivery. Initial package installation needs internet; ordinary app use requires no Binance connection. Do not install into a research environment or run as administrator.

## Data and acceptance

- `data/`:28 byte-identical CSV/JSON/Markdown snapshots (~17.4MB decimal), each with original source path, size and SHA-256 in `snapshot_manifest.json`.
- Explorer:92 decisions,91 archived forecast/label pairs, one administrative closeout kept N/A.
- Strategy default:conservative40, initial10,000USDT, [2024-10-01,2026-10-01], official hourly marks through F. Graphs do not simulate trades.
- `validation/test_results.json`:focused reconciliation, offline six-page rendering and interaction tests; selected original source hashes checked again.

Run only the **new application tests**:

```powershell
& 'D:\Anaconda\python.exe' -I -S -B .\tools\validate_app.py
```

The snapshot exporter is new code, not a legacy research runner. It refuses overwriting a sealed snapshot. Do not rerun research scripts to refresh this presentation. The app fails closed if a snapshot's bytes/hash disagree with its local manifest; that manifest is not an independently signed archive.

## Academic responsibilities

Read USER_MANUAL, MODEL_EXPLANATION, DATA_SOURCES and DEMO_GUIDE. REPORT_OUTLINE is a student-written PKM-style framework, not a completed academic report. Fill CONTRIBUTIONS_TEMPLATE and AI_USE_DECLARATION_TEMPLATE truthfully. The50% AI-use cap and course requirements are supplied in the user brief and must be checked with the lecturer; this delivery cannot certify compliance.

No new inference/upload endpoint, online confidence score, independent holdout claim, or executable-fill evidence is provided. Missing data remain missing. This is a working evidence-exploration MVP backed by a historical AI model; it is not a newly trained trading system.

## Hardening — 23 November 2026

Use **Halaman aplikasi**, the labeled selector above the page, when the sidebar is closed. It stays synchronized with sidebar navigation. Explorer now has an HTML table/download of exact signed feature contributions, intercept, their sum and the original saved forecast. Contributions remain in pp log even when the return chart displays simple return; no prediction is regenerated. Empty closeouts remain N/A.

Malformed/incomplete snapshot manifests, missing CSV columns, invalid numeric ranges and data read failures now display an error with **Periksa snapshot lagi** instead of silently substituting values. Restore only a verified application snapshot; never edit original research to satisfy an error. The final-equity card puts USDT in its label, and date labels use Indonesian month abbreviations with explicit UTC.

Additional acceptance: **23 tests passed**, stored separately in `validation/hardening_test_results_20261123_final.json`. To retain the original delivery test evidence, use a new output name:

```powershell
& 'D:\Anaconda\python.exe' -I -S -B .\tools\validate_app.py --output-name my_hardening_check.json
```

See `validation/HARDENING_REPORT_20261123.md`. The original delivery/audit reports remain historical evidence; the new hardening manifest records approved source changes. Native sidebar icon labels and the previously audited mobile Plotly toolbar are not claimed fully remediated. Full screen-reader/physical touch certification is still outside these focused tests.

## Responsive adaptation — 23 November 2026

KPI cards use four columns on wide screens and two on narrower screens. Plotly controls wrap into a reserved band with 44 × 44 px buttons; titles and complete native legends have separate space. Scroll-wheel zoom is disabled to preserve page scrolling. Existing archived values and evaluation conclusions are unchanged.

The subsequent adaptation closes the toolbar sizing/layout issue above within the inspected browser viewports. Physical mobile touch and screen-reader behavior remain unverified. Final focused acceptance: **26 tests passed**; see `validation/ADAPT_REPORT_20261123.md` and `validation/adapt_test_results_20261123_final.json`.

## Whole-dashboard polish — 23 November 2026

Page titles now precede snapshot metadata; shared headings, paragraph measure, captions, tab spacing and control states have consistent styling. Plotly uses Streamlit's bundled Source Sans font with larger native legend text. Archived content and results remain unchanged. **26 tests passed** after this presentation-only update; details and limits: `validation/POLISH_REPORT_20261123.md`.

## GitHub scope

This repository contains only the CryptoAI Lab AoL MVP: application source, dependencies, configuration, documentation, selected validation evidence and 29 frozen snapshot/manifest files (approximately 16.6 MiB). It excludes the full research workspace, raw market archives, databases, operational collector scripts, logs, local environments and validation backups. `.gitignore` uses an allowlist; review newly permitted files before committing.

Snapshot `source` paths identify the original developer-machine provenance. The app verifies local snapshot hashes and does not require those original paths to run. The separate `tools/validate_app.py` preservation check additionally requires those original files; a fresh clone alone cannot independently verify them. Archived test results describe the original developer-machine run. Historical delivery manifests describe earlier delivery states, not current source hashes after documented UI refinements.

The existing GitHub Apache-2.0 LICENSE is retained. It does not independently establish redistribution rights for upstream exchange data; source attribution remains in DATA_SOURCES.md. Contribution and AI-use templates must be filled truthfully by the students before submission.
