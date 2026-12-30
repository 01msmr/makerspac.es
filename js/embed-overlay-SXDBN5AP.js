import{a as de}from"./chunk-S5NBMGUI.js";import{H as z,d as ae,e as ie,f as re,g as ce,m as x,n as le}from"./chunk-OX4MVBQ4.js";import{a as pe}from"./chunk-LGYCSCDF.js";import{d as oe}from"./chunk-HVR7LPI6.js";import{a as y}from"./chunk-TDJSPTPS.js";var ue=["added","name","address","link","style","weekly","workshops","events","spaceapi"],I=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function Ye(e,t){let n=I(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let o=n.workshopForms[s]??n.workshopForms.other,a=`${e.n} ${o}`;return e.more&&e.o==="add"&&(a=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??o)),{text:a,gender:s==="one"?"m":"mp",counted:!0}}function Ze(e,t,n){let s=I(n),o=t.length===1?t[0].gender:t.every(a=>a.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[o])[e]??e}`}function Ve(e,t){let n=I(t),s=new Map;for(let a of e){let i=a.o??a.k;s.has(i)||s.set(i,[]),s.get(i).push(a)}let o=[];for(let a of s.values()){o.length&&o.push({text:", "});let i=a.map(r=>Ye(r,t));i.forEach((r,l)=>{l&&o.push({text:l===i.length-1?` ${n.and} `:", "});let c=l&&t!=="de"?r.text.charAt(0).toLocaleLowerCase(t)+r.text.slice(1):r.text;o.push(a[0].o?{text:c,nowrap:r.counted}:{text:c})}),a[0].o&&o.push({text:Ze(a[0].o,i,t)})}return o}function Je(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function Xe(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function Qe(e,t){let[n,s,o]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,o)))}catch{return e}}function et(e,t=[]){let n=[];for(let s of[...t,...e].sort((o,a)=>a.d.localeCompare(o.d))){let o=s.k==="position"?{...s,k:"address"}:s,a=o.d.slice(0,7),i=n[n.length-1];(!i||i.ym!==a)&&(i={ym:a,days:[]},n.push(i));let r=i.days[i.days.length-1];if((!r||r.d!==o.d)&&(r={d:o.d,rows:[]},i.days.push(r)),o.f){(r.features??=[]).push(o.f);continue}let l=r.rows.find(c=>c.id===o.id);l||(l={id:o.id,items:[]},r.rows.push(l)),l.items.some(c=>c.k===o.k&&c.o===o.o)||l.items.push(o)}for(let s of n)for(let o of s.days)for(let a of o.rows)a.items.sort((i,r)=>ue.indexOf(i.k)-ue.indexOf(r.k));return n}function me(e,t,{lang:n,locationById:s,onOpen:o,features:a=[]}){e.replaceChildren();let i=t.filter(l=>s.has(l.id)),r=a.map(l=>({d:l.d,f:l[n]??l.en}));if(!i.length&&!r.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:I(n).empty}));return}for(let l of et(i,r)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Xe(l.ym,n)}));for(let c of l.days){let h=document.createElement("div");h.className="changes-day-group",e.append(h),h.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:Qe(c.d,n)}));for(let w of c.features??[]){let b=Object.assign(document.createElement("p"),{className:"changes-feature"}),v=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});v.setAttribute("aria-hidden","true"),b.append(v,Object.assign(document.createElement("span"),{textContent:w})),h.append(b)}let m=document.createElement("ol");m.className="changes-list-day";for(let w of c.rows){let b=s.get(w.id),v=document.createElement("li"),k=Je(b),d=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${k.cls}`.trim()});if(k.icon){let g=Object.assign(document.createElement("i"),{className:`fas ${k.icon} changes-space-icon`});g.setAttribute("aria-hidden","true"),d.append(g)}d.append(b.name),d.addEventListener("click",()=>o(b));let f=Object.assign(document.createElement("span"),{className:"changes-what"});for(let g of Ve(w.items,n))g.nowrap?f.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:g.text})):f.append(g.text);v.append(d,f),m.append(v)}h.append(m)}}}var Z=(e,t)=>y.i18n?.t(e)??t,p=(e,t)=>Z(`addMakerspace.${e}`,t),A=Z,E=(e,t)=>Z(`settings.${e}`,t),N=()=>y.i18n?.get("embedGuide")||{},he=()=>y.i18n?.get("about")||{};var V=()=>I(y.i18n?.currentLang),tt=()=>[{id:"changes",icon:"fa-newspaper",short:V().tab,name:V().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:E("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:E("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:E("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:E("moreAbout","about")}],be=()=>`
  <div class="embed-tabs">${tt().map(({id:e,icon:t,short:n,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${t}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${n}</span></button>`).join("")}
  </div>`,ye=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${x(V().intro)}</p>
    <div class="changes-list"></div>
  </div>`;function ve(){let e={feat:[],...he()};return x(`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(t=>`<li>${t}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a></p>
    </div>`)}var we=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,ge=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,ke='<script src="https://makerspac.es/embed-loader.js" data-id="YOUR_ID" data-friends="ID1,ID2"><\/script>',$e=[we,ge,ke];function fe(e,t,n){let s=oe()?["light","dark"].map(o=>`<img class="embed-shot-${o}" src="images/embed-${e}-${o}.webp" alt="${n}" loading="lazy">`).join(""):`<iframe src="embed.html?${t}" title="${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>`;return`<div class="embed-preview embed-preview-${e}">${s}</div>`}function xe(){let e=N(),t=y.i18n?.currentLang||"en",n=(o,a,i,r=!1)=>`
              <tr>
                <td><code>${o}</code> <span class="embed-pill${r?" embed-pill-required":""}">${r?e.required:e.optional}</span></td>
                <td>${a}</td>
                <td><code>${i}</code></td>
              </tr>`,s=o=>`
          <div class="embed-code-block">
            <pre class="embed-snippet">${z.escapeHtml(o)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>`;return x(`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.featH}</h3>
          <ul class="about-features">${(e.feat||[]).map(o=>`<li>${o}</li>`).join("")}</ul>

          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          ${fe(440,`id=1&friends=73,187,45,67&noscroll=1&lang=${t}`,e.shotAlt)}

          <h4 class="embed-h4">${e.m640}</h4>
          ${fe(640,`id=1&friends=2,45,67&noscroll=1&minimap&lang=${t}`,e.shotAlt)}

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>${s(we)}

          <h4 class="embed-h4">${e.m640}</h4>${s(ge)}

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>${n("id",e.idDesc,"id=1",!0)}${n("friends",e.friendsDesc,"friends=12,34,56")}${n("lang",e.langDesc,"lang=fr")}${n("minimap",e.minimapDesc,"minimap")}${n("noscroll",e.noscrollDesc,"noscroll=1")}${n("friendsrows",e.rowsDesc,"friendsrows=4")}
            </tbody>
          </table>

          <h3 class="embed-h3">${e.scriptH}</h3>
          <p>${e.scriptP}</p>${s(ke)}

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`)}var B={de:{name:"Germany",center:[51,10]},at:{name:"Austria",center:[47.5,14]},ch:{name:"Switzerland",center:[46.8,8.2]},fr:{name:"France",center:[46.5,2]},nl:{name:"Netherlands",center:[52.3,5.3]},be:{name:"Belgium",center:[50.5,4.5]},dk:{name:"Denmark",center:[56,10]},ua:{name:"Ukraine",center:[49,32]}},nt=["de","at","ch"],st=5,ot=["de","en","fr","it"],at=["city","town","village","municipality","borough","suburb"],Ee=e=>Object.keys(B).find(t=>B[t].name===e),M=e=>[...new Set(e.filter(Boolean))],q=e=>M(e).sort((t,n)=>t.localeCompare(n)),R=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function C(e,t){let n=y.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:ot.includes(n)?n:"en",...e})}`),o=s.ok?(await s.json()).features||[]:[];return t?o.filter(a=>R(a.properties.countrycode,t)):o}catch{return[]}}function Se(e,t){let n=e??B[t]?.center;return n?{lat:String(n[0]),lon:String(n[1])}:{}}async function J(e,t,n=1){if(!nt.includes(e))return null;let s=o=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...o>1&&{page:String(o)}})}`);try{let o=await s(1);if(!o.ok)return null;let a=await o.json();if(!Array.isArray(a))return[];let i=Math.min(Number(o.headers.get("x-total-pages"))||1,n);for(let r=2;r<=i;r++){let l=await s(r).catch(()=>null);if(!l)break;l.ok&&a.push(...await l.json())}return a}catch{return null}}async function Le(e,{country:t,pin:n}){let s=await C({q:e,limit:"50",...Se(n,t)},t);return q(s.map(o=>o.properties).filter(o=>o.osm_key==="place"&&at.includes(o.osm_value)).map(o=>o.name))}async function Ce(e,t){let n=await J(t,{name:e,pageSize:"50"},st);if(n)return q(n.filter(r=>R(r.name,e)).map(r=>r.postalCode));let s=({properties:r})=>[r.city,r.name,r.town,r.village].some(l=>R(l,e)),o=await C({q:e,limit:"150"},t),a=M(o.filter(s).map(r=>r.properties.postcode)),i=o.find(({properties:r})=>r.osm_key==="place"&&[r.name,r.town,r.village].some(l=>R(l,e)))??o[0];if(a.length&&i?.geometry?.coordinates){let[r,l]=i.geometry.coordinates,c=a[0].slice(0,3),h=await C({q:c,limit:"50",lat:String(l),lon:String(r)},t);a.push(...h.filter(s).map(m=>m.properties.postcode).filter(m=>m?.startsWith(c)))}return q(a)}async function _e(e,t){let n=(await J(t,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await C({q:e,limit:"20"},t)).map(s=>s.properties.postcode);return q(n.filter(s=>s?.startsWith(e)))}async function Te(e,t){return M((await J(t,{postalCode:e,pageSize:"5"}))?.map(n=>n.name)??(await C({q:e,limit:"10"},t)).map(n=>n.properties.city||n.properties.name))}async function Ae(e,{city:t,postcode:n,country:s,pin:o}){let a=await C({q:e,limit:"50",osm_tag:"highway",...Se(o,s)},s);return q(a.map(i=>i.properties).filter(i=>(!n||i.postcode===n)&&(o||!t||!i.city||i.city.toLowerCase().includes(t.toLowerCase()))).map(i=>i.name))}async function Oe({street:e,number:t,city:n,country:s}){let o=await C({q:[t,e,n].filter(Boolean).join(" "),limit:"5"},s);return M(o.map(a=>a.properties.postcode))}async function Pe(e,t){let[n]=await C({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!n)return null;let[s,o]=n.geometry.coordinates;return[o,s]}async function Ie([e,t]){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),s=n.ok?(await n.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:B[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function _(e,t){let n;return Object.assign((...o)=>{clearTimeout(n),n=setTimeout(()=>e(...o),t)},{cancel:()=>clearTimeout(n)})}var j=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.style.position="relative",t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let o=document.createElement("div");return o.className="addspace-street-item",o.textContent=s,o.addEventListener("mousedown",a=>{a.preventDefault(),this.select(s)}),o})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,o)=>s.classList.toggle("is-active",o===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function De(e){let t=u=>e.elements[u],n=t("city"),s=t("plz"),o=t("street_name"),a=t("street_number"),i=new j(n),r=new j(s),l=new j(o),c=u=>u.value.trim(),h=()=>Ee(t("country").value),m=()=>{let u=parseFloat(t("lat").value),$=parseFloat(t("long").value);return isNaN(u)||isNaN($)?null:[u,$]},w=(u,$)=>{u.value="",$?.hide()},b=[];async function v(){let u=c(n);b=u?await Ce(u,h()):[],!c(s)&&b.length===1&&(s.value=b[0],r.hide())}let k=u=>r.show(u,$=>{s.value=$,f(),o.focus()}),d=()=>{!c(s)&&b.length>1&&k(b)};async function f(){if(!c(s)||c(n))return;let u=await Te(c(s),h());!c(n)&&u.length===1&&(n.value=u[0])}async function g(){if(!c(n)||!c(o)||c(s))return;let u=await Oe({street:c(o),number:c(a),city:c(n),country:h()});c(s)||!u.length||(u.length===1?(s.value=u[0],r.hide()):r.show(u,$=>{s.value=$}))}async function O(u){n.value=u,await v(),!(c(s)||b.length<2)&&(d(),s.focus())}let P=_(async u=>{i.show(await Le(u,{country:h(),pin:m()}),O),v()},300);n.addEventListener("input",()=>{if(c(s)&&(w(s,r),b=[]),w(o,l),w(a),P.cancel(),c(n).length>=2)return P(c(n));i.hide(),v()}),n.addEventListener("blur",()=>v().then(d));let D=_(async u=>k(await _e(u,h())),300),te=_(f,500);s.addEventListener("input",()=>{w(n,i),w(o,l),w(a),r.hide(),D.cancel(),te();let u=c(s);if(u.length<2)return;let $=b.filter(Y=>Y.startsWith(u));$.length?k($):D(u)}),s.addEventListener("focus",d),s.addEventListener("blur",()=>{D.cancel(),te.cancel(),f()});let ne=_(async u=>{if(!c(n)&&!c(s))return l.hide();let $=await Ae(u,{city:c(n),postcode:c(s),country:h(),pin:m()});l.show($,Y=>{o.value=Y,g(),a.focus()})},300);o.addEventListener("input",()=>{ne.cancel(),c(o)?ne(c(o)):l.hide()});let se=_(g,500);a.addEventListener("input",()=>se()),a.addEventListener("blur",()=>{se.cancel(),g()})}var Ne=[48.5,10.5],qe=5,je=["city","plz","street_name","street_number"];function it(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:o,number:a,postcode:i,city:r}){let l=(...c)=>c.filter(Boolean).join(" ");n.textContent=[l(o,a),l(i,r)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function rt(e,{street:t,number:n,postcode:s,city:o,country:a}){let[,i,r]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],l={city:o,plz:s,street_name:t,street_number:i??n,street_ext:r?.trim()??"",country:a};for(let[c,h]of Object.entries(l))h!=null&&(e.elements[c].value=h)}function Fe(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=d=>e.elements[d],s=n("lat"),o=n("long"),a=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(Ne,qe);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(a);let i=it(t),r=null,l=null,c=!1;function h(){let d=parseFloat(s.value),f=parseFloat(o.value);return Math.abs(d)<=90&&Math.abs(f)<=180?[d,f]:null}function m(d,f){s.value=d.toFixed(7),o.value=f.toFixed(7)}function w(d){r??=L.marker(d).addTo(a),r.setLatLng(d),a.setView(d,a.getZoom()<12?14:a.getZoom())}async function b(){let d=h();if(!d)return r?.remove(),r=l=null,a.setView(Ne,qe),i.hide();w(d),l=await Ie(d),l?i.show(l):i.hide()}async function v(){let[d,f,g,O]=je.map(D=>n(D).value.trim());if(c||!d)return;let P=await Pe([O,g,f,d].filter(Boolean).join(" "));P&&(m(...P),w(P),l=null,i.hide())}i.button.addEventListener("mousedown",()=>{c=!0}),i.button.addEventListener("click",()=>{l&&(rt(e,l),i.markUsed(),setTimeout(()=>{c=!1},200))}),a.on("click",d=>{m(d.latlng.lat,d.latlng.lng),b()});let k=(d,f,g)=>{let O=_(f,g);d.addEventListener("input",()=>O()),d.addEventListener("blur",()=>{O.cancel(),f()})};for(let d of[s,o])k(d,b,400);for(let d of je)k(n(d),v,700);return requestAnimationFrame(()=>{a.invalidateSize(),b()}),{invalidate:()=>requestAnimationFrame(()=>a.invalidateSize())}}var F=Object.entries(le).map(([e,{label:t}])=>[t,e]),ct=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],lt={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},dt=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],W=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,H=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,S=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,X=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),T=(e,t,n="")=>`
  ${S(t,"",e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,pt=()=>`
  ${H(p("sectionSpaceInfo","Space info"))}
  ${T("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${S(A("filter.style","Style"),"","style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${X(Object.entries(lt).map(([e,t])=>[e,A(`style.${t}`,e)]))}</select>
  ${S(p("labelWebsite","Website"),"","url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",p("labelLinkText","Link display text"))}`,ut=()=>`
  ${H(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${S(A("filter.country","Country"),"","country")}
      <select id="space-country" name="country" class="addspace-input">${X([...ct.map(e=>[e,A(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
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
  <div class="addspace-map-preview"></div>`,mt=()=>`
  ${H(A("filter.workshops","Workshops"),W())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${F.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${A(`workshops.${t}`,e)}
      </label>`).join("")}
  </div>`,ht=()=>`
  ${H(p("sectionMeeting","Regular meetup"),W())}
  <div class="addspace-row">
    <div>
      ${S(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${X([["",p("weekdayNone","\u2014 none \u2014")],...dt.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${S(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,ft=()=>`
  ${H(p("sectionOnline","Online presence"),W())}
  ${S(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(p("labelEventsUrl","Event calendar URL"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">`,He=()=>`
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
      ${pt()}
      ${ut()}
      ${mt()}
      ${ht()}
      ${ft()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Send suggestion")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var ze="01msmr/makerspac.es",bt=3e3,yt=[["Name","name"],["Country","country"],["City","city"],["Postal code","plz"],["Street","street_name"],["Street number","street_number"],["Address addition","street_ext"],["Latitude","lat"],["Longitude","long"],["Style","style"],["Website (URL)","url"],["Link display text","url_text"],["Weekly open day (optional)","weekly_weekday"],["Weekly open time (optional)","weekly_time"],["SpaceAPI Endpoint (optional)","spaceapi"],["Event calendar URL (optional)","events_url"]];function vt(e,{space:t,workshopsAvailable:n,snapshot:s}){let o=l=>(e.elements[l]?.value||"").trim(),a=[...e.querySelectorAll('input[name="workshop"]:checked')].map(l=>l.value),i=!!t&&!!s,r=n&&(!i||[...a].sort().join(",")!==s?._workshops);return{id:t?t.ID:null,name:o("name"),fields:yt.map(([l,c])=>({label:l,value:o(c),...i?{old:String(s[c]??"")}:{}})),workshops:r?F.map(([l])=>({name:l,checked:a.includes(l)})):null,workshopsSubmitted:n}}function wt({id:e,fields:t,workshops:n,workshopsSubmitted:s}){let o=!!e&&t.some(l=>l.old!==void 0),a=t.map(({label:l,value:c,old:h})=>o?c===h?null:`### ${l}

~~${h||"_empty_"}~~ \u2192 **${c||"_empty_"}**`:`### ${l}

${c||"_No response_"}`),i=n?n.map(l=>`- [${l.checked?"x":" "}] ${l.name}`).join(`
`):!o&&!s?"_No response_":null,r=[e?`### Existing ID

${e}`:null,...a.slice(0,10),i&&`### Workshop types (optional)

${i}`,o?null:`### Workshops submitted

${s?"yes":"no"}`,...a.slice(10)].filter(Boolean);return o&&r.length===1&&r.push("_No changes detected._"),r.join(`

`)}var Re="submit/issue.php",Ue=null;function Q(){return Ue??=fetch(Re).then(e=>e.ok?e.json():null).then(e=>e?.ready===!0).catch(()=>!1),Ue}async function gt(e){let t=await fetch(Re,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(e)});if(!t.ok)throw new Error(`submit ${t.status}`)}function kt(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function $t(e,t,n,s=fetch){let o=await s(`https://api.github.com/repos/${ze}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!o.ok)throw new Error(`GitHub ${o.status}`);let a=await o.json();if(!a?.number||!/^https:\/\/github\.com\//.test(a.html_url||""))throw new Error("unerwartete Antwort");return a}function xt(e){let{plz:t,street_number:n,country:s}=e.elements;return t?(t.value=ie(t.value,s.value),t.value&&!re(t.value,s.value)?(t.focus(),p("statusPostcode","Postal code format, e.g. {example}").replace("{example}",ae[s.value][1])):ce(n.value.trim())?null:(n.focus(),p("statusHouseNumber","Street number: digits only \u2014 letters and ranges go into the address addition."))):null}function Et(e,t,n){if(!t&&Date.now()-n<bt)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...t?[]:["style"]].filter(o=>!e.elements[o].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):xt(e)}async function Be(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),o=e.querySelector(".addspace-submit-btn"),a=!!t.space,i=Et(e,a,n);if(i){s.textContent=i;return}let r=e.elements.name.value.trim(),l=a?`update makerspace: ${r} (ID ${t.space.ID})`:`neuer Makerspace: ${r}`,c=vt(e,t),h=wt(c),m=a?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),w=kt();if(w){o.disabled=!0;try{let v=await $t(w,l,h),k=Object.assign(document.createElement("a"),{href:v.html_url,target:"_blank",rel:"noopener",textContent:`#${v.number} \u2197`});s.replaceChildren(`\u2705 ${m} \u2014 Issue `,k);return}catch(v){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",v.message)}finally{o.disabled=!1}}if(await Q()){o.disabled=!0;try{await gt({...c,elapsed:Date.now()-n,hp:e.elements.hp_url.value}),s.textContent=`\u2705 ${m} \u2014 ${p("statusAnonymous","Thank you! We\u2019ll check it.")}`;return}catch(v){console.warn("Einsendung ohne Konto fehlgeschlagen \u2014 Fallback auf GitHub:",v.message)}finally{o.disabled=!1}}let b=`https://github.com/${ze}/issues/new?title=${encodeURIComponent(l)}&body=${encodeURIComponent(h)}`;window.open(b,"_blank","noopener")?s.textContent=`\u2705 ${m} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:b,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var K=e=>e?.plz?z.zfill(e.plz,e.country):"",We=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[K(n),n?.city].filter(Boolean).join(" ")}`;function G(e){let t=y.locationById?[...y.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((o,a)=>(o.name||"").localeCompare(a.name||""));if(/^\d+$/.test(n)){let o=a=>String(a.ID)===n?0:String(a.ID).includes(n)?1:K(a.loc).startsWith(n)?2:3;return t.filter(a=>o(a)<3).sort((a,i)=>o(a)-o(i)||a.ID-i.ID)}let s=n.split(/\s+/);return t.filter(o=>{let a=`${o.name||""} ${o.loc?.city||""} ${K(o.loc)}`.toLowerCase();return s.every(i=>a.includes(i))})}var ee=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:We(n)});return s.addEventListener("mousedown",o=>{o.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Me;async function St(){return Me??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Me}function Ge(e,t){for(let[n,s]of Object.entries(t))s!=null&&s!==""&&(e.elements[n].value=s)}var Lt=e=>{try{let t=new URL(e).hostname.replace(/^www\./,"");return t.includes(".")?t:""}catch{return""}};function Ct(e){let{url:t,url_text:n}=e.elements,s="";t.addEventListener("input",()=>{n.value&&n.value!==s||(n.value=s=Lt(t.value))})}function _t(e,{name:t,style:n,loc:s,link:o}){Ge(e,{name:t,style:n,city:s?.city,plz:K(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:o?.url,url_text:o?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function Tt(e,{workshops:t=[],weekly:n,spaceapi:s,events:o}){let a=new Set(F.filter(([,i])=>t.includes(i)).map(([i])=>i));e.querySelectorAll('input[name="workshop"]').forEach(i=>{i.checked=a.has(i.value)}),Ge(e,{weekly_weekday:de[n?.weekday],weekly_time:n?.time,spaceapi:s?.endpoint,events_url:o})}function At(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(n=>[n,e.elements[n].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function Ke(e){let t=d=>e.querySelector(d),n=t(".addspace-form"),s=t(".addspace-intro"),o=t(".addspace-lookup"),a=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),r=t(".addspace-enrich-warning"),l=Date.now(),c,h=(d=null)=>{c={space:d,workshopsAvailable:!0,snapshot:null}};h();let m=new ee(t(".addspace-lookup-results"),d=>{v(d),a.focus({preventScroll:!0}),a.select()}),w=Fe(n);De(n);function b(d=!1){n.inert=d,w?.invalidate(),n.reset()}async function v(d){h(d),a.value=We(d),m.hide(),b(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),_t(n,d),i.textContent=p("submitCorrectionBtn","Submit correction");let f=c,g=await St();c===f&&(c.workshopsAvailable=!!g,r.hidden=!!g,g&&(Tt(n,g[d.ID]??{}),c.snapshot=At(n)))}function k(d,{focus:f=!0}={}){if(s.innerHTML=x(d?p("editIntro","If you\u2019ve found a mistake or information is missing, you can suggest a change.<br>We\u2019ll check it and put it on the map."):p("tabIntro","Submit your makerspace to makerspac.es. We\u2019ll review and publish it.")),o.hidden=!d,d){b(!0),f&&requestAnimationFrame(()=>a.focus());return}h(),a.value="",m.hide(),r.hidden=!0,i.textContent=p("submitBtn","Send suggestion"),b()}return a.addEventListener("input",()=>{c.space&&(h(),b(!0)),m.show(G(a.value))}),a.addEventListener("click",()=>{c.space&&a.select(),m.show(G(c.space?"":a.value))}),a.addEventListener("focus",()=>{a.select(),m.show(G(""))}),a.addEventListener("blur",()=>setTimeout(()=>m.hide(),150)),a.addEventListener("keydown",d=>{d.stopPropagation();let f={ArrowDown:1,ArrowUp:-1}[d.key];f?(d.preventDefault(),f>0&&m.el.hidden&&m.show(G("")),m.el.hidden||m.move(f)):d.key==="Enter"&&m.active>=0&&(d.preventDefault(),m.onChoose(m.spaces[m.active]))}),Ct(n),Q().then(d=>{let f=n.closest(".embed-tab-panel")?.querySelector(".addspace-note");d&&f&&(f.textContent=`${p("anonymousHint","No account needed: your suggestion goes straight to us.")} ${p("allRequired","All fields not marked \u201Coptional\u201D are required.")}`)}),n.addEventListener("submit",d=>{d.preventDefault(),Be(n,c,l)}),{setEditMode:k,chooseSpace:v}}var Ot={editspace:"addspace"};function Dn(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&U(),Pt(e,t)}function U(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function Pt(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",E("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${x(E("moreTitle","more on makerspac.es"))}</h2>
          ${be()}
        </div>
        ${pe(E("close","close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${He()}
        ${xe()}
        ${ve()}
        ${ye()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",r=>{r.target===s&&U()}),s.querySelector(".embed-close-btn").addEventListener("click",U),Dt(s),qt(s),Ft(s);let o=Ke(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),a=jt(s,o),i=t==null?null:y.locationById?.get(t);i?(a("editspace",{focus:!1}),o.chooseSpace(i)):a(e)}var It='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function Dt(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&U(),n.key==="Tab"&&Nt(e,n)};document.addEventListener("keydown",t,!0)}function Nt(e,t){let n=[...e.querySelectorAll(It)].filter(a=>a.offsetParent!==null),[s,o]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:o)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?o:s)?.focus())}function qt(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>t.classList.toggle("scrolled",n.scrollTop>=100),{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function jt(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],o=!1;function a(i,{focus:r=!0}={}){let l=Ot[i]||i;n.forEach(c=>c.classList.toggle("active",c.dataset.tab===i)),s.forEach(c=>{c.hidden=c.dataset.tab!==l}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),l==="addspace"&&t.setEditMode(i==="editspace",{focus:r}),i==="changes"&&!o&&(o=!0,Ht(e.querySelector(".changes-list")))}return n.forEach(i=>i.addEventListener("click",()=>a(i.dataset.tab))),a}function Ft(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText($e[n]),t.textContent=N().copied,setTimeout(()=>{t.textContent=N().copy},2500)}))}async function Ht(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);me(e,t?.entries??[],{features:t?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:Ut})}function Ut(e){U(),y.searchHeader?.handleItemClick(e);let t=y.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),y.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=y.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{Dn as openOverlayTab};
//# sourceMappingURL=embed-overlay-SXDBN5AP.js.map
