import{a as le}from"./chunk-S5NBMGUI.js";import{H as U,d as ae,e as oe,f as ie,g as re,m as x,n as ce}from"./chunk-OX4MVBQ4.js";import{a as de}from"./chunk-LGYCSCDF.js";import{d as se}from"./chunk-HVR7LPI6.js";import{a as y}from"./chunk-TDJSPTPS.js";var pe=["added","name","address","link","style","weekly","workshops","events","spaceapi"],D=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function We(e,t){let n=D(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let a=n.workshopForms[s]??n.workshopForms.other,o=`${e.n} ${a}`;return e.more&&e.o==="add"&&(o=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??a)),{text:o,gender:s==="one"?"m":"mp",counted:!0}}function Ge(e,t,n){let s=D(n),a=t.length===1?t[0].gender:t.every(o=>o.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[a])[e]??e}`}function Ke(e,t){let n=D(t),s=new Map;for(let o of e){let i=o.o??o.k;s.has(i)||s.set(i,[]),s.get(i).push(o)}let a=[];for(let o of s.values()){a.length&&a.push({text:", "});let i=o.map(r=>We(r,t));i.forEach((r,d)=>{d&&a.push({text:d===i.length-1?` ${n.and} `:", "});let c=d&&t!=="de"?r.text.charAt(0).toLocaleLowerCase(t)+r.text.slice(1):r.text;a.push(o[0].o?{text:c,nowrap:r.counted}:{text:c})}),o[0].o&&a.push({text:Ge(o[0].o,i,t)})}return a}function Ye(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function Ze(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function Ve(e,t){let[n,s,a]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,a)))}catch{return e}}function Xe(e,t=[]){let n=[];for(let s of[...t,...e].sort((a,o)=>o.d.localeCompare(a.d))){let a=s.k==="position"?{...s,k:"address"}:s,o=a.d.slice(0,7),i=n[n.length-1];(!i||i.ym!==o)&&(i={ym:o,days:[]},n.push(i));let r=i.days[i.days.length-1];if((!r||r.d!==a.d)&&(r={d:a.d,rows:[]},i.days.push(r)),a.f){(r.features??=[]).push(a.f);continue}let d=r.rows.find(c=>c.id===a.id);d||(d={id:a.id,items:[]},r.rows.push(d)),d.items.some(c=>c.k===a.k&&c.o===a.o)||d.items.push(a)}for(let s of n)for(let a of s.days)for(let o of a.rows)o.items.sort((i,r)=>pe.indexOf(i.k)-pe.indexOf(r.k));return n}function ue(e,t,{lang:n,locationById:s,onOpen:a,features:o=[]}){e.replaceChildren();let i=t.filter(d=>s.has(d.id)),r=o.map(d=>({d:d.d,f:d[n]??d.en}));if(!i.length&&!r.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:D(n).empty}));return}for(let d of Xe(i,r)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Ze(d.ym,n)}));for(let c of d.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:Ve(c.d,n)}));for(let v of c.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),g=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});g.setAttribute("aria-hidden","true"),f.append(g,Object.assign(document.createElement("span"),{textContent:v})),m.append(f)}let u=document.createElement("ol");u.className="changes-list-day";for(let v of c.rows){let f=s.get(v.id),g=document.createElement("li"),$=Ye(f),l=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let w=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});w.setAttribute("aria-hidden","true"),l.append(w)}l.append(f.name),l.addEventListener("click",()=>a(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});for(let w of Ke(v.items,n))w.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:w.text})):b.append(w.text);g.append(l,b),u.append(g)}m.append(u)}}}var Z=(e,t)=>y.i18n?.t(e)??t,p=(e,t)=>Z(`addMakerspace.${e}`,t),A=Z,E=(e,t)=>Z(`settings.${e}`,t),N=()=>y.i18n?.get("embedGuide")||{},me=()=>y.i18n?.get("about")||{};var V=()=>D(y.i18n?.currentLang),Je=()=>[{id:"changes",icon:"fa-newspaper",short:V().tab,name:V().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:E("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:E("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:E("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:E("moreAbout","about")}],fe=()=>`
  <div class="embed-tabs">${Je().map(({id:e,icon:t,short:n,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${t}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${n}</span></button>`).join("")}
  </div>`,be=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${x(V().intro)}</p>
    <div class="changes-list"></div>
  </div>`;function ye(){let e={feat:[],...me()};return x(`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(t=>`<li>${t}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a> <a href="/${y.i18n?.currentLang==="de"?"de":"en"}/" class="embed-cta-link">${e.list}</a></p>
    </div>`)}var ve=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,we=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,ge='<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>',ke=[ve,we,ge];function he(e,t,n){let s=se()?["light","dark"].map(a=>`<img class="embed-shot-${a}" src="images/embed-${e}-${a}.webp" alt="${n}" loading="lazy">`).join(""):`<iframe src="embed.html?${t}" title="${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;return`<div class="embed-preview embed-preview-${e}">${s}</div>`}function $e(){let e=N(),t=y.i18n?.currentLang||"en",n=(a,o,i,r=!1)=>`
              <tr>
                <td><code>${a}</code> <span class="embed-pill${r?" embed-pill-required":""}">${r?e.required:e.optional}</span></td>
                <td>${o}</td>
                <td><code>${i}</code></td>
              </tr>`,s=a=>`
          <div class="embed-code-block">
            <pre class="embed-snippet">${U.escapeHtml(a)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;return x(`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.featH}</h3>
          <ul class="about-features">${(e.feat||[]).map(a=>`<li>${a}</li>`).join("")}</ul>

          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          ${he(440,`id=1&friends=73,187,45,67&noscroll=1&lang=${t}`,e.shotAlt)}

          <h4 class="embed-h4">${e.m640}</h4>
          ${he(640,`id=1&friends=2,45,67&noscroll=1&minimap&lang=${t}`,e.shotAlt)}

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>${s(ve)}

          <h4 class="embed-h4">${e.m640}</h4>${s(we)}

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>${n("id",e.idDesc,"id=1",!0)}${n("friends",e.friendsDesc,"friends=12,34,56")}${n("lang",e.langDesc,"lang=fr")}${n("minimap",e.minimapDesc,"minimap")}${n("noscroll",e.noscrollDesc,"noscroll=1")}${n("friendsrows",e.rowsDesc,"friendsrows=4")}
            </tbody>
          </table>

          <h3 class="embed-h3">${e.scriptH}</h3>
          <p>${e.scriptP}</p>${s(ge)}

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`)}var M={de:{name:"Germany",center:[51,10]},at:{name:"Austria",center:[47.5,14]},ch:{name:"Switzerland",center:[46.8,8.2]},fr:{name:"France",center:[46.5,2]},nl:{name:"Netherlands",center:[52.3,5.3]},be:{name:"Belgium",center:[50.5,4.5]},dk:{name:"Denmark",center:[56,10]},ua:{name:"Ukraine",center:[49,32]}},Qe=["de","at","ch"],et=5,tt=["de","en","fr","it"],nt=["city","town","village","municipality","borough","suburb"],xe=e=>Object.keys(M).find(t=>M[t].name===e),R=e=>[...new Set(e.filter(Boolean))],q=e=>R(e).sort((t,n)=>t.localeCompare(n)),B=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function C(e,t){let n=y.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:tt.includes(n)?n:"en",...e})}`),a=s.ok?(await s.json()).features||[]:[];return t?a.filter(o=>B(o.properties.countrycode,t)):a}catch{return[]}}function Ee(e,t){let n=e??M[t]?.center;return n?{lat:String(n[0]),lon:String(n[1])}:{}}async function X(e,t,n=1){if(!Qe.includes(e))return null;let s=a=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...a>1&&{page:String(a)}})}`);try{let a=await s(1);if(!a.ok)return null;let o=await a.json();if(!Array.isArray(o))return[];let i=Math.min(Number(a.headers.get("x-total-pages"))||1,n);for(let r=2;r<=i;r++){let d=await s(r).catch(()=>null);if(!d)break;d.ok&&o.push(...await d.json())}return o}catch{return null}}async function Se(e,{country:t,pin:n}){let s=await C({q:e,limit:"50",...Ee(n,t)},t);return q(s.map(a=>a.properties).filter(a=>a.osm_key==="place"&&nt.includes(a.osm_value)).map(a=>a.name))}async function Le(e,t){let n=await X(t,{name:e,pageSize:"50"},et);if(n)return q(n.filter(r=>B(r.name,e)).map(r=>r.postalCode));let s=({properties:r})=>[r.city,r.name,r.town,r.village].some(d=>B(d,e)),a=await C({q:e,limit:"150"},t),o=R(a.filter(s).map(r=>r.properties.postcode)),i=a.find(({properties:r})=>r.osm_key==="place"&&[r.name,r.town,r.village].some(d=>B(d,e)))??a[0];if(o.length&&i?.geometry?.coordinates){let[r,d]=i.geometry.coordinates,c=o[0].slice(0,3),m=await C({q:c,limit:"50",lat:String(d),lon:String(r)},t);o.push(...m.filter(s).map(u=>u.properties.postcode).filter(u=>u?.startsWith(c)))}return q(o)}async function Ce(e,t){let n=(await X(t,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await C({q:e,limit:"20"},t)).map(s=>s.properties.postcode);return q(n.filter(s=>s?.startsWith(e)))}async function _e(e,t){return R((await X(t,{postalCode:e,pageSize:"5"}))?.map(n=>n.name)??(await C({q:e,limit:"10"},t)).map(n=>n.properties.city||n.properties.name))}async function Te(e,{city:t,postcode:n,country:s,pin:a}){let o=await C({q:e,limit:"50",osm_tag:"highway",...Ee(a,s)},s);return q(o.map(i=>i.properties).filter(i=>(!n||i.postcode===n)&&(a||!t||!i.city||i.city.toLowerCase().includes(t.toLowerCase()))).map(i=>i.name))}async function Ae({street:e,number:t,city:n,country:s}){let a=await C({q:[t,e,n].filter(Boolean).join(" "),limit:"5"},s);return R(a.map(o=>o.properties.postcode))}async function Oe(e,t){let[n]=await C({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!n)return null;let[s,a]=n.geometry.coordinates;return[a,s]}async function Pe([e,t]){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),s=n.ok?(await n.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:M[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function _(e,t){let n;return Object.assign((...a)=>{clearTimeout(n),n=setTimeout(()=>e(...a),t)},{cancel:()=>clearTimeout(n)})}var j=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.style.position="relative",t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let a=document.createElement("div");return a.className="addspace-street-item",a.textContent=s,a.addEventListener("mousedown",o=>{o.preventDefault(),this.select(s)}),a})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,a)=>s.classList.toggle("is-active",a===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function De(e){let t=h=>e.elements[h],n=t("city"),s=t("plz"),a=t("street_name"),o=t("street_number"),i=new j(n),r=new j(s),d=new j(a),c=h=>h.value.trim(),m=()=>xe(t("country").value),u=()=>{let h=parseFloat(t("lat").value),k=parseFloat(t("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},v=(h,k)=>{h.value="",k?.hide()},f=[];async function g(){let h=c(n);f=h?await Le(h,m()):[],!c(s)&&f.length===1&&(s.value=f[0],r.hide())}let $=h=>r.show(h,k=>{s.value=k,b(),a.focus()}),l=()=>{!c(s)&&f.length>1&&$(f)};async function b(){if(!c(s)||c(n))return;let h=await _e(c(s),m());!c(n)&&h.length===1&&(n.value=h[0])}async function w(){if(!c(n)||!c(a)||c(s))return;let h=await Ae({street:c(a),number:c(o),city:c(n),country:m()});c(s)||!h.length||(h.length===1?(s.value=h[0],r.hide()):r.show(h,k=>{s.value=k}))}async function O(h){n.value=h,await g(),!(c(s)||f.length<2)&&(l(),s.focus())}let P=_(async h=>{i.show(await Se(h,{country:m(),pin:u()}),O),g()},300);n.addEventListener("input",()=>{if(c(s)&&(v(s,r),f=[]),v(a,d),v(o),P.cancel(),c(n).length>=2)return P(c(n));i.hide(),g()}),n.addEventListener("blur",()=>g().then(l));let I=_(async h=>$(await Ce(h,m())),300),ee=_(b,500);s.addEventListener("input",()=>{v(n,i),v(a,d),v(o),r.hide(),I.cancel(),ee();let h=c(s);if(h.length<2)return;let k=f.filter(Y=>Y.startsWith(h));k.length?$(k):I(h)}),s.addEventListener("focus",l),s.addEventListener("blur",()=>{I.cancel(),ee.cancel(),b()});let te=_(async h=>{if(!c(n)&&!c(s))return d.hide();let k=await Te(h,{city:c(n),postcode:c(s),country:m(),pin:u()});d.show(k,Y=>{a.value=Y,w(),o.focus()})},300);a.addEventListener("input",()=>{te.cancel(),c(a)?te(c(a)):d.hide()});let ne=_(w,500);o.addEventListener("input",()=>ne()),o.addEventListener("blur",()=>{ne.cancel(),w()})}var Ie=[48.5,10.5],Ne=5,qe=["city","plz","street_name","street_number"];function st(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:a,number:o,postcode:i,city:r}){let d=(...c)=>c.filter(Boolean).join(" ");n.textContent=[d(a,o),d(i,r)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function at(e,{street:t,number:n,postcode:s,city:a,country:o}){let[,i,r]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],d={city:a,plz:s,street_name:t,street_number:i??n,street_ext:r?.trim()??"",country:o};for(let[c,m]of Object.entries(d))m!=null&&(e.elements[c].value=m)}function je(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=l=>e.elements[l],s=n("lat"),a=n("long"),o=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(Ie,Ne);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(o);let i=st(t),r=null,d=null,c=!1;function m(){let l=parseFloat(s.value),b=parseFloat(a.value);return Math.abs(l)<=90&&Math.abs(b)<=180?[l,b]:null}function u(l,b){s.value=l.toFixed(7),a.value=b.toFixed(7)}function v(l){r??=L.marker(l).addTo(o),r.setLatLng(l),o.setView(l,o.getZoom()<12?14:o.getZoom())}async function f(){let l=m();if(!l)return r?.remove(),r=d=null,o.setView(Ie,Ne),i.hide();v(l),d=await Pe(l),d?i.show(d):i.hide()}async function g(){let[l,b,w,O]=qe.map(I=>n(I).value.trim());if(c||!l)return;let P=await Oe([O,w,b,l].filter(Boolean).join(" "));P&&(u(...P),v(P),d=null,i.hide())}i.button.addEventListener("mousedown",()=>{c=!0}),i.button.addEventListener("click",()=>{d&&(at(e,d),i.markUsed(),setTimeout(()=>{c=!1},200))}),o.on("click",l=>{u(l.latlng.lat,l.latlng.lng),f()});let $=(l,b,w)=>{let O=_(b,w);l.addEventListener("input",()=>O()),l.addEventListener("blur",()=>{O.cancel(),b()})};for(let l of[s,a])$(l,f,400);for(let l of qe)$(n(l),g,700);return requestAnimationFrame(()=>{o.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>o.invalidateSize())}}var F=Object.entries(ce).map(([e,{label:t}])=>[t,e]),ot=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],it={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},rt=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],W=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,H=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,S=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,J=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),T=(e,t,n="")=>`
  ${S(t,"",e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,ct=()=>`
  ${H(p("sectionSpaceInfo","Space info"))}
  ${T("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${S(A("filter.style","Style"),"","style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${J(Object.entries(it).map(([e,t])=>[e,A(`style.${t}`,e)]))}</select>
  ${S(p("labelWebsite","Website"),"","url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",p("labelLinkText","Link display text"))}`,lt=()=>`
  ${H(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${S(A("filter.country","Country"),"","country")}
      <select id="space-country" name="country" class="addspace-input">${J([...ot.map(e=>[e,A(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
    </div>
    <div>${T("city",p("labelCity","City"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${T("plz",p("labelPostalCode","Postal code"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${T("street_name",p("labelStreet","Street"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${T("street_number",p("labelStreetNo","Street no."),'autocomplete="off"')}</div>
    <div>
      ${S(p("labelAddressAddition","Address addition"),W(),"street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${T("lat",p("labelLatitude","Latitude"))}</div>
    <div>${T("long",p("labelLongitude","Longitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,dt=()=>`
  ${H(A("filter.workshops","Workshops"),W())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${F.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${A(`workshops.${t}`,e)}
      </label>`).join("")}
  </div>`,pt=()=>`
  ${H(p("sectionMeeting","Regular meetup"),W())}
  <div class="addspace-row">
    <div>
      ${S(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${J([["",p("weekdayNone","\u2014 none \u2014")],...rt.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${S(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,ut=()=>`
  ${H(p("sectionOnline","Online presence"),W())}
  ${S(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(p("labelEventsUrl","Event calendar URL"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">`,Fe=()=>`
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-intro">${x(p("tabIntro","Submit your makerspace to makerspac.es. A maintainer will review and publish it."))}</p>
    <div class="addspace-top-area">
      <p class="addspace-note">${p("githubHint","To submit, GitHub opens in a new tab \u2014 you need a free GitHub account.")} ${p("allRequired","All fields not marked \u201Coptional\u201D are required.")}</p>
      <div class="addspace-lookup" hidden>
        <div class="addspace-lookup-field">
          <input type="text" class="addspace-input addspace-lookup-input" aria-label="${p("lookupPlaceholder","Name, city, postal code or ID")}" placeholder="${p("lookupPlaceholder","Name, city, postal code or ID")}" autocomplete="off" spellcheck="false">
          <div class="addspace-lookup-results" hidden></div>
        </div>
      </div>
    </div>
    <hr class="addspace-lookup-divider">
    <form class="addspace-form" novalidate>
      <!-- Honigtopf: f\xFCllen nur Bots aus -->
      <input name="hp_url" autocomplete="off" tabindex="-1" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0;height:0;pointer-events:none">
      ${ct()}
      ${lt()}
      ${dt()}
      ${pt()}
      ${ut()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Submit to maintainers")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var He="01msmr/makerspac.es",mt=3e3;function ht(e,{space:t,workshopsAvailable:n,snapshot:s}){let a=m=>(e.elements[m]?.value||"").trim(),o=[...e.querySelectorAll('input[name="workshop"]:checked')].map(m=>m.value),i=!!t&&!!s,r=(m,u)=>{let v=a(u);if(i){let f=s[u]??"";return v===f?null:`### ${m}

~~${f||"_empty_"}~~ \u2192 **${v||"_empty_"}**`}return`### ${m}

${v||"_No response_"}`},d=null;if(n){let m=o.sort().join(",")!==s?._workshops;(!i||m)&&(d=F.map(([u])=>`- [${o.includes(u)?"x":" "}] ${u}`).join(`
`))}else i||(d="_No response_");let c=[t?`### Existing ID

${t.ID}`:null,r("Name","name"),r("Country","country"),r("City","city"),r("Postal code","plz"),r("Street","street_name"),r("Street number","street_number"),r("Address addition","street_ext"),r("Latitude","lat"),r("Longitude","long"),r("Style","style"),d&&`### Workshop types (optional)

${d}`,i?null:`### Workshops submitted

${n?"yes":"no"}`,r("Website (URL)","url"),r("Link display text","url_text"),r("Weekly open day (optional)","weekly_weekday"),r("Weekly open time (optional)","weekly_time"),r("SpaceAPI Endpoint (optional)","spaceapi"),r("Event calendar URL (optional)","events_url")].filter(Boolean);return i&&c.length===1&&c.push("_No changes detected._"),c.join(`

`)}function ft(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function bt(e,t,n,s=fetch){let a=await s(`https://api.github.com/repos/${He}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!a.ok)throw new Error(`GitHub ${a.status}`);let o=await a.json();if(!o?.number||!/^https:\/\/github\.com\//.test(o.html_url||""))throw new Error("unerwartete Antwort");return o}function yt(e){let{plz:t,street_number:n,country:s}=e.elements;return t?(t.value=oe(t.value,s.value),t.value&&!ie(t.value,s.value)?(t.focus(),p("statusPostcode","Postal code format, e.g. {example}").replace("{example}",ae[s.value][1])):re(n.value.trim())?null:(n.focus(),p("statusHouseNumber","Street number: digits only \u2014 letters and ranges go into the address addition."))):null}function vt(e,t,n){if(!t&&Date.now()-n<mt)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...t?[]:["style"]].filter(a=>!e.elements[a].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):yt(e)}async function ze(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),a=e.querySelector(".addspace-submit-btn"),o=!!t.space,i=vt(e,o,n);if(i){s.textContent=i;return}let r=e.elements.name.value.trim(),d=o?`update makerspace: ${r} (ID ${t.space.ID})`:`neuer Makerspace: ${r}`,c=ht(e,t),m=o?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),u=ft();if(u){a.disabled=!0;try{let f=await bt(u,d,c),g=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${m} \u2014 Issue `,g);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{a.disabled=!1}}let v=`https://github.com/${He}/issues/new?title=${encodeURIComponent(d)}&body=${encodeURIComponent(c)}`;window.open(v,"_blank","noopener")?s.textContent=`\u2705 ${m} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:v,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var K=e=>e?.plz?U.zfill(e.plz,e.country):"",Be=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[K(n),n?.city].filter(Boolean).join(" ")}`;function G(e){let t=y.locationById?[...y.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((a,o)=>(a.name||"").localeCompare(o.name||""));if(/^\d+$/.test(n)){let a=o=>String(o.ID)===n?0:String(o.ID).includes(n)?1:K(o.loc).startsWith(n)?2:3;return t.filter(o=>a(o)<3).sort((o,i)=>a(o)-a(i)||o.ID-i.ID)}let s=n.split(/\s+/);return t.filter(a=>{let o=`${a.name||""} ${a.loc?.city||""} ${K(a.loc)}`.toLowerCase();return s.every(i=>o.includes(i))})}var Q=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:Be(n)});return s.addEventListener("mousedown",a=>{a.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Ue;async function wt(){return Ue??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Ue}function Me(e,t){for(let[n,s]of Object.entries(t))s!=null&&s!==""&&(e.elements[n].value=s)}var gt=e=>{try{let t=new URL(e).hostname.replace(/^www\./,"");return t.includes(".")?t:""}catch{return""}};function kt(e){let{url:t,url_text:n}=e.elements,s="";t.addEventListener("input",()=>{n.value&&n.value!==s||(n.value=s=gt(t.value))})}function $t(e,{name:t,style:n,loc:s,link:a}){Me(e,{name:t,style:n,city:s?.city,plz:K(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:a?.url,url_text:a?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function xt(e,{workshops:t=[],weekly:n,spaceapi:s,events:a}){let o=new Set(F.filter(([,i])=>t.includes(i)).map(([i])=>i));e.querySelectorAll('input[name="workshop"]').forEach(i=>{i.checked=o.has(i.value)}),Me(e,{weekly_weekday:le[n?.weekday],weekly_time:n?.time,spaceapi:s?.endpoint,events_url:a})}function Et(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(n=>[n,e.elements[n].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function Re(e){let t=l=>e.querySelector(l),n=t(".addspace-form"),s=t(".addspace-intro"),a=t(".addspace-lookup"),o=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),r=t(".addspace-enrich-warning"),d=Date.now(),c,m=(l=null)=>{c={space:l,workshopsAvailable:!0,snapshot:null}};m();let u=new Q(t(".addspace-lookup-results"),l=>{g(l),o.focus({preventScroll:!0}),o.select()}),v=je(n);De(n);function f(l=!1){n.inert=l,v?.invalidate(),n.reset()}async function g(l){m(l),o.value=Be(l),u.hide(),f(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),$t(n,l),i.textContent=p("submitCorrectionBtn","Submit correction");let b=c,w=await wt();c===b&&(c.workshopsAvailable=!!w,r.hidden=!!w,w&&(xt(n,w[l.ID]??{}),c.snapshot=Et(n)))}function $(l,{focus:b=!0}={}){if(s.innerHTML=x(l?p("editIntro","Pick an existing makerspace on makerspac.es and change its details. A maintainer will review and publish the change."):p("tabIntro","Submit your makerspace to makerspac.es. A maintainer will review and publish it.")),a.hidden=!l,l){f(!0),b&&requestAnimationFrame(()=>o.focus());return}m(),o.value="",u.hide(),r.hidden=!0,i.textContent=p("submitBtn","Submit to maintainers"),f()}return o.addEventListener("input",()=>{c.space&&(m(),f(!0)),u.show(G(o.value))}),o.addEventListener("click",()=>{c.space&&o.select(),u.show(G(c.space?"":o.value))}),o.addEventListener("focus",()=>{o.select(),u.show(G(""))}),o.addEventListener("blur",()=>setTimeout(()=>u.hide(),150)),o.addEventListener("keydown",l=>{l.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[l.key];b?(l.preventDefault(),b>0&&u.el.hidden&&u.show(G("")),u.el.hidden||u.move(b)):l.key==="Enter"&&u.active>=0&&(l.preventDefault(),u.onChoose(u.spaces[u.active]))}),kt(n),n.addEventListener("submit",l=>{l.preventDefault(),ze(n,c,d)}),{setEditMode:$,chooseSpace:g}}var St={editspace:"addspace"};function _n(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&z(),Lt(e,t)}function z(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function Lt(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",E("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${x(E("moreTitle","more on makerspac.es"))}</h2>
          ${fe()}
        </div>
        ${de(E("close","close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${Fe()}
        ${$e()}
        ${ye()}
        ${be()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",r=>{r.target===s&&z()}),s.querySelector(".embed-close-btn").addEventListener("click",z),_t(s),At(s),Pt(s);let a=Re(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),o=Ot(s,a),i=t==null?null:y.locationById?.get(t);i?(o("editspace",{focus:!1}),a.chooseSpace(i)):o(e)}var Ct='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function _t(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&z(),n.key==="Tab"&&Tt(e,n)};document.addEventListener("keydown",t,!0)}function Tt(e,t){let n=[...e.querySelectorAll(Ct)].filter(o=>o.offsetParent!==null),[s,a]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:a)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?a:s)?.focus())}function At(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>t.classList.toggle("scrolled",n.scrollTop>=100),{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function Ot(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],a=!1;function o(i,{focus:r=!0}={}){let d=St[i]||i;n.forEach(c=>c.classList.toggle("active",c.dataset.tab===i)),s.forEach(c=>{c.hidden=c.dataset.tab!==d}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),d==="addspace"&&t.setEditMode(i==="editspace",{focus:r}),i==="changes"&&!a&&(a=!0,Dt(e.querySelector(".changes-list")))}return n.forEach(i=>i.addEventListener("click",()=>o(i.dataset.tab))),o}function Pt(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(ke[n]),t.textContent=N().copied,setTimeout(()=>{t.textContent=N().copy},2500)}))}async function Dt(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);ue(e,t?.entries??[],{features:t?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:It})}function It(e){z(),y.searchHeader?.handleItemClick(e);let t=y.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),y.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=y.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{_n as openOverlayTab};
//# sourceMappingURL=embed-overlay-V7LBZU44.js.map
