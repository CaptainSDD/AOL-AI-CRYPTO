import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Radio,RefreshCw,type LucideIcon} from 'lucide-react';
import {useT} from './i18n';
import {decimal,parseDecimal} from './format';

export function Empty({text,loading=false,retry,action,icon:Icon=Radio}:{text:string;loading?:boolean;retry?:()=>void;action?:ReactNode;icon?:LucideIcon}){
  const t=useT();
  return <div className="empty" role="status">{loading?<RefreshCw size={20} className="spin"/>:<Icon size={20}/>}<span>{text}</span>{retry&&<button onClick={retry}>{t('retry')}</button>}{action}</div>;
}

/* A number field that accepts a decimal comma or point; native number inputs silently drop the one the browser does not expect. */
export function DecimalInput({id,value,onChange,invalid,describedBy}:{id?:string;value:number;onChange:(v:number)=>void;invalid?:boolean;describedBy?:string}){
  const {locale}=useT();
  const [text,setText]=useState(()=>decimal(locale,value));
  const shownIn=useRef(locale);
  useEffect(()=>{
    const moved=shownIn.current!==locale;
    shownIn.current=locale;
    setText(old=>moved&&Number.isFinite(value)||!Object.is(parseDecimal(old,locale),value)?decimal(locale,value):old);
  },[value,locale]);
  return <input id={id} type="text" inputMode="decimal" autoComplete="off" value={text} aria-invalid={invalid||undefined} aria-describedby={describedBy}
    onChange={e=>{setText(e.target.value);onChange(parseDecimal(e.target.value,locale));}}
    onBlur={()=>{if(Number.isFinite(value))setText(decimal(locale,value));}}/>;
}

/* An inline confirmation: focus starts on Cancel, Escape closes, focus returns to the trigger. */
export function Confirm({text,action,danger=false,onConfirm,onCancel}:{text:string;action:string;danger?:boolean;onConfirm:()=>void;onCancel:()=>void}){
  const t=useT();
  const cancel=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const trigger=document.activeElement as HTMLElement|null;
    cancel.current?.focus();
    return ()=>{if(trigger?.isConnected)trigger.focus();};
  },[]);
  return <div className="notice wide" role="alertdialog" aria-label={action} aria-describedby="confirm-text"
    onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onCancel();}}}>
    <span id="confirm-text">{text}</span>
    <button ref={cancel} onClick={onCancel}>{t('sim.cancel')}</button>
    <button className={danger?'danger':'primary'} onClick={onConfirm}>{action}</button>
  </div>;
}

/* A table that scrolls on wide screens and stacks into rows on phones. */
export function Table({label,children}:{label:string;children:ReactNode}){
  return <div className="scroll" tabIndex={0} role="region" aria-label={label}><table>{children}</table></div>;
}
