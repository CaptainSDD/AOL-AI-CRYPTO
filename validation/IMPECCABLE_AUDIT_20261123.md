# CryptoAI Lab — Impeccable Technical UI Audit

Audit date: **23 November 2026, Asia/Jakarta**. Target: existing Streamlit MVP in `D:\AOL AI\cryptoai_lab_aol`. Mode: Operate/Read. This is an audit, not a redesign, source fix, model evaluation rerun, or security remediation.

## Implementation Integrity Verdict

**PASS — product-specific implementation; improvements required.** The six-page structure, archive/date binding, seven-day target, checkpoint attribution, simulation labels, original negative H01A verdict, and paired V4/V5 context form a coherent research tool. No fake profit, fresh forecast or confidence score is introduced. These conclusions concern UI integrity, not statistical validity or a new audit of the research engine.

The bundled detector was run **once** against `app.py`, `charts.py`, `lab_data.py` and `.streamlit/config.toml`; output was `[]`. Python/Streamlit rendering is not fully represented by that mechanical scan: zero detector findings do **not** mean zero UI problems. Browser/DOM observations and source inspection below independently verify seven issues.

## Audit Health Score

| Dimension | Score | Evidence |
|---|---:|---|
| Accessibility | 2/4 | Explicit field labels, focus ring and accessible table cells exist; exact contribution values lack a text/table alternative and sidebar controls have icon-token names. |
| Performance | 3/4 | Equity-reader cache and daily chart default are useful. Repeated whole-snapshot hashing and eager chart generation add avoidable overhead. |
| Theming | 2/4 | Dark navy/teal identity is consistent and the sampled palette has sufficient contrast; shared tokens are split across TOML, CSS and Python constants. |
| Responsive design | 2/4 | 375px reflow works without page-level horizontal overflow, but desktop equity truncates and mobile plot controls overlap title space. |
| Implementation integrity | 3/4 | Truthful archive-driven product; isolated presentation and heading/label issues remain. |
| **Total** | **12/20** | **Acceptable — significant targeted improvements needed.** |

Scores are bounded implementation judgments, not a Lighthouse score or certification of WCAG conformance. Counts: **P0=0, P1=1, P2=5, P3=1**. No source fixes were applied.

## Evidence and scope

- Read PRODUCT.md, DESIGN.md, app/source/config and prior delivery/test metadata. Skill context loaded successfully from the already installed binary; no download or installation.
- Local app initially refused connection. Only the reviewed MVP launcher was started at127.0.0.1:8501 under the normal User account, **administrator=false**, PID24376 at launch. No UAC, Windows task, service, collector, activation, research script, package install, training or backtest.
- Browser audit used the in-app browser: **1280×720 desktop** and **375×812 mobile viewport override**. The temporary viewport override was reset. These are rendered viewport observations, not physical-device testing or synthesized touch-gesture acceptance.
- Live screenshots observed Explorer and Strategy Comparison, including strategy table and mobile graph. DOM/AX checks covered headings, control names, chart wrappers, dimensions and a keyboard focus sample. No screenshot file is claimed as a delivered artifact.
- The existing delivery's12passing tests were read, **not rerun** or overwritten. A fresh read-only microbenchmark and source/hash checks were performed. The audit does not claim every page received a new end-to-end test.
- Native screen reader behavior, full keyboard traversal, 200%text zoom,320pxreflow, actual touch gestures, all OS/browser combinations and alternate user-selected Streamlit themes remain **UNVERIFIED**.

## Detailed findings

### A01 — [P1] Archived feature contributions lack an equivalent textual representation

**Location:** `app.py:80–90`, `charts.py:35–40`.

**Category:** Accessibility. Browser chart wrappers expose no descriptive `aria-label`; their accessibility tree contains plot images, feature names and axis ticks, but not a usable list of each exact signed contribution. The nearby table lists raw features, not their contributions. The raw-data tab lists forecast/actual/action rather than the contribution inventory. The original values do exist in the copied archive.

