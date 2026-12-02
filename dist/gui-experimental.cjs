"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const n=require("solid-js/web"),h=require("solid-js"),O=require("@opencode/plugin/gui"),be=require("@opencode/plugin/rpc"),ve=["monthly","weekly","daily","collapsed","yearly"],xe=new Intl.NumberFormat("en-US");function R(e){return xe.format(Math.max(0,Math.round(e)))}function N(e){return`$${Math.max(0,e).toFixed(2)}`}function $e(e){if(!Number.isFinite(e))return"—";const s=(Math.max(0,Math.min(1,e))*100).toFixed(1);return`${s.endsWith(".0")?s.slice(0,-2):s}%`}function _e(e){const t=e.input+e.cached;return t>0?e.cached/t:Number.NaN}const q=[[1e9,"B"],[1e6,"M"],[1e3,"K"]];function Y(e){return e.includes(".")?e.replace(/\.?0+$/,""):e}function F(e){const t=Math.max(0,e);if(!Number.isFinite(t)||t===0)return"0";if(t<1)return t.toFixed(2);if(t<=1e3)return Y(t.toPrecision(4));for(let s=0;s<q.length;s++){const[a,o]=q[s];if(t<a)continue;const l=Y((t/a).toPrecision(4));if(s>0&&Number(l)>=1e3){const[g,u]=q[s-1];return`${Y((t/g).toPrecision(4))} ${u}`}return`${l} ${o}`}return`${Y((t/1e9).toPrecision(4))} B`}function K(e){return e.toString().padStart(2,"0")}function Z(e){return`${e.getFullYear()}-${K(e.getMonth()+1)}-${K(e.getDate())}`}function M(e,t=new Date){if(e==="daily"){const a=new Date(t.getFullYear(),t.getMonth(),t.getDate()).getTime();return{label:Z(t),start:a}}if(e==="weekly"){const a=new Date(t.getFullYear(),t.getMonth(),t.getDate());return a.setDate(a.getDate()-(t.getDay()+6)%7),{label:Z(a),start:a.getTime()}}if(e==="yearly"){const a=new Date(t.getFullYear(),0,1).getTime();return{label:`${t.getFullYear()}`,start:a}}const s=new Date(t.getFullYear(),t.getMonth(),1).getTime();return{label:`${t.getFullYear()}-${K(t.getMonth()+1)}`,start:s}}function D(e,t){return e==="monthly"?`Monthly tokens ${t}`:e==="weekly"?`Weekly tokens ${t}`:e==="daily"?`Daily tokens ${t}`:`Yearly tokens ${t}`}function ke(e){const t=e.indexOf("/");return t<0?"":e.slice(0,t)}function Se(e,t){const s=t[0],a=s===void 0?"":t.length>1?`${s.id} +${t.length-1}`:s.id;return[ke(e),a].filter(o=>o!=="")}function Ce(e){return(e.split("/").pop()??e).split("-").map(s=>s.length>0?s[0].toUpperCase()+s.slice(1):s).join(" ")}function we(e,t){return t.get(e)??Ce(e)}function Me(e,t){const s=[...e.entries()].map(([a,o])=>({id:a,name:o}));return s.length>t?s.slice(-t):s}function De(e){const t=new Map;if(!Array.isArray(e))return t;for(const s of e)typeof s?.id!="string"||s.id===""||typeof s.name!="string"||s.name===""||t.set(s.id,s.name);return t}function Ne(e,t){const s=[...t].sort((o,l)=>o.providerID===l.providerID?0:o.providerID<l.providerID?-1:1);let a=!1;for(const o of s){const l=o.name?.trim();l&&e.get(o.id)!==l&&(e.set(o.id,l),a=!0)}return a}function Ee(e){let t=5381;for(let s=0;s<e.length;s++)t=(t<<5)+t+e.charCodeAt(s)>>>0;return t}function G(e){return Math.max(0,Math.min(255,Math.round(e))).toString(16).padStart(2,"0")}const Ie=.58,Q=.45;function U(e,t=Ie){const s=Ee("1048"+e)%360,o=(1-Math.abs(2*t-1))*.45,l=o*(1-Math.abs(s/60%2-1)),g=t-o/2;let u=0,y=0,$=0;return s<60?(u=o,y=l):s<120?(u=l,y=o):s<180?(y=o,$=l):s<240?(y=l,$=o):s<300?(u=l,$=o):(u=o,$=l),`#${G((u+g)*255)}${G((y+g)*255)}${G(($+g)*255)}`}function Ae(e){const t=e.input+e.output+e.cached;return[{value:R(t),label:"total"},{value:R(e.input),label:"input"},{value:R(e.output),label:"output"},{value:R(e.cached),label:"cached"},{value:N(e.cost),label:"spent"},{value:$e(_e(e)),label:"cache rate"},{value:R(e.typedChars),label:"user typed char"}]}function Te(e){return ve.includes(e)?e:"monthly"}const Le=be.Rpc.define({id:"opencode-token-usage.usage",methods:{userChars:{input:{type:"object",properties:{from:{type:"number"},to:{type:"number"}},required:["from","to"],additionalProperties:!1},output:{type:"object",properties:{chars:{type:"number"},messages:{type:"number"}},required:["chars","messages"],additionalProperties:!1}}},events:{}});var Oe=n.template("<div class=mt-status data-component=monthly-tokens-status><div class=mt-status-right><span class=mt-status-period> · "),Re=n.template("<span class=mt-status-note>"),ee=n.template("<span class=mt-status-sep>"),Fe=n.template("<span class=mt-status-total> tokens · "),Pe=n.template("<span class=mt-status-model><span class=mt-status-dot></span><span class=mt-status-name></span><span class=mt-status-num> tokens · "),ze=n.template("<div class=mt-panel><div class=mt-top><span class=mt-title></span></div><div class=mt-range><span class=mt-range-label>Period"),je=n.template("<div class=mt-error>Usage unavailable: "),Ye=n.template("<span>Loading usage…"),Ue=n.template("<div class=mt-loading>"),Be=n.template("<span class=mt-note>No usage data yet."),qe=n.template("<div class=mt-metrics>"),Ge=n.template("<div class=mt-section><div class=mt-section-title>Top models</div><div class=mt-models>"),Ke=n.template("<div class=mt-metric><span class=mt-value></span><span class=mt-label>"),He=n.template("<div class=mt-model><div class=mt-model-name></div><div class=mt-model-row><div class=mt-tags></div><div class=mt-nums><span class=mt-num> tokens</span><span class=mt-num>"),Je=n.template("<span class=mt-tag>");const We=7,Ve=6e4,Xe="monthly",Ze="usage",te="usage",oe="monthly-tokens.range",ne="monthly-tokens.cache",re="monthly-tokens.model-names",Qe=2e3,ae={monthly:"Monthly",weekly:"Weekly",daily:"Daily",yearly:"Yearly"},et=["monthly","weekly","daily","yearly"].map(e=>({value:e,label:ae[e]}));function tt(){try{const e=Te(localStorage.getItem(oe));return e==="collapsed"?"monthly":e}catch{return"monthly"}}function nt(e){try{localStorage.setItem(oe,e)}catch{}}function se(e){return e.input+e.output+e.cached}function rt(e,t,s){const a=new Map;for(const o of e.models){const l=o.tokens.input+o.tokens.output+o.tokens.reasoning+o.tokens.cache.read+o.tokens.cache.write,g=o.model.id;let u=a.get(g);u||(u={tokens:0,cost:0,providers:new Map},a.set(g,u)),u.tokens+=l,u.cost+=o.cost;const y=o.model.providerID;y!==""&&u.providers.set(y,(u.providers.get(y)??0)+l)}return{label:t,totals:{input:e.tokens.input,output:e.tokens.output+e.tokens.reasoning,cached:e.tokens.cache.read+e.tokens.cache.write,cost:e.cost,typedChars:s},models:[...a.entries()].map(([o,l])=>({modelID:o,tokens:l.tokens,cost:l.cost,providers:[...l.providers.entries()].map(([g,u])=>({id:g,tokens:u})).sort((g,u)=>u.tokens-g.tokens)})).sort((o,l)=>l.tokens-o.tokens).slice(0,We)}}const st=`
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
  /* 行高必须比 1 大：overflow: hidden 是为省略号服务的，会把内容盒外的
     部分一并切掉，而 line-height: 1 的行盒比字体升部+降部还矮，p/g/y 的
     下伸部分会被削平。1.4 只影响行盒，外层 28px 居中后仍有余量。 */
  line-height: 1.4;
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
`,ot=O.Plugin.define({setup(e){const t=new Set(["monthly","yearly"]),s=8,a=(()=>{try{const r=localStorage.getItem(re);return r===null?new Map:De(JSON.parse(r))}catch{return new Map}})(),[o,l]=h.createSignal(0),g=r=>(o(),we(r,a)),u=async()=>{try{const r=await e.client.model.list();if(!Ne(a,r.data))return;try{localStorage.setItem(re,JSON.stringify(Me(a,Qe)))}catch{}l(i=>i+1)}catch(r){console.error(`[token-usage] model list failed: ${r}`)}},y=new Map,$=r=>`${r}|${M(r).label}`,le=r=>{const i=r;return typeof i=="object"&&i!==null&&typeof i.label=="string"&&typeof i.totals=="object"&&Array.isArray(i.models)};try{const r=localStorage.getItem(ne);if(r!==null){const i=JSON.parse(r);for(const[b,m]of Object.entries(i))typeof m?.at=="number"&&le(m.snapshot)&&y.set(b,{snapshot:m.snapshot,at:m.at})}}catch{}const ie=()=>{try{const r=[...y.entries()].sort((i,b)=>b[1].at-i[1].at).slice(0,s);localStorage.setItem(ne,JSON.stringify(Object.fromEntries(r)))}catch{}},H=r=>{if(t.has(r))return y.get($(r))?.snapshot},[v,ce]=h.createSignal(tt()),[k,J]=h.createSignal(H(v())),[E,W]=h.createSignal(!1),[I,V]=h.createSignal();let A=0;const T=async()=>{const r=++A,i=v(),{label:b,start:m}=M(i);W(!0),V(void 0);try{const p=await e.client.experimental.session.stats({from:m,to:Date.now(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,tools:"none"});if(e.signal.aborted||r!==A)return;let d=0;try{const f=await e.client.rpc(Le).userChars({from:m,to:Date.now()});d=typeof f?.chars=="number"?f.chars:0}catch(f){console.error(`[token-usage] user char count failed: ${f}`)}if(e.signal.aborted||r!==A)return;const x=rt(p,b,d);J(x),t.has(i)&&(y.set($(i),{snapshot:x,at:Date.now()}),ie())}catch(p){if(e.signal.aborted||r!==A)return;V(p instanceof Error?p.message:String(p))}finally{!e.signal.aborted&&r===A&&W(!1)}},ue=r=>{r!==v()&&(ce(r),nt(r),J(H(r)),T())};T(),u();const pe=setInterval(()=>{T()},Ve);h.onCleanup(()=>clearInterval(pe));const me=()=>{const r=e.sessions.current();if(r){e.layout.open(`${e.id}:${te}`,r);return}e.dialogs.open(i=>n.createComponent(e.ui.Dialog,{get title(){return D(v(),k()?.label??M(v()).label)},description:"Usage across every session on this server.",size:"large",get footer(){return[n.createComponent(e.ui.Button,{variant:"ghost",icon:"refresh",get busy(){return E()},onClick:()=>{T()},children:"Refresh"}),n.createComponent(e.ui.Button,{variant:"contrast",get onClick(){return i.close},children:"Close"})]},get children(){return n.createComponent(X,{})}}))},de={id:Ze,title:"Token usage"};e.add(O.Panel,{id:"usage",region:"side",width:360,list:r=>r.open.includes(te)?[de]:[],render:()=>n.createComponent(X,{})}),e.add(O.TitlebarItem,()=>{const r=k(),i=I(),b=v(),m=r?.label??M(b).label,p=i!==void 0&&r===void 0;return{id:Xe,label:r?`Tokens ${F(se(r.totals))} · ${N(r.totals.cost)}`:p?"Tokens unavailable":"Tokens",title:r?D(b,r.label):p?`Token usage unavailable: ${i}`:`Loading ${D(b,m)}`,icon:p?"circle-exclamation":"status",busy:E()&&r===void 0,run:me}}),e.add(O.Slot,{at:"window.bottom",order:0,render:()=>n.createComponent(fe,{})}),e.add(O.Style,st);function fe(){const r=()=>v(),i=()=>k()?.label??M(r()).label,b=()=>{const m=k();return m?D(r(),m.label):I()?`Token usage unavailable: ${I()}`:`Loading ${D(r(),i())}`};return(()=>{var m=Oe(),p=m.firstChild,d=p.firstChild,x=d.firstChild;return n.insert(d,()=>ae[r()],x),n.insert(d,i,null),n.insert(p,n.createComponent(h.Show,{get when(){return k()},keyed:!0,get fallback(){return(()=>{var f=Re();return n.insert(f,(()=>{var c=n.memo(()=>!!I());return()=>c()?"Usage unavailable":E()?"Loading usage…":"No usage data yet."})()),f})()},children:f=>[ee(),(()=>{var c=Fe(),_=c.firstChild;return n.insert(c,()=>F(se(f.totals)),_),n.insert(c,()=>N(f.totals.cost),null),c})(),n.createComponent(h.Show,{get when(){return f.models[0]},keyed:!0,children:c=>{const _=g(c.modelID),P=U(c.modelID),z=U(c.modelID,Q);return[ee(),(()=>{var S=Pe(),j=S.firstChild,C=j.nextSibling,w=C.nextSibling,L=w.firstChild;return n.setStyleProperty(j,"background",P),n.setStyleProperty(C,"color",P),n.insert(C,_),n.setStyleProperty(w,"color",z),n.insert(w,()=>F(c.tokens),L),n.insert(w,()=>N(c.cost),null),n.effect(()=>n.setAttribute(S,"title",`${_}: ${F(c.tokens)} tokens · ${N(c.cost)}`)),S})()]}})]}),null),n.effect(()=>n.setAttribute(m,"title",b())),m})()}function X(){return(()=>{var r=ze(),i=r.firstChild,b=i.firstChild,m=i.nextSibling;return m.firstChild,n.insert(b,()=>D(v(),k()?.label??M(v()).label)),n.insert(i,n.createComponent(e.ui.IconButton,{icon:"refresh",label:"Refresh token usage",size:"small",get busy(){return E()},onClick:()=>{T()}}),null),n.insert(m,n.createComponent(e.ui.Select,{class:"mt-select",label:"Usage period",options:et,get value(){return v()},onChange:ue}),null),n.insert(r,n.createComponent(h.Show,{get when(){return I()},children:p=>(()=>{var d=je();return d.firstChild,n.insert(d,p,null),d})()}),null),n.insert(r,n.createComponent(h.Show,{get when(){return k()},get fallback(){return(()=>{var p=Ue();return n.insert(p,n.createComponent(h.Show,{get when(){return E()},get fallback(){return Be()},get children(){return[n.createComponent(e.ui.Loader,{size:"small"}),Ye()]}})),p})()},children:p=>[(()=>{var d=qe();return n.insert(d,n.createComponent(h.For,{get each(){return Ae(p().totals)},children:x=>(()=>{var f=Ke(),c=f.firstChild,_=c.nextSibling;return n.insert(c,()=>x.value),n.insert(_,()=>x.label),f})()})),d})(),n.createComponent(h.Show,{get when(){return p().models.length>0},get children(){var d=Ge(),x=d.firstChild,f=x.nextSibling;return n.insert(f,n.createComponent(h.For,{get each(){return p().models},children:c=>{const _=U(c.modelID),P=U(c.modelID,Q);return(()=>{var z=He(),S=z.firstChild,j=S.nextSibling,C=j.firstChild,w=C.nextSibling,L=w.firstChild,ge=L.firstChild,he=L.nextSibling;return n.setStyleProperty(S,"color",_),n.insert(S,()=>g(c.modelID)),n.insert(C,n.createComponent(h.For,{get each(){return Se(c.modelID,c.providers)},children:ye=>(()=>{var B=Je();return n.setStyleProperty(B,"color",P),n.insert(B,ye),B})()})),n.insert(L,()=>F(c.tokens),ge),n.insert(he,()=>N(c.cost)),z})()}})),d}})]}),null),r})()}}});exports.default=ot;
