import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowDownRight, ArrowUpRight, Menu, Radio, RefreshCw, X } from 'lucide-react';
import { BrandMark } from './brand';
import { Chart, type Bar } from './chart';
import { useFeed, useStream } from './feeds';
import { stress } from './finance';
import { HeroMarketBackdrop3D, type ModelId } from './scene3d';
import './landing.css';

type Envelope<T> = { data: T | null; status: string; receivedAt: number | null; sourceTime: number | null };
type Quote = { price: number; change: number; high: number; low: number; volume: number; sourceTime: number };
type Conditions = {
  status: string;
  sourceTime?: number;
  reason?: string;
  momentum?: Record<string, number>;
  vol7?: number;
  vol30?: number;
  sigma?: number;
  volume?: number;
  taker?: number;
  regime?: string;
};
type Forecast = {
  name: string;
  id: string;
  version: string;
  horizon: string;
  signal: string;
  reason?: string;
  value?: number;
  featureNames?: string[];
  features?: number[];
  terms?: number[];
  intercept?: number;
  signalTime?: number;
  predictedAt?: number;
  cutoff?: number;
  trainingRows?: number;
  validation?: string;
  clipped?: boolean;
  target?: string;
};

type ModelSpec = {
  id: ModelId;
  index: string;
  name: string;
  summary: string;
  estimator: string;
  target: string;
  features: string;
  lookback: string;
  decisionRule: string;
  badge: string;
};

const FRAMES = ['15m', '1h', '4h', '1d'] as const;

const MODEL_SPECS: ModelSpec[] = [
  {
    id: 'ridge',
    index: '01',
    name: 'Ridge Return',
    summary: 'Estimates 7-day gross log return from multi-horizon momentum and volatility ratio.',
    estimator: 'Ridge(alpha = 0.1 * rows, solver = svd)',
    target: '7-day gross log return (H+1 to H+8 after signal)',
    features: '7d, 28d, 90d log momentum and 7d/30d daily return volatility ratio',
    lookback: '2,184 completed hourly candles',
    decisionRule: 'Issues BUY when predicted log return exceeds -ln(0.996) + 0.001, otherwise WAIT.',
    badge: 'Experimental'
  },
  {
    id: 'logistic',
    index: '02',
    name: 'Logistic Probability',
    summary: 'Estimates probability that 7-day return exceeds the 40 bps round-trip threshold.',
    estimator: 'LogisticRegression(L2, C = 1, solver = lbfgs)',
    target: 'Binary outcome: 7-day return > 40 bps',
    features: '7d, 28d, 90d log momentum and 7d/30d daily return volatility ratio',
    lookback: '2,184 completed hourly candles',
    decisionRule: 'Applies a sigmoid to standardized log-odds; issues BUY above 50%, otherwise WAIT.',
    badge: 'Experimental'
  },
  {
    id: 'har',
    index: '03',
    name: 'HAR Volatility',
    summary: 'Forecasts 7-day holding risk from nested hourly realized variance windows.',
    estimator: 'LinearRegression (HAR-OLS)',
    target: 'Realized daily variance across the 7-day reference window',
    features: 'Completed hourly realized variance at 1-day, 7-day, and 30-day horizons',
    lookback: '721 completed hourly candles',
    decisionRule: 'Outputs RISK FORECAST as sqrt(7 * floored daily variance) rather than trade direction.',
    badge: 'Experimental'
  },
  {
    id: 'trend',
    index: '04',
    name: 'Deterministic Trend',
    summary: 'Non-ML baseline rule that checks the sign of 28-day log momentum.',
    estimator: 'Rule-based comparator (no fitted weights)',
    target: '28-day close-to-close log momentum',
    features: 'Single 28-day log momentum reading',
    lookback: '696 completed hourly candles',
    decisionRule: 'Issues BUY when 28-day momentum is above zero, otherwise WAIT.',
    badge: 'Benchmark'
  }
];

const EVIDENCE_ROWS = [
  {
    model: 'Ridge Return',
    target: 'Gross log return (7d)',
    result: 'Pearson -0.072, Direction 46.2%',
    note: 'Zero-return baseline had lower MSE. Simulated return -1.58%.'
  },
  {
    model: 'Logistic Probability',
    target: 'Exceed 40 bps (7d)',
    result: 'AUC 0.546, Brier 0.248',
    note: 'Training prevalence Brier 0.251. Improvement interval included zero. Simulated return -0.75%.'
  },
  {
    model: 'HAR Volatility',
    target: 'Realized variance (7d)',
    result: 'QLIKE -6.532',
    note: '7-day persistence -6.455, 30-day persistence -6.504. Adjusted intervals included zero.'
  },
  {
    model: 'Deterministic Trend',
    target: 'Positive 28d momentum',
    result: 'Simulated return -0.45%',
    note: 'Rule-based comparator evaluated on the same 8-day decision calendar.'
  }
];

