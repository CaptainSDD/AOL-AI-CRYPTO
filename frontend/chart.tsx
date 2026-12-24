import {useEffect,useRef} from 'react';
import {CandlestickSeries,HistogramSeries,LineSeries,createChart,ColorType,type IChartApi,type UTCTimestamp} from 'lightweight-charts';
export type Bar={t:number;open:number;high:number;low:number;close:number;volume:number};
export type Point={t:number;value:number};
type Line={data:Point[];color:string;scale?:string};
const time=(t:number)=>Math.floor(t/1000) as UTCTimestamp;
export function Chart({bars,lines,ema=false,volume=false,height=400,surface='#101925',gridColor='#1d2a3a',textColor='#9aaec6'}:{bars?:Bar[];lines?:Line[];ema?:boolean;volume?:boolean;height?:number;surface?:string;gridColor?:string;textColor?:string}){
  const host=useRef<HTMLDivElement>(null), chart=useRef<IChartApi|null>(null);
  const old=useRef<ReturnType<IChartApi['addSeries']>[]>([]);
  const initialized=useRef(false);
  useEffect(()=>{
    if(!host.current)return;
    const instance=createChart(host.current,{autoSize:true,height,layout:{background:{type:ColorType.Solid,color:surface},textColor,fontFamily:'JetBrains Mono Variable'},grid:{vertLines:{color:gridColor},horzLines:{color:gridColor}},timeScale:{borderColor:'#26364a',timeVisible:true},rightPriceScale:{borderColor:'#26364a'}});
    chart.current=instance;old.current=[];initialized.current=false;
    let width=host.current.clientWidth;
    const resize=new ResizeObserver(([entry])=>{
      const next=entry.contentRect.width;
      if(Math.abs(next-width)>2){width=next;instance.timeScale().fitContent();}
    });
    resize.observe(host.current);
    return ()=>{resize.disconnect();instance.remove();chart.current=null;};
  },[height,surface,gridColor,textColor]);
  useEffect(()=>{
    const c=chart.current;if(!c)return;
    const prior=c.timeScale().getVisibleLogicalRange();
    for(const s of old.current)c.removeSeries(s);
    old.current=[];
    if(bars?.length){
      const s=c.addSeries(CandlestickSeries,{upColor:'#41d3ab',downColor:'#ee7d92',wickUpColor:'#41d3ab',wickDownColor:'#ee7d92',borderVisible:false});
      old.current.push(s);s.setData(bars.map(b=>({...b,time:time(b.t)})));
      if(volume){
        const v=c.addSeries(HistogramSeries,{priceScaleId:'vol',priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false});
        v.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});
        v.setData(bars.map(b=>({time:time(b.t),value:b.volume,color:b.close>=b.open?'#28675d':'#673d51'})));old.current.push(v);
      }
      if(ema){
        let avg=bars[0].close;const a=c.addSeries(LineSeries,{color:'#e8bb7f',lineWidth:1,priceLineVisible:false});
        a.setData(bars.map(b=>({time:time(b.t),value:avg+=(b.close-avg)*2/21})));old.current.push(a);
      }
    }
    for(const l of lines??[]){
      const s=c.addSeries(LineSeries,{color:l.color,lineWidth:2,priceScaleId:l.scale||'right',priceLineVisible:false});
      const points=[...new Map(l.data.map(d=>[time(d.t),{time:time(d.t),value:d.value}])).values()].sort((a,b)=>a.time-b.time);
      s.setData(points);old.current.push(s);
    }
    if(initialized.current&&prior&&bars)c.timeScale().setVisibleLogicalRange(prior);else c.timeScale().fitContent();
    initialized.current=true;
  },[bars,lines,ema,volume,height]);
  return <div className="plot" role="img" aria-label={bars?'Interactive BTC candlestick chart':'Interactive time series'} ref={host} style={{height}}/>;
}