**Impact:** A user who cannot read the graph cannot access an important part of the model's explanation. Forecast tables elsewhere are a positive alternative for those plots, but do not resolve this particular chart.

**Standard:** WCAG1.1.1 non-text content. W3C complex-image guidance calls for a meaningful text equivalent for essential chart information. This audit is not a full screen-reader certification.

**Recommendation:** Add an adjacent accessible table/text summary containing feature name, signed contribution in pp log, intercept and the archived forecast reconciliation. Associate the summary with a meaningful chart label. Preserve the underlying archived values.

**Suggested command:** `$impeccable harden`.

### A02 — [P2] Final-equity KPI truncates on desktop with sidebar open

**Location:** `app.py:133`, metric styling at `app.py:14–15`.

**Category:** Responsive design. At1280×720 with the256pxsidebar expanded, the final-equity metric visibly reads `9,841.83 U…` rather than the full `9,841.83 USDT`. Its full string is present in the accessibility tree and comparison table, so this is not a missing financial result.

**Impact:** A lecturer must infer the cropped unit or look elsewhere; prominent data should fit without relying on a workaround.

**Recommendation:** Separate the unit into the label, use a shorter value, or use a responsive two-column KPI row at this available content width. Preserve the numeric precision and original equity.

**Suggested command:** `$impeccable adapt`.

### A03 — [P2] Mobile Plotly controls compete with the title

**Location:** `charts.py:8–16`, equity chart at `charts.py:41–55`.

**Category:** Responsive design. At375×812 the333px-wide strategy chart places the modebar in the same top region as its title; the screenshot shows the plot controls intruding over the title area. Three legend entries wrap vertically while chart height stays440px. Toolbar controls measured about24×22px on the desktop DOM sample.

**Impact:** Dense chart chrome makes the graph harder to read and operate on a phone. Physical touch usability was not tested.

**Recommendation:** Reserve explicit title/legend space at small widths, simplify the mobile modebar, and provide larger touch affordances or an equivalent accessible action. Do not hide risk-series values or change the economic metrics.

**Standards caveat:** WCAG2.5.8 AA uses24pxminimum with spacing/equivalent-control exceptions;44pxis the enhanced target. The size measurement alone is **not** treated as a proven WCAG AA failure.

**Suggested command:** `$impeccable adapt`.

### A04 — [P2] Theme values are duplicated rather than shared

**Location:** `app.py:13–18`, `charts.py:6–16`, `.streamlit/config.toml:1–7`.

**Category:** Theming. Navy surfaces, text colors, accents and chart styling are individually hard-coded across TOML, CSS and Python. They currently agree visually, but have no common token source. The global link/focus selectors also cover framework UI beyond the authored content.

**Impact:** Future palette or contrast adjustments can leave widgets and charts inconsistent. This is a maintenance risk, not a current dark-theme contrast failure.

**Recommendation:** Centralize palette/typography/spacing tokens with a clear mapping to Streamlit and Plotly. Keep the user-pinned navy/teal identity; a new light theme is not required by the brief.

**Suggested command:** `$impeccable polish` with token-consolidation scope.

### A05 — [P2] Every filter rerun rechecks all data, and hidden tabs build charts eagerly

**Location:** `app.py:30`, `app.py:73–78`, `lab_data.py:18–24`, `charts.py:41–55`.

**Category:** Performance. `data.verify()` hashes28files /17,392,805bytes on every Streamlit rerun. The five-sample local median was **63.74ms**; uncached Explorer read/join median **40.18ms**. Both plot tabs are constructed unconditionally. Selecting all eight hourly books yields **140,168trace points** and approximately **5,501,363bytes** of Plotly JSON before transport/compression.

**Impact:** Unnecessary work accumulates during interactive filtering and large chart selections. The measurements do not establish a severe slow-device failure; daily default/cached equity already reduce the usual cost.

**Recommendation:** Retain fail-closed integrity checking while caching a versioned verified snapshot and checking reliable invalidation metadata; never remove checks outright. Render only needed heavy views where supported. Keep an explicit hourly/full-detail option and unchanged original hourly risk KPIs if display decimation is introduced.