const NAV_ITEMS = [
  { href: '#live-desk', label: 'Live Chart' },
  { href: '#model-engine', label: 'Causal Models' },
  { href: '#risk-lab', label: 'Stress Lab' },
  { href: '#historical-evidence', label: 'Evidence' }
];

const WORKSPACE_LINKS = [
  { href: '#overview', label: 'Overview' },
  { href: '#prediction', label: 'AI Prediction' },
  { href: '#intelligence', label: 'Market Intelligence' },
  { href: '#risk', label: 'Risk Management' },
  { href: '#simulator', label: 'Trading Simulator' },
  { href: '#performance', label: 'Model Performance' },
  { href: '#settings', label: 'Settings' }
];

const fmt = (v?: number | null, d = 2) =>
  v == null || !Number.isFinite(v)
    ? 'Unavailable'
    : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

const pct = (v?: number | null, d = 2) => (v == null || !Number.isFinite(v) ? 'Unavailable' : fmt(v * 100, d) + '%');

const signedPct = (v?: number | null, d = 2) => {
  if (v == null || !Number.isFinite(v)) return 'Unavailable';
  return (v > 0 ? '+' : '') + fmt(v, d) + '%';
};

const utcDate = (t?: number | null) =>
  t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'Pending';

const utcClock = (t?: number | null) => (t ? new Date(t).toISOString().slice(11, 19) + ' UTC' : 'Pending');

