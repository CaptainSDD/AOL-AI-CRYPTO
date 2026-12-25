import {useEffect,useState,useCallback} from 'react';
import type {Bar} from './chart';
/* A null path means the data is not needed now, so nothing is requested. */
export function useFeed<T>(path:string|null,interval:number){
  const [result,set]=useState<{key:string|null;value:T|null;error:boolean;loading:boolean;at?:number;checkedAt?:number}>({key:path,value:null,error:false,loading:true});
  const [revision,bump]=useState(0);
  const refresh=useCallback(()=>bump(n=>n+1),[]);
  useEffect(()=>{
    if(path===null)return;
    const url:string=path;
    let active=true,timer:number,request:AbortController|undefined;
    async function poll(){
      request=new AbortController();const limit=window.setTimeout(()=>request?.abort(),22000);
      let failed=false;
      try{
        const res=await fetch(url,{signal:request.signal});if(!res.ok)throw Error('API unavailable');
        const value=await res.json() as T;if(active)set({key:path,value,error:false,loading:false,at:Date.now(),checkedAt:Date.now()});
      }catch{
        failed=true;
        if(active)set(previous=>({key:path,value:previous.key===path?previous.value:null,error:true,loading:false,at:previous.key===path?previous.at:undefined,checkedAt:Date.now()}));
      }finally{clearTimeout(limit);if(active)timer=window.setTimeout(poll,failed?Math.min(interval,5000):interval);}
    }
    poll();return()=>{active=false;clearTimeout(timer);request?.abort()};
  },[path,interval,revision]);
  return {...result,value:result.key===path?result.value:null,loading:path!==null&&(result.loading||result.key!==path),refresh};
}
type Stream={price?:number;time?:number;bar?:Bar;interval?:string;barTime?:number;receivedAt?:number};
export function useStream(tf:string,enabled:boolean){
  const [data,set]=useState<Stream>({});
  useEffect(()=>{
    if(!enabled)return;
    let active=true,delay=1000,timer:number,watch:number,ws:WebSocket|undefined;
    function connect(){
      ws=new WebSocket('wss://data-stream.binance.vision/stream?streams=btcusdt@aggTrade/btcusdt@kline_'+tf);
      let last=Date.now();watch=window.setInterval(()=>{if(Date.now()-last>22000)ws?.close()},5000);
      ws.onmessage=e=>{
        try{
          const r=JSON.parse(e.data).data;const stamp=Date.now();
          if(r.s!=='BTCUSDT'||typeof r.E!=='number'||Math.abs(stamp-r.E)>60000)return;
          if(r.e==='aggTrade'&&Number(r.p)>0&&Number.isFinite(Number(r.p))){
            const tradeTime=Number(r.T);
            if(!Number.isFinite(tradeTime)||Math.abs(stamp-tradeTime)>60000)return;
            last=stamp;delay=1000;set(prev=>tradeTime<(prev.time||0)?prev:{...prev,price:Number(r.p),time:tradeTime,receivedAt:stamp});
          }
          if(r.e==='kline'&&r.k.i===tf){
            const [t,open,high,low,close,volume]=[r.k.t,r.k.o,r.k.h,r.k.l,r.k.c,r.k.v].map(Number);
            if([t,open,high,low,close,volume].every(Number.isFinite)&&low>0&&low<=Math.min(open,close)&&high>=Math.max(open,close)&&volume>=0){
              last=stamp;delay=1000;set(prev=>({...prev,interval:tf,barTime:r.E,bar:{t,open,high,low,close,volume}}));
            }
          }
        }catch{}
      };
      ws.onerror=()=>ws?.close();
      ws.onclose=()=>{clearInterval(watch);if(active){timer=window.setTimeout(connect,delay);delay=Math.min(delay*2,30000);}};
    }
    connect();return()=>{active=false;clearTimeout(timer);clearInterval(watch);ws?.close();};
  },[tf,enabled]);
  return enabled?data:{};
}
