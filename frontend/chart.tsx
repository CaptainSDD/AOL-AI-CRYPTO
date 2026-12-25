import {useEffect,useMemo,useRef,useState} from 'react';
import {useT,type T} from './i18n';
import {WIB,when} from './format';
import {CandlestickSeries,HistogramSeries,LineSeries,LineStyle,createChart,ColorType,type AutoscaleInfoProvider,type IChartApi,type IPriceLine,type ISeriesApi,type UTCTimestamp} from 'lightweight-charts';
export type Bar={t:number;open:number;high:number;low:number;close:number;volume:number};
export type Point={t:number;value:number};
type Format='price'|'percent'|'rate'|'compact';
/* `points` draws unconnected markers on a true time axis: missing 48-hour slots stay empty. */
/* `baseline` draws a reference level and keeps at least 1% either side of it in view, so a tiny change looks tiny. */
export type Line={name:string;data:Point[];live?:Point;color:string;dashed?:boolean;format?:Format;points?:boolean;radius?:number;baseline?:number};

const SLOT=2*86_400_000;
/* The library formats timestamps as UTC, so shift them to read as WIB. */
const time=(t:number)=>Math.floor((t+WIB)/1000) as UTCTimestamp;
const real=(seconds:number)=>seconds*1000-WIB;
const candlePoint=(bar:Bar)=>({...bar,time:time(bar.t)});
const volumePoint=(bar:Bar)=>({time:time(bar.t),value:bar.volume,color:bar.close>=bar.open?'#528782':'#a16a7e'});
const linePoint=(point:Point)=>({time:time(point.t),value:point.value});
const emaPoint=(bar:Bar,previous=bar.close)=>({time:time(bar.t),value:previous+(bar.close-previous)*2/21});

export function show(t:T,value:number,format:Format='price'){
  if(format==='compact')return new Intl.NumberFormat(t.locale,{notation:'compact',maximumFractionDigits:2}).format(value);
  const digits=format==='rate'?4:2;
  return value.toLocaleString(t.locale,{minimumFractionDigits:digits,maximumFractionDigits:digits})+(format==='price'?'':'%');
}
const priceFormat=(t:T,format:Format='price')=>({type:'custom' as const,minMove:format==='rate'?.0001:.01,formatter:(v:number)=>show(t,v,format)});

// The stream supplies just one provisional bar. If it advances again before
// the snapshot catches up, the old provisional bar must leave the chart.
function dropsAppend(last:number,previous?:{t:number},next?:{t:number}){
  return previous!==undefined&&previous.t>last&&previous.t!==next?.t;
}

function restoresSnapshotTail(last:number,previous?:{t:number},next?:{t:number}){
  return previous?.t===last&&next!==undefined&&next.t>last;
}

type CandlePlot={
  candle:ISeriesApi<'Candlestick'>;
  histogram?:ISeriesApi<'Histogram'>;
  average?:ISeriesApi<'Line'>;
  bars:Bar[];
  live?:Bar;
  emaBeforeLast?:number;
  emaLast?:number;
};
type LinePlot={series:ISeriesApi<'Line'>;level?:IPriceLine;line:Line;last?:{time:UTCTimestamp;value:number}};

const around=(base:number):AutoscaleInfoProvider=>original=>{
  const info=original();
  if(!info?.priceRange)return info;
  return {...info,priceRange:{minValue:Math.min(info.priceRange.minValue,base*.99),maxValue:Math.max(info.priceRange.maxValue,base*1.01)}};
};

const NARROW=560;
/* Phones show the latest 70 candles; squeezing all 240 turns them into hairlines. */
function fit(chart:IChartApi,width:number,count?:number){
  if(width<NARROW&&count&&count>70)chart.timeScale().setVisibleLogicalRange({from:count-70,to:count+3});
  else chart.timeScale().fitContent();
}

