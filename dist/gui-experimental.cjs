"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const t=require("solid-js/web"),y=require("solid-js"),L=require("@opencode/plugin/gui"),be=require("@opencode/plugin/rpc"),ve=["monthly","weekly","daily","collapsed","yearly"],xe=new Intl.NumberFormat("en-US");function R(e){return xe.format(Math.max(0,Math.round(e)))}function E(e){return`$${Math.max(0,e).toFixed(2)}`}function $e(e){if(!Number.isFinite(e))return"—";const r=(Math.max(0,Math.min(1,e))*100).toFixed(1);return`${r.endsWith(".0")?r.slice(0,-2):r}%`}function _e(e){const n=e.input+e.cached;return n>0?e.cached/n:Number.NaN}const q=[[1e9,"B"],[1e6,"M"],[1e3,"K"]];function Y(e){return e.includes(".")?e.replace(/\.?0+$/,""):e}function F(e){const n=Math.max(0,e);if(!Number.isFinite(n)||n===0)return"0";if(n<1)return n.toFixed(2);if(n<=1e3)return Y(n.toPrecision(4));for(let r=0;r<q.length;r++){const[l,o]=q[r];if(n<l)continue;const i=Y((n/l).toPrecision(4));if(r>0&&Number(i)>=1e3){const[g,p]=q[r-1];return`${Y((n/g).toPrecision(4))} ${p}`}return`${i} ${o}`}return`${Y((n/1e9).toPrecision(4))} B`}function K(e){return e.toString().padStart(2,"0")}function Z(e){return`${e.getFullYear()}-${K(e.getMonth()+1)}-${K(e.getDate())}`}function M(e,n=new Date){if(e==="daily"){const l=new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime();return{label:Z(n),start:l}}if(e==="weekly"){const l=new Date(n.getFullYear(),n.getMonth(),n.getDate());return l.setDate(l.getDate()-(n.getDay()+6)%7),{label:Z(l),start:l.getTime()}}if(e==="yearly"){const l=new Date(n.getFullYear(),0,1).getTime();return{label:`${n.getFullYear()}`,start:l}}const r=new Date(n.getFullYear(),n.getMonth(),1).getTime();return{label:`${n.getFullYear()}-${K(n.getMonth()+1)}`,start:r}}function D(e,n){return e==="monthly"?`Monthly tokens ${n}`:e==="weekly"?`Weekly tokens ${n}`:e==="daily"?`Daily tokens ${n}`:`Yearly tokens ${n}`}function ke(e){const n=e.indexOf("/");return n<0?"":e.slice(0,n)}function Se(e,n){const r=n[0],l=r===void 0?"":n.length>1?`${r.id} +${n.length-1}`:r.id;return[ke(e),l].filter(o=>o!=="")}function Ce(e){return(e.split("/").pop()??e).split("-").map(r=>r.length>0?r[0].toUpperCase()+r.slice(1):r).join(" ")}function we(e,n){return n.get(e)??Ce(e)}function Me(e,n){const r=[...n].sort((o,i)=>o.providerID===i.providerID?0:o.providerID<i.providerID?-1:1);let l=!1;for(const o of r){const i=o.name?.trim();i&&e.get(o.id)!==i&&(e.set(o.id,i),l=!0)}return l}function De(e){let n=5381;for(let r=0;r<e.length;r++)n=(n<<5)+n+e.charCodeAt(r)>>>0;return n}function G(e){return Math.max(0,Math.min(255,Math.round(e))).toString(16).padStart(2,"0")}const Ee=.58,Q=.45;function U(e,n=Ee){const r=De("1048"+e)%360,o=(1-Math.abs(2*n-1))*.45,i=o*(1-Math.abs(r/60%2-1)),g=n-o/2;let p=0,b=0,$=0;return r<60?(p=o,b=i):r<120?(p=i,b=o):r<180?(b=o,$=i):r<240?(b=i,$=o):r<300?(p=i,$=o):(p=o,$=i),`#${G((p+g)*255)}${G((b+g)*255)}${G(($+g)*255)}`}function Ie(e){const n=e.input+e.output+e.cached;return[{value:R(n),label:"total"},{value:R(e.input),label:"input"},{value:R(e.output),label:"output"},{value:R(e.cached),label:"cached"},{value:E(e.cost),label:"spent"},{value:$e(_e(e)),label:"cache rate"},{value:R(e.typedChars),label:"user typed char"}]}function Ne(e){return ve.includes(e)?e:"monthly"}const Te=be.Rpc.define({id:"opencode-token-usage.usage",methods:{userChars:{input:{type:"object",properties:{from:{type:"number"},to:{type:"number"}},required:["from","to"],additionalProperties:!1},output:{type:"object",properties:{chars:{type:"number"},messages:{type:"number"}},required:["chars","messages"],additionalProperties:!1}}},events:{}});var Ae=t.template("<div class=mt-status data-component=monthly-tokens-status><div class=mt-status-right><span class=mt-status-period> · "),Oe=t.template("<span class=mt-status-note>"),ee=t.template("<span class=mt-status-sep>"),Le=t.template("<span class=mt-status-total> tokens · "),Re=t.template("<span class=mt-status-model><span class=mt-status-dot></span><span class=mt-status-name></span><span class=mt-status-num> tokens · "),Fe=t.template("<div class=mt-panel><div class=mt-top><span class=mt-title></span></div><div class=mt-range><span class=mt-range-label>Period"),ze=t.template("<div class=mt-error>Usage unavailable: "),Pe=t.template("<span>Loading usage…"),je=t.template("<div class=mt-loading>"),Ye=t.template("<span class=mt-note>No usage data yet."),Ue=t.template("<div class=mt-metrics>"),Be=t.template("<div class=mt-section><div class=mt-section-title>Top models</div><div class=mt-models>"),qe=t.template("<div class=mt-metric><span class=mt-value></span><span class=mt-label>"),Ge=t.template("<div class=mt-model><div class=mt-model-name></div><div class=mt-model-row><div class=mt-tags></div><div class=mt-nums><span class=mt-num> tokens</span><span class=mt-num>"),Ke=t.template("<span class=mt-tag>");const He=7,Je=6e4,We="monthly",Ve="usage",te="usage",oe="monthly-tokens.range",ne="monthly-tokens.cache",se="monthly-tokens.model-names",Xe=2e3,ae={monthly:"Monthly",weekly:"Weekly",daily:"Daily",yearly:"Yearly"},Ze=["monthly","weekly","daily","yearly"].map(e=>({value:e,label:ae[e]}));function Qe(){try{const e=Ne(localStorage.getItem(oe));return e==="collapsed"?"monthly":e}catch{return"monthly"}}function et(e){try{localStorage.setItem(oe,e)}catch{}}function re(e){return e.input+e.output+e.cached}function tt(e,n,r){const l=new Map;for(const o of e.models){const i=o.tokens.input+o.tokens.output+o.tokens.reasoning+o.tokens.cache.read+o.tokens.cache.write,g=o.model.id;let p=l.get(g);p||(p={tokens:0,cost:0,providers:new Map},l.set(g,p)),p.tokens+=i,p.cost+=o.cost;const b=o.model.providerID;b!==""&&p.providers.set(b,(p.providers.get(b)??0)+i)}return{label:n,totals:{input:e.tokens.input,output:e.tokens.output+e.tokens.reasoning,cached:e.tokens.cache.read+e.tokens.cache.write,cost:e.cost,typedChars:r},models:[...l.entries()].map(([o,i])=>({modelID:o,tokens:i.tokens,cost:i.cost,providers:[...i.providers.entries()].map(([g,p])=>({id:g,tokens:p})).sort((g,p)=>p.tokens-g.tokens)})).sort((o,i)=>i.tokens-o.tokens).slice(0,He)}}const nt=`
.mt-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  overflow-y: auto;
  padding: 12px 14px 18px;
  color: inherit;
  font-size: 12px;
  line-height: 1.4;
}
.mt-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.mt-title {
  font-size: 13px;
  font-weight: 600;
}
.mt-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}
.mt-metric {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}
.mt-value {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.mt-label {
  font-size: 10px;
  letter-spacing: 0.08em;
  opacity: 0.55;
  text-transform: uppercase;
}
.mt-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mt-section-title {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.75;
}
.mt-models {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mt-model {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 10px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
}
.mt-model:first-child {
  padding-top: 0;
  border-top: none;
}
.mt-model-name {
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mt-model-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
}
.mt-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}
.mt-tag {
  max-width: 100%;
  overflow: hidden;
  padding: 1px 6px;
  border: 1px solid color-mix(in srgb, currentColor 35%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, currentColor 12%, transparent);
  font-size: 10px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mt-nums {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
}
.mt-num {
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
}
.mt-note {
  font-size: 11px;
  opacity: 0.6;
}
.mt-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  opacity: 0.7;
}
.mt-error {
  font-size: 11px;
  color: #d9534f;
  overflow-wrap: anywhere;
}
.mt-range {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.mt-range-label {
  font-size: 10px;
  letter-spacing: 0.08em;
  opacity: 0.55;
  text-transform: uppercase;
}
.mt-select {
  min-width: 124px;
}
.mt-status {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  width: 100%;
  height: 28px;
  padding: 0 12px;
  border-top: 1px solid rgba(128, 128, 128, 0.22);
  background: rgba(128, 128, 128, 0.06);
  color: inherit;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
  overflow: hidden;
}
.mt-status-period {
  flex: none;
  font-weight: 600;
  opacity: 0.7;
}
.mt-status-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}
.mt-status-total {
  flex: none;
  opacity: 0.85;
}
.mt-status-sep {
  flex: none;
  width: 1px;
  height: 12px;
  background: currentColor;
  opacity: 0.18;
}
.mt-status-model {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.mt-status-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 999px;
}
.mt-status-name {
  min-width: 0;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
}
.mt-status-num {
  flex: none;
}
.mt-status-note {
  flex: none;
  opacity: 0.55;
}
`,st=L.Plugin.define({setup(e){const n=new Set(["monthly","yearly"]),r=8,l=new Map;try{const s=localStorage.getItem(se),a=s===null?void 0:JSON.parse(s);if(a&&typeof a=="object")for(const[h,u]of Object.entries(a))typeof u=="string"&&u!==""&&l.set(h,u)}catch{}const[o,i]=y.createSignal(0),g=s=>(o(),we(s,l)),p=async()=>{try{const s=await e.client.model.list();if(!Me(l,s.data))return;for(;l.size>Xe;){const a=l.keys().next();if(a.done)break;l.delete(a.value)}try{localStorage.setItem(se,JSON.stringify(Object.fromEntries(l)))}catch{}i(a=>a+1)}catch(s){console.error(`[token-usage] model list failed: ${s}`)}},b=new Map,$=s=>`${s}|${M(s).label}`,le=s=>{const a=s;return typeof a=="object"&&a!==null&&typeof a.label=="string"&&typeof a.totals=="object"&&Array.isArray(a.models)};try{const s=localStorage.getItem(ne);if(s!==null){const a=JSON.parse(s);for(const[h,u]of Object.entries(a))typeof u?.at=="number"&&le(u.snapshot)&&b.set(h,{snapshot:u.snapshot,at:u.at})}}catch{}const ie=()=>{try{const s=[...b.entries()].sort((a,h)=>h[1].at-a[1].at).slice(0,r);localStorage.setItem(ne,JSON.stringify(Object.fromEntries(s)))}catch{}},H=s=>{if(n.has(s))return b.get($(s))?.snapshot},[v,ce]=y.createSignal(Qe()),[k,J]=y.createSignal(H(v())),[I,W]=y.createSignal(!1),[N,V]=y.createSignal();let T=0;const A=async()=>{const s=++T,a=v(),{label:h,start:u}=M(a);W(!0),V(void 0);try{const m=await e.client.experimental.session.stats({from:u,to:Date.now(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,tools:"none"});if(e.signal.aborted||s!==T)return;let d=0;try{const f=await e.client.rpc(Te).userChars({from:u,to:Date.now()});d=typeof f?.chars=="number"?f.chars:0}catch(f){console.error(`[token-usage] user char count failed: ${f}`)}if(e.signal.aborted||s!==T)return;const x=tt(m,h,d);J(x),n.has(a)&&(b.set($(a),{snapshot:x,at:Date.now()}),ie())}catch(m){if(e.signal.aborted||s!==T)return;V(m instanceof Error?m.message:String(m))}finally{!e.signal.aborted&&s===T&&W(!1)}},ue=s=>{s!==v()&&(ce(s),et(s),J(H(s)),A())};A(),p();const pe=setInterval(()=>{A()},Je);y.onCleanup(()=>clearInterval(pe));const me=()=>{const s=e.sessions.current();if(s){e.layout.open(`${e.id}:${te}`,s);return}e.dialogs.open(a=>t.createComponent(e.ui.Dialog,{get title(){return D(v(),k()?.label??M(v()).label)},description:"Usage across every session on this server.",size:"large",get footer(){return[t.createComponent(e.ui.Button,{variant:"ghost",icon:"refresh",get busy(){return I()},onClick:()=>{A()},children:"Refresh"}),t.createComponent(e.ui.Button,{variant:"contrast",get onClick(){return a.close},children:"Close"})]},get children(){return t.createComponent(X,{})}}))},de={id:Ve,title:"Token usage"};e.add(L.Panel,{id:"usage",region:"side",width:360,list:s=>s.open.includes(te)?[de]:[],render:()=>t.createComponent(X,{})}),e.add(L.TitlebarItem,()=>{const s=k(),a=N(),h=v(),u=s?.label??M(h).label,m=a!==void 0&&s===void 0;return{id:We,label:s?`Tokens ${F(re(s.totals))} · ${E(s.totals.cost)}`:m?"Tokens unavailable":"Tokens",title:s?D(h,s.label):m?`Token usage unavailable: ${a}`:`Loading ${D(h,u)}`,icon:m?"circle-exclamation":"status",busy:I()&&s===void 0,run:me}}),e.add(L.Slot,{at:"window.bottom",order:0,render:()=>t.createComponent(fe,{})}),e.add(L.Style,nt);function fe(){const s=()=>v(),a=()=>k()?.label??M(s()).label,h=()=>{const u=k();return u?D(s(),u.label):N()?`Token usage unavailable: ${N()}`:`Loading ${D(s(),a())}`};return(()=>{var u=Ae(),m=u.firstChild,d=m.firstChild,x=d.firstChild;return t.insert(d,()=>ae[s()],x),t.insert(d,a,null),t.insert(m,t.createComponent(y.Show,{get when(){return k()},keyed:!0,get fallback(){return(()=>{var f=Oe();return t.insert(f,(()=>{var c=t.memo(()=>!!N());return()=>c()?"Usage unavailable":I()?"Loading usage…":"No usage data yet."})()),f})()},children:f=>[ee(),(()=>{var c=Le(),_=c.firstChild;return t.insert(c,()=>F(re(f.totals)),_),t.insert(c,()=>E(f.totals.cost),null),c})(),t.createComponent(y.Show,{get when(){return f.models[0]},keyed:!0,children:c=>{const _=g(c.modelID),z=U(c.modelID),P=U(c.modelID,Q);return[ee(),(()=>{var S=Re(),j=S.firstChild,C=j.nextSibling,w=C.nextSibling,O=w.firstChild;return t.setStyleProperty(j,"background",z),t.setStyleProperty(C,"color",z),t.insert(C,_),t.setStyleProperty(w,"color",P),t.insert(w,()=>F(c.tokens),O),t.insert(w,()=>E(c.cost),null),t.effect(()=>t.setAttribute(S,"title",`${_}: ${F(c.tokens)} tokens · ${E(c.cost)}`)),S})()]}})]}),null),t.effect(()=>t.setAttribute(u,"title",h())),u})()}function X(){return(()=>{var s=Fe(),a=s.firstChild,h=a.firstChild,u=a.nextSibling;return u.firstChild,t.insert(h,()=>D(v(),k()?.label??M(v()).label)),t.insert(a,t.createComponent(e.ui.IconButton,{icon:"refresh",label:"Refresh token usage",size:"small",get busy(){return I()},onClick:()=>{A()}}),null),t.insert(u,t.createComponent(e.ui.Select,{class:"mt-select",label:"Usage period",options:Ze,get value(){return v()},onChange:ue}),null),t.insert(s,t.createComponent(y.Show,{get when(){return N()},children:m=>(()=>{var d=ze();return d.firstChild,t.insert(d,m,null),d})()}),null),t.insert(s,t.createComponent(y.Show,{get when(){return k()},get fallback(){return(()=>{var m=je();return t.insert(m,t.createComponent(y.Show,{get when(){return I()},get fallback(){return Ye()},get children(){return[t.createComponent(e.ui.Loader,{size:"small"}),Pe()]}})),m})()},children:m=>[(()=>{var d=Ue();return t.insert(d,t.createComponent(y.For,{get each(){return Ie(m().totals)},children:x=>(()=>{var f=qe(),c=f.firstChild,_=c.nextSibling;return t.insert(c,()=>x.value),t.insert(_,()=>x.label),f})()})),d})(),t.createComponent(y.Show,{get when(){return m().models.length>0},get children(){var d=Be(),x=d.firstChild,f=x.nextSibling;return t.insert(f,t.createComponent(y.For,{get each(){return m().models},children:c=>{const _=U(c.modelID),z=U(c.modelID,Q);return(()=>{var P=Ge(),S=P.firstChild,j=S.nextSibling,C=j.firstChild,w=C.nextSibling,O=w.firstChild,ge=O.firstChild,he=O.nextSibling;return t.setStyleProperty(S,"color",_),t.insert(S,()=>g(c.modelID)),t.insert(C,t.createComponent(y.For,{get each(){return Se(c.modelID,c.providers)},children:ye=>(()=>{var B=Ke();return t.setStyleProperty(B,"color",z),t.insert(B,ye),B})()})),t.insert(O,()=>F(c.tokens),ge),t.insert(he,()=>E(c.cost)),P})()}})),d}})]}),null),s})()}}});exports.default=st;
