# CryptoAI Lab — responsive adaptation

Date: 23 November 2026. Scope: existing local MVP interface. Verdict: ADAPT IMPLEMENTED; focused desktop/mobile checks passed, physical-device accessibility remains unverified.

## Changes

- `app.py`: responsive four/two-column KPI grid, automatic initial sidebar behavior, 44 × 44 px Plotly toolbar targets, wrapped toolbar groups, mobile control minimum sizes, responsive chart configuration with scroll-wheel zoom disabled.
- `charts.py`: separate title, toolbar, data and vertical native-legend bands. Titles wrap while retaining full wording; all trace names and native interactions remain available. Taller charts reserve room rather than dropping traces. The final visual correction moves titles inside the chart viewport.
- `tools/validate_app.py`: three additional acceptance tests verify exact hourly traces for all eight books, daily endpoints/drawdown, and reserved chart bands. No changes to calculations in the research pipeline.
- README documents these display adaptations. Palette, archived predictions, filters, missing-value semantics and scientific verdicts remain unchanged.

## Verification

Final run: **26 tests, zero failures/errors**, 18.73 seconds; see `adapt_test_results_20261123_final.json`. The original 23 hardening/data/UI tests remain included. All six pages render with networking denied in the test harness. All 28 selected original research source hashes match their snapshot provenance.

Browser checks used the localhost app in the in-app browser. Viewport widths inspected: 320, 375, 768 and 1280 px. At 320 px the document width was exactly 320 px, KPI cells were 131 px in two columns. At desktop 1280 px with sidebar expanded, four KPI cells were 201.5 px each. At 375 px all eight visible Plotly toolbar buttons measured 44 × 44 px. Native legend text remains smaller than these toolbar targets.

After the final fix, mobile prediction title occupied chart-relative y=8.73–53.49 px; contribution title y=4.17–48.93 px. Toolbar starts at y=56 px: no title clipping or overlap in these measured views. Desktop Strategy Comparison was inspected with all eight books selected and all eight names visible in its native legend. Initial mobile sidebar behavior and explicit collapse were checked; an already-open sidebar can remain open during viewport emulation, which differs from a fresh phone visit.

Screenshots were inspected during browser verification; no standalone screenshot file is included in this report. Viewport overrides were reset afterwards. Browser viewport emulation is not evidence of real touch, mobile Safari, assistive-technology or OS text-scaling support. Physical touch/pan interactions and full screen-reader certification remain UNVERIFIED.

Impeccable detector was run once on final `app.py` and `charts.py`; JSON output was `[]`. This is a focused source heuristic, not comprehensive accessibility certification.

## Preservation and boundaries

Before-edit copies and hashes are under `adapt_20261123_before/`. The separate adaptation manifest records final source hashes and compares all 29 snapshot/data-manifest files against those pre-edit hashes. The original delivery manifest and old audit/hardening reports remain historical evidence and were not rewritten to conceal source changes.

Only the local MVP launcher was restarted to load imported presentation changes, as an ordinary user. No collector, Windows task/service/permission, research model, training, new inference, backtest, paper session or exchange order was invoked. The app still reads archived snapshots only. No installation or additional design phase is required for this adaptation.

## Remaining limits

Native legends retain Plotly's own hit targets. Very small plots are necessarily taller to retain controls and names; users scroll vertically. Streamlit/Plotly DOM selectors are version-dependent and should be rechecked after framework upgrades. The legacy PRODUCT schema was left unchanged. None of these display checks establishes trading profitability or changes H01A's negative economic verdict.