export function Chart({theme,label,bars,liveBar,lines,ema=false,volume=false,height=400,axisWidth=0,reset=0}:{
  theme:string;label:string;bars?:Bar[];liveBar?:Bar;lines?:Line[];ema?:boolean;volume?:boolean;height?:number;
  /* Charts stacked for comparison share an axis width, so their time axes line up. */
  axisWidth?:number;
  /* Each new value returns the chart to its starting view. */
  reset?:number;
}){
  const t=useT();
  const host=useRef<HTMLDivElement>(null), chart=useRef<IChartApi|null>(null);
  const candlePlot=useRef<CandlePlot|undefined>(undefined);
  const linePlots=useRef<LinePlot[]>([]);
  const count=useRef(0);count.current=bars?.length??0;
  // The library applies a new range on its next frame. Until then the visible range is still the old one.
  const fitting=useRef(0);
  const [hover,setHover]=useState<number|null>(null);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!host.current)return;
    const instance=createChart(host.current,{
      autoSize:true,
      height,
      // Attribution is in the page footer, so the logo no longer covers data.
      layout:{fontFamily:'JetBrains Mono Variable',attributionLogo:false},
      // Room at the right and whole labels only, so no time or price is cut off at an edge.
      timeScale:{timeVisible:true,minBarSpacing:1,rightOffsetPixels:22},
      rightPriceScale:{scaleMargins:{top:.1,bottom:.12},minimumWidth:axisWidth,entireTextOnly:true},
      // A vertical swipe scrolls the page, not the chart.
      handleScroll:{vertTouchDrag:false},
    });
    // A plain wheel scrolls the page; Ctrl or Cmd zooms, and a sideways wheel still pans.
    const element=host.current;
    const wheel=(e:WheelEvent)=>{if(!e.ctrlKey&&!e.metaKey&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))e.stopPropagation();};
    element.addEventListener('wheel',wheel,{capture:true,passive:true});
    chart.current=instance;
    candlePlot.current=undefined;
    linePlots.current=[];
    fitting.current=0;
    instance.subscribeCrosshairMove(event=>setHover(typeof event.time==='number'?real(event.time):null));
    let narrow=host.current.clientWidth<NARROW;
    const resize=new ResizeObserver(([entry])=>{
      const width=entry.contentRect.width;
      // Keep the reader's zoom unless the layout changes class.
      if(width&&(width<NARROW)!==narrow){narrow=width<NARROW;fit(instance,width,count.current);}
    });
    resize.observe(host.current);
    return ()=>{element.removeEventListener('wheel',wheel,{capture:true});resize.disconnect();instance.remove();chart.current=null;};
  },[height,axisWidth]);
  useEffect(()=>{
    if(!reset||!chart.current)return;
    chart.current.priceScale('right').applyOptions({autoScale:true});
    fit(chart.current,host.current?.clientWidth??0,count.current);
  },[reset]);
  useEffect(()=>{
    if(!host.current||!chart.current)return;
    const style=getComputedStyle(host.current);
    const color=(token:string)=>style.getPropertyValue(token).trim();
    const gridLine={color:color('--chart-grid')};
    const axis={borderColor:color('--line')};
    const crosshairLine={color:color('--chart-crosshair'),labelBackgroundColor:color('--chart-crosshair-label')};
    chart.current.applyOptions({
      localization:{locale:t.locale},
      layout:{background:{type:ColorType.Solid,color:color('--panel')},textColor:color('--muted')},
      grid:{vertLines:gridLine,horzLines:gridLine},
      timeScale:axis,
      rightPriceScale:axis,
      crosshair:{vertLine:crosshairLine,horzLine:crosshairLine},
    });
  },[theme,height,axisWidth,t]);
  useEffect(()=>{
    const c=chart.current;
    if(!c)return;
    const previous=candlePlot.current;
    const last=bars?.at(-1);
    if(!bars||!last){
      if(previous){
        c.removeSeries(previous.candle);
        if(previous.histogram)c.removeSeries(previous.histogram);
        if(previous.average)c.removeSeries(previous.average);
        candlePlot.current=undefined;
      }
      return;
    }

    const live=liveBar&&liveBar.t>=last.t?liveBar:undefined;
    const reload=previous?.bars!==bars||dropsAppend(last.t,previous.live,live);
    const patch=previous?.live!==live;
    const restoreLast=!reload&&restoresSnapshotTail(last.t,previous?.live,live);
    const keepRange=reload||previous?.live?.t!==live?.t||Boolean(previous?.histogram)!==volume||Boolean(previous?.average)!==ema;
    const scale=c.timeScale();
    const range=keepRange&&previous?scale.getVisibleLogicalRange():null;

    const candle=previous?.candle??c.addSeries(CandlestickSeries,{
      // The library picks black or white text for the price label from this colour; both of these get black, which stays readable.
      upColor:'#41d3ab',downColor:'#f28d9d',wickUpColor:'#41d3ab',wickDownColor:'#f28d9d',borderVisible:false,
    });
    candle.applyOptions({priceFormat:priceFormat(t)});
    if(reload)candle.setData(bars.map(candlePoint));
    if(restoreLast)candle.update(candlePoint(last));
    if(reload?live:patch)candle.update(candlePoint(live??last));

    let histogram=previous?.histogram;
    if(volume){
      const seed=reload||!histogram;
      if(!histogram){
        histogram=c.addSeries(HistogramSeries,{
          priceScaleId:'vol',priceLineVisible:false,lastValueVisible:false,
        });
        histogram.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});
        if(previous?.average)histogram.setSeriesOrder(candle.seriesOrder()+1);
      }
      if(seed)histogram.setData(bars.map(volumePoint));
      if(restoreLast&&!seed)histogram.update(volumePoint(last));
      if(seed?live:patch)histogram.update(volumePoint(live??last));
    }else if(histogram){
      c.removeSeries(histogram);
      histogram=undefined;
    }

    let average=previous?.average;
    let emaBeforeLast=previous?.emaBeforeLast;
    let emaLast=previous?.emaLast;
    if(ema){
      const seed=reload||!average;
      average??=c.addSeries(LineSeries,{color:'#e8bb7f',lineWidth:1,priceLineVisible:false});
      average.applyOptions({priceFormat:priceFormat(t)});
      if(seed){
        let previousValue:number|undefined;
        const points=bars.map(bar=>{
          const point=emaPoint(bar,previousValue);
          previousValue=point.value;
          return point;
        });
        average.setData(points);
        emaBeforeLast=points.at(-2)?.value;
        emaLast=previousValue;
      }
      if(restoreLast&&!seed)average.update(emaPoint(last,emaBeforeLast));
      if(seed?live:patch){
        const bar=live??last;
        average.update(emaPoint(bar,bar.t===last.t?emaBeforeLast:emaLast));
      }
    }else if(average){
      c.removeSeries(average);
      average=undefined;
    }
    candlePlot.current={candle,histogram,average,bars,live,emaBeforeLast,emaLast};
    if(keepRange){
      if(range&&!fitting.current)scale.setVisibleLogicalRange(range);
      else{
        fit(c,host.current?.clientWidth??0,bars.length);
        cancelAnimationFrame(fitting.current);
        fitting.current=requestAnimationFrame(()=>{fitting.current=0;});
      }
    }
  },[bars,liveBar,ema,volume,height,axisWidth,t]);

  useEffect(()=>{
    const c=chart.current;
    if(!c)return;
    const previousPlots=linePlots.current;
    let changed=false;
    linePlots.current=(lines??[]).map((line,index)=>{
      const previous=previousPlots[index];
      const options={
        color:line.color,lineStyle:line.dashed?LineStyle.Dashed:LineStyle.Solid,
        lineWidth:2 as const,priceLineVisible:false,priceFormat:priceFormat(t,line.format),
        lineVisible:!line.points,pointMarkersVisible:Boolean(line.points),pointMarkersRadius:line.radius??4,lastValueVisible:!line.points,
      };
      const series=previous?.series??c.addSeries(LineSeries,options);
      if(previous)series.applyOptions(options);
      let level=previous?.level;
      if(previous?.line.baseline!==line.baseline){
        if(level)series.removePriceLine(level);
        level=line.baseline==null?undefined:series.createPriceLine({price:line.baseline,color:'#9fb3c8',lineWidth:1,lineStyle:LineStyle.Dashed,axisLabelVisible:false});
        series.applyOptions({autoscaleInfoProvider:line.baseline==null?undefined:around(line.baseline)});
      }
      let last=previous?.last;
      const lastTimestamp=last?real(last.time):-Infinity;
      const snapshotChanged=previous?.line.data!==line.data;
      const reload=snapshotChanged||dropsAppend(lastTimestamp,previous.line.live,line.live);
      if(reload){
        const unique=new Map(line.data.map(item=>{
          const point=linePoint(item);
          return [point.time,point];
        }));
        const points=[...unique.values()].sort((a,b)=>a.time-b.time);
        const data:{time:UTCTimestamp;value?:number}[]=[...points];
        if(line.points&&points.length>1){
          const have=new Set<number>(points.map(p=>p.time));
          for(let at=points[0].time+SLOT/1000;at<points[points.length-1].time;at+=SLOT/1000)
            if(!have.has(at))data.push({time:at as UTCTimestamp});
          data.sort((a,b)=>a.time-b.time);
        }
        series.setData(data);
        last=points.at(-1);
      }else if(last&&restoresSnapshotTail(lastTimestamp,previous.line.live,line.live)){
        series.update(last);
      }
      if(reload?line.live:previous?.line.live!==line.live){
        const point=line.live?linePoint(line.live):last;
        if(point)series.update(point);
      }
      changed||=snapshotChanged&&previous?.line.data.length!==line.data.length;
      return {series,level,line,last};
    });
    for(const plot of previousPlots.slice(linePlots.current.length))c.removeSeries(plot.series);
    if(changed&&!bars)c.timeScale().fitContent();
  },[lines,bars,height,axisWidth,t]);

  const shown=bars?(hover!=null?bars.find(b=>b.t===hover):undefined)??liveBar??bars.at(-1):undefined;
  const ends=(lines??[]).map(line=>line.live??line.data.at(-1));
  const newest=Math.max(...ends.map(p=>p?.t??0));
  // A series that stopped earlier has no latest value to report.
  const summary=(lines??[]).map((line,i)=>{
    const latest=ends[i];
    return latest&&(!line.points||latest.t===newest)?`${line.name}: ${show(t,latest.value,line.format)}`:'';
  }).filter(Boolean).join('. ');
  const price=(v:number)=>show(t,v);
  const rows=useMemo(()=>{
    if(!open)return null;
    if(bars)return [...bars].reverse().map(b=><tr key={b.t}><td data-label={t('tx.time')}>{when(t,b.t)}</td>{([['ohlc.open',b.open],['ohlc.high',b.high],['ohlc.low',b.low],['ohlc.close',b.close]] as const).map(([k,v])=><td className="num" key={k} data-label={t(k)}>{show(t,v)}</td>)}</tr>);
    const columns=(lines??[]).map(line=>({line,at:new Map(line.data.map(p=>[p.t,p.value]))}));
    const times=[...new Set(columns.flatMap(c=>[...c.at.keys()]))].sort((a,b)=>b-a);
    return times.map(at=><tr key={at}><td data-label={t('tx.time')}>{when(t,at)}</td>{columns.map(({line,at:values})=>{const v=values.get(at);return <td className="num" key={line.name} data-label={line.name}>{v!=null?show(t,v,line.format):'—'}</td>;})}</tr>);
  },[open,bars,lines,t]);
  return <figure className="chart" aria-label={label}>
    {shown?<p className="readout">
      <span>{when(t,shown.t)}</span>
      <span>{t('ohlc.open')} <b>{price(shown.open)}</b></span><span>{t('ohlc.high')} <b>{price(shown.high)}</b></span>
      <span>{t('ohlc.low')} <b>{price(shown.low)}</b></span><span>{t('ohlc.close')} <b>{price(shown.close)}</b></span>
      {volume&&<span>{t('ohlc.volume')} <b>{show(t,shown.volume,'compact')} BTC</b></span>}
    </p>:lines&&lines.length>1&&<ul className="legend">{lines.map(line=><li key={line.name}><i className={line.points?'dot':line.dashed?'dashed':''} style={line.points?{color:line.color,width:(line.radius??4)*2,height:(line.radius??4)*2}:{color:line.color}}/>{line.name}</li>)}</ul>}
    {summary&&<p className="sr-only">{t('chart.latest')} {summary}</p>}
    <div className="plot" aria-hidden="true" ref={host} style={{height}}/>
    <details className="chart-data" onToggle={e=>setOpen(e.currentTarget.open)}><summary>{t('chart.table')}</summary>
      {open&&<div className="scroll" tabIndex={0} role="region" aria-label={label}><table className="compact">
        <thead><tr><th>{t('tx.time')}</th>{bars?<><th>{t('ohlc.open')}</th><th>{t('ohlc.high')}</th><th>{t('ohlc.low')}</th><th>{t('ohlc.close')}</th></>:lines?.map(l=><th key={l.name}>{l.name}</th>)}</tr></thead>
        <tbody>{rows}</tbody>
      </table></div>}
    </details>
  </figure>;
}
