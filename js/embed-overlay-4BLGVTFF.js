import{a as j}from"./chunk-S5NBMGUI.js";import{a as $e}from"./chunk-LGYCSCDF.js";import{A as we,C as ke,R as xe,S as G,b as he,c as be,h as ve,i as K,k as Y,l as V,m as Z,t as $,u as ge}from"./chunk-WJDCIRZV.js";import{d as ye}from"./chunk-YH2ALMYA.js";import{a as N,b as y,c as H}from"./chunk-2J2OB4GX.js";var Ee=["added","name","address","link","style","weekly","workshops","events","spaceapi"],A=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function xt(e,t){let s=A(t);if(e.k!=="workshops"||!e.n)return{text:s.kinds[e.k]??e.k,gender:s.gender?.[e.k]??"m",counted:!1};let n="other";try{n=new Intl.PluralRules(t).select(e.n)}catch{}let o=s.workshopForms[n]??s.workshopForms.other,a=`${e.n} ${o}`;return e.more&&e.o==="add"&&(a=(s.more[n]??s.more.other).replace("{n}",e.n).replace("{w}",s.more.forms?.[n]??o)),{text:a,gender:n==="one"?"m":"mp",counted:!0}}function $t(e,t,s){let n=A(s),o=t.length===1?t[0].gender:t.every(a=>a.gender==="f")?"fp":"mp";return` ${(n.ops.add?n.ops:n.ops[o])[e]??e}`}function Et(e,t){let s=A(t),n=new Map;for(let a of e){let r=a.o??a.k;n.has(r)||n.set(r,[]),n.get(r).push(a)}let o=[];for(let a of n.values()){o.length&&o.push({text:", "});let r=a.map(i=>xt(i,t));r.forEach((i,l)=>{l&&o.push({text:l===r.length-1?` ${s.and} `:", "});let c=l&&t!=="de"?i.text.charAt(0).toLocaleLowerCase(t)+i.text.slice(1):i.text;o.push(a[0].o?{text:c,nowrap:i.counted}:{text:c})}),a[0].o&&o.push({text:$t(a[0].o,r,t)})}return o}function St(e){let t=he(e);return t==="none"?{cls:"",icon:""}:{cls:`space-${t}`,icon:be[t].replace("fas ","")}}function Lt(e,t){let[s,n]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(s,n-1,1)))}catch{return e}}function _t(e,t){let[s,n,o]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(s,n-1,o)))}catch{return e}}function Ct(e,t=[]){let s=[];for(let n of[...t,...e].sort((o,a)=>a.d.localeCompare(o.d))){let o=n.k==="position"?{...n,k:"address"}:n,a=o.d.slice(0,7),r=s[s.length-1];(!r||r.ym!==a)&&(r={ym:a,days:[]},s.push(r));let i=r.days[r.days.length-1];if((!i||i.d!==o.d)&&(i={d:o.d,rows:[]},r.days.push(i)),o.f){(i.features??=[]).push(o.f);continue}let l=i.rows.find(c=>c.id===o.id);l||(l={id:o.id,items:[]},i.rows.push(l)),l.items.some(c=>c.k===o.k&&c.o===o.o)||l.items.push(o)}for(let n of s)for(let o of n.days)for(let a of o.rows)a.items.sort((r,i)=>Ee.indexOf(r.k)-Ee.indexOf(i.k));return s}function Se(e,t,{lang:s,locationById:n,onOpen:o,features:a=[]}){e.replaceChildren();let r=t.filter(l=>n.has(l.id)),i=a.map(l=>({d:l.d,f:l[s]??l.en}));if(!r.length&&!i.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:A(s).empty}));return}for(let l of Ct(r,i)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Lt(l.ym,s)}));for(let c of l.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:_t(c.d,s)}));for(let h of c.features??[]){let b=Object.assign(document.createElement("p"),{className:"changes-feature"}),w=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});w.setAttribute("aria-hidden","true"),b.append(w,Object.assign(document.createElement("span"),{textContent:h})),m.append(b)}let g=document.createElement("ol");g.className="changes-list-day";for(let h of c.rows){let b=n.get(h.id),w=document.createElement("li"),k=St(b),u=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${k.cls}`.trim()});if(k.icon){let v=Object.assign(document.createElement("i"),{className:`fas ${k.icon} changes-space-icon`});v.setAttribute("aria-hidden","true"),u.append(v)}u.append(b.name),u.addEventListener("click",()=>o(b));let p=Object.assign(document.createElement("span"),{className:"changes-what"});for(let v of Et(h.items,s))v.nowrap?p.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:v.text})):p.append(v.text);w.append(u,p),g.append(w)}m.append(g)}}}var d=e=>H(`addMakerspace.${e}`),D=H,_=e=>H(`settings.${e}`),M=()=>y.i18n?.get("embedGuide")||{},Le=()=>y.i18n?.get("about")||{};var re=()=>A(y.i18n?.currentLang),Ot=()=>[{id:"changes",icon:"fa-newspaper",short:re().tab,name:re().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:_("moreAdd")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:_("moreEdit")},{id:"embed",icon:"fa-code",short:"embed",name:_("moreEmbed")},{id:"about",icon:"fa-circle-info",short:"about",name:_("moreAbout")}],Ce=()=>`
  <div class="embed-tabs">${Ot().map(({id:e,icon:t,short:s,name:n})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${n}" title="${n}"><i class="fas ${t}"></i> <span class="tab-label-full">${n}</span><span class="tab-label-short">${s}</span></button>`).join("")}
  </div>`,Oe=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${$(re().intro)}</p>
    <div class="changes-list"></div>
  </div>`;function Te(){let e={feat:[],kinds:[],...Le()},t=s=>s.map(n=>`<li>${n}</li>`).join("");return $(`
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
</iframe>`,Ae='<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>',Pe=[De,Ie,Ae];function _e(e,t,s){let n=ye()?["light","dark"].map(o=>`<img class="embed-shot-${o}" src="images/embed-${e}-${o}.webp" alt="${s}" loading="lazy">`).join(""):`<iframe src="embed.html?${t}" title="${s}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;return`<div class="embed-preview embed-preview-${e}">${n}</div>`}function Ne(){let e=M(),t=y.i18n?.currentLang||"en",s=(o,a,r,i=!1)=>`
              <tr>
                <td><code>${o}</code> <span class="embed-pill${i?" embed-pill-required":""}">${i?e.required:e.optional}</span></td>
                <td>${a}</td>
                <td><code>${r}</code></td>
              </tr>`,n=o=>`
          <div class="embed-code-block">
            <pre class="embed-snippet">${G.escapeHtml(o)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;return $(`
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

          <h4 class="embed-h4">${e.m440}</h4>${n(De)}

          <h4 class="embed-h4">${e.m640}</h4>${n(Ie)}

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>${s("id",e.idDesc,"id=1",!0)}${s("friends",e.friendsDesc,"friends=12,34,56")}${s("lang",e.langDesc,"lang=fr")}${s("minimap",e.minimapDesc,"minimap")}${s("noscroll",e.noscrollDesc,"noscroll=1")}${s("friendsrows",e.rowsDesc,"friendsrows=4")}
            </tbody>
          </table>

          <h3 class="embed-h3">${e.scriptH}</h3>
          <p>${e.scriptP}</p>${n(Ae)}

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`)}var Me=Object.keys(K),Tt={style:"Style",name:"Name",url:"Website (URL)",url_text:"Link display text",country:"Country",plz:"Postal code",city:"City",street_name:"Street",street_number:"Street number",street_ext:"Address addition",lat:"Latitude",long:"Longitude",weekly_weekday:"Weekly open day",weekly_time:"Weekly open time",spaceapi:"SpaceAPI Endpoint",events_url:"Event calendar URL",founded:"Founded",closed:"Space closed"};var J={id:"Existing ID",workshops:"Workshop types",submitted:"Workshops submitted"},Dt=new Set(["weekly_weekday","weekly_time","spaceapi","events_url","founded","closed"]),qe=Object.entries(Tt).map(([e,t])=>[Dt.has(e)?`${t} (optional)`:t,e]),Re=2001e4,Fe=[...j.slice(1),j[0]],je=30,Ue=Array.from({length:1440/je},(e,t)=>{let s=t*je;return`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`});function ze(e){let t=/^(\d{1,2}):?(\d{2})$/.exec(String(e).trim());return t?`${t[1].padStart(2,"0")}:${t[2]}`:String(e).trim()}function Be(e,t){t&&![...e.options].some(s=>s.value===t)&&e.append(new Option(t,t)),e.value=t}var X=Object.fromEntries(Object.entries(ve).map(([e,t])=>[t.code,{name:e,center:t.center}])),It=["de","at","ch"],At=5,Pt=["de","en","fr","it"],Nt=["city","town","village","municipality","borough","suburb"],We=e=>Object.keys(X).find(t=>X[t].name===e),ee=e=>[...new Set(e.filter(Boolean))],q=e=>ee(e).sort((t,s)=>t.localeCompare(s)),Q=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function C(e,t){let s=y.i18n?.getLanguage?.();try{let n=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:Pt.includes(s)?s:"en",...e})}`),o=n.ok?(await n.json()).features||[]:[];return t?o.filter(a=>Q(a.properties.countrycode,t)):o}catch{return[]}}function He(e,t){let s=e??X[t]?.center;return s?{lat:String(s[0]),lon:String(s[1])}:{}}async function ie(e,t,s=1){if(!It.includes(e))return null;let n=o=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...o>1&&{page:String(o)}})}`);try{let o=await n(1);if(!o.ok)return null;let a=await o.json();if(!Array.isArray(a))return[];let r=Math.min(Number(o.headers.get("x-total-pages"))||1,s);for(let i=2;i<=r;i++){let l=await n(i).catch(()=>null);if(!l)break;l.ok&&a.push(...await l.json())}return a}catch{return null}}async function Ke(e,{country:t,pin:s}){let n=await C({q:e,limit:"50",...He(s,t)},t);return q(n.map(o=>o.properties).filter(o=>o.osm_key==="place"&&Nt.includes(o.osm_value)).map(o=>o.name))}async function Ye(e,t){let s=await ie(t,{name:e,pageSize:"50"},At);if(s)return q(s.filter(i=>Q(i.name,e)).map(i=>i.postalCode));let n=({properties:i})=>[i.city,i.name,i.town,i.village].some(l=>Q(l,e)),o=await C({q:e,limit:"150"},t),a=ee(o.filter(n).map(i=>i.properties.postcode)),r=o.find(({properties:i})=>i.osm_key==="place"&&[i.name,i.town,i.village].some(l=>Q(l,e)))??o[0];if(a.length&&r?.geometry?.coordinates){let[i,l]=r.geometry.coordinates,c=a[0].slice(0,3),m=await C({q:c,limit:"50",lat:String(l),lon:String(i)},t);a.push(...m.filter(n).map(g=>g.properties.postcode).filter(g=>g?.startsWith(c)))}return q(a)}async function Ve(e,t){let s=(await ie(t,{postalCode:e,pageSize:"50"}))?.map(n=>n.postalCode)??(await C({q:e,limit:"20"},t)).map(n=>n.properties.postcode);return q(s.filter(n=>n?.startsWith(e)))}async function Ze(e,t){return ee((await ie(t,{postalCode:e,pageSize:"5"}))?.map(s=>s.name)??(await C({q:e,limit:"10"},t)).map(s=>s.properties.city||s.properties.name))}async function Ge(e,{city:t,postcode:s,country:n,pin:o}){let a=await C({q:e,limit:"50",osm_tag:"highway",...He(o,n)},n);return q(a.map(r=>r.properties).filter(r=>(!s||r.postcode===s)&&(o||!t||!r.city||r.city.toLowerCase().includes(t.toLowerCase()))).map(r=>r.name))}async function Je({street:e,number:t,city:s,country:n}){let o=await C({q:[t,e,s].filter(Boolean).join(" "),limit:"5"},n);return ee(o.map(a=>a.properties.postcode))}async function Qe(e,t){let[s]=await C({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!s)return null;let[n,o]=s.geometry.coordinates;return[o,n]}async function Xe([e,t]){try{let s=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),n=s.ok?(await s.json()).features?.[0]?.properties:null;return n?{street:n.street,number:n.housenumber,postcode:n.postcode,city:n.city||n.town||n.village||n.municipality,country:X[n.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function O(e,t){let s;return Object.assign((...o)=>{clearTimeout(s),s=setTimeout(()=>e(...o),t)},{cancel:()=>clearTimeout(s)})}var R=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=s=>{},t.parentElement.classList.add("has-suggestions"),t.parentElement.appendChild(this.el),t.addEventListener("keydown",s=>this.onKey(s)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,s){this.active=-1,this.onSelect=s,this.el.replaceChildren(...t.map(n=>{let o=document.createElement("div");return o.className="addspace-street-item",o.textContent=n,o.addEventListener("mousedown",a=>{a.preventDefault(),this.select(n)}),o})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let s=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(s[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,s.length-1):Math.max(this.active-1,-1),s.forEach((n,o)=>n.classList.toggle("is-active",o===this.active)),s[this.active]?.scrollIntoView({block:"nearest"}))}};function et(e){let t=f=>e.elements[f],s=t("city"),n=t("plz"),o=t("street_name"),a=t("street_number"),r=new R(s),i=new R(n),l=new R(o),c=f=>f.value.trim(),m=()=>We(t("country").value),g=()=>{let f=parseFloat(t("lat").value),x=parseFloat(t("long").value);return isNaN(f)||isNaN(x)?null:[f,x]},h=(f,x)=>{f.value="",x?.hide()},b=[];async function w(){let f=c(s);b=f?await Ye(f,m()):[],!c(n)&&b.length===1&&(n.value=b[0],i.hide())}let k=f=>i.show(f,x=>{n.value=x,p(),o.focus()}),u=()=>{!c(n)&&b.length>1&&k(b)};async function p(){if(!c(n)||c(s))return;let f=await Ze(c(n),m());!c(s)&&f.length===1&&(s.value=f[0])}async function v(){if(!c(s)||!c(o)||c(n))return;let f=await Je({street:c(o),number:c(a),city:c(s),country:m()});c(n)||!f.length||(f.length===1?(n.value=f[0],i.hide()):i.show(f,x=>{n.value=x}))}async function E(f){s.value=f,await w(),!(c(n)||b.length<2)&&(u(),n.focus())}let I=O(async f=>{r.show(await Ke(f,{country:m(),pin:g()}),E),w()},300);s.addEventListener("input",()=>{if(c(n)&&(h(n,i),b=[]),h(o,l),h(a),I.cancel(),c(s).length>=2)return I(c(s));r.hide(),w()}),s.addEventListener("blur",()=>w().then(u));let P=O(async f=>k(await Ve(f,m())),300),ue=O(p,500);n.addEventListener("input",()=>{h(s,r),h(o,l),h(a),i.hide(),P.cancel(),ue();let f=c(n);if(f.length<2)return;let x=b.filter(ae=>ae.startsWith(f));x.length?k(x):P(f)}),n.addEventListener("focus",u),n.addEventListener("blur",()=>{P.cancel(),ue.cancel(),p()});let me=O(async f=>{if(!c(s)&&!c(n))return l.hide();let x=await Ge(f,{city:c(s),postcode:c(n),country:m(),pin:g()});l.show(x,ae=>{o.value=ae,v(),a.focus()})},300);o.addEventListener("input",()=>{me.cancel(),c(o)?me(c(o)):l.hide()});let fe=O(v,500);a.addEventListener("input",()=>fe()),a.addEventListener("blur",()=>{fe.cancel(),v()})}var tt=[48.5,10.5],st=5,nt=["city","plz","street_name","street_number"];function jt(e){let t=document.createElement("div");t.className="addspace-map-addr";let s=document.createElement("span");s.className="addspace-map-addr-text";let n=document.createElement("button");return n.className="addspace-map-addr-btn",n.type="button",n.textContent=d("useAddress"),t.append(s,n),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:n,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:o,number:a,postcode:r,city:i}){let l=(...c)=>c.filter(Boolean).join(" ");s.textContent=[l(o,a),l(r,i)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function Mt(e,{street:t,number:s,postcode:n,city:o,country:a}){let[,r,i]=s?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],l={city:o,plz:n,street_name:t,street_number:r??s,street_ext:i?.trim()??"",country:a};for(let[c,m]of Object.entries(l))m!=null&&(e.elements[c].value=m)}function ot(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let s=u=>e.elements[u],n=s("lat"),o=s("long"),a=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(tt,st);L.tileLayer(xe,{maxZoom:19}).addTo(a);let r=jt(t),i=null,l=null,c=!1;function m(){let u=parseFloat(n.value),p=parseFloat(o.value);return Math.abs(u)<=90&&Math.abs(p)<=180?[u,p]:null}function g(u,p){n.value=u.toFixed(7),o.value=p.toFixed(7)}function h(u){i??=L.marker(u).addTo(a),i.setLatLng(u),a.setView(u,a.getZoom()<12?14:a.getZoom())}async function b(){let u=m();if(!u)return i?.remove(),i=l=null,a.setView(tt,st),r.hide();h(u),l=await Xe(u),l?r.show(l):r.hide()}async function w(){let[u,p,v,E]=nt.map(P=>s(P).value.trim());if(c||!u)return;let I=await Qe([E,v,p,u].filter(Boolean).join(" "));I&&(g(...I),h(I),l=null,r.hide())}r.button.addEventListener("mousedown",()=>{c=!0}),r.button.addEventListener("click",()=>{l&&(Mt(e,l),r.markUsed(),setTimeout(()=>{c=!1},200))}),a.on("click",u=>{g(u.latlng.lat,u.latlng.lng),b()});let k=(u,p,v)=>{let E=O(p,v);u.addEventListener("input",()=>E()),u.addEventListener("blur",()=>{E.cancel(),p()})};for(let u of[n,o])k(u,b,400);for(let u of nt)k(s(u),w,700);return requestAnimationFrame(()=>{a.invalidateSize(),b()}),{invalidate:()=>requestAnimationFrame(()=>a.invalidateSize())}}var U=Object.entries(ge).map(([e,{label:t}])=>[t,e]),F=()=>`<span class="embed-pill">${d("optional")}</span>`,z=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,S=(e,t="",s="")=>`<label class="addspace-label"${s?` for="space-${s}"`:""}>${e} ${t}</label>`,te=e=>e.map(([t,s])=>`<option value="${t}">${s}</option>`).join(""),T=(e,t,s="")=>`
  ${S(t,"",e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${s}>`,qt=()=>`
  ${z(d("sectionSpaceInfo"))}
  ${S(D("filter.style"),"","style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${d("stylePlaceholder")}</option>${te(we.map(e=>[e,D(ke(e))||e]))}</select>
  ${T("name",d("labelName"),`placeholder="${d("namePlaceholder")}"`)}
  ${S(d("labelWebsite"),"","url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",d("labelLinkText"))}`,Rt=()=>`
  ${z(d("sectionLocation"))}
  <div class="addspace-row">
    <div>
      ${S(D("filter.country"),"","country")}
      <select id="space-country" name="country" class="addspace-input">${te([...Me.map(e=>[e,D(`countries.${e}`)||e]),["other",d("countryOther")]])}</select>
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
  ${z(D("filter.workshops"),F())}
  <p class="addspace-enrich-warning" hidden>${d("workshopLoadError")}</p>
  <div class="addspace-checkboxes">
    ${U.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${D(`workshops.${t}`)||e}
      </label>`).join("")}
  </div>`,zt=()=>`
  ${z(d("sectionMeeting"),F())}
  <div class="addspace-row">
    <div>
      ${S(d("labelWeekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${te([["",d("weekdayNone")],...Fe.map(e=>[e,d(`weekday${e}`)])])}</select>
    </div>
    <div>
      ${S(d("labelTime"),"","weekly_time")}
      <select id="space-weekly_time" name="weekly_time" class="addspace-input">${te(["",...Ue].map(e=>[e,e||"\u2013"]))}</select>
    </div>
  </div>`,Bt=()=>`
  ${z(d("sectionOnline"),F())}
  ${S(d("labelSpaceAPI"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(d("labelEventsUrl"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">
  ${S(d("labelFounded"),F(),"founded")}
  <input type="date" min="1900-01-01" max="${new Date().toISOString().slice(0,10)}" id="space-founded" name="founded" class="addspace-input">`,at=()=>`
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-sub">${$(d("tabSub"))}</p>
    <p class="embed-tab-lead addspace-intro">${$(d("tabIntro"))}</p>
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
      ${qt()}
      ${Rt()}
      ${Ut()}
      ${zt()}
      ${Bt()}
      ${Ft()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${d("submitBtn")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Wt=e=>e.toLowerCase().replace(/^www\./,""),rt=e=>{try{return Wt(new URL(e).hostname)}catch{return""}};var se={latMin:34,latMax:72,longMin:-11,longMax:45};function ct(e){let t=e.trim();return/^(\/\/)?[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]|$)/u.test(t)?`https://${t.replace(/^\/+/,"")}`:t}function B(e){let t=/^((?:19|20)\d\d)(?:-?(\d\d)-?(\d\d))?$/.exec(e.trim());return t?`${t[1]}-${t[2]??"01"}-${t[3]??"01"}`:e.trim()}var Ht=e=>{let t=new Date(`${B(e)}T00:00:00Z`);return/^\d{4}-\d\d-\d\d$/.test(B(e))&&!Number.isNaN(t.getTime())&&t.toISOString().startsWith(B(e))&&t.getTime()<=Date.now()},ce=(e,t)=>!e!=!t,lt=e=>{let t=rt(e);return t.includes(".")?t:""},Kt=e=>/^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/.test(e),it=(e,t,s)=>{let n=Number(String(e).replace(",","."));return Number.isFinite(n)&&n>=t&&n<=s},Yt=e=>{let t=/^(\d{1,2}):?(\d{2})$/.exec(e);return!!t&&Number(t[1])<=23&&Number(t[2])<=59};function dt(e){let t=[],s=(n,o)=>{e[n]&&!o(e[n])&&t.push(n)};s("lat",n=>it(n,se.latMin,se.latMax)),s("long",n=>it(n,se.longMin,se.longMax)),s("plz",n=>V(Y(n,e.country??""),e.country??"")),s("number",Z);for(let n of["url","spaceapi","events"])s(n,Kt);return s("time",Yt),s("founded",Ht),t}var pt="01msmr/makerspac.es";var sn=Object.freeze({workshops:{prefix:"[Workshop-Daten]",label:"workshop-data"},calendar:{prefix:"Kalenderlink:",label:"data-update"},spaceapi:{prefix:"SpaceAPI:",label:"data-update"},weekly:{prefix:"Treffen-Daten:",label:"weekly-data"},disabled:{prefix:"Deaktiviert:",label:"data-update"},sharesWith:{prefix:"Teilt R\xE4ume:",label:"data-update"},newSpace:{prefix:"Neuer Space:",label:"new-space"},suggestion:{prefix:"Datenvorschlag:",label:"data-update"}});var Vt=3e3;function Zt(e,{space:t,workshopsAvailable:s,snapshot:n}){let o=l=>{let c=e.elements[l];return c?.type==="checkbox"&&!c.checked?"":(c?.value||"").trim()},a=[...e.querySelectorAll('input[name="workshop"]:checked')].map(l=>l.value),r=!!t&&!!n,i=s&&(!r||[...a].sort().join(",")!==n?._workshops);return{id:t?t.ID:null,name:o("name"),fields:qe.map(([l,c])=>({label:l,value:o(c),...r?{old:String(n[c]??"")}:{}})),workshops:i?U.map(([l])=>({name:l,checked:a.includes(l)})):null,workshopsSubmitted:s}}function Gt({id:e,fields:t,workshops:s,workshopsSubmitted:n}){let o=!!e&&t.some(l=>l.old!==void 0),a=t.map(({label:l,value:c,old:m})=>o?c===m?null:`### ${l}

~~${m||"_empty_"}~~ \u2192 **${c||"_empty_"}**`:`### ${l}

${c||"_No response_"}`),r=s?s.map(l=>`- [${l.checked?"x":" "}] ${l.name}`).join(`
`):!o&&!n?"_No response_":null,i=[e?`### ${J.id}

${e}`:null,...a.slice(0,10),r&&`### ${J.workshops} (optional)

${r}`,o?null:`### ${J.submitted}

${n?"yes":"no"}`,...a.slice(10)].filter(Boolean);return o&&i.length===1&&i.push("_No changes detected._"),i.join(`

`)}var ft="submit/issue.php",ht=()=>{fetch(ft).catch(()=>{})};async function Jt(e){let t=await fetch(ft,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(e)});if(!t.ok)throw Object.assign(new Error(`submit ${t.status}`),{rejected:[400,403,413,415].includes(t.status)})}function Qt(){try{return localStorage.getItem(N.adminPat)||""}catch{return""}}async function Xt(e,t,s,n=fetch){let o=await n(`https://api.github.com/repos/${pt}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:s})});if(!o.ok)throw new Error(`GitHub ${o.status}`);let a=await o.json();if(!a?.number||!/^https:\/\/github\.com\//.test(a.html_url||""))throw new Error("unerwartete Antwort");return a}function bt(){try{return JSON.parse(localStorage.getItem(N.submitDraft)||"null")}catch{return null}}function es(e,t){let s=[...new FormData(e)].filter(([n])=>n!=="hp_url");try{localStorage.setItem(N.submitDraft,JSON.stringify({id:t,values:s}))}catch{}}function ut(e){bt()?.id===e&&localStorage.removeItem(N.submitDraft)}function le(e,t){let s=bt();if(!s||s.id!==t)return;let n=[...e.elements];for(let o of n.filter(a=>a.name&&a.name!=="hp_url"))o.type==="checkbox"?o.checked=s.values.some(([a,r])=>a===o.name&&r===o.value):o.value=s.values.find(([a])=>a===o.name)?.[1]??o.value;e.elements.lat.dispatchEvent(new Event("input",{bubbles:!0}))}function ts(e){let{plz:t,street_number:s,country:n}=e.elements;return t?(t.value=Y(t.value,n.value),t.value&&!V(t.value,n.value)?(t.focus(),d("statusPostcode").replace("{example}",K[n.value][1])):Z(s.value.trim())?null:(s.focus(),d("statusHouseNumber"))):null}function de(e){for(let t of e.querySelectorAll('input[type="url"]')){let s=ct(t.value);s!==t.value&&(t.value=s,t.dispatchEvent(new Event("input",{bubbles:!0})))}}var mt={lat:"lat",long:"long",url:"url",spaceapi:"spaceapi",events:"events_url",time:"weekly_time",founded:"founded"};function ss(e){let{weekly_weekday:t,weekly_time:s}=e.elements;if(t&&s&&ce(t.value,s.value))return(t.value?s:t).focus(),d("statusMeetingPair");let n=Object.fromEntries(Object.entries(mt).map(([r,i])=>[r,e.elements[i]?.value.trim()])),o=dt(n).map(r=>mt[r]);if(!o.length)return null;e.elements[o[0]].focus();let a=o.map(r=>e.querySelector(`label[for="space-${r}"]`)?.firstChild?.textContent.trim()||r);return d("statusInvalid").replace("{fields}",a.join(", "))}function ns(e,t,s){if(!t&&Date.now()-s<Vt)return d("statusTooFast");let{url:n,url_text:o}=e.elements;if(ce(n.value.trim(),o.value.trim()))return(n.value.trim()?o:n).focus(),d("statusLinkPair");let a=["name","lat","long","url","url_text",...e.elements.closed?.checked?[]:["street_name","street_number","plz","city"],...t?[]:["style"]].filter(r=>!e.elements[r].value.trim());return a.length?(a.join()==="style"&&e.elements.style.focus(),d("statusRequired")):ts(e)??ss(e)}async function yt(e,t,s){if(e.elements.hp_url.value!=="")return;let n=e.querySelector(".addspace-status"),o=e.querySelector(".addspace-submit-btn"),a=!!t.space;de(e);let r=ns(e,a,s);if(r){n.textContent=r;return}let i=e.elements.name.value.trim(),l=a?`update makerspace: ${i} (ID ${t.space.ID})`:`neuer Makerspace: ${i}`,c=Zt(e,t),m=Gt(c),g=a?d("statusCorrectionSuccess"):d("statusSuccess"),h=Qt();if(h){o.disabled=!0;try{let b=await Xt(h,l,m),w=Object.assign(document.createElement("a"),{href:b.html_url,target:"_blank",rel:"noopener",textContent:`#${b.number} \u2197`}),k=Object.assign(document.createElement("a"),{href:a?`admin/?space=${t.space.ID}`:"admin/?list=add",target:"_blank",rel:"noopener",textContent:d("applyNow")});n.replaceChildren(`\u2705 ${g} \u2014 Issue `,w," \xB7 ",k),ut(c.id);return}catch(b){console.warn("Issue per Token nicht angelegt \u2014 Weg wie ohne Token:",b.message)}finally{o.disabled=!1}}o.disabled=!0;try{await Jt({...c,elapsed:Date.now()-s,hp:e.elements.hp_url.value}),ut(c.id),n.textContent=`\u2705 ${g} \u2014 ${d("statusAnonymous")}`}catch(b){console.warn("Einsendung nicht angenommen:",b.message),es(e,c.id),n.textContent=b.rejected?d("statusRejected"):d("statusRetry")}finally{o.disabled=!1}}var oe=e=>e?.plz?G.zfill(e.plz,e.country):"",gt=({ID:e,name:t,loc:s})=>`ID ${e} - ${t} - ${[oe(s),s?.city].filter(Boolean).join(" ")}`;function ne(e){let t=y.locationById?[...y.locationById.values()]:[],s=e.trim().toLowerCase();if(!s)return t.sort((o,a)=>(o.name||"").localeCompare(a.name||""));if(/^\d+$/.test(s)){let o=a=>String(a.ID)===s?0:String(a.ID).includes(s)?1:oe(a.loc).startsWith(s)?2:3;return t.filter(a=>o(a)<3).sort((a,r)=>o(a)-o(r)||a.ID-r.ID)}let n=s.split(/\s+/);return t.filter(o=>{let a=`${o.name||""} ${o.loc?.city||""} ${oe(o.loc)}`.toLowerCase();return n.every(r=>a.includes(r))})}var pe=class{constructor(t,s){this.el=t,this.onChoose=s,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(s=>{let n=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:gt(s)});return n.addEventListener("mousedown",o=>{o.preventDefault(),this.onChoose(s)}),n})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((s,n)=>s.classList.toggle("is-active",n===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},vt;async function os(){return vt??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),vt}function wt(e,t){for(let[s,n]of Object.entries(t)){if(n==null||n==="")continue;let o=e.elements[s];o instanceof HTMLSelectElement?Be(o,String(n)):o.value=n}}function as(e){let{url:t,url_text:s}=e.elements,n="";t.addEventListener("input",()=>{s.value&&s.value!==n||(s.value=n=lt(t.value))})}function rs(e,{name:t,style:s,loc:n,link:o,dates:a}){let r=a?.["space.init"];r&&r!==Re&&(e.elements.founded.value=B(String(r))),wt(e,{name:t,style:s,city:n?.city,plz:oe(n),country:n?.country,street_name:n?.street?.name,street_number:n?.street?.number,street_ext:n?.street?.ext,lat:n?.lat,long:n?.long,url:o?.url,url_text:o?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function is(e,{workshops:t=[],weekly:s,spaceapi:n,events:o}){let a=new Set(U.filter(([,r])=>t.includes(r)).map(([r])=>r));e.querySelectorAll('input[name="workshop"]').forEach(r=>{r.checked=a.has(r.value)}),wt(e,{weekly_weekday:j[s?.weekday],weekly_time:s?.time?ze(s.time):"",spaceapi:n?.endpoint,events_url:o})}function cs(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url","founded"].map(s=>[s,e.elements[s].value.trim()])),closed:"",_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(s=>s.value).sort().join(",")}}function kt(e){let t=p=>e.querySelector(p),s=t(".addspace-form"),n=t(".addspace-intro"),o=t(".addspace-sub"),a=t(".addspace-lookup"),r=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),l=t(".addspace-enrich-warning"),c=Date.now(),m,g=(p=null)=>{m={space:p,workshopsAvailable:!0,snapshot:null}};g();let h=new pe(t(".addspace-lookup-results"),p=>{k(p),r.focus({preventScroll:!0}),r.select()}),b=ot(s);et(s);function w(p=!1){s.inert=p,b?.invalidate(),s.reset()}async function k(p){g(p),r.value=gt(p),h.hide(),w(),requestAnimationFrame(()=>s.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),rs(s,p),i.textContent=d("submitCorrectionBtn");let v=m,E=await os();m===v&&(m.workshopsAvailable=!!E,l.hidden=!!E,E&&(is(s,E[p.ID]??{}),m.snapshot=cs(s),le(s,p.ID)))}function u(p,{focus:v=!0}={}){if(o.innerHTML=$(p?d("editSub"):d("tabSub")),n.innerHTML=$(p?d("editIntro"):d("tabIntro")),a.hidden=!p,t(".addspace-closed").hidden=!p,p){w(!0),v&&requestAnimationFrame(()=>r.focus());return}g(),r.value="",h.hide(),l.hidden=!0,i.textContent=d("submitBtn"),w(),le(s,null)}return r.addEventListener("input",()=>{m.space&&(g(),w(!0)),h.show(ne(r.value))}),r.addEventListener("click",()=>{m.space&&r.select(),h.show(ne(m.space?"":r.value))}),r.addEventListener("focus",()=>{r.select(),h.show(ne(""))}),r.addEventListener("blur",()=>setTimeout(()=>h.hide(),150)),r.addEventListener("keydown",p=>{p.stopPropagation();let v={ArrowDown:1,ArrowUp:-1}[p.key];v?(p.preventDefault(),v>0&&h.el.hidden&&h.show(ne("")),h.el.hidden||h.move(v)):p.key==="Enter"&&h.active>=0&&(p.preventDefault(),h.onChoose(h.spaces[h.active]))}),as(s),s.addEventListener("change",()=>de(s)),ht(),s.addEventListener("submit",p=>{p.preventDefault(),yt(s,m,c)}),{setEditMode:u,chooseSpace:k}}var ls={editspace:"addspace"};function In(e,{editId:t=null}={}){let s=document.querySelector(".embed-overlay");if(s&&t==null){s.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}s&&W(),ds(e,t)}function W(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove()}function ds(e,t){let s=document.createElement("div");s.className="map-backdrop embed-backdrop",document.body.appendChild(s),requestAnimationFrame(()=>s.classList.add("show"));let n=document.createElement("div");n.className="embed-overlay",n.setAttribute("role","dialog"),n.setAttribute("aria-modal","true"),n.setAttribute("aria-label",_("moreTitle")),n.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${$(_("moreTitle"))}</h2>
          ${Ce()}
        </div>
        ${$e(_("close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${at()}
        ${Ne()}
        ${Te()}
        ${Oe()}
      </div>
    </div>`,document.body.appendChild(n),n.addEventListener("click",i=>{i.target===n&&W()}),n.querySelector(".embed-close-btn").addEventListener("click",W),us(n),fs(n),bs(n);let o=kt(n.querySelector('.embed-tab-panel[data-tab="addspace"]')),a=hs(n,o),r=t==null?null:y.locationById?.get(t);r?(a("editspace",{focus:!1}),o.chooseSpace(r)):a(e)}var ps='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function us(e){let t=s=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||s.key==="Escape"||s.key==="Tab")&&s.stopImmediatePropagation(),s.key==="Escape"&&W(),s.key==="Tab"&&ms(e,s)};document.addEventListener("keydown",t,!0)}function ms(e,t){let s=[...e.querySelectorAll(ps)].filter(a=>a.offsetParent!==null),[n,o]=[s[0],s.at(-1)];document.activeElement!==(t.shiftKey?n:o)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?o:n)?.focus())}function fs(e){let t=e.querySelector(".embed-modal-header"),s=e.querySelector(".embed-modal-scroll");s.addEventListener("scroll",()=>{t.classList.toggle("scrolled",s.scrollTop>=100);let n=s.getBoundingClientRect().top;for(let o of s.querySelectorAll(".changes-day-group"))o.firstElementChild?.classList.toggle("stuck",o.getBoundingClientRect().top<n-1)},{passive:!0}),t.addEventListener("wheel",n=>{s.scrollTop+=n.deltaY,n.preventDefault()},{passive:!1})}function hs(e,t){let s=[...e.querySelectorAll(".embed-tab")],n=[...e.querySelectorAll(".embed-tab-panel")],o=!1;function a(r,{focus:i=!0}={}){let l=ls[r]||r;s.forEach(c=>c.classList.toggle("active",c.dataset.tab===r)),n.forEach(c=>{c.hidden=c.dataset.tab!==l}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),l==="addspace"&&t.setEditMode(r==="editspace",{focus:i}),r==="changes"&&!o&&(o=!0,ys(e.querySelector(".changes-list")))}return s.forEach(r=>r.addEventListener("click",()=>a(r.dataset.tab))),a}function bs(e){e.querySelectorAll(".embed-copy-btn").forEach((t,s)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(Pe[s]),t.textContent=M().copied,setTimeout(()=>{t.textContent=M().copy},2500)}))}async function ys(e){let t=await fetch("./data/changes.json").then(async s=>s.ok?await s.json():null).catch(()=>null);Se(e,t?.entries??[],{features:t?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:vs})}function vs(e){W(),y.routingManager?.releaseCountryFor(e),y.searchHeader?.handleItemClick(e);let t=y.markerById.get(e.ID);if(!t)return;let s=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),y.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let n=y.clusterGroup;t._map||t._icon||!n?.zoomToShowLayer?s():n.zoomToShowLayer(t,s)},500)}export{In as openOverlayTab};
//# sourceMappingURL=embed-overlay-4BLGVTFF.js.map
