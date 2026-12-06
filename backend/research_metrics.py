"""Aggregate display metrics transcribed from H08, H08-C and Q01 pooled tables."""

RESEARCH_METRICS = {
    "economicVerdict": "MIXED_OR_INCONCLUSIVE",
    "horizon": "24 hours",
    "panels": [
        {"venue":"Binance BTC/USDT","period":"Oct 2024–Sep 2026","n":364,"meanVerdict":"HAR_CANDIDATE","quantileVerdict":"EXPLORATORY_QUANTILE_CANDIDATE","metrics":{"M1":{"qlike":-6.620887074489179,"mae":0.0003646793502041359,"rmse":0.0005719840192466808,"pearson":0.4922150914637183,"spearman":0.5021745377909761,"volatilityMaePp":0.776427738376045},"M0":{"qlike":-6.548949400268744,"mae":0.00038162072782442697,"rmse":0.000631352659437875,"pearson":0.3685866025538453,"spearman":0.42536193569817476,"volatilityMaePp":0.7783646067131826},"Q1":{"mean_pinball":0.00012129203597996787,"coverage":0.9203296703296703,"exceedance_n":29},"Q0":{"mean_pinball":0.0001393840258965332,"coverage":0.9010989010989011,"exceedance_n":36}}},
        {"venue":"Bitstamp BTC/USD","period":"Jan 2016–Jul 2017","n":288,"meanVerdict":"TRANSFER_NOT_SUPPORTED","quantileVerdict":"EXPLORATORY_QUANTILE_CANDIDATE","metrics":{"M1":{"qlike":-6.163745042953456,"mae":0.0009187684835246275,"rmse":0.0016011647449806934,"pearson":0.5415386319596789,"spearman":0.5796304892114666,"volatilityMaePp":1.4560817676907272},"M0":{"qlike":-6.296521871148256,"mae":0.000921009227811354,"rmse":0.0018851036293335245,"pearson":0.45069586711401094,"spearman":0.7280627459018042,"volatilityMaePp":1.1661127615350386},"Q1":{"mean_pinball":0.00028354197342386257,"coverage":0.9305555555555556,"exceedance_n":20},"Q0":{"mean_pinball":0.0003662083417778209,"coverage":0.9166666666666666,"exceedance_n":24}}},
    ],
}
