import{a as le}from"./chunk-S5NBMGUI.js";import{H as U,d as oe,e as ae,f as ie,g as re,m as x,n as ce}from"./chunk-OX4MVBQ4.js";import{a as de}from"./chunk-LGYCSCDF.js";import{d as se}from"./chunk-HVR7LPI6.js";import{a as y}from"./chunk-TDJSPTPS.js";var pe=["added","name","address","link","style","weekly","workshops","events","spaceapi"],I=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function We(e,t){let n=I(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let o=n.workshopForms[s]??n.workshopForms.other,a=`${e.n} ${o}`;return e.more&&e.o==="add"&&(a=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??o)),{text:a,gender:s==="one"?"m":"mp",counted:!0}}function Ge(e,t,n){let s=I(n),o=t.length===1?t[0].gender:t.every(a=>a.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[o])[e]??e}`}function Ke(e,t){let n=I(t),s=new Map;for(let a of e){let i=a.o??a.k;s.has(i)||s.set(i,[]),s.get(i).push(a)}let o=[];for(let a of s.values()){o.length&&o.push({text:", "});let i=a.map(r=>We(r,t));i.forEach((r,d)=>{d&&o.push({text:d===i.length-1?` ${n.and} `:", "});let c=d&&t!=="de"?r.text.charAt(0).toLocaleLowerCase(t)+r.text.slice(1):r.text;o.push(a[0].o?{text:c,nowrap:r.counted}:{text:c})}),a[0].o&&o.push({text:Ge(a[0].o,i,t)})}return o}function Ye(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function Ze(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function Ve(e,t){let[n,s,o]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,o)))}catch{return e}}function Xe(e,t=[]){let n=[];for(let s of[...t,...e].sort((o,a)=>a.d.localeCompare(o.d))){let o=s.k==="position"?{...s,k:"address"}:s,a=o.d.slice(0,7),i=n[n.length-1];(!i||i.ym!==a)&&(i={ym:a,days:[]},n.push(i));let r=i.days[i.days.length-1];if((!r||r.d!==o.d)&&(r={d:o.d,rows:[]},i.days.push(r)),o.f){(r.features??=[]).push(o.f);continue}let d=r.rows.find(c=>c.id===o.id);d||(d={id:o.id,items:[]},r.rows.push(d)),d.items.some(c=>c.k===o.k&&c.o===o.o)||d.items.push(o)}for(let s of n)for(let o of s.days)for(let a of o.rows)a.items.sort((i,r)=>pe.indexOf(i.k)-pe.indexOf(r.k));return n}function ue(e,t,{lang:n,locationById:s,onOpen:o,features:a=[]}){e.replaceChildren();let i=t.filter(d=>s.has(d.id)),r=a.map(d=>({d:d.d,f:d[n]??d.en}));if(!i.length&&!r.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:I(n).empty}));return}for(let d of Xe(i,r)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Ze(d.ym,n)}));for(let c of d.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:Ve(c.d,n)}));for(let v of c.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),g=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});g.setAttribute("aria-hidden","true"),f.append(g,Object.assign(document.createElement("span"),{textContent:v})),m.append(f)}let u=document.createElement("ol");u.className="changes-list-day";for(let v of c.rows){let f=s.get(v.id),g=document.createElement("li"),$=Ye(f),l=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let w=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});w.setAttribute("aria-hidden","true"),l.append(w)}l.append(f.name),l.addEventListener("click",()=>o(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});for(let w of Ke(v.items,n))w.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:w.text})):b.append(w.text);g.append(l,b),u.append(g)}m.append(u)}}}var Z=(e,t)=>y.i18n?.t(e)??t,p=(e,t)=>Z(`addMakerspace.${e}`,t),O=Z,E=(e,t)=>Z(`settings.${e}`,t),N=()=>y.i18n?.get("embedGuide")||{},me=()=>y.i18n?.get("about")||{};var V=()=>I(y.i18n?.currentLang),Je=()=>[{id:"changes",icon:"fa-newspaper",short:V().tab,name:V().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:E("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:E("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:E("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:E("moreAbout","about")}],fe=()=>`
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
</iframe>`,ge='<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>',ke=[ve,we,ge];function he(e,t,n){let s=se()?["light","dark"].map(o=>`<img class="embed-shot-${o}" src="images/embed-${e}-${o}.webp" alt="${n}" loading="lazy">`).join(""):`<iframe src="embed.html?${t}" title="${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;return`<div class="embed-preview embed-preview-${e}">${s}</div>`}function $e(){let e=N(),t=y.i18n?.currentLang||"en",n=(o,a,i,r=!1)=>`
              <tr>
                <td><code>${o}</code> <span class="embed-pill${r?" embed-pill-required":""}">${r?e.required:e.optional}</span></td>
                <td>${a}</td>
                <td><code>${i}</code></td>
              </tr>`,s=o=>`
          <div class="embed-code-block">
            <pre class="embed-snippet">${U.escapeHtml(o)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;return x(`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.featH}</h3>
          <ul class="about-features">${(e.feat||[]).map(o=>`<li>${o}</li>`).join("")}</ul>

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
        </div><!-- /embed panel -->`)}var M={de:{name:"Germany",center:[51,10]},at:{name:"Austria",center:[47.5,14]},ch:{name:"Switzerland",center:[46.8,8.2]},fr:{name:"France",center:[46.5,2]},nl:{name:"Netherlands",center:[52.3,5.3]},be:{name:"Belgium",center:[50.5,4.5]},dk:{name:"Denmark",center:[56,10]},ua:{name:"Ukraine",center:[49,32]}},Qe=["de","at","ch"],et=5,tt=["de","en","fr","it"],nt=["city","town","village","municipality","borough","suburb"],xe=e=>Object.keys(M).find(t=>M[t].name===e),R=e=>[...new Set(e.filter(Boolean))],q=e=>R(e).sort((t,n)=>t.localeCompare(n)),B=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function C(e,t){let n=y.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:tt.includes(n)?n:"en",...e})}`),o=s.ok?(await s.json()).features||[]:[];return t?o.filter(a=>B(a.properties.countrycode,t)):o}catch{return[]}}function Ee(e,t){let n=e??M[t]?.center;return n?{lat:String(n[0]),lon:String(n[1])}:{}}async function X(e,t,n=1){if(!Qe.includes(e))return null;let s=o=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...o>1&&{page:String(o)}})}`);try{let o=await s(1);if(!o.ok)return null;let a=await o.json();if(!Array.isArray(a))return[];let i=Math.min(Number(o.headers.get("x-total-pages"))||1,n);for(let r=2;r<=i;r++){let d=await s(r).catch(()=>null);if(!d)break;d.ok&&a.push(...await d.json())}return a}catch{return null}}async function Se(e,{country:t,pin:n}){let s=await C({q:e,limit:"50",...Ee(n,t)},t);return q(s.map(o=>o.properties).filter(o=>o.osm_key==="place"&&nt.includes(o.osm_value)).map(o=>o.name))}async function Le(e,t){let n=await X(t,{name:e,pageSize:"50"},et);if(n)return q(n.filter(r=>B(r.name,e)).map(r=>r.postalCode));let s=({properties:r})=>[r.city,r.name,r.town,r.village].some(d=>B(d,e)),o=await C({q:e,limit:"150"},t),a=R(o.filter(s).map(r=>r.properties.postcode)),i=o.find(({properties:r})=>r.osm_key==="place"&&[r.name,r.town,r.village].some(d=>B(d,e)))??o[0];if(a.length&&i?.geometry?.coordinates){let[r,d]=i.geometry.coordinates,c=a[0].slice(0,3),m=await C({q:c,limit:"50",lat:String(d),lon:String(r)},t);a.push(...m.filter(s).map(u=>u.properties.postcode).filter(u=>u?.startsWith(c)))}return q(a)}async function Ce(e,t){let n=(await X(t,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await C({q:e,limit:"20"},t)).map(s=>s.properties.postcode);return q(n.filter(s=>s?.startsWith(e)))}async function _e(e,t){return R((await X(t,{postalCode:e,pageSize:"5"}))?.map(n=>n.name)??(await C({q:e,limit:"10"},t)).map(n=>n.properties.city||n.properties.name))}async function Te(e,{city:t,postcode:n,country:s,pin:o}){let a=await C({q:e,limit:"50",osm_tag:"highway",...Ee(o,s)},s);return q(a.map(i=>i.properties).filter(i=>(!n||i.postcode===n)&&(o||!t||!i.city||i.city.toLowerCase().includes(t.toLowerCase()))).map(i=>i.name))}async function Oe({street:e,number:t,city:n,country:s}){let o=await C({q:[t,e,n].filter(Boolean).join(" "),limit:"5"},s);return R(o.map(a=>a.properties.postcode))}async function Ae(e,t){let[n]=await C({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!n)return null;let[s,o]=n.geometry.coordinates;return[o,s]}async function Pe([e,t]){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),s=n.ok?(await n.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:M[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function _(e,t){let n;return Object.assign((...o)=>{clearTimeout(n),n=setTimeout(()=>e(...o),t)},{cancel:()=>clearTimeout(n)})}var j=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.style.position="relative",t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let o=document.createElement("div");return o.className="addspace-street-item",o.textContent=s,o.addEventListener("mousedown",a=>{a.preventDefault(),this.select(s)}),o})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,o)=>s.classList.toggle("is-active",o===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function Ie(e){let t=h=>e.elements[h],n=t("city"),s=t("plz"),o=t("street_name"),a=t("street_number"),i=new j(n),r=new j(s),d=new j(o),c=h=>h.value.trim(),m=()=>xe(t("country").value),u=()=>{let h=parseFloat(t("lat").value),k=parseFloat(t("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},v=(h,k)=>{h.value="",k?.hide()},f=[];async function g(){let h=c(n);f=h?await Le(h,m()):[],!c(s)&&f.length===1&&(s.value=f[0],r.hide())}let $=h=>r.show(h,k=>{s.value=k,b(),o.focus()}),l=()=>{!c(s)&&f.length>1&&$(f)};async function b(){if(!c(s)||c(n))return;let h=await _e(c(s),m());!c(n)&&h.length===1&&(n.value=h[0])}async function w(){if(!c(n)||!c(o)||c(s))return;let h=await Oe({street:c(o),number:c(a),city:c(n),country:m()});c(s)||!h.length||(h.length===1?(s.value=h[0],r.hide()):r.show(h,k=>{s.value=k}))}async function A(h){n.value=h,await g(),!(c(s)||f.length<2)&&(l(),s.focus())}let P=_(async h=>{i.show(await Se(h,{country:m(),pin:u()}),A),g()},300);n.addEventListener("input",()=>{if(c(s)&&(v(s,r),f=[]),v(o,d),v(a),P.cancel(),c(n).length>=2)return P(c(n));i.hide(),g()}),n.addEventListener("blur",()=>g().then(l));let D=_(async h=>$(await Ce(h,m())),300),ee=_(b,500);s.addEventListener("input",()=>{v(n,i),v(o,d),v(a),r.hide(),D.cancel(),ee();let h=c(s);if(h.length<2)return;let k=f.filter(Y=>Y.startsWith(h));k.length?$(k):D(h)}),s.addEventListener("focus",l),s.addEventListener("blur",()=>{D.cancel(),ee.cancel(),b()});let te=_(async h=>{if(!c(n)&&!c(s))return d.hide();let k=await Te(h,{city:c(n),postcode:c(s),country:m(),pin:u()});d.show(k,Y=>{o.value=Y,w(),a.focus()})},300);o.addEventListener("input",()=>{te.cancel(),c(o)?te(c(o)):d.hide()});let ne=_(w,500);a.addEventListener("input",()=>ne()),a.addEventListener("blur",()=>{ne.cancel(),w()})}var De=[48.5,10.5],Ne=5,qe=["city","plz","street_name","street_number"];function st(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:o,number:a,postcode:i,city:r}){let d=(...c)=>c.filter(Boolean).join(" ");n.textContent=[d(o,a),d(i,r)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function ot(e,{street:t,number:n,postcode:s,city:o,country:a}){let[,i,r]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],d={city:o,plz:s,street_name:t,street_number:i??n,street_ext:r?.trim()??"",country:a};for(let[c,m]of Object.entries(d))m!=null&&(e.elements[c].value=m)}function je(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=l=>e.elements[l],s=n("lat"),o=n("long"),a=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(De,Ne);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(a);let i=st(t),r=null,d=null,c=!1;function m(){let l=parseFloat(s.value),b=parseFloat(o.value);return Math.abs(l)<=90&&Math.abs(b)<=180?[l,b]:null}function u(l,b){s.value=l.toFixed(7),o.value=b.toFixed(7)}function v(l){r??=L.marker(l).addTo(a),r.setLatLng(l),a.setView(l,a.getZoom()<12?14:a.getZoom())}async function f(){let l=m();if(!l)return r?.remove(),r=d=null,a.setView(De,Ne),i.hide();v(l),d=await Pe(l),d?i.show(d):i.hide()}async function g(){let[l,b,w,A]=qe.map(D=>n(D).value.trim());if(c||!l)return;let P=await Ae([A,w,b,l].filter(Boolean).join(" "));P&&(u(...P),v(P),d=null,i.hide())}i.button.addEventListener("mousedown",()=>{c=!0}),i.button.addEventListener("click",()=>{d&&(ot(e,d),i.markUsed(),setTimeout(()=>{c=!1},200))}),a.on("click",l=>{u(l.latlng.lat,l.latlng.lng),f()});let $=(l,b,w)=>{let A=_(b,w);l.addEventListener("input",()=>A()),l.addEventListener("blur",()=>{A.cancel(),b()})};for(let l of[s,o])$(l,f,400);for(let l of qe)$(n(l),g,700);return requestAnimationFrame(()=>{a.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>a.invalidateSize())}}var F=Object.entries(ce).map(([e,{label:t}])=>[t,e]),at=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],it={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},rt=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],W=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,H=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,S=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,J=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),T=(e,t,n="")=>`
  ${S(t,"",e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,ct=()=>`
  ${H(p("sectionSpaceInfo","Space info"))}
  ${T("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${S(O("filter.style","Style"),"","style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${J(Object.entries(it).map(([e,t])=>[e,O(`style.${t}`,e)]))}</select>
  ${S(p("labelWebsite","Website"),"","url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",p("labelLinkText","Link display text"))}`,lt=()=>`
  ${H(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${S(O("filter.country","Country"),"","country")}
      <select id="space-country" name="country" class="addspace-input">${J([...at.map(e=>[e,O(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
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
  ${H(O("filter.workshops","Workshops"),W())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${F.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${O(`workshops.${t}`,e)}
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
    <p class="embed-tab-intro addspace-intro">${x(p("tabIntro","Submit your makerspace to makerspac.es. We\u2019ll review and publish it."))}</p>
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
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Send suggestion")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var He="01msmr/makerspac.es",mt=3e3;function ht(e,{space:t,workshopsAvailable:n,snapshot:s}){let o=m=>(e.elements[m]?.value||"").trim(),a=[...e.querySelectorAll('input[name="workshop"]:checked')].map(m=>m.value),i=!!t&&!!s,r=(m,u)=>{let v=o(u);if(i){let f=s[u]??"";return v===f?null:`### ${m}

~~${f||"_empty_"}~~ \u2192 **${v||"_empty_"}**`}return`### ${m}

${v||"_No response_"}`},d=null;if(n){let m=a.sort().join(",")!==s?._workshops;(!i||m)&&(d=F.map(([u])=>`- [${a.includes(u)?"x":" "}] ${u}`).join(`
`))}else i||(d="_No response_");let c=[t?`### Existing ID

${t.ID}`:null,r("Name","name"),r("Country","country"),r("City","city"),r("Postal code","plz"),r("Street","street_name"),r("Street number","street_number"),r("Address addition","street_ext"),r("Latitude","lat"),r("Longitude","long"),r("Style","style"),d&&`### Workshop types (optional)

${d}`,i?null:`### Workshops submitted

${n?"yes":"no"}`,r("Website (URL)","url"),r("Link display text","url_text"),r("Weekly open day (optional)","weekly_weekday"),r("Weekly open time (optional)","weekly_time"),r("SpaceAPI Endpoint (optional)","spaceapi"),r("Event calendar URL (optional)","events_url")].filter(Boolean);return i&&c.length===1&&c.push("_No changes detected._"),c.join(`

`)}function ft(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function bt(e,t,n,s=fetch){let o=await s(`https://api.github.com/repos/${He}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!o.ok)throw new Error(`GitHub ${o.status}`);let a=await o.json();if(!a?.number||!/^https:\/\/github\.com\//.test(a.html_url||""))throw new Error("unerwartete Antwort");return a}function yt(e){let{plz:t,street_number:n,country:s}=e.elements;return t?(t.value=ae(t.value,s.value),t.value&&!ie(t.value,s.value)?(t.focus(),p("statusPostcode","Postal code format, e.g. {example}").replace("{example}",oe[s.value][1])):re(n.value.trim())?null:(n.focus(),p("statusHouseNumber","Street number: digits only \u2014 letters and ranges go into the address addition."))):null}function vt(e,t,n){if(!t&&Date.now()-n<mt)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...t?[]:["style"]].filter(o=>!e.elements[o].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):yt(e)}async function ze(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),o=e.querySelector(".addspace-submit-btn"),a=!!t.space,i=vt(e,a,n);if(i){s.textContent=i;return}let r=e.elements.name.value.trim(),d=a?`update makerspace: ${r} (ID ${t.space.ID})`:`neuer Makerspace: ${r}`,c=ht(e,t),m=a?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),u=ft();if(u){o.disabled=!0;try{let f=await bt(u,d,c),g=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${m} \u2014 Issue `,g);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{o.disabled=!1}}let v=`https://github.com/${He}/issues/new?title=${encodeURIComponent(d)}&body=${encodeURIComponent(c)}`;window.open(v,"_blank","noopener")?s.textContent=`\u2705 ${m} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:v,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var K=e=>e?.plz?U.zfill(e.plz,e.country):"",Be=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[K(n),n?.city].filter(Boolean).join(" ")}`;function G(e){let t=y.locationById?[...y.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((o,a)=>(o.name||"").localeCompare(a.name||""));if(/^\d+$/.test(n)){let o=a=>String(a.ID)===n?0:String(a.ID).includes(n)?1:K(a.loc).startsWith(n)?2:3;return t.filter(a=>o(a)<3).sort((a,i)=>o(a)-o(i)||a.ID-i.ID)}let s=n.split(/\s+/);return t.filter(o=>{let a=`${o.name||""} ${o.loc?.city||""} ${K(o.loc)}`.toLowerCase();return s.every(i=>a.includes(i))})}var Q=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:Be(n)});return s.addEventListener("mousedown",o=>{o.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Ue;async function wt(){return Ue??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Ue}function Me(e,t){for(let[n,s]of Object.entries(t))s!=null&&s!==""&&(e.elements[n].value=s)}var gt=e=>{try{let t=new URL(e).hostname.replace(/^www\./,"");return t.includes(".")?t:""}catch{return""}};function kt(e){let{url:t,url_text:n}=e.elements,s="";t.addEventListener("input",()=>{n.value&&n.value!==s||(n.value=s=gt(t.value))})}function $t(e,{name:t,style:n,loc:s,link:o}){Me(e,{name:t,style:n,city:s?.city,plz:K(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:o?.url,url_text:o?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function xt(e,{workshops:t=[],weekly:n,spaceapi:s,events:o}){let a=new Set(F.filter(([,i])=>t.includes(i)).map(([i])=>i));e.querySelectorAll('input[name="workshop"]').forEach(i=>{i.checked=a.has(i.value)}),Me(e,{weekly_weekday:le[n?.weekday],weekly_time:n?.time,spaceapi:s?.endpoint,events_url:o})}function Et(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(n=>[n,e.elements[n].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function Re(e){let t=l=>e.querySelector(l),n=t(".addspace-form"),s=t(".addspace-intro"),o=t(".addspace-lookup"),a=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),r=t(".addspace-enrich-warning"),d=Date.now(),c,m=(l=null)=>{c={space:l,workshopsAvailable:!0,snapshot:null}};m();let u=new Q(t(".addspace-lookup-results"),l=>{g(l),a.focus({preventScroll:!0}),a.select()}),v=je(n);Ie(n);function f(l=!1){n.inert=l,v?.invalidate(),n.reset()}async function g(l){m(l),a.value=Be(l),u.hide(),f(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),$t(n,l),i.textContent=p("submitCorrectionBtn","Submit correction");let b=c,w=await wt();c===b&&(c.workshopsAvailable=!!w,r.hidden=!!w,w&&(xt(n,w[l.ID]??{}),c.snapshot=Et(n)))}function $(l,{focus:b=!0}={}){if(s.innerHTML=x(l?p("editIntro","If you\u2019ve found a mistake or information is missing, you can suggest a change.<br>We\u2019ll check it and put it on the map."):p("tabIntro","Submit your makerspace to makerspac.es. We\u2019ll review and publish it.")),o.hidden=!l,l){f(!0),b&&requestAnimationFrame(()=>a.focus());return}m(),a.value="",u.hide(),r.hidden=!0,i.textContent=p("submitBtn","Send suggestion"),f()}return a.addEventListener("input",()=>{c.space&&(m(),f(!0)),u.show(G(a.value))}),a.addEventListener("click",()=>{c.space&&a.select(),u.show(G(c.space?"":a.value))}),a.addEventListener("focus",()=>{a.select(),u.show(G(""))}),a.addEventListener("blur",()=>setTimeout(()=>u.hide(),150)),a.addEventListener("keydown",l=>{l.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[l.key];b?(l.preventDefault(),b>0&&u.el.hidden&&u.show(G("")),u.el.hidden||u.move(b)):l.key==="Enter"&&u.active>=0&&(l.preventDefault(),u.onChoose(u.spaces[u.active]))}),kt(n),n.addEventListener("submit",l=>{l.preventDefault(),ze(n,c,d)}),{setEditMode:$,chooseSpace:g}}var St={editspace:"addspace"};function _n(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&z(),Lt(e,t)}function z(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function Lt(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",E("moreTitle","more on makerspac.es")),s.innerHTML=`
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
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",r=>{r.target===s&&z()}),s.querySelector(".embed-close-btn").addEventListener("click",z),_t(s),Ot(s),Pt(s);let o=Re(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),a=At(s,o),i=t==null?null:y.locationById?.get(t);i?(a("editspace",{focus:!1}),o.chooseSpace(i)):a(e)}var Ct='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function _t(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&z(),n.key==="Tab"&&Tt(e,n)};document.addEventListener("keydown",t,!0)}function Tt(e,t){let n=[...e.querySelectorAll(Ct)].filter(a=>a.offsetParent!==null),[s,o]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:o)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?o:s)?.focus())}function Ot(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>t.classList.toggle("scrolled",n.scrollTop>=100),{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function At(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],o=!1;function a(i,{focus:r=!0}={}){let d=St[i]||i;n.forEach(c=>c.classList.toggle("active",c.dataset.tab===i)),s.forEach(c=>{c.hidden=c.dataset.tab!==d}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),d==="addspace"&&t.setEditMode(i==="editspace",{focus:r}),i==="changes"&&!o&&(o=!0,It(e.querySelector(".changes-list")))}return n.forEach(i=>i.addEventListener("click",()=>a(i.dataset.tab))),a}function Pt(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(ke[n]),t.textContent=N().copied,setTimeout(()=>{t.textContent=N().copy},2500)}))}async function It(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);ue(e,t?.entries??[],{features:t?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:Dt})}function Dt(e){z(),y.searchHeader?.handleItemClick(e);let t=y.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),y.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=y.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{_n as openOverlayTab};
//# sourceMappingURL=embed-overlay-AQ3SNVMD.js.map
