import {useEffect,useRef} from 'react';
import {useT} from './i18n';
import {CandlestickSeries,HistogramSeries,LineSeries,LineStyle,createChart,ColorType,type IChartApi,type ISeriesApi,type UTCTimestamp} from 'lightweight-charts';
export type Bar={t:number;open:number;high:number;low:number;close:number;volume:number};
export type Point={t:number;value:number};
type Line={data:Point[];live?:Point;color:string;scale?:string;dashed?:boolean};
const time=(t:number)=>Math.floor(t/1000) as UTCTimestamp;
const candlePoint=(bar:Bar)=>({...bar,time:time(bar.t)});
const volumePoint=(bar:Bar)=>({time:time(bar.t),value:bar.volume,color:bar.close>=bar.open?'#528782':'#a16a7e'});
const linePoint=(point:Point)=>({time:time(point.t),value:point.value});
const emaPoint=(bar:Bar,previous=bar.close)=>({time:time(bar.t),value:previous+(bar.close-previous)*2/21});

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
type LinePlot={series:ISeriesApi<'Line'>;line:Line;last?:ReturnType<typeof linePoint>};

export function Chart({theme,bars,liveBar,lines,ema=false,volume=false,height=400}:{
  theme:string;bars?:Bar[];liveBar?:Bar;lines?:Line[];ema?:boolean;volume?:boolean;height?:number;
}){
  const t=useT();
  const host=useRef<HTMLDivElement>(null), chart=useRef<IChartApi|null>(null);
  const candlePlot=useRef<CandlePlot|undefined>(undefined);
  const linePlots=useRef<LinePlot[]>([]);
  useEffect(()=>{
    if(!host.current)return;
    const instance=createChart(host.current,{
      autoSize:true,
      height,
      layout:{fontFamily:'JetBrains Mono Variable'},
      timeScale:{timeVisible:true},
    });
    chart.current=instance;
    candlePlot.current=undefined;
    linePlots.current=[];
    let width=host.current.clientWidth;
    const resize=new ResizeObserver(([entry])=>{
      const next=entry.contentRect.width;
      if(Math.abs(next-width)>2){width=next;instance.timeScale().fitContent();}
    });
    resize.observe(host.current);
    return ()=>{resize.disconnect();instance.remove();chart.current=null;};
  },[height]);
  useEffect(()=>{
    if(!host.current||!chart.current)return;
    const style=getComputedStyle(host.current);
    const color=(token:string)=>style.getPropertyValue(token).trim();
    const gridLine={color:color('--chart-grid')};
    const axis={borderColor:color('--line')};
    const crosshairLine={color:color('--chart-crosshair'),labelBackgroundColor:color('--chart-crosshair-label')};
    chart.current.applyOptions({
      layout:{background:{type:ColorType.Solid,color:color('--panel')},textColor:color('--muted')},
      grid:{vertLines:gridLine,horzLines:gridLine},
      timeScale:axis,
      rightPriceScale:axis,
      leftPriceScale:axis,
      crosshair:{vertLine:crosshairLine,horzLine:crosshairLine},
    });
  },[theme,height]);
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
    const range=keepRange?scale.getVisibleLogicalRange():null;

    const candle=previous?.candle??c.addSeries(CandlestickSeries,{
      upColor:'#41d3ab',downColor:'#ee7d92',wickUpColor:'#41d3ab',wickDownColor:'#ee7d92',borderVisible:false,
    });
    if(reload)candle.setData(bars.map(candlePoint));
    if(restoreLast)candle.update(candlePoint(last));
    if(reload?live:patch)candle.update(candlePoint(live??last));

    let histogram=previous?.histogram;
    if(volume){
      const seed=reload||!histogram;
      if(!histogram){
        histogram=c.addSeries(HistogramSeries,{
          priceScaleId:'vol',priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false,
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
      if(range)scale.setVisibleLogicalRange(range);
      else scale.fitContent();
    }
  },[bars,liveBar,ema,volume,height]);

  useEffect(()=>{
    const c=chart.current;
    if(!c)return;
    const previousPlots=linePlots.current;
    c.applyOptions({leftPriceScale:{visible:lines?.some(line=>line.scale==='left')??false}});
    let fit=false;
    linePlots.current=(lines??[]).map((line,index)=>{
      const previous=previousPlots[index];
      const options={
        color:line.color,lineStyle:line.dashed?LineStyle.Dashed:LineStyle.Solid,
        lineWidth:2 as const,priceScaleId:line.scale||'right',priceLineVisible:false,
        ...(line.scale==='left'?{priceFormat:{type:'volume' as const}}:{}),
      };
      const series=previous?.series??c.addSeries(LineSeries,options);
      if(previous&&(line.color!==previous.line.color||line.dashed!==previous.line.dashed||line.scale!==previous.line.scale)){
        series.applyOptions(options);
      }
      let last=previous?.last;
      const lastTimestamp=last?last.time*1000:-Infinity;
      const snapshotChanged=previous?.line.data!==line.data;
      const reload=snapshotChanged||dropsAppend(lastTimestamp,previous.line.live,line.live);
      if(reload){
        const unique=new Map(line.data.map(item=>{
          const point=linePoint(item);
          return [point.time,point];
        }));
        const points=[...unique.values()].sort((a,b)=>a.time-b.time);
        series.setData(points);
        last=points.at(-1);
      }else if(last&&restoresSnapshotTail(lastTimestamp,previous.line.live,line.live)){
        series.update(last);
      }
      if(reload?line.live:previous?.line.live!==line.live){
        const point=line.live?linePoint(line.live):last;
        if(point)series.update(point);
      }
      fit||=snapshotChanged;
      return {series,line,last};
    });
    for(const plot of previousPlots.slice(linePlots.current.length))c.removeSeries(plot.series);
    if(fit&&!bars)c.timeScale().fitContent();
  },[lines,bars,height]);
  return <div className="plot" role="img" aria-label={bars?t('chart.candles'):t('chart.series')} ref={host} style={{height}}/>;
}