export function LandingPage() {
  const [tf, setTf] = useState<(typeof FRAMES)[number]>('1h');
  const [ema, setEma] = useState(false);
  const [selectedModel, setSelectedModel] = useState<ModelId>('ridge');
  const [menuOpen, setMenuOpen] = useState(false);
  const [tick, setTick] = useState(Date.now());
  const [postingRefresh, setPostingRefresh] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [priceFlash, setPriceFlash] = useState<'up' | 'down' | ''>('');
  const prevPriceRef = useRef<number | undefined>(undefined);

  const [capital, setCapital] = useState(10000);
  const [budget, setBudget] = useState(1);
  const [cap, setCap] = useState(25);
  const [hours, setHours] = useState(168);

  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pageRef = useRef<HTMLDivElement>(null);
  const heroInnerRef = useRef<HTMLDivElement>(null);

  const quote = useFeed<Envelope<Quote>>('/api/quote', 5000);
  const candles = useFeed<Envelope<Bar[]>>('/api/candles?interval=' + tf, 30000);
  const conditions = useFeed<Conditions>('/api/conditions', 60000);
  const forecast = useFeed<Forecast>('/api/prediction?model=' + selectedModel, 30000);
  const job = useFeed<{ status: string }>('/api/models/status', 3000);
  const stream = useStream(tf, true);

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (job.value?.status === 'ready' || job.value?.status === 'unavailable') {
      forecast.refresh();
    }
  }, [job.value?.status, forecast.refresh]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    const targetId = location.hash.slice(1);
    if (targetId && targetId !== 'home') {
      document.getElementById(targetId)?.scrollIntoView();
    }
  }, []);

  // Bi-directional scroll fade-in / fade-out and slide choreography per section
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));

    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const vh = window.innerHeight || 1;

      if (heroInnerRef.current) {
        const heroRatio = Math.min(1, Math.max(0, window.scrollY / Math.max(vh * 0.8, 1)));
        heroInnerRef.current.style.transform = `translate3d(0, ${(heroRatio * -54).toFixed(1)}px, 0) scale(${(1 - heroRatio * 0.035).toFixed(4)})`;
        heroInnerRef.current.style.opacity = (1 - heroRatio * 0.85).toFixed(3);
      }

      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        const isBelow = rect.top >= vh * 0.86;
        const isAbove = rect.bottom <= vh * 0.14;

        el.classList.toggle('is-visible', !isBelow && !isAbove);
        el.classList.toggle('is-below', isBelow);
        el.classList.toggle('is-above', isAbove);

        const norm = Math.max(-1, Math.min(1, (rect.top + rect.height * 0.5 - vh * 0.5) / vh));
        el.style.setProperty('--lp-scroll', norm.toFixed(3));
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('hashchange', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('hashchange', onScroll);
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const q = quote.value?.data;
  const live = stream.time != null && tick - stream.time < 15000;
  const restFresh = q != null && !quote.error && quote.value?.status !== 'stale' && tick - q.sourceTime < 60000;
  const price = live ? stream.price : q?.price;

  // Brief color highlight only when a real market price change arrives
  useEffect(() => {
    if (price == null) return;
    const prev = prevPriceRef.current;
    prevPriceRef.current = price;
    if (prev == null || prev === price) return;
    setPriceFlash(price > prev ? 'up' : 'down');
    const timer = window.setTimeout(() => setPriceFlash(''), 480);
    return () => window.clearTimeout(timer);
  }, [price]);

  const connected = Boolean(live || restFresh);
  const feedStatus = live
    ? 'Live stream'
    : quote.loading
      ? 'Connecting'
      : restFresh
        ? quote.value?.status === 'cached'
          ? 'Cached snapshot'
          : 'Market snapshot'
        : q
          ? 'Stale snapshot'
          : 'Feed unavailable';

  const bars = useMemo(() => {
    const base = candles.value?.data || [];
    const k = stream.bar;
    if (!k || stream.interval !== tf || !base.length || Date.now() - (stream.barTime || 0) > 30000) return base;
    const last = base.at(-1)!;
    return k.t === last.t ? [...base.slice(0, -1), k] : k.t > last.t ? [...base, k] : base;
  }, [candles.value, stream.bar, stream.interval, stream.barTime, tf]);

  const market = conditions.error ? null : conditions.value;
  const activeSpec = MODEL_SPECS.find((m) => m.id === selectedModel) || MODEL_SPECS[0];
  const activeForecast = forecast.error ? null : forecast.value;
  const modelBusy = postingRefresh || job.value?.status === 'loading';

  const hasValidStressInputs =
    Number.isFinite(capital) &&
    capital > 0 &&
    Number.isFinite(budget) &&
    budget > 0 &&
    budget <= 100 &&
    Number.isFinite(cap) &&
    cap > 0 &&
    cap <= 100 &&
    Number.isFinite(hours) &&
    hours > 0;

  const freshSigma =
    market?.sigma != null &&
    market.status !== 'stale' &&
    market.sourceTime != null &&
    Date.now() - market.sourceTime < 7200000;

  const sizing =
    freshSigma && hasValidStressInputs && market?.sigma != null
      ? stress(market.sigma, hours, 70, budget / 100, cap / 100)
      : null;

  async function triggerCheckpointRefresh() {
    setPostingRefresh(true);
    setRefreshError('');
    try {
      const res = await fetch('/api/models/refresh', {
        method: 'POST',
        headers: { 'x-quantara-action': 'refresh' }
      });
      if (!res.ok) throw new Error('Refresh request rejected by local API.');
      job.refresh();
    } catch {
      setRefreshError('Could not start checkpoint refresh. Verify the local FastAPI server is running.');
    } finally {
      setPostingRefresh(false);
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    let next = idx;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % MODEL_SPECS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx - 1 + MODEL_SPECS.length) % MODEL_SPECS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = MODEL_SPECS.length - 1;
    else return;
    e.preventDefault();
    setSelectedModel(MODEL_SPECS[next].id);
    tabRefs.current[next]?.focus();
  }

  const chartSurface = '#0d1624';
  const chartGrid = '#192638';
  const chartText = '#9fb3c9';
  const priceText = price != null ? fmt(price) + ' USDT' : quote.loading ? 'Loading...' : 'Unavailable';

  return (
    <div ref={pageRef} className="lp-root" id="home">
      <a className="lp-skip" href="#lp-main">
        Skip to main content
      </a>

      <header className="lp-header">
        <div className="lp-wrap lp-header-inner">
          <a href="#home" className="lp-brand" aria-label="Quantara home">
            <BrandMark />
            <span className="lp-brand-name">Quantara</span>
          </a>

          <nav className="lp-nav" aria-label="Landing sections">
            {NAV_ITEMS.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>

          <div className="lp-header-actions">
            <a href="#overview" className="lp-btn lp-btn-primary lp-nav-cta">
              Open Terminal
            </a>
            <button
              ref={menuBtnRef}
              type="button"
              className="lp-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="lp-mobile-drawer"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              <span>{menuOpen ? 'Close' : 'Menu'}</span>
            </button>
          </div>
        </div>

        {menuOpen && (
          <div id="lp-mobile-drawer" className="lp-mobile-drawer">
            <nav aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => (
                <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="lp-mobile-actions">
              <a href="#overview" className="lp-btn lp-btn-primary" onClick={() => setMenuOpen(false)}>
                Open Terminal
              </a>
            </div>
          </div>
        )}
      </header>

      <main id="lp-main">
        <section className="lp-hero">
          <HeroMarketBackdrop3D
            bars={bars}
            volatility={market?.vol7 ?? null}
            takerShare={market?.taker ?? null}
            price={price}
          />
          <div className="lp-hero-scrim" aria-hidden="true" />

          <div ref={heroInnerRef} className="lp-wrap lp-hero-inner">
            <div className="lp-hero-main">
              <div className="lp-hero-copy">
                <h1>Bitcoin market structure, measured in the open.</h1>
                <p className="lp-lead">
                  Quantara reads public Binance spot streams on your machine, fits three causal scikit-learn models
                  locally, and stress-tests position exposure before you log a virtual trade.
                </p>

                <div className="lp-hero-actions">
                  <a href="#overview" className="lp-btn lp-btn-primary lp-btn-lg">
                    Launch BTC/USDT terminal
                  </a>
                  <a href="#model-engine" className="lp-btn lp-btn-secondary lp-btn-lg">
                    Inspect the three models
                  </a>
                </div>
              </div>

              <div className="lp-hero-spot" aria-label="Live BTC/USDT spot readout">
                <span className={'lp-status' + (connected ? ' is-live' : '')} role="status">
                  <span className="lp-status-dot" aria-hidden="true" />
                  BTC / USDT · {feedStatus}
                </span>
                <strong
                  className={
                    'lp-mono lp-hero-spot-price' +
                    (priceFlash === 'up' ? ' lp-tick-up' : priceFlash === 'down' ? ' lp-tick-down' : '')
                  }
                >
                  {priceText}
                </strong>
                <div className="lp-hero-spot-meta">
                  <span
                    className={
                      'lp-mono ' +
                      (q?.change != null ? (q.change >= 0 ? 'lp-pos' : 'lp-neg') : 'lp-muted')
                    }
                  >
                    {q?.change != null &&
                      (q.change >= 0 ? (
                        <ArrowUpRight size={15} aria-hidden="true" />
                      ) : (
                        <ArrowDownRight size={15} aria-hidden="true" />
                      ))}
                    {signedPct(q?.change)} (24h)
                  </span>
                  <span className="lp-mono lp-muted">{utcClock(live ? stream.time : q?.sourceTime)}</span>
                </div>
              </div>
            </div>

            <div className="lp-hero-foot">
              <div className="lp-hero-ticker-bar" aria-label="Live BTC/USDT market strip">
                <div className="lp-hero-metric">
                  <span>24h range</span>
                  <strong className="lp-mono">
                    {q ? fmt(q.low, 0) + ' / ' + fmt(q.high, 0) + ' USDT' : quote.loading ? 'Loading...' : 'Unavailable'}
                  </strong>
                </div>
                <div className="lp-hero-metric">
                  <span>7d realized volatility</span>
                  <strong className="lp-mono">{conditions.loading ? 'Loading...' : pct(market?.vol7)}</strong>
                </div>
                <div className="lp-hero-metric">
                  <span>28d reference regime</span>
                  <strong>{conditions.loading ? 'Loading...' : market?.regime || 'Unavailable'}</strong>
                </div>
                <div className="lp-hero-metric lp-hero-scroll-cell">
                  <a href="#live-desk" className="lp-scroll-cue">
                    <span>Scroll to live chart</span>
                    <ArrowDown size={15} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-strip-section" id="live-desk" data-reveal>
          <div className="lp-wrap">
            <div className="lp-strip-head">
              <div>
                <h2>Live spot chart &amp; telemetry</h2>
                <p className="lp-muted">
                  Direct Binance BTC/USDT candlestick stream beside contiguous 1-hour spot market readings.
                </p>
              </div>
              <div className="lp-strip-controls">
                <span className="lp-mono lp-muted">
                  {conditions.loading
                    ? 'Fetching 721 hourly bars...'
                    : market?.sourceTime
                      ? 'As of ' + utcDate(market.sourceTime)
                      : 'History unavailable'}
                </span>
                <button
                  type="button"
                  className="lp-btn lp-btn-secondary lp-btn-compact"
                  onClick={() => {
                    quote.refresh();
                    candles.refresh();
                    conditions.refresh();
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  Refresh feed
                </button>
              </div>
            </div>

            <div className="lp-desk-grid">
              <div className="lp-instrument" aria-label="Live BTC/USDT candlestick chart">
                <div className="lp-inst-bar">
                  <div className="lp-segments" role="group" aria-label="Candlestick timeframe">
                    {FRAMES.map((frame) => (
                      <button
                        key={frame}
                        type="button"
                        aria-pressed={tf === frame}
                        onClick={() => setTf(frame)}
                      >
                        {frame}
                      </button>
                    ))}
                  </div>
                  <div className="lp-inst-right-tools">
                    <button
                      type="button"
                      className="lp-overlay-toggle"
                      aria-pressed={ema}
                      onClick={() => setEma((v) => !v)}
                    >
                      EMA 20
                    </button>
                    <a href="#overview" className="lp-inline-link">
                      Open full chart
                    </a>
                  </div>
                </div>

                <div className="lp-inst-chart">
                  {bars.length > 0 ? (
                    <Chart
                      key={tf}
                      bars={bars}
                      ema={ema}
                      volume={true}
                      height={310}
                      surface={chartSurface}
                      gridColor={chartGrid}
                      textColor={chartText}
                    />
                  ) : (
                    <div className="lp-state" role="status">
                      {candles.loading ? (
                        <>
                          <RefreshCw size={18} className="lp-spin" aria-hidden="true" />
                          <p>Loading completed BTC/USDT candles from the local API...</p>
                        </>
                      ) : candles.error ? (
                        <>
                          <Radio size={18} aria-hidden="true" />
                          <p>Binance public candle feed is currently unreachable. Check network connectivity and retry.</p>
                          <button type="button" className="lp-btn lp-btn-secondary" onClick={candles.refresh}>
                            Retry candle feed
                          </button>
                        </>
                      ) : (
                        <>
                          <Radio size={18} aria-hidden="true" />
                          <p>No completed candles were returned for the {tf} interval yet.</p>
                          <button type="button" className="lp-btn lp-btn-secondary" onClick={candles.refresh}>
                            Reload candles
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="lp-inst-foot">
                  <span className="lp-mono">{utcClock(live ? stream.time : q?.sourceTime)}</span>
                  <span className="lp-mono">
                    24h range: {q ? fmt(q.low, 0) + ' / ' + fmt(q.high, 0) + ' USDT' : 'Unavailable'}
                  </span>
                </div>
              </div>

              <div className="lp-desk-metrics">
                {conditions.error || market?.status === 'unavailable' ? (
                  <div className="lp-inline-state" role="status">
                    <p>
                      {market?.reason ||
                        'Could not read spot conditions from /api/conditions. Confirm Binance public access and retry.'}
                    </p>
                    <button type="button" className="lp-btn lp-btn-secondary" onClick={conditions.refresh}>
                      Retry conditions
                    </button>
                  </div>
                ) : (
                  <dl className="lp-telemetry-list">
                    <div className="lp-telemetry-row">
                      <dt>24h change</dt>
                      <dd
                        className={
                          'lp-mono ' +
                          (q?.change != null ? (q.change >= 0 ? 'lp-pos' : 'lp-neg') : '')
                        }
                      >
                        {q?.change != null &&
                          (q.change >= 0 ? (
                            <ArrowUpRight size={14} aria-hidden="true" />
                          ) : (
                            <ArrowDownRight size={14} aria-hidden="true" />
                          ))}
                        {signedPct(q?.change)}
                      </dd>
                    </div>
                    <div className="lp-telemetry-row">
                      <dt>24h quote volume</dt>
                      <dd className="lp-mono">
                        {q ? fmt(q.volume / 1e9, 3) + 'B USDT' : quote.loading ? 'Loading...' : 'Unavailable'}
                      </dd>
                    </div>
                    <div className="lp-telemetry-row">
                      <dt>7d realized volatility</dt>
                      <dd className="lp-mono">{conditions.loading ? 'Loading...' : pct(market?.vol7)}</dd>
                    </div>
                    <div className="lp-telemetry-row">
                      <dt>30d realized volatility</dt>
                      <dd className="lp-mono">{conditions.loading ? 'Loading...' : pct(market?.vol30)}</dd>
                    </div>
                    <div className="lp-telemetry-row">
                      <dt>24h taker-buy share</dt>
                      <dd className="lp-mono">{conditions.loading ? 'Loading...' : pct(market?.taker)}</dd>
                    </div>
                    <div className="lp-telemetry-row">
                      <dt>28d reference regime</dt>
                      <dd>{conditions.loading ? 'Loading...' : market?.regime || 'Unavailable'}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section" id="model-engine" data-reveal>
          <div className="lp-wrap">
            <div className="lp-section-intro">
              <h2>Inspectable linear models trained on your machine</h2>
              <p className="lp-muted">
                Every product adapter fits three years of completed hourly candles locally with training-only scaling and
                saves plain numeric JSON checkpoints.
              </p>
            </div>

            <div className="lp-model-layout">
              <div className="lp-model-rail">
                <div role="tablist" aria-label="Quantara model adapters" className="lp-tablist">
                  {MODEL_SPECS.map((spec, idx) => {
                    const active = spec.id === selectedModel;
                    return (
                      <button
                        key={spec.id}
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        id={'tab-' + spec.id}
                        aria-selected={active}
                        aria-controls={'panel-' + spec.id}
                        tabIndex={active ? 0 : -1}
                        className={'lp-tab' + (active ? ' is-active' : '')}
                        onClick={() => setSelectedModel(spec.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      >
                        <span className="lp-mono lp-tab-idx">{spec.index}</span>
                        <span className="lp-tab-body">
                          <strong>{spec.name}</strong>
                          <small>{spec.summary}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="lp-rail-note">
                  Open Interest is reserved in <code>backend/models.py</code> and remains unavailable until a compatible
                  checkpoint contract is registered.
                </p>
              </div>

              <div
                key={activeSpec.id}
                role="tabpanel"
                id={'panel-' + activeSpec.id}
                aria-labelledby={'tab-' + activeSpec.id}
                className="lp-model-stage lp-panel-swap"
              >
                <div className="lp-stage-head">
                  <div>
                    <h3>{activeSpec.name}</h3>
                    <p className="lp-mono lp-stage-estimator">{activeSpec.estimator}</p>
                  </div>
                  <span className={'lp-tag ' + (activeSpec.badge === 'Experimental' ? 'lp-amber' : '')}>
                    {activeSpec.badge}
                  </span>
                </div>

                <div className="lp-stage-live">
                  <div className="lp-stage-signal-block">
                    <span className="lp-inst-label">Current decision slot output</span>
                    <strong
                      className={
                        'lp-mono lp-stage-signal ' +
                        (activeForecast?.signal === 'BUY'
                          ? 'lp-pos'
                          : activeForecast?.signal === 'UNAVAILABLE'
                            ? 'lp-amber'
                            : '')
                      }
                    >
                      {forecast.loading ? 'LOADING' : activeForecast?.signal || 'UNAVAILABLE'}
                    </strong>
                    {activeForecast?.value != null && (
                      <span className="lp-mono lp-stage-value">{pct(activeForecast.value)}</span>
                    )}
                  </div>

                  <div className="lp-stage-meta">
                    <p>
                      {forecast.error
                        ? 'Could not reach /api/prediction. Confirm the local server is running and retry.'
                        : activeForecast?.reason || activeSpec.decisionRule}
                    </p>
                    <div className="lp-stage-actions">
                      {selectedModel !== 'trend' && (
                        <button
                          type="button"
                          className="lp-btn lp-btn-secondary lp-btn-compact"
                          onClick={triggerCheckpointRefresh}
                          disabled={modelBusy}
                        >
                          <RefreshCw size={14} className={modelBusy ? 'lp-spin' : ''} aria-hidden="true" />
                          {modelBusy ? 'Training local checkpoints...' : 'Refresh product checkpoints'}
                        </button>
                      )}
                      {forecast.error && (
                        <button
                          type="button"
                          className="lp-btn lp-btn-secondary lp-btn-compact"
                          onClick={forecast.refresh}
                        >
                          Retry inference
                        </button>
                      )}
                    </div>
                    {refreshError && (
                      <p role="status" className="lp-amber lp-small-note">
                        {refreshError}
                      </p>
                    )}
                  </div>
                </div>

                <dl className="lp-spec-list">
                  <div>
                    <dt>Target</dt>
                    <dd>{activeSpec.target}</dd>
                  </div>
                  <div>
                    <dt>Features</dt>
                    <dd>{activeSpec.features}</dd>
                  </div>
                  <div>
                    <dt>Lookback</dt>
                    <dd>{activeSpec.lookback}</dd>
                  </div>
                  <div>
                    <dt>Decision slot</dt>
                    <dd className="lp-mono">{utcDate(activeForecast?.signalTime)}</dd>
                  </div>
                  <div>
                    <dt>Training rows</dt>
                    <dd className="lp-mono">
                      {selectedModel === 'trend'
                        ? 'Not applicable (deterministic)'
                        : activeForecast?.trainingRows != null
                          ? activeForecast.trainingRows + ' mature labels'
                          : 'Checkpoint not trained yet'}
                    </dd>
                  </div>
                </dl>

                <div className="lp-stage-foot">
                  <a href="#prediction" className="lp-inline-link">
                    Inspect full feature contributions in AI Prediction
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-alt" id="risk-lab" data-reveal>
          <div className="lp-wrap lp-risk-grid">
            <div className="lp-calc-panel">
              <div className="lp-calc-head">
                <h3>Position stress calculator</h3>
                <span className="lp-mono lp-muted">70 bps modeled cost</span>
              </div>

              <div className="lp-calc-form">
                <div className="lp-field">
                  <label htmlFor="lp-capital">Virtual capital (USDT)</label>
                  <input
                    id="lp-capital"
                    type="number"
                    min="1"
                    step="any"
                    value={Number.isNaN(capital) ? '' : capital}
                    onChange={(e) => setCapital(e.target.valueAsNumber)}
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="lp-budget">Risk budget (%)</label>
                  <input
                    id="lp-budget"
                    type="number"
                    min="0.1"
                    max="100"
                    step="0.1"
                    value={Number.isNaN(budget) ? '' : budget}
                    onChange={(e) => setBudget(e.target.valueAsNumber)}
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="lp-cap">Exposure cap (%)</label>
                  <input
                    id="lp-cap"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    value={Number.isNaN(cap) ? '' : cap}
                    onChange={(e) => setCap(e.target.valueAsNumber)}
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="lp-hours">Holding window (hours)</label>
                  <input
                    id="lp-hours"
                    type="number"
                    min="1"
                    step="1"
                    value={Number.isNaN(hours) ? '' : hours}
                    onChange={(e) => setHours(e.target.valueAsNumber)}
                  />
                </div>
              </div>

              {sizing ? (
                <div className="lp-calc-output" aria-live="polite">
                  <div className="lp-calc-primary">
                    <span>Hypothetical allocation</span>
                    <strong className="lp-mono">{fmt(sizing.weight * capital)} USDT</strong>
                  </div>
                  <div className="lp-gauge" aria-hidden="true">
                    <div className="lp-gauge-cap" style={{ width: `${Math.min(100, Math.max(0, cap))}%` }} />
                    <div
                      className="lp-gauge-fill"
                      style={{ width: `${Math.min(100, Math.max(0, sizing.weight * 100))}%` }}
                    />
                  </div>
                  <div className="lp-gauge-legend lp-mono">
                    <span>Allocated {pct(sizing.weight)}</span>
                    <span>Cap {fmt(cap, 0)}%</span>
                  </div>
                  <div className="lp-calc-subgrid">
                    <div>
                      <span>Allocation weight</span>
                      <strong className="lp-mono">{pct(sizing.weight)}</strong>
                    </div>
                    <div>
                      <span>Stressed position loss</span>
                      <strong className="lp-mono">{pct(sizing.loss)}</strong>
                    </div>
                    <div>
                      <span>Modeled portfolio loss</span>
                      <strong className="lp-mono">{fmt(capital * sizing.weight * sizing.loss)} USDT</strong>
                    </div>
                    <div>
                      <span>Observed hourly sigma</span>
                      <strong className="lp-mono">{pct(market?.sigma, 3)}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="lp-calc-state" role="status">
                  {conditions.loading ? (
                    <p>Waiting for live 30-day hourly volatility from /api/conditions...</p>
                  ) : !hasValidStressInputs ? (
                    <p>Enter positive capital, holding hours, and percentages between 0 and 100 to calculate exposure.</p>
                  ) : (
                    <>
                      <p>
                        Fresh 30-day hourly volatility is unavailable, so stress sizing is paused instead of using an
                        invented sigma.
                      </p>
                      <button
                        type="button"
                        className="lp-btn lp-btn-secondary lp-btn-compact"
                        onClick={conditions.refresh}
                      >
                        Retry volatility feed
                      </button>
                    </>
                  )}
                </div>
              )}

              <p className="lp-calc-note">
                Applies the 0.25% hourly volatility floor and 3x stress multiplier from <code>frontend/finance.ts</code>.
                Real losses can exceed the modeled budget.
              </p>
            </div>

            <div className="lp-workflow">
              <h2>How local data flows into virtual trades</h2>
              <p className="lp-muted">
                Quantara separates market observation, model fitting, stress sizing, and manual portfolio accounting so
                each assumption stays visible.
              </p>

              <ol className="lp-arch-list">
                <li>
                  <span className="lp-mono lp-arch-num">01</span>
                  <div>
                    <h3>Public reads without exchange keys</h3>
                    <p>
                      Fetches Binance spot ticker, klines, and derivatives context on demand. Bounded SQLite caching
                      preserves original snapshot timestamps when upstream endpoints stall.
                    </p>
                  </div>
                </li>
                <li>
                  <span className="lp-mono lp-arch-num">02</span>
                  <div>
                    <h3>Auditable monthly training cutoffs</h3>
                    <p>
                      Labels close only after the terminal 8-day candle finalizes. Checkpoints record cutoff date, row
                      count, scaler arrays, coefficients, and SHA-256 dataset digests.
                    </p>
                  </div>
                </li>
                <li>
                  <span className="lp-mono lp-arch-num">03</span>
                  <div>
                    <h3>Manual virtual accounting in browser storage</h3>
                    <p>
                      Simulates buy and sell fills against live public reference quotes, tracking configurable bps fees,
                      weighted-average cost basis, and realized PnL with no leverage or shorting.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="lp-workflow-links">
                <a href="#risk" className="lp-btn lp-btn-secondary">
                  Open Risk Management
                </a>
                <a href="#simulator" className="lp-btn lp-btn-secondary">
                  Open Trading Simulator
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section" id="historical-evidence" data-reveal>
          <div className="lp-wrap">
            <div className="lp-evidence-head">
              <div>
                <h2>Historical evaluation (Oct 2024 to Sep 2026)</h2>
                <p className="lp-muted">
                  Measured on BTC/USDT under a 40 bps round-trip cost assumption and a 1% modeled stress budget. Product
                  checkpoints train on separate rolling windows.
                </p>
              </div>
              <a href="#performance" className="lp-inline-link">
                Read full methodology
              </a>
            </div>

            <div className="lp-ledger-wrap">
              <table className="lp-ledger">
                <thead>
                  <tr>
                    <th scope="col">Model</th>
                    <th scope="col">7-day target or rule</th>
                    <th scope="col">Recorded result</th>
                    <th scope="col">Benchmark context</th>
                  </tr>
                </thead>
                <tbody>
                  {EVIDENCE_ROWS.map((row) => (
                    <tr key={row.model}>
                      <td data-label="Model">
                        <strong>{row.model}</strong>
                      </td>
                      <td data-label="7-day target or rule">{row.target}</td>
                      <td data-label="Recorded result" className="lp-mono">
                        {row.result}
                      </td>
                      <td data-label="Benchmark context">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="lp-evidence-disclaimer">
              Consistent profitable performance remains unestablished. Every score in Quantara is experimental and built
              for quantitative study rather than live trading recommendations.
            </p>
          </div>
        </section>

        <section className="lp-closing" data-reveal>
          <div className="lp-wrap lp-closing-bar">
            <div>
              <h2>Open the local BTC/USDT terminal</h2>
              <p className="lp-muted">
                Runs locally on 127.0.0.1:8765 with public market feeds and browser-only virtual portfolios.
              </p>
            </div>
            <div className="lp-closing-actions">
              <a href="#overview" className="lp-btn lp-btn-primary">
                Open Market Overview
              </a>
              <a href="#prediction" className="lp-btn lp-btn-secondary">
                Open AI Prediction
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <div className="lp-footer-brand">
            <a href="#home" className="lp-brand">
              <BrandMark />
              <span className="lp-brand-name">Quantara</span>
            </a>
            <p className="lp-muted">
              Local BTC/USDT market workspace for students and analysts. Public exchange reads only.
            </p>
          </div>

          <nav className="lp-footer-nav" aria-label="Workspace routes">
            {WORKSPACE_LINKS.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
