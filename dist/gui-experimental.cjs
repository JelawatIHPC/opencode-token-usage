"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const t=require("solid-js/web"),h=require("solid-js"),N=require("@opencode/plugin/gui"),de=["monthly","weekly","daily","collapsed","yearly"],ge=new Intl.NumberFormat("en-US");function P(e){return ge.format(Math.max(0,Math.round(e)))}function D(e){return`$${Math.max(0,e).toFixed(2)}`}function fe(e){if(!Number.isFinite(e))return"—";const r=(Math.max(0,Math.min(1,e))*100).toFixed(1);return`${r.endsWith(".0")?r.slice(0,-2):r}%`}function he(e){const n=e.input+e.cached;return n>0?e.cached/n:Number.NaN}const B=[[1e9,"B"],[1e6,"M"],[1e3,"K"]];function Y(e){return e.includes(".")?e.replace(/\.?0+$/,""):e}function R(e){const n=Math.max(0,e);if(!Number.isFinite(n)||n===0)return"0";if(n<1)return n.toFixed(2);if(n<=1e3)return Y(n.toPrecision(4));for(let r=0;r<B.length;r++){const[o,i]=B[r];if(n<o)continue;const p=Y((n/o).toPrecision(4));if(r>0&&Number(p)>=1e3){const[u,f]=B[r-1];return`${Y((n/u).toPrecision(4))} ${f}`}return`${p} ${i}`}return`${Y((n/1e9).toPrecision(4))} B`}function H(e){return e.toString().padStart(2,"0")}function Z(e){return`${e.getFullYear()}-${H(e.getMonth()+1)}-${H(e.getDate())}`}function w(e,n=new Date){if(e==="daily"){const o=new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime();return{label:Z(n),start:o}}if(e==="weekly"){const o=new Date(n.getFullYear(),n.getMonth(),n.getDate());return o.setDate(o.getDate()-(n.getDay()+6)%7),{label:Z(o),start:o.getTime()}}if(e==="yearly"){const o=new Date(n.getFullYear(),0,1).getTime();return{label:`${n.getFullYear()}`,start:o}}const r=new Date(n.getFullYear(),n.getMonth(),1).getTime();return{label:`${n.getFullYear()}-${H(n.getMonth()+1)}`,start:r}}function M(e,n){return e==="monthly"?`Monthly tokens ${n}`:e==="weekly"?`Weekly tokens ${n}`:e==="daily"?`Daily tokens ${n}`:`Yearly tokens ${n}`}function ye(e){const n=e.indexOf("/");return n<0?"":e.slice(0,n)}function be(e,n){const r=n[0],o=r===void 0?"":n.length>1?`${r.id} +${n.length-1}`:r.id;return[ye(e),o].filter(i=>i!=="")}function V(e){return(e.split("/").pop()??e).split("-").map(r=>r.length>0?r[0].toUpperCase()+r.slice(1):r).join(" ")}function xe(e){let n=5381;for(let r=0;r<e.length;r++)n=(n<<5)+n+e.charCodeAt(r)>>>0;return n}function G(e){return Math.max(0,Math.min(255,Math.round(e))).toString(16).padStart(2,"0")}const ve=.58,X=.45;function j(e,n=ve){const r=xe("1048"+e)%360,i=(1-Math.abs(2*n-1))*.45,p=i*(1-Math.abs(r/60%2-1)),u=n-i/2;let f=0,d=0,v=0;return r<60?(f=i,d=p):r<120?(f=p,d=i):r<180?(d=i,v=p):r<240?(d=p,v=i):r<300?(f=p,v=i):(f=i,v=p),`#${G((f+u)*255)}${G((d+u)*255)}${G((v+u)*255)}`}function $e(e){const n=e.input+e.output+e.cached;return[{value:P(n),label:"total"},{value:P(e.input),label:"input"},{value:P(e.output),label:"output"},{value:P(e.cached),label:"cached"},{value:D(e.cost),label:"spent"},{value:fe(he(e)),label:"cache rate"}]}function _e(e){return de.includes(e)?e:"monthly"}var ke=t.template("<div class=mt-status data-component=monthly-tokens-status><div class=mt-status-right><span class=mt-status-period> · "),Ce=t.template("<span class=mt-status-note>"),Q=t.template("<span class=mt-status-sep>"),Se=t.template("<span class=mt-status-total> tokens · "),we=t.template("<span class=mt-status-model><span class=mt-status-dot></span><span class=mt-status-name></span><span class=mt-status-num> tokens · "),Me=t.template("<div class=mt-panel><div class=mt-top><span class=mt-title></span></div><div class=mt-range><span class=mt-range-label>Period"),De=t.template("<div class=mt-error>Usage unavailable: "),Ee=t.template("<span>Loading usage…"),Ie=t.template("<div class=mt-loading>"),Te=t.template("<span class=mt-note>No usage data yet."),Ae=t.template("<div class=mt-metrics>"),Ne=t.template("<div class=mt-section><div class=mt-section-title>Top models</div><div class=mt-models>"),Re=t.template("<div class=mt-metric><span class=mt-value></span><span class=mt-label>"),Fe=t.template("<div class=mt-model><div class=mt-model-name></div><div class=mt-model-row><div class=mt-tags></div><div class=mt-nums><span class=mt-num> tokens</span><span class=mt-num>"),Le=t.template("<span class=mt-tag>");const ze=7,Oe=6e4,Pe="monthly",Ye="usage",ee="usage",se="monthly-tokens.range",te="monthly-tokens.cache",re={monthly:"Monthly",weekly:"Weekly",daily:"Daily",yearly:"Yearly"},je=["monthly","weekly","daily","yearly"].map(e=>({value:e,label:re[e]}));function Ue(){try{const e=_e(localStorage.getItem(se));return e==="collapsed"?"monthly":e}catch{return"monthly"}}function Be(e){try{localStorage.setItem(se,e)}catch{}}function ne(e){return e.input+e.output+e.cached}function Ge(e,n){const r=new Map;for(const o of e.models){const i=o.tokens.input+o.tokens.output+o.tokens.reasoning+o.tokens.cache.read+o.tokens.cache.write,p=o.model.id;let u=r.get(p);u||(u={tokens:0,cost:0,providers:new Map},r.set(p,u)),u.tokens+=i,u.cost+=o.cost;const f=o.model.providerID;f!==""&&u.providers.set(f,(u.providers.get(f)??0)+i)}return{label:n,totals:{input:e.tokens.input,output:e.tokens.output+e.tokens.reasoning,cached:e.tokens.cache.read+e.tokens.cache.write,cost:e.cost},models:[...r.entries()].map(([o,i])=>({modelID:o,tokens:i.tokens,cost:i.cost,providers:[...i.providers.entries()].map(([p,u])=>({id:p,tokens:u})).sort((p,u)=>u.tokens-p.tokens)})).sort((o,i)=>i.tokens-o.tokens).slice(0,ze)}}const He=`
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
`,Ke=N.Plugin.define({setup(e){const n=new Set(["monthly","yearly"]),r=8,o=new Map,i=s=>`${s}|${w(s).label}`,p=s=>{const a=s;return typeof a=="object"&&a!==null&&typeof a.label=="string"&&typeof a.totals=="object"&&Array.isArray(a.models)};try{const s=localStorage.getItem(te);if(s!==null){const a=JSON.parse(s);for(const[y,m]of Object.entries(a))typeof m?.at=="number"&&p(m.snapshot)&&o.set(y,{snapshot:m.snapshot,at:m.at})}}catch{}const u=()=>{try{const s=[...o.entries()].sort((a,y)=>y[1].at-a[1].at).slice(0,r);localStorage.setItem(te,JSON.stringify(Object.fromEntries(s)))}catch{}},f=s=>{if(n.has(s))return o.get(i(s))?.snapshot},[d,v]=h.createSignal(Ue()),[$,K]=h.createSignal(f(d())),[E,q]=h.createSignal(!1),[I,W]=h.createSignal();let F=0;const T=async()=>{const s=++F,a=d(),{label:y,start:m}=w(a);q(!0),W(void 0);try{const c=await e.client.experimental.session.stats({from:m,to:Date.now(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,tools:"none"});if(e.signal.aborted||s!==F)return;const g=Ge(c,y);K(g),n.has(a)&&(o.set(i(a),{snapshot:g,at:Date.now()}),u())}catch(c){if(e.signal.aborted||s!==F)return;W(c instanceof Error?c.message:String(c))}finally{!e.signal.aborted&&s===F&&q(!1)}},oe=s=>{s!==d()&&(v(s),Be(s),K(f(s)),T())};T();const ae=setInterval(()=>{T()},Oe);h.onCleanup(()=>clearInterval(ae));const le=()=>{const s=e.sessions.current();if(s){e.layout.open(`${e.id}:${ee}`,s);return}e.dialogs.open(a=>t.createComponent(e.ui.Dialog,{get title(){return M(d(),$()?.label??w(d()).label)},description:"Usage across every session on this server.",size:"large",get footer(){return[t.createComponent(e.ui.Button,{variant:"ghost",icon:"refresh",get busy(){return E()},onClick:()=>{T()},children:"Refresh"}),t.createComponent(e.ui.Button,{variant:"contrast",get onClick(){return a.close},children:"Close"})]},get children(){return t.createComponent(J,{})}}))},ie={id:Ye,title:"Token usage"};e.add(N.Panel,{id:"usage",region:"side",width:360,list:s=>s.open.includes(ee)?[ie]:[],render:()=>t.createComponent(J,{})}),e.add(N.TitlebarItem,()=>{const s=$(),a=I(),y=d(),m=s?.label??w(y).label,c=a!==void 0&&s===void 0;return{id:Pe,label:s?`Tokens ${R(ne(s.totals))} · ${D(s.totals.cost)}`:c?"Tokens unavailable":"Tokens",title:s?M(y,s.label):c?`Token usage unavailable: ${a}`:`Loading ${M(y,m)}`,icon:c?"circle-exclamation":"status",busy:E()&&s===void 0,run:le}}),e.add(N.Slot,{at:"window.bottom",order:0,render:()=>t.createComponent(ce,{})}),e.add(N.Style,He);function ce(){const s=()=>d(),a=()=>$()?.label??w(s()).label,y=()=>{const m=$();return m?M(s(),m.label):I()?`Token usage unavailable: ${I()}`:`Loading ${M(s(),a())}`};return(()=>{var m=ke(),c=m.firstChild,g=c.firstChild,k=g.firstChild;return t.insert(g,()=>re[s()],k),t.insert(g,a,null),t.insert(c,t.createComponent(h.Show,{get when(){return $()},keyed:!0,get fallback(){return(()=>{var b=Ce();return t.insert(b,(()=>{var l=t.memo(()=>!!I());return()=>l()?"Usage unavailable":E()?"Loading usage…":"No usage data yet."})()),b})()},children:b=>[Q(),(()=>{var l=Se(),x=l.firstChild;return t.insert(l,()=>R(ne(b.totals)),x),t.insert(l,()=>D(b.totals.cost),null),l})(),t.createComponent(h.Show,{get when(){return b.models[0]},keyed:!0,children:l=>{const x=V(l.modelID),L=j(l.modelID),z=j(l.modelID,X);return[Q(),(()=>{var _=we(),O=_.firstChild,C=O.nextSibling,S=C.nextSibling,A=S.firstChild;return t.setStyleProperty(O,"background",L),t.setStyleProperty(C,"color",L),t.insert(C,x),t.setStyleProperty(S,"color",z),t.insert(S,()=>R(l.tokens),A),t.insert(S,()=>D(l.cost),null),t.effect(()=>t.setAttribute(_,"title",`${x}: ${R(l.tokens)} tokens · ${D(l.cost)}`)),_})()]}})]}),null),t.effect(()=>t.setAttribute(m,"title",y())),m})()}function J(){return(()=>{var s=Me(),a=s.firstChild,y=a.firstChild,m=a.nextSibling;return m.firstChild,t.insert(y,()=>M(d(),$()?.label??w(d()).label)),t.insert(a,t.createComponent(e.ui.IconButton,{icon:"refresh",label:"Refresh token usage",size:"small",get busy(){return E()},onClick:()=>{T()}}),null),t.insert(m,t.createComponent(e.ui.Select,{class:"mt-select",label:"Usage period",options:je,get value(){return d()},onChange:oe}),null),t.insert(s,t.createComponent(h.Show,{get when(){return I()},children:c=>(()=>{var g=De();return g.firstChild,t.insert(g,c,null),g})()}),null),t.insert(s,t.createComponent(h.Show,{get when(){return $()},get fallback(){return(()=>{var c=Ie();return t.insert(c,t.createComponent(h.Show,{get when(){return E()},get fallback(){return Te()},get children(){return[t.createComponent(e.ui.Loader,{size:"small"}),Ee()]}})),c})()},children:c=>[(()=>{var g=Ae();return t.insert(g,t.createComponent(h.For,{get each(){return $e(c().totals)},children:k=>(()=>{var b=Re(),l=b.firstChild,x=l.nextSibling;return t.insert(l,()=>k.value),t.insert(x,()=>k.label),b})()})),g})(),t.createComponent(h.Show,{get when(){return c().models.length>0},get children(){var g=Ne(),k=g.firstChild,b=k.nextSibling;return t.insert(b,t.createComponent(h.For,{get each(){return c().models},children:l=>{const x=j(l.modelID),L=j(l.modelID,X);return(()=>{var z=Fe(),_=z.firstChild,O=_.nextSibling,C=O.firstChild,S=C.nextSibling,A=S.firstChild,ue=A.firstChild,pe=A.nextSibling;return t.setStyleProperty(_,"color",x),t.insert(_,()=>V(l.modelID)),t.insert(C,t.createComponent(h.For,{get each(){return be(l.modelID,l.providers)},children:me=>(()=>{var U=Le();return t.setStyleProperty(U,"color",L),t.insert(U,me),U})()})),t.insert(A,()=>R(l.tokens),ue),t.insert(pe,()=>D(l.cost)),z})()}})),g}})]}),null),s})()}}});exports.default=Ke;