**Suggested command:** `$impeccable optimize`.

### A06 — [P2] Sidebar toggle names expose icon identifiers

**Location:** Streamlit-generated sidebar controls associated with `app.py:10,19–22`.

**Category:** Accessibility. The browser AX names are literally `keyboard_double_arrow_right` and `keyboard_double_arrow_left`; the inspected buttons have an empty `aria-label`. These are28×28px controls. Navigation options themselves have clear names and a semantic radio group.

**Impact:** Users of assistive technology hear an icon identifier instead of the purpose “open/close navigation,” especially when the sidebar is collapsed on mobile.

**Recommendation:** Provide a clearly labeled supported navigation affordance or framework-supported accessible toggle naming. Do not patch global installed Streamlit files or broaden OS permissions as a workaround.

**Standard:** Name/purpose concerns relevant to WCAG4.1.2/2.4.6; full framework conformance is not asserted from this single check.

**Suggested command:** `$impeccable harden`.

### A07 — [P3] Content heading levels skip from H1 to H3

**Location:** `app.py:37`, `app.py:81`, and repeated `st.subheader` sections.

**Category:** Implementation integrity / accessibility. DOM/AX inspection confirms H1followed by H3without intermediate H2 on Explorer; the same source pattern recurs on other pages.

**Impact:** The document outline is less predictable for heading navigation. A skipped level alone is not automatically a proven WCAG AA failure.

**Recommendation:** Use semantic H2for top-level page sections while preserving the intended visual size; reserve H3for nested subsections.

**Suggested command:** `$impeccable polish`.

## Patterns, positives, and non-findings

- Repeated issues concern representation and shared styling, not untrustworthy invented data. Exact archive values and source paths remain available.
- Sampled palette contrast is strong:primary text against navy16.17:1, muted text10.09:1; against raised surfaces14.46:1 and9.02:1. Blue accent against raised surface6.85:1. These pass the normal-text4.5:1 threshold for these specific pairs. This does not certify every canvas/widget/hover/disabled state.
- A keyboard Tab sample moved to Deploy and displayed a solid2pxfocus outline. No full keyboard-trap/screen-reader pass was performed.
- Desktop and375pxmobile observations showed no page-level horizontal overflow. Tables remain internally horizontally scrollable; that alone is not classified as a reflow defect.
- Accessible cells exist for the data grid, despite canvas/image containers. They are not reported as universally inaccessible.
- Dark-only mode, absence of custom animation/reduced-motion CSS, lack of decorative imagery and status/provenance labels are intentional brief choices, not defects.
- Negative H01A results are prominent. V5/V4 context and N/A semantics remain in source. No system/collector work was performed.

## Recommended action order

1. **P1 / P2 — `$impeccable harden`:** contribution alternatives and understandable navigation names.
2. **P2 — `$impeccable adapt`:** desktop KPI fit and mobile chart controls/layout.
3. **P2 — `$impeccable optimize`:** measured rerun/serialization overhead while retaining provenance checks.
4. **P2 / P3 — `$impeccable polish`:** consolidate tokens and correct heading structure without changing research content or palette.

You can request these individually, together, or in any order. Re-run `$impeccable audit` after authorized fixes. No fixes are included in this audit.

## Context drift and preservation

The context loader reports PRODUCT.md as a legacy schema. Offer `$impeccable init` to reconcile that record separately; it was **not** automatically rewritten. Surface brief is absent. Neither is treated as permission to redesign.

Hashes of app.py, charts.py, lab_data.py, launch.py, PRODUCT.md, DESIGN.md and config.toml match the existing delivery manifest. Audit output and local app logs are new artifacts only. Existing source, snapshots, reports and delivery manifest were not intentionally modified. A final delivery-inventory comparison is recorded separately.

## Reference standards

- [W3C — contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [W3C — complex chart alternatives](https://www.w3.org/WAI/tutorials/images/complex/)
- [W3C — target-size minimum and exceptions](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
