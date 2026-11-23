# Model Explanation

The AI is the **historically trained H01A StandardScaler + Ridge Regression** model. The MVP explores its saved outputs; it does not fit or predict again. It predicts seven-day **gross log-return**, not a precise future BTC price or a win probability.

H01A schedule:signal T, reference entry T+1day, reference exit T+8days; holding168hours. Target `ln(O_exit/O_entry)`. Actual outcome is attached after maturity, separate from decision inputs. Archive reconstruction is retrospective, not proof that forecasts were actually received in2024–2026.

Four features: `mom_7d`, `mom_28d`, `mom_90d` summarize momentum; `vol_ratio_7_30` compares short/long volatility. The Explorer reads their archived raw values and contributions instead of regenerating features. Full feature semantics are in the copied frozen protocol and original source documentation; no alternate feature definition is introduced here.

Training-only scaling gives `z_j=(x_j−mean_train_j)/SD_train_j`. Ridge computes `intercept + Σ coefficient_j*z_j`. H01A objective is mean squared residual plus0.1L2 penalty, with unpenalized intercept. Its scikit-learn sum-of-squares formulation uses **alpha=0.1*N**, solver SVD. Rolling three-year training, minimum800mature labels and monthly refits belong to the old experiment; the app never runs them.

LONG/WAIT is read directly from the decision archive. Do not infer action from the displayed forecast alone: economic threshold, costs, causal availability, risk evidence and eligibility mattered in the original policy. RS1's1% is an estimated stress-loss budget, not guaranteed maximum loss; it does not create predictive information.

Display units:log-return percent is `100*r`; simple-return percent is `100*expm1(r)`. Error is prediction minus actual in the chosen units. MAE0.0417227372 is in log-return, MSE0.0029779236 in log-return squared; neither is USDT price error.

Original full-sample Pearson−0.0716400, Spearman−0.0791846 and direction accuracy46.1538% use91pairs. These descriptive statistics do not establish independent samples, significance or profits. Prediction SD/actual SD≈0.1154 shows compression; the original zero baseline's lower MSE demonstrates why amplification is not automatically useful. Students must critically interpret the result themselves.

Original economic conclusion remains **ECONOMIC_REQUIREMENTS_NOT_MET**. No signal inversion, rescaling, champion selection or model search is performed. Coefficient contributions explain a model's arithmetic, not causal market effects. See DATA_SOURCES for trusted reference reading and local provenance limitations.
