# CryptoAI Lab — Focused Hardening

Date: **23 November 2026, Asia/Jakarta**. Scope: UI resilience, accessibility alternatives and snapshot error handling within the MVP. No model/strategy experiment, research-source change, collector, OS task, administrator privilege or permission modification.

## Changes

| File | Change and purpose |
|---|---|
|app.py|Always-present labeled **Halaman aplikasi** selector synchronized with the original sidebar. Clearing the selector restores the active page instead of rendering an unrelated fallback page.|
|app.py / lab_data.py|Native HTML contribution table:intercept, four signed contributions, sum and archived forecast. Values stay in pp log with explicit units; CSV download available. Arithmetic is an archive reconciliation, not new inference.|
|lab_data.py|Explicit28-file manifest contract, unique allowlisted names, valid size/hash/source-pointer/schema checks. No path traversal, omission or duplicate entry can silently skip verification.|
|lab_data.py|Readable JSON/CSV schema failures, numeric non-finite/overflow checks, year/UTC consistency, complete strategy-book checks and empty-equity handling.|
|app.py|Data-read error boundary with actionable text, optional technical detail and **Periksa snapshot lagi**. Missing values are not changed to zero/WAIT or used to fabricate a result.|
|app.py|Equity unit moved into label to prevent clipping; Indonesian date abbreviations retain explicit UTC. Top padding avoids the fixed Streamlit header covering the new navigation label.|
|tools/validate_app.py|Added hardening fixtures and UI regression tests. Output-name option retains prior test evidence.|
|README.md|Documents new controls, semantics, test command and residual limitations.|

Palette, original scientific copy/results, strategy thresholds, target/horizon and archived data are unchanged. `PRODUCT.md` legacy schema was not rewritten; init remains a separate optional task.

## Acceptance evidence

- Initial expanded suite:22tests passed. A first visual pass revealed header occlusion and the clearable page-selector edge case. These were fixed in one batch.
- Final suite: **23tests passed,0failures,0errors**,26.60seconds. Results: `hardening_test_results_20261123_final.json`; the initial result file and prior12-test delivery file are retained.
- Coverage includes all six pages offline; both navigation directions; clearing navigation; contribution values and missing components; mismatch rejection; no unit-induced contribution changes; unresolved closeout; error/retry behavior; permission failures; malformed/partial/duplicate/path-traversing manifests; CSV/JSON failures; non-finite/extreme returns; original numeric/equity/negative-verdict/V4–V5 regressions.
- UI tests deny network connections. Only application modules are imported; no `btc_research`, exchange SDK, training or backtest code is imported/executed. Selected28original source files were re-hashed after tests and remain unchanged.
- Browser confirmation:1280×720desktop and375×812mobile emulated viewport. Native table exposed7body rows and native header elements; AX tree includes exact contribution values and reconciliation. **Halaman aplikasi** had a programmatic combobox name and was used to switch to Strategy Comparison without opening the sidebar. The selection synchronized with the original radio navigation. Final desktop screenshot with sidebar open showed **9,841.83** and **Equity akhir (USDT)** fully visible. Mobile label was below the fixed header, and page width equaled viewport375px.
- Two bounded visual passes were used. The viewport override was reset. No screenshot file or full WCAG certification is claimed.
- Bundled detector ran once after the main patch, returning `[]`; it has limited Python/Streamlit coverage. It was not rerun after the final narrow padding/navigation correction. Test/browser evidence applies to the final source.
- Only the exact local MVP launcher process was restarted, under the normal User token (administrator=false), to load changed application modules. No Windows task, service, ACL, system execution policy or research collector was inspected or modified for this task.

## Original audit findings

- **A01 — addressed:** essential contribution numbers now have a native HTML alternative. Full screen-reader use remains untested.
- **A02 — addressed for the observed desktop case:** currency is in the label and the numeric equity fits.
- **A06 — mitigated with an accessible alternate path:** labeled main navigation works with the sidebar closed. The framework's native glyph-only sidebar toggle names remain unchanged; do not claim they were renamed or that all navigation meets WCAG.
- **A03/A04/A05/A07 — not silently expanded into this task:** mobile Plotly modebar layout, shared theme tokens, performance optimization and heading hierarchy remain separate audit findings. Snapshot checks were strengthened, not removed/cached merely to improve a performance score.

Native sidebar behavior can initially show an overlay on a narrow viewport; dismissing it is still a framework control. Physical touch devices, full keyboard/screen-reader traversal,200%zoom,320pxreflow and other engines are not certified. Indonesian is the supported presentation language; no German/RTL translation support is claimed.

## Preservation and delivery

Before editing, app.py, lab_data.py and the test runner were copied to `hardening_20261123_before/`. A29-file hash inventory covers the28snapshot files plus their manifest. Final hash/preservation results and new source hashes are in `HARDENING_MANIFEST_20261123.json`.

The original `DELIVERY_MANIFEST.json`, audit report/JSON, old test results and all research artifacts remain as historical records. The new manifest explicitly distinguishes the four authorized application-file changes from preserved delivery files. No test fixture corrupts production snapshots; temporary copies/mocks are used.

The H01A result remains **ECONOMIC_REQUIREMENTS_NOT_MET**. All contribution display derives from stored archive components. No new forecast, sizing decision, champion, paper session or order was created. No automatic follow-on optimize/adapt/init task is started.
