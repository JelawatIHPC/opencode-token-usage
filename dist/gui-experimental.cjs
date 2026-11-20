"use strict";Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:"Module"}});const t=require("solid-js/web"),y=require("solid-js"),R=require("@opencode/plugin/gui"),de=require("@opencode/plugin/rpc"),ge=["monthly","weekly","daily","collapsed","yearly"],fe=new Intl.NumberFormat("en-US");function F(e){return fe.format(Math.max(0,Math.round(e)))}function D(e){return`$${Math.max(0,e).toFixed(2)}`}function he(e){if(!Number.isFinite(e))return"—";const r=(Math.max(0,Math.min(1,e))*100).toFixed(1);return`${r.endsWith(".0")?r.slice(0,-2):r}%`}function ye(e){const n=e.input+e.cached;return n>0?e.cached/n:Number.NaN}const B=[[1e9,"B"],[1e6,"M"],[1e3,"K"]];function j(e){return e.includes(".")?e.replace(/\.?0+$/,""):e}function L(e){const n=Math.max(0,e);if(!Number.isFinite(n)||n===0)return"0";if(n<1)return n.toFixed(2);if(n<=1e3)return j(n.toPrecision(4));for(let r=0;r<B.length;r++){const[i,a]=B[r];if(n<i)continue;const p=j((n/i).toPrecision(4));if(r>0&&Number(p)>=1e3){const[h,c]=B[r-1];return`${j((n/h).toPrecision(4))} ${c}`}return`${p} ${a}`}return`${j((n/1e9).toPrecision(4))} B`}function G(e){return e.toString().padStart(2,"0")}function Z(e){return`${e.getFullYear()}-${G(e.getMonth()+1)}-${G(e.getDate())}`}function w(e,n=new Date){if(e==="daily"){const i=new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime();return{label:Z(n),start:i}}if(e==="weekly"){const i=new Date(n.getFullYear(),n.getMonth(),n.getDate());return i.setDate(i.getDate()-(n.getDay()+6)%7),{label:Z(i),start:i.getTime()}}if(e==="yearly"){const i=new Date(n.getFullYear(),0,1).getTime();return{label:`${n.getFullYear()}`,start:i}}const r=new Date(n.getFullYear(),n.getMonth(),1).getTime();return{label:`${n.getFullYear()}-${G(n.getMonth()+1)}`,start:r}}function M(e,n){return e==="monthly"?`Monthly tokens ${n}`:e==="weekly"?`Weekly tokens ${n}`:e==="daily"?`Daily tokens ${n}`:`Yearly tokens ${n}`}function be(e){const n=e.indexOf("/");return n<0?"":e.slice(0,n)}function xe(e,n){const r=n[0],i=r===void 0?"":n.length>1?`${r.id} +${n.length-1}`:r.id;return[be(e),i].filter(a=>a!=="")}function V(e){return(e.split("/").pop()??e).split("-").map(r=>r.length>0?r[0].toUpperCase()+r.slice(1):r).join(" ")}function ve(e){let n=5381;for(let r=0;r<e.length;r++)n=(n<<5)+n+e.charCodeAt(r)>>>0;return n}function q(e){return Math.max(0,Math.min(255,Math.round(e))).toString(16).padStart(2,"0")}const $e=.58,X=.45;function Y(e,n=$e){const r=ve("1048"+e)%360,a=(1-Math.abs(2*n-1))*.45,p=a*(1-Math.abs(r/60%2-1)),h=n-a/2;let c=0,m=0,$=0;return r<60?(c=a,m=p):r<120?(c=p,m=a):r<180?(m=a,$=p):r<240?(m=p,$=a):r<300?(c=p,$=a):(c=a,$=p),`#${q((c+h)*255)}${q((m+h)*255)}${q(($+h)*255)}`}function _e(e){const n=e.input+e.output+e.cached;return[{value:F(n),label:"total"},{value:F(e.input),label:"input"},{value:F(e.output),label:"output"},{value:F(e.cached),label:"cached"},{value:D(e.cost),label:"spent"},{value:he(ye(e)),label:"cache rate"},{value:F(e.typedChars),label:"user typed char"}]}function Ce(e){return ge.includes(e)?e:"monthly"}const ke=de.Rpc.define({id:"opencode-token-usage.usage",methods:{userChars:{input:{type:"object",properties:{from:{type:"number"},to:{type:"number"}},required:["from","to"],additionalProperties:!1},output:{type:"object",properties:{chars:{type:"number"},messages:{type:"number"}},required:["chars","messages"],additionalProperties:!1}}},events:{}});var Se=t.template("<div class=mt-status data-component=monthly-tokens-status><div class=mt-status-right><span class=mt-status-period> · "),we=t.template("<span class=mt-status-note>"),Q=t.template("<span class=mt-status-sep>"),Me=t.template("<span class=mt-status-total> tokens · "),De=t.template("<span class=mt-status-model><span class=mt-status-dot></span><span class=mt-status-name></span><span class=mt-status-num> tokens · "),Ee=t.template("<div class=mt-panel><div class=mt-top><span class=mt-title></span></div><div class=mt-range><span class=mt-range-label>Period"),Ie=t.template("<div class=mt-error>Usage unavailable: "),Te=t.template("<span>Loading usage…"),Ae=t.template("<div class=mt-loading>"),Ne=t.template("<span class=mt-note>No usage data yet."),Re=t.template("<div class=mt-metrics>"),Fe=t.template("<div class=mt-section><div class=mt-section-title>Top models</div><div class=mt-models>"),Le=t.template("<div class=mt-metric><span class=mt-value></span><span class=mt-label>"),Pe=t.template("<div class=mt-model><div class=mt-model-name></div><div class=mt-model-row><div class=mt-tags></div><div class=mt-nums><span class=mt-num> tokens</span><span class=mt-num>"),ze=t.template("<span class=mt-tag>");const Oe=7,je=6e4,Ye="monthly",Ue="usage",ee="usage",se="monthly-tokens.range",te="monthly-tokens.cache",re={monthly:"Monthly",weekly:"Weekly",daily:"Daily",yearly:"Yearly"},Be=["monthly","weekly","daily","yearly"].map(e=>({value:e,label:re[e]}));function qe(){try{const e=Ce(localStorage.getItem(se));return e==="collapsed"?"monthly":e}catch{return"monthly"}}function Ge(e){try{localStorage.setItem(se,e)}catch{}}function ne(e){return e.input+e.output+e.cached}function He(e,n,r){const i=new Map;for(const a of e.models){const p=a.tokens.input+a.tokens.output+a.tokens.reasoning+a.tokens.cache.read+a.tokens.cache.write,h=a.model.id;let c=i.get(h);c||(c={tokens:0,cost:0,providers:new Map},i.set(h,c)),c.tokens+=p,c.cost+=a.cost;const m=a.model.providerID;m!==""&&c.providers.set(m,(c.providers.get(m)??0)+p)}return{label:n,totals:{input:e.tokens.input,output:e.tokens.output+e.tokens.reasoning,cached:e.tokens.cache.read+e.tokens.cache.write,cost:e.cost,typedChars:r},models:[...i.entries()].map(([a,p])=>({modelID:a,tokens:p.tokens,cost:p.cost,providers:[...p.providers.entries()].map(([h,c])=>({id:h,tokens:c})).sort((h,c)=>c.tokens-h.tokens)})).sort((a,p)=>p.tokens-a.tokens).slice(0,Oe)}}const Ke=`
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
`,We=R.Plugin.define({setup(e){const n=new Set(["monthly","yearly"]),r=8,i=new Map,a=s=>`${s}|${w(s).label}`,p=s=>{const o=s;return typeof o=="object"&&o!==null&&typeof o.label=="string"&&typeof o.totals=="object"&&Array.isArray(o.models)};try{const s=localStorage.getItem(te);if(s!==null){const o=JSON.parse(s);for(const[b,d]of Object.entries(o))typeof d?.at=="number"&&p(d.snapshot)&&i.set(b,{snapshot:d.snapshot,at:d.at})}}catch{}const h=()=>{try{const s=[...i.entries()].sort((o,b)=>b[1].at-o[1].at).slice(0,r);localStorage.setItem(te,JSON.stringify(Object.fromEntries(s)))}catch{}},c=s=>{if(n.has(s))return i.get(a(s))?.snapshot},[m,$]=y.createSignal(qe()),[_,H]=y.createSignal(c(m())),[E,K]=y.createSignal(!1),[I,W]=y.createSignal();let T=0;const A=async()=>{const s=++T,o=m(),{label:b,start:d}=w(o);K(!0),W(void 0);try{const u=await e.client.experimental.session.stats({from:d,to:Date.now(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,tools:"none"});if(e.signal.aborted||s!==T)return;let g=0;try{const f=await e.client.rpc(ke).userChars({from:d,to:Date.now()});g=typeof f?.chars=="number"?f.chars:0}catch(f){console.error(`[token-usage] user char count failed: ${f}`)}if(e.signal.aborted||s!==T)return;const x=He(u,b,g);H(x),n.has(o)&&(i.set(a(o),{snapshot:x,at:Date.now()}),h())}catch(u){if(e.signal.aborted||s!==T)return;W(u instanceof Error?u.message:String(u))}finally{!e.signal.aborted&&s===T&&K(!1)}},ae=s=>{s!==m()&&($(s),Ge(s),H(c(s)),A())};A();const oe=setInterval(()=>{A()},je);y.onCleanup(()=>clearInterval(oe));const le=()=>{const s=e.sessions.current();if(s){e.layout.open(`${e.id}:${ee}`,s);return}e.dialogs.open(o=>t.createComponent(e.ui.Dialog,{get title(){return M(m(),_()?.label??w(m()).label)},description:"Usage across every session on this server.",size:"large",get footer(){return[t.createComponent(e.ui.Button,{variant:"ghost",icon:"refresh",get busy(){return E()},onClick:()=>{A()},children:"Refresh"}),t.createComponent(e.ui.Button,{variant:"contrast",get onClick(){return o.close},children:"Close"})]},get children(){return t.createComponent(J,{})}}))},ie={id:Ue,title:"Token usage"};e.add(R.Panel,{id:"usage",region:"side",width:360,list:s=>s.open.includes(ee)?[ie]:[],render:()=>t.createComponent(J,{})}),e.add(R.TitlebarItem,()=>{const s=_(),o=I(),b=m(),d=s?.label??w(b).label,u=o!==void 0&&s===void 0;return{id:Ye,label:s?`Tokens ${L(ne(s.totals))} · ${D(s.totals.cost)}`:u?"Tokens unavailable":"Tokens",title:s?M(b,s.label):u?`Token usage unavailable: ${o}`:`Loading ${M(b,d)}`,icon:u?"circle-exclamation":"status",busy:E()&&s===void 0,run:le}}),e.add(R.Slot,{at:"window.bottom",order:0,render:()=>t.createComponent(ce,{})}),e.add(R.Style,Ke);function ce(){const s=()=>m(),o=()=>_()?.label??w(s()).label,b=()=>{const d=_();return d?M(s(),d.label):I()?`Token usage unavailable: ${I()}`:`Loading ${M(s(),o())}`};return(()=>{var d=Se(),u=d.firstChild,g=u.firstChild,x=g.firstChild;return t.insert(g,()=>re[s()],x),t.insert(g,o,null),t.insert(u,t.createComponent(y.Show,{get when(){return _()},keyed:!0,get fallback(){return(()=>{var f=we();return t.insert(f,(()=>{var l=t.memo(()=>!!I());return()=>l()?"Usage unavailable":E()?"Loading usage…":"No usage data yet."})()),f})()},children:f=>[Q(),(()=>{var l=Me(),v=l.firstChild;return t.insert(l,()=>L(ne(f.totals)),v),t.insert(l,()=>D(f.totals.cost),null),l})(),t.createComponent(y.Show,{get when(){return f.models[0]},keyed:!0,children:l=>{const v=V(l.modelID),P=Y(l.modelID),z=Y(l.modelID,X);return[Q(),(()=>{var C=De(),O=C.firstChild,k=O.nextSibling,S=k.nextSibling,N=S.firstChild;return t.setStyleProperty(O,"background",P),t.setStyleProperty(k,"color",P),t.insert(k,v),t.setStyleProperty(S,"color",z),t.insert(S,()=>L(l.tokens),N),t.insert(S,()=>D(l.cost),null),t.effect(()=>t.setAttribute(C,"title",`${v}: ${L(l.tokens)} tokens · ${D(l.cost)}`)),C})()]}})]}),null),t.effect(()=>t.setAttribute(d,"title",b())),d})()}function J(){return(()=>{var s=Ee(),o=s.firstChild,b=o.firstChild,d=o.nextSibling;return d.firstChild,t.insert(b,()=>M(m(),_()?.label??w(m()).label)),t.insert(o,t.createComponent(e.ui.IconButton,{icon:"refresh",label:"Refresh token usage",size:"small",get busy(){return E()},onClick:()=>{A()}}),null),t.insert(d,t.createComponent(e.ui.Select,{class:"mt-select",label:"Usage period",options:Be,get value(){return m()},onChange:ae}),null),t.insert(s,t.createComponent(y.Show,{get when(){return I()},children:u=>(()=>{var g=Ie();return g.firstChild,t.insert(g,u,null),g})()}),null),t.insert(s,t.createComponent(y.Show,{get when(){return _()},get fallback(){return(()=>{var u=Ae();return t.insert(u,t.createComponent(y.Show,{get when(){return E()},get fallback(){return Ne()},get children(){return[t.createComponent(e.ui.Loader,{size:"small"}),Te()]}})),u})()},children:u=>[(()=>{var g=Re();return t.insert(g,t.createComponent(y.For,{get each(){return _e(u().totals)},children:x=>(()=>{var f=Le(),l=f.firstChild,v=l.nextSibling;return t.insert(l,()=>x.value),t.insert(v,()=>x.label),f})()})),g})(),t.createComponent(y.Show,{get when(){return u().models.length>0},get children(){var g=Fe(),x=g.firstChild,f=x.nextSibling;return t.insert(f,t.createComponent(y.For,{get each(){return u().models},children:l=>{const v=Y(l.modelID),P=Y(l.modelID,X);return(()=>{var z=Pe(),C=z.firstChild,O=C.nextSibling,k=O.firstChild,S=k.nextSibling,N=S.firstChild,ue=N.firstChild,pe=N.nextSibling;return t.setStyleProperty(C,"color",v),t.insert(C,()=>V(l.modelID)),t.insert(k,t.createComponent(y.For,{get each(){return xe(l.modelID,l.providers)},children:me=>(()=>{var U=ze();return t.setStyleProperty(U,"color",P),t.insert(U,me),U})()})),t.insert(N,()=>L(l.tokens),ue),t.insert(pe,()=>D(l.cost)),z})()}})),g}})]}),null),s})()}}});exports.default=We;
