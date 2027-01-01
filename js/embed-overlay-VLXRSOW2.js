import{a as j}from"./chunk-S5NBMGUI.js";import{a as ke}from"./chunk-LGYCSCDF.js";import{A as we,C as xe,R as $e,S as G,b as he,c as be,h as ye,i as K,k as Y,l as V,m as Z,t as k,u as ge}from"./chunk-WJDCIRZV.js";import{d as ve}from"./chunk-YH2ALMYA.js";import{a as N,b as v,c as W}from"./chunk-2J2OB4GX.js";var Ee=["added","name","address","link","style","weekly","workshops","events","spaceapi"],A=e=>v.i18n?.get("changes",e)||v.i18n?.get("changes","en");function $t(e,t){let n=A(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let o=n.workshopForms[s]??n.workshopForms.other,a=`${e.n} ${o}`;return e.more&&e.o==="add"&&(a=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??o)),{text:a,gender:s==="one"?"m":"mp",counted:!0}}function kt(e,t,n){let s=A(n),o=t.length===1?t[0].gender:t.every(a=>a.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[o])[e]??e}`}function Et(e,t){let n=A(t),s=new Map;for(let a of e){let r=a.o??a.k;s.has(r)||s.set(r,[]),s.get(r).push(a)}let o=[];for(let a of s.values()){o.length&&o.push({text:", "});let r=a.map(i=>$t(i,t));r.forEach((i,l)=>{l&&o.push({text:l===r.length-1?` ${n.and} `:", "});let c=l&&t!=="de"?i.text.charAt(0).toLocaleLowerCase(t)+i.text.slice(1):i.text;o.push(a[0].o?{text:c,nowrap:i.counted}:{text:c})}),a[0].o&&o.push({text:kt(a[0].o,r,t)})}return o}function St(e){let t=he(e);return t==="none"?{cls:"",icon:""}:{cls:`space-${t}`,icon:be[t].replace("fas ","")}}function Lt(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function _t(e,t){let[n,s,o]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,o)))}catch{return e}}function Ct(e,t=[]){let n=[];for(let s of[...t,...e].sort((o,a)=>a.d.localeCompare(o.d))){let o=s.k==="position"?{...s,k:"address"}:s,a=o.d.slice(0,7),r=n[n.length-1];(!r||r.ym!==a)&&(r={ym:a,days:[]},n.push(r));let i=r.days[r.days.length-1];if((!i||i.d!==o.d)&&(i={d:o.d,rows:[]},r.days.push(i)),o.f){(i.features??=[]).push(o.f);continue}let l=i.rows.find(c=>c.id===o.id);l||(l={id:o.id,items:[]},i.rows.push(l)),l.items.some(c=>c.k===o.k&&c.o===o.o)||l.items.push(o)}for(let s of n)for(let o of s.days)for(let a of o.rows)a.items.sort((r,i)=>Ee.indexOf(r.k)-Ee.indexOf(i.k));return n}function Se(e,t,{lang:n,locationById:s,onOpen:o,features:a=[]}){e.replaceChildren();let r=t.filter(l=>s.has(l.id)),i=a.map(l=>({d:l.d,f:l[n]??l.en}));if(!r.length&&!i.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:A(n).empty}));return}for(let l of Ct(r,i)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Lt(l.ym,n)}));for(let c of l.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:_t(c.d,n)}));for(let h of c.features??[]){let b=Object.assign(document.createElement("p"),{className:"changes-feature"}),w=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});w.setAttribute("aria-hidden","true"),b.append(w,Object.assign(document.createElement("span"),{textContent:h})),m.append(b)}let g=document.createElement("ol");g.className="changes-list-day";for(let h of c.rows){let b=s.get(h.id),w=document.createElement("li"),x=St(b),u=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${x.cls}`.trim()});if(x.icon){let y=Object.assign(document.createElement("i"),{className:`fas ${x.icon} changes-space-icon`});y.setAttribute("aria-hidden","true"),u.append(y)}u.append(b.name),u.addEventListener("click",()=>o(b));let p=Object.assign(document.createElement("span"),{className:"changes-what"});for(let y of Et(h.items,n))y.nowrap?p.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:y.text})):p.append(y.text);w.append(u,p),g.append(w)}m.append(g)}}}var d=e=>W(`addMakerspace.${e}`),D=W,_=e=>W(`settings.${e}`),q=()=>v.i18n?.get("embedGuide")||{},Le=()=>v.i18n?.get("about")||{};var re=()=>A(v.i18n?.currentLang),Ot=()=>[{id:"changes",icon:"fa-newspaper",short:re().tab,name:re().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:_("moreAdd")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:_("moreEdit")},{id:"embed",icon:"fa-code",short:"embed",name:_("moreEmbed")},{id:"about",icon:"fa-circle-info",short:"about",name:_("moreAbout")}],Ce=()=>`
  <div class="embed-tabs">${Ot().map(({id:e,icon:t,short:n,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${t}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${n}</span></button>`).join("")}
  </div>`,Oe=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${k(re().intro)}</p>
    <div class="changes-list"></div>
  </div>`;function Te(){let e={feat:[],kinds:[],...Le()},t=n=>n.map(s=>`<li>${s}</li>`).join("");return k(`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.sub}</p>
      <p class="embed-tab-lead">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${t(e.feat)}</ul>
      <h3 class="embed-h3">${e.kindsH}</h3>
      <ul class="about-features">${t(e.kinds)}</ul>
      <p>${e.kindsNote}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a></p>
    </div>`)}var De=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,Ie=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,Ae='<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>',Pe=[De,Ie,Ae];function _e(e,t,n){let s=ve()?["light","dark"].map(o=>`<img class="embed-shot-${o}" src="images/embed-${e}-${o}.webp" alt="${n}" loading="lazy">`).join(""):`<iframe src="embed.html?${t}" title="${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;return`<div class="embed-preview embed-preview-${e}">${s}</div>`}function Ne(){let e=q(),t=v.i18n?.currentLang||"en",n=(o,a,r,i=!1)=>`
              <tr>
                <td><code>${o}</code> <span class="embed-pill${i?" embed-pill-required":""}">${i?e.required:e.optional}</span></td>
                <td>${a}</td>
                <td><code>${r}</code></td>
              </tr>`,s=o=>`
          <div class="embed-code-block">
            <pre class="embed-snippet">${G.escapeHtml(o)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;return k(`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.sub}</p>
      <p class="embed-tab-lead">${e.lead}</p>
          <h3 class="embed-h3">${e.featH}</h3>
          <ul class="about-features">${(e.feat||[]).map(o=>`<li>${o}</li>`).join("")}</ul>

          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          ${_e(440,`id=1&friends=73,187,45,67&noscroll=1&lang=${t}`,e.shotAlt)}

          <h4 class="embed-h4">${e.m640}</h4>
          ${_e(640,`id=1&friends=2,45,67&noscroll=1&minimap&lang=${t}`,e.shotAlt)}

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>${s(De)}

          <h4 class="embed-h4">${e.m640}</h4>${s(Ie)}

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>${n("id",e.idDesc,"id=1",!0)}${n("friends",e.friendsDesc,"friends=12,34,56")}${n("lang",e.langDesc,"lang=fr")}${n("minimap",e.minimapDesc,"minimap")}${n("noscroll",e.noscrollDesc,"noscroll=1")}${n("friendsrows",e.rowsDesc,"friendsrows=4")}
            </tbody>
          </table>

          <h3 class="embed-h3">${e.scriptH}</h3>
          <p>${e.scriptP}</p>${s(Ae)}

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`)}var qe=Object.keys(K),Tt={name:"Name",style:"Style",url:"Website (URL)",url_text:"Link display text",country:"Country",plz:"Postal code",city:"City",street_name:"Street",street_number:"Street number",street_ext:"Address addition",lat:"Latitude",long:"Longitude",weekly_weekday:"Weekly open day",weekly_time:"Weekly open time",spaceapi:"SpaceAPI Endpoint",events_url:"Event calendar URL",founded:"Founded",closed:"Space closed"},J={id:"Existing ID",workshops:"Workshop types",submitted:"Workshops submitted"},Dt=new Set(["weekly_weekday","weekly_time","spaceapi","events_url","founded","closed"]),Re=Object.entries(Tt).map(([e,t])=>[Dt.has(e)?`${t} (optional)`:t,e]),Me=2001e4,Fe=[...j.slice(1),j[0]],je=30,Ue=Array.from({length:1440/je},(e,t)=>{let n=t*je;return`${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`});function Be(e){let t=/^(\d{1,2}):?(\d{2})$/.exec(String(e).trim());return t?`${t[1].padStart(2,"0")}:${t[2]}`:String(e).trim()}function ze(e,t){t&&![...e.options].some(n=>n.value===t)&&e.append(new Option(t,t)),e.value=t}var X=Object.fromEntries(Object.entries(ye).map(([e,t])=>[t.code,{name:e,center:t.center}])),It=["de","at","ch"],At=5,Pt=["de","en","fr","it"],Nt=["city","town","village","municipality","borough","suburb"],He=e=>Object.keys(X).find(t=>X[t].name===e),ee=e=>[...new Set(e.filter(Boolean))],R=e=>ee(e).sort((t,n)=>t.localeCompare(n)),Q=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function C(e,t){let n=v.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:Pt.includes(n)?n:"en",...e})}`),o=s.ok?(await s.json()).features||[]:[];return t?o.filter(a=>Q(a.properties.countrycode,t)):o}catch{return[]}}function We(e,t){let n=e??X[t]?.center;return n?{lat:String(n[0]),lon:String(n[1])}:{}}async function ie(e,t,n=1){if(!It.includes(e))return null;let s=o=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...o>1&&{page:String(o)}})}`);try{let o=await s(1);if(!o.ok)return null;let a=await o.json();if(!Array.isArray(a))return[];let r=Math.min(Number(o.headers.get("x-total-pages"))||1,n);for(let i=2;i<=r;i++){let l=await s(i).catch(()=>null);if(!l)break;l.ok&&a.push(...await l.json())}return a}catch{return null}}async function Ke(e,{country:t,pin:n}){let s=await C({q:e,limit:"50",...We(n,t)},t);return R(s.map(o=>o.properties).filter(o=>o.osm_key==="place"&&Nt.includes(o.osm_value)).map(o=>o.name))}async function Ye(e,t){let n=await ie(t,{name:e,pageSize:"50"},At);if(n)return R(n.filter(i=>Q(i.name,e)).map(i=>i.postalCode));let s=({properties:i})=>[i.city,i.name,i.town,i.village].some(l=>Q(l,e)),o=await C({q:e,limit:"150"},t),a=ee(o.filter(s).map(i=>i.properties.postcode)),r=o.find(({properties:i})=>i.osm_key==="place"&&[i.name,i.town,i.village].some(l=>Q(l,e)))??o[0];if(a.length&&r?.geometry?.coordinates){let[i,l]=r.geometry.coordinates,c=a[0].slice(0,3),m=await C({q:c,limit:"50",lat:String(l),lon:String(i)},t);a.push(...m.filter(s).map(g=>g.properties.postcode).filter(g=>g?.startsWith(c)))}return R(a)}async function Ve(e,t){let n=(await ie(t,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await C({q:e,limit:"20"},t)).map(s=>s.properties.postcode);return R(n.filter(s=>s?.startsWith(e)))}async function Ze(e,t){return ee((await ie(t,{postalCode:e,pageSize:"5"}))?.map(n=>n.name)??(await C({q:e,limit:"10"},t)).map(n=>n.properties.city||n.properties.name))}async function Ge(e,{city:t,postcode:n,country:s,pin:o}){let a=await C({q:e,limit:"50",osm_tag:"highway",...We(o,s)},s);return R(a.map(r=>r.properties).filter(r=>(!n||r.postcode===n)&&(o||!t||!r.city||r.city.toLowerCase().includes(t.toLowerCase()))).map(r=>r.name))}async function Je({street:e,number:t,city:n,country:s}){let o=await C({q:[t,e,n].filter(Boolean).join(" "),limit:"5"},s);return ee(o.map(a=>a.properties.postcode))}async function Qe(e,t){let[n]=await C({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!n)return null;let[s,o]=n.geometry.coordinates;return[o,s]}async function Xe([e,t]){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),s=n.ok?(await n.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:X[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function O(e,t){let n;return Object.assign((...o)=>{clearTimeout(n),n=setTimeout(()=>e(...o),t)},{cancel:()=>clearTimeout(n)})}var M=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.classList.add("has-suggestions"),t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let o=document.createElement("div");return o.className="addspace-street-item",o.textContent=s,o.addEventListener("mousedown",a=>{a.preventDefault(),this.select(s)}),o})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,o)=>s.classList.toggle("is-active",o===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function et(e){let t=f=>e.elements[f],n=t("city"),s=t("plz"),o=t("street_name"),a=t("street_number"),r=new M(n),i=new M(s),l=new M(o),c=f=>f.value.trim(),m=()=>He(t("country").value),g=()=>{let f=parseFloat(t("lat").value),$=parseFloat(t("long").value);return isNaN(f)||isNaN($)?null:[f,$]},h=(f,$)=>{f.value="",$?.hide()},b=[];async function w(){let f=c(n);b=f?await Ye(f,m()):[],!c(s)&&b.length===1&&(s.value=b[0],i.hide())}let x=f=>i.show(f,$=>{s.value=$,p(),o.focus()}),u=()=>{!c(s)&&b.length>1&&x(b)};async function p(){if(!c(s)||c(n))return;let f=await Ze(c(s),m());!c(n)&&f.length===1&&(n.value=f[0])}async function y(){if(!c(n)||!c(o)||c(s))return;let f=await Je({street:c(o),number:c(a),city:c(n),country:m()});c(s)||!f.length||(f.length===1?(s.value=f[0],i.hide()):i.show(f,$=>{s.value=$}))}async function E(f){n.value=f,await w(),!(c(s)||b.length<2)&&(u(),s.focus())}let I=O(async f=>{r.show(await Ke(f,{country:m(),pin:g()}),E),w()},300);n.addEventListener("input",()=>{if(c(s)&&(h(s,i),b=[]),h(o,l),h(a),I.cancel(),c(n).length>=2)return I(c(n));r.hide(),w()}),n.addEventListener("blur",()=>w().then(u));let P=O(async f=>x(await Ve(f,m())),300),ue=O(p,500);s.addEventListener("input",()=>{h(n,r),h(o,l),h(a),i.hide(),P.cancel(),ue();let f=c(s);if(f.length<2)return;let $=b.filter(ae=>ae.startsWith(f));$.length?x($):P(f)}),s.addEventListener("focus",u),s.addEventListener("blur",()=>{P.cancel(),ue.cancel(),p()});let me=O(async f=>{if(!c(n)&&!c(s))return l.hide();let $=await Ge(f,{city:c(n),postcode:c(s),country:m(),pin:g()});l.show($,ae=>{o.value=ae,y(),a.focus()})},300);o.addEventListener("input",()=>{me.cancel(),c(o)?me(c(o)):l.hide()});let fe=O(y,500);a.addEventListener("input",()=>fe()),a.addEventListener("blur",()=>{fe.cancel(),y()})}var tt=[48.5,10.5],nt=5,st=["city","plz","street_name","street_number"];function jt(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=d("useAddress"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:o,number:a,postcode:r,city:i}){let l=(...c)=>c.filter(Boolean).join(" ");n.textContent=[l(o,a),l(r,i)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function qt(e,{street:t,number:n,postcode:s,city:o,country:a}){let[,r,i]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],l={city:o,plz:s,street_name:t,street_number:r??n,street_ext:i?.trim()??"",country:a};for(let[c,m]of Object.entries(l))m!=null&&(e.elements[c].value=m)}function ot(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=u=>e.elements[u],s=n("lat"),o=n("long"),a=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(tt,nt);L.tileLayer($e,{maxZoom:19}).addTo(a);let r=jt(t),i=null,l=null,c=!1;function m(){let u=parseFloat(s.value),p=parseFloat(o.value);return Math.abs(u)<=90&&Math.abs(p)<=180?[u,p]:null}function g(u,p){s.value=u.toFixed(7),o.value=p.toFixed(7)}function h(u){i??=L.marker(u).addTo(a),i.setLatLng(u),a.setView(u,a.getZoom()<12?14:a.getZoom())}async function b(){let u=m();if(!u)return i?.remove(),i=l=null,a.setView(tt,nt),r.hide();h(u),l=await Xe(u),l?r.show(l):r.hide()}async function w(){let[u,p,y,E]=st.map(P=>n(P).value.trim());if(c||!u)return;let I=await Qe([E,y,p,u].filter(Boolean).join(" "));I&&(g(...I),h(I),l=null,r.hide())}r.button.addEventListener("mousedown",()=>{c=!0}),r.button.addEventListener("click",()=>{l&&(qt(e,l),r.markUsed(),setTimeout(()=>{c=!1},200))}),a.on("click",u=>{g(u.latlng.lat,u.latlng.lng),b()});let x=(u,p,y)=>{let E=O(p,y);u.addEventListener("input",()=>E()),u.addEventListener("blur",()=>{E.cancel(),p()})};for(let u of[s,o])x(u,b,400);for(let u of st)x(n(u),w,700);return requestAnimationFrame(()=>{a.invalidateSize(),b()}),{invalidate:()=>requestAnimationFrame(()=>a.invalidateSize())}}var U=Object.entries(ge).map(([e,{label:t}])=>[t,e]),F=()=>`<span class="embed-pill">${d("optional")}</span>`,B=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,S=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,te=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),T=(e,t,n="")=>`
  ${S(t,"",e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,Rt=()=>`
  ${B(d("sectionSpaceInfo"))}
  ${T("name",d("labelName"),`placeholder="${d("namePlaceholder")}"`)}
  ${S(D("filter.style"),"","style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${d("stylePlaceholder")}</option>${te(we.map(e=>[e,D(xe(e))||e]))}</select>
  ${S(d("labelWebsite"),"","url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",d("labelLinkText"))}`,Mt=()=>`
  ${B(d("sectionLocation"))}
  <div class="addspace-row">
    <div>
      ${S(D("filter.country"),"","country")}
      <select id="space-country" name="country" class="addspace-input">${te([...qe.map(e=>[e,D(`countries.${e}`)||e]),["other",d("countryOther")]])}</select>
    </div>
    <div class="addspace-col-narrow">${T("plz",d("labelPostalCode"),'autocomplete="off"')}</div>
    <div>${T("city",d("labelCity"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${T("street_name",d("labelStreet"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${T("street_number",d("labelStreetNo"),'autocomplete="off"')}</div>
    <div>
      ${S(d("labelAddressAddition"),F(),"street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${T("lat",d("labelLatitude"))}</div>
    <div>${T("long",d("labelLongitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,Ft=()=>`
  <div class="addspace-closed" hidden>
    <label class="addspace-checkbox-label"><input type="checkbox" name="closed" value="yes"> ${d("labelClosed")}</label>
  </div>`,Ut=()=>`
  ${B(D("filter.workshops"),F())}
  <p class="addspace-enrich-warning" hidden>${d("workshopLoadError")}</p>
  <div class="addspace-checkboxes">
    ${U.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${D(`workshops.${t}`)||e}
      </label>`).join("")}
  </div>`,Bt=()=>`
  ${B(d("sectionMeeting"),F())}
  <div class="addspace-row">
    <div>
      ${S(d("labelWeekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${te([["",d("weekdayNone")],...Fe.map(e=>[e,d(`weekday${e}`)])])}</select>
    </div>
    <div>
      ${S(d("labelTime"),"","weekly_time")}
      <select id="space-weekly_time" name="weekly_time" class="addspace-input">${te(["",...Ue].map(e=>[e,e||"\u2013"]))}</select>
    </div>
  </div>`,zt=()=>`
  ${B(d("sectionOnline"),F())}
  ${S(d("labelSpaceAPI"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(d("labelEventsUrl"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">
  ${S(d("labelFounded"),F(),"founded")}
  <input type="date" min="1900-01-01" max="${new Date().toISOString().slice(0,10)}" id="space-founded" name="founded" class="addspace-input">`,at=()=>`
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-sub">${k(d("tabSub"))}</p>
    <p class="embed-tab-lead addspace-intro">${k(d("tabIntro"))}</p>
    <div class="addspace-top-area">
      <p class="addspace-note">${d("allRequired")}</p>
      <div class="addspace-lookup" hidden>
        <div class="addspace-lookup-field">
          <input type="text" class="addspace-input addspace-lookup-input" aria-label="${d("lookupPlaceholder")}" placeholder="${d("lookupPlaceholder")}" autocomplete="off" spellcheck="false">
          <div class="addspace-lookup-results" hidden></div>
        </div>
      </div>
    </div>
    <hr class="addspace-lookup-divider">
    <form class="addspace-form" novalidate>
      <!-- Honigtopf: f\xFCllen nur Bots aus -->
      <input name="hp_url" autocomplete="off" tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0;height:0;pointer-events:none">
      ${Rt()}
      ${Mt()}
      ${Ut()}
      ${Bt()}
      ${zt()}
      ${Ft()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${d("submitBtn")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Ht=e=>e.toLowerCase().replace(/^www\./,""),rt=e=>{try{return Ht(new URL(e).hostname)}catch{return""}};var ne={latMin:34,latMax:72,longMin:-11,longMax:45};function ct(e){let t=e.trim();return/^(\/\/)?[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]|$)/u.test(t)?`https://${t.replace(/^\/+/,"")}`:t}function z(e){let t=/^((?:19|20)\d\d)(?:-?(\d\d)-?(\d\d))?$/.exec(e.trim());return t?`${t[1]}-${t[2]??"01"}-${t[3]??"01"}`:e.trim()}var Wt=e=>{let t=new Date(`${z(e)}T00:00:00Z`);return/^\d{4}-\d\d-\d\d$/.test(z(e))&&!Number.isNaN(t.getTime())&&t.toISOString().startsWith(z(e))&&t.getTime()<=Date.now()},ce=(e,t)=>!e!=!t,lt=e=>{let t=rt(e);return t.includes(".")?t:""},Kt=e=>/^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/.test(e),it=(e,t,n)=>{let s=Number(String(e).replace(",","."));return Number.isFinite(s)&&s>=t&&s<=n},Yt=e=>{let t=/^(\d{1,2}):?(\d{2})$/.exec(e);return!!t&&Number(t[1])<=23&&Number(t[2])<=59};function dt(e){let t=[],n=(s,o)=>{e[s]&&!o(e[s])&&t.push(s)};n("lat",s=>it(s,ne.latMin,ne.latMax)),n("long",s=>it(s,ne.longMin,ne.longMax)),n("plz",s=>V(Y(s,e.country??""),e.country??"")),n("number",Z);for(let s of["url","spaceapi","events"])n(s,Kt);return n("time",Yt),n("founded",Wt),t}var pt="01msmr/makerspac.es";var ss=Object.freeze({workshops:{prefix:"[Workshop-Daten]",label:"workshop-data"},calendar:{prefix:"Kalenderlink:",label:"data-update"},spaceapi:{prefix:"SpaceAPI:",label:"data-update"},weekly:{prefix:"Treffen-Daten:",label:"weekly-data"},disabled:{prefix:"Deaktiviert:",label:"data-update"},sharesWith:{prefix:"Teilt R\xE4ume:",label:"data-update"},newSpace:{prefix:"Neuer Space:",label:"new-space"},suggestion:{prefix:"Datenvorschlag:",label:"data-update"}});var Vt=3e3;function Zt(e,{space:t,workshopsAvailable:n,snapshot:s}){let o=l=>{let c=e.elements[l];return c?.type==="checkbox"&&!c.checked?"":(c?.value||"").trim()},a=[...e.querySelectorAll('input[name="workshop"]:checked')].map(l=>l.value),r=!!t&&!!s,i=n&&(!r||[...a].sort().join(",")!==s?._workshops);return{id:t?t.ID:null,name:o("name"),fields:Re.map(([l,c])=>({label:l,value:o(c),...r?{old:String(s[c]??"")}:{}})),workshops:i?U.map(([l])=>({name:l,checked:a.includes(l)})):null,workshopsSubmitted:n}}function Gt({id:e,fields:t,workshops:n,workshopsSubmitted:s}){let o=!!e&&t.some(l=>l.old!==void 0),a=t.map(({label:l,value:c,old:m})=>o?c===m?null:`### ${l}

~~${m||"_empty_"}~~ \u2192 **${c||"_empty_"}**`:`### ${l}

${c||"_No response_"}`),r=n?n.map(l=>`- [${l.checked?"x":" "}] ${l.name}`).join(`
`):!o&&!s?"_No response_":null,i=[e?`### ${J.id}

${e}`:null,...a.slice(0,10),r&&`### ${J.workshops} (optional)

${r}`,o?null:`### ${J.submitted}

${s?"yes":"no"}`,...a.slice(10)].filter(Boolean);return o&&i.length===1&&i.push("_No changes detected._"),i.join(`

`)}var ft="submit/issue.php",ht=()=>{fetch(ft).catch(()=>{})};async function Jt(e){let t=await fetch(ft,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(e)});if(!t.ok)throw Object.assign(new Error(`submit ${t.status}`),{rejected:[400,403,413,415].includes(t.status)})}function Qt(){try{return localStorage.getItem(N.adminPat)||""}catch{return""}}async function Xt(e,t,n,s=fetch){let o=await s(`https://api.github.com/repos/${pt}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!o.ok)throw new Error(`GitHub ${o.status}`);let a=await o.json();if(!a?.number||!/^https:\/\/github\.com\//.test(a.html_url||""))throw new Error("unerwartete Antwort");return a}function bt(){try{return JSON.parse(localStorage.getItem(N.submitDraft)||"null")}catch{return null}}function en(e,t){let n=[...new FormData(e)].filter(([s])=>s!=="hp_url");try{localStorage.setItem(N.submitDraft,JSON.stringify({id:t,values:n}))}catch{}}function ut(e){bt()?.id===e&&localStorage.removeItem(N.submitDraft)}function le(e,t){let n=bt();if(!n||n.id!==t)return;let s=[...e.elements];for(let o of s.filter(a=>a.name&&a.name!=="hp_url"))o.type==="checkbox"?o.checked=n.values.some(([a,r])=>a===o.name&&r===o.value):o.value=n.values.find(([a])=>a===o.name)?.[1]??o.value;e.elements.lat.dispatchEvent(new Event("input",{bubbles:!0}))}function tn(e){let{plz:t,street_number:n,country:s}=e.elements;return t?(t.value=Y(t.value,s.value),t.value&&!V(t.value,s.value)?(t.focus(),d("statusPostcode").replace("{example}",K[s.value][1])):Z(n.value.trim())?null:(n.focus(),d("statusHouseNumber"))):null}function de(e){for(let t of e.querySelectorAll('input[type="url"]')){let n=ct(t.value);n!==t.value&&(t.value=n,t.dispatchEvent(new Event("input",{bubbles:!0})))}}var mt={lat:"lat",long:"long",url:"url",spaceapi:"spaceapi",events:"events_url",time:"weekly_time",founded:"founded"};function nn(e){let{weekly_weekday:t,weekly_time:n}=e.elements;if(t&&n&&ce(t.value,n.value))return(t.value?n:t).focus(),d("statusMeetingPair");let s=Object.fromEntries(Object.entries(mt).map(([r,i])=>[r,e.elements[i]?.value.trim()])),o=dt(s).map(r=>mt[r]);if(!o.length)return null;e.elements[o[0]].focus();let a=o.map(r=>e.querySelector(`label[for="space-${r}"]`)?.firstChild?.textContent.trim()||r);return d("statusInvalid").replace("{fields}",a.join(", "))}function sn(e,t,n){if(!t&&Date.now()-n<Vt)return d("statusTooFast");let{url:s,url_text:o}=e.elements;if(ce(s.value.trim(),o.value.trim()))return(s.value.trim()?o:s).focus(),d("statusLinkPair");let a=["name","lat","long","url","url_text",...e.elements.closed?.checked?[]:["street_name","street_number","plz","city"],...t?[]:["style"]].filter(r=>!e.elements[r].value.trim());return a.length?(a.join()==="style"&&e.elements.style.focus(),d("statusRequired")):tn(e)??nn(e)}async function vt(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),o=e.querySelector(".addspace-submit-btn"),a=!!t.space;de(e);let r=sn(e,a,n);if(r){s.textContent=r;return}let i=e.elements.name.value.trim(),l=a?`update makerspace: ${i} (ID ${t.space.ID})`:`neuer Makerspace: ${i}`,c=Zt(e,t),m=Gt(c),g=a?d("statusCorrectionSuccess"):d("statusSuccess"),h=Qt();if(h){o.disabled=!0;try{let b=await Xt(h,l,m),w=Object.assign(document.createElement("a"),{href:b.html_url,target:"_blank",rel:"noopener",textContent:`#${b.number} \u2197`}),x=Object.assign(document.createElement("a"),{href:a?`admin/?space=${t.space.ID}`:"admin/?list=add",target:"_blank",rel:"noopener",textContent:d("applyNow")});s.replaceChildren(`\u2705 ${g} \u2014 Issue `,w," \xB7 ",x),ut(c.id);return}catch(b){console.warn("Issue per Token nicht angelegt \u2014 Weg wie ohne Token:",b.message)}finally{o.disabled=!1}}o.disabled=!0;try{await Jt({...c,elapsed:Date.now()-n,hp:e.elements.hp_url.value}),ut(c.id),s.textContent=`\u2705 ${g} \u2014 ${d("statusAnonymous")}`}catch(b){console.warn("Einsendung nicht angenommen:",b.message),en(e,c.id),s.textContent=b.rejected?d("statusRejected"):d("statusRetry")}finally{o.disabled=!1}}var oe=e=>e?.plz?G.zfill(e.plz,e.country):"",gt=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[oe(n),n?.city].filter(Boolean).join(" ")}`;function se(e){let t=v.locationById?[...v.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((o,a)=>(o.name||"").localeCompare(a.name||""));if(/^\d+$/.test(n)){let o=a=>String(a.ID)===n?0:String(a.ID).includes(n)?1:oe(a.loc).startsWith(n)?2:3;return t.filter(a=>o(a)<3).sort((a,r)=>o(a)-o(r)||a.ID-r.ID)}let s=n.split(/\s+/);return t.filter(o=>{let a=`${o.name||""} ${o.loc?.city||""} ${oe(o.loc)}`.toLowerCase();return s.every(r=>a.includes(r))})}var pe=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:gt(n)});return s.addEventListener("mousedown",o=>{o.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},yt;async function on(){return yt??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),yt}function wt(e,t){for(let[n,s]of Object.entries(t)){if(s==null||s==="")continue;let o=e.elements[n];o instanceof HTMLSelectElement?ze(o,String(s)):o.value=s}}function an(e){let{url:t,url_text:n}=e.elements,s="";t.addEventListener("input",()=>{n.value&&n.value!==s||(n.value=s=lt(t.value))})}function rn(e,{name:t,style:n,loc:s,link:o,dates:a}){let r=a?.["space.init"];r&&r!==Me&&(e.elements.founded.value=z(String(r))),wt(e,{name:t,style:n,city:s?.city,plz:oe(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:o?.url,url_text:o?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function cn(e,{workshops:t=[],weekly:n,spaceapi:s,events:o}){let a=new Set(U.filter(([,r])=>t.includes(r)).map(([r])=>r));e.querySelectorAll('input[name="workshop"]').forEach(r=>{r.checked=a.has(r.value)}),wt(e,{weekly_weekday:j[n?.weekday],weekly_time:n?.time?Be(n.time):"",spaceapi:s?.endpoint,events_url:o})}function ln(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url","founded"].map(n=>[n,e.elements[n].value.trim()])),closed:"",_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function xt(e){let t=p=>e.querySelector(p),n=t(".addspace-form"),s=t(".addspace-intro"),o=t(".addspace-sub"),a=t(".addspace-lookup"),r=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),l=t(".addspace-enrich-warning"),c=Date.now(),m,g=(p=null)=>{m={space:p,workshopsAvailable:!0,snapshot:null}};g();let h=new pe(t(".addspace-lookup-results"),p=>{x(p),r.focus({preventScroll:!0}),r.select()}),b=ot(n);et(n);function w(p=!1){n.inert=p,b?.invalidate(),n.reset()}async function x(p){g(p),r.value=gt(p),h.hide(),w(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),rn(n,p),i.textContent=d("submitCorrectionBtn");let y=m,E=await on();m===y&&(m.workshopsAvailable=!!E,l.hidden=!!E,E&&(cn(n,E[p.ID]??{}),m.snapshot=ln(n),le(n,p.ID)))}function u(p,{focus:y=!0}={}){if(o.innerHTML=k(p?d("editSub"):d("tabSub")),s.innerHTML=k(p?d("editIntro"):d("tabIntro")),a.hidden=!p,t(".addspace-closed").hidden=!p,p){w(!0),y&&requestAnimationFrame(()=>r.focus());return}g(),r.value="",h.hide(),l.hidden=!0,i.textContent=d("submitBtn"),w(),le(n,null)}return r.addEventListener("input",()=>{m.space&&(g(),w(!0)),h.show(se(r.value))}),r.addEventListener("click",()=>{m.space&&r.select(),h.show(se(m.space?"":r.value))}),r.addEventListener("focus",()=>{r.select(),h.show(se(""))}),r.addEventListener("blur",()=>setTimeout(()=>h.hide(),150)),r.addEventListener("keydown",p=>{p.stopPropagation();let y={ArrowDown:1,ArrowUp:-1}[p.key];y?(p.preventDefault(),y>0&&h.el.hidden&&h.show(se("")),h.el.hidden||h.move(y)):p.key==="Enter"&&h.active>=0&&(p.preventDefault(),h.onChoose(h.spaces[h.active]))}),an(n),n.addEventListener("change",()=>de(n)),ht(),n.addEventListener("submit",p=>{p.preventDefault(),vt(n,m,c)}),{setEditMode:u,chooseSpace:x}}var dn={editspace:"addspace"};function Is(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&H(),pn(e,t)}function H(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove()}function pn(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",_("moreTitle")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${k(_("moreTitle"))}</h2>
          ${Ce()}
        </div>
        ${ke(_("close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${at()}
        ${Ne()}
        ${Te()}
        ${Oe()}
      </div>
    </div>`,document.body.appendChild(s),s.addEventListener("click",i=>{i.target===s&&H()}),s.querySelector(".embed-close-btn").addEventListener("click",H),mn(s),hn(s),vn(s);let o=xt(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),a=bn(s,o),r=t==null?null:v.locationById?.get(t);r?(a("editspace",{focus:!1}),o.chooseSpace(r)):a(e)}var un='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function mn(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&H(),n.key==="Tab"&&fn(e,n)};document.addEventListener("keydown",t,!0)}function fn(e,t){let n=[...e.querySelectorAll(un)].filter(a=>a.offsetParent!==null),[s,o]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:o)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?o:s)?.focus())}function hn(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>{t.classList.toggle("scrolled",n.scrollTop>=100);let s=n.getBoundingClientRect().top;for(let o of n.querySelectorAll(".changes-day-group"))o.firstElementChild?.classList.toggle("stuck",o.getBoundingClientRect().top<s-1)},{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function bn(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],o=!1;function a(r,{focus:i=!0}={}){let l=dn[r]||r;n.forEach(c=>c.classList.toggle("active",c.dataset.tab===r)),s.forEach(c=>{c.hidden=c.dataset.tab!==l}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),l==="addspace"&&t.setEditMode(r==="editspace",{focus:i}),r==="changes"&&!o&&(o=!0,yn(e.querySelector(".changes-list")))}return n.forEach(r=>r.addEventListener("click",()=>a(r.dataset.tab))),a}function vn(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(Pe[n]),t.textContent=q().copied,setTimeout(()=>{t.textContent=q().copy},2500)}))}async function yn(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);Se(e,t?.entries??[],{features:t?.features,lang:v.i18n?.currentLang||"en",locationById:v.locationById,onOpen:gn})}function gn(e){H(),v.routingManager?.releaseCountryFor(e),v.searchHeader?.handleItemClick(e);let t=v.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),v.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=v.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{Is as openOverlayTab};
//# sourceMappingURL=embed-overlay-VLXRSOW2.js.map
