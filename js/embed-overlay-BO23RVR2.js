import{a as ae}from"./chunk-S5NBMGUI.js";import{B as q,h as se}from"./chunk-L5MLT6UP.js";import{a as oe}from"./chunk-LGYCSCDF.js";import"./chunk-HVR7LPI6.js";import{a as y}from"./chunk-TDJSPTPS.js";var ie=["added","name","address","link","style","weekly","workshops","events","spaceapi"],P=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function Fe(e,t){let n=P(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let a=n.workshopForms[s]??n.workshopForms.other,o=`${e.n} ${a}`;return e.more&&e.o==="add"&&(o=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??a)),{text:o,gender:s==="one"?"m":"mp",counted:!0}}function ze(e,t,n){let s=P(n),a=t.length===1?t[0].gender:t.every(o=>o.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[a])[e]??e}`}function He(e,t){let n=P(t),s=new Map;for(let o of e){let i=o.o??o.k;s.has(i)||s.set(i,[]),s.get(i).push(o)}let a=[];for(let o of s.values()){a.length&&a.push({text:", "});let i=o.map(r=>Fe(r,t));i.forEach((r,l)=>{l&&a.push({text:l===i.length-1?` ${n.and} `:", "});let c=l&&t!=="de"?r.text.charAt(0).toLocaleLowerCase(t)+r.text.slice(1):r.text;a.push(o[0].o?{text:c,nowrap:r.counted}:{text:c})}),o[0].o&&a.push({text:ze(o[0].o,i,t)})}return a}function Ue(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function Be(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function Me(e,t){let[n,s,a]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,a)))}catch{return e}}function We(e,t=[]){let n=[];for(let s of[...t,...e].sort((a,o)=>o.d.localeCompare(a.d))){let a=s.k==="position"?{...s,k:"address"}:s,o=a.d.slice(0,7),i=n[n.length-1];(!i||i.ym!==o)&&(i={ym:o,days:[]},n.push(i));let r=i.days[i.days.length-1];if((!r||r.d!==a.d)&&(r={d:a.d,rows:[]},i.days.push(r)),a.f){(r.features??=[]).push(a.f);continue}let l=r.rows.find(c=>c.id===a.id);l||(l={id:a.id,items:[]},r.rows.push(l)),l.items.some(c=>c.k===a.k&&c.o===a.o)||l.items.push(a)}for(let s of n)for(let a of s.days)for(let o of a.rows)o.items.sort((i,r)=>ie.indexOf(i.k)-ie.indexOf(r.k));return n}function re(e,t,{lang:n,locationById:s,onOpen:a,features:o=[]}){e.replaceChildren();let i=t.filter(l=>s.has(l.id)),r=o.map(l=>({d:l.d,f:l[n]??l.en}));if(!i.length&&!r.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:P(n).empty}));return}for(let l of We(i,r)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Be(l.ym,n)}));for(let c of l.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:Me(c.d,n)}));for(let v of c.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),g=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});g.setAttribute("aria-hidden","true"),f.append(g,Object.assign(document.createElement("span"),{textContent:v})),m.append(f)}let u=document.createElement("ol");u.className="changes-list-day";for(let v of c.rows){let f=s.get(v.id),g=document.createElement("li"),$=Ue(f),d=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let w=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});w.setAttribute("aria-hidden","true"),d.append(w)}d.append(f.name),d.addEventListener("click",()=>a(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});for(let w of He(v.items,n))w.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:w.text})):b.append(w.text);g.append(d,b),u.append(g)}m.append(u)}}}var Y=(e,t)=>y.i18n?.t(e)??t,p=(e,t)=>Y(`addMakerspace.${e}`,t),T=Y,x=(e,t)=>Y(`settings.${e}`,t),D=()=>y.i18n?.get("embedGuide")||{},ce=()=>y.i18n?.get("about")||{};var Z=()=>P(y.i18n?.currentLang),Re=()=>[{id:"changes",icon:"fa-newspaper",short:Z().tab,name:Z().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:x("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:x("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:x("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:x("moreAbout","about")}],le=()=>`
  <div class="embed-tabs">${Re().map(({id:e,icon:t,short:n,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${t}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${n}</span></button>`).join("")}
  </div>`,de=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${Z().intro}</p>
    <div class="changes-list"></div>
  </div>`;function pe(){let e={feat:[],...ce()};return`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(t=>`<li>${t}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a> <a href="/${y.i18n?.currentLang==="de"?"de":"en"}/" class="embed-cta-link">${e.list}</a></p>
    </div>`}var ue=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,me=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,he=[ue,me];function fe(){let e=D(),t=y.i18n?.currentLang||"en";return`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-preview embed-preview-440">
            <iframe src="embed.html?id=1&friends=73,187,45,67&noscroll=1&lang=${t}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-preview embed-preview-640">
            <iframe src="embed.html?id=1&friends=2,45,67&noscroll=1&minimap&lang=${t}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${q.escapeHtml(ue)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${q.escapeHtml(me)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${e.thParam}</th><th>${e.thDesc}</th><th>${e.thEx}</th></tr></thead>
            <tbody>
              <tr>
                <td><code>id</code> <span class="embed-pill embed-pill-required">${e.required}</span></td>
                <td>${e.idDesc}</td>
                <td><code>id=1</code></td>
              </tr>
              <tr>
                <td><code>friends</code> <span class="embed-pill">${e.optional}</span></td>
                <td>${e.friendsDesc}</td>
                <td><code>friends=12,34,56</code></td>
              </tr>
              <tr>
                <td><code>lang</code> <span class="embed-pill">${e.optional}</span></td>
                <td>${e.langDesc}</td>
                <td><code>lang=fr</code></td>
              </tr>
            </tbody>
          </table>

          <h3 class="embed-h3">${e.faqH}</h3>
          <p><strong>${e.q1}</strong><br>
            ${e.a1}</p>
          <p><strong>${e.q2}</strong><br>
            ${e.a2}</p>
          <p><strong>${e.q3}</strong><br>
            ${e.a3}</p>
        </div><!-- /embed panel -->`}var B={de:{name:"Germany",center:[51,10]},at:{name:"Austria",center:[47.5,14]},ch:{name:"Switzerland",center:[46.8,8.2]},fr:{name:"France",center:[46.5,2]},nl:{name:"Netherlands",center:[52.3,5.3]},be:{name:"Belgium",center:[50.5,4.5]},dk:{name:"Denmark",center:[56,10]},ua:{name:"Ukraine",center:[49,32]}},Ge=["de","at","ch"],Ke=5,Ye=["de","en","fr","it"],Ze=["city","town","village","municipality","borough","suburb"],be=e=>Object.keys(B).find(t=>B[t].name===e),M=e=>[...new Set(e.filter(Boolean))],N=e=>M(e).sort((t,n)=>t.localeCompare(n)),U=(e,t)=>e?.toLowerCase()===t.toLowerCase();async function S(e,t){let n=y.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:Ye.includes(n)?n:"en",...e})}`),a=s.ok?(await s.json()).features||[]:[];return t?a.filter(o=>U(o.properties.countrycode,t)):a}catch{return[]}}function ye(e,t){let n=e??B[t]?.center;return n?{lat:String(n[0]),lon:String(n[1])}:{}}async function V(e,t,n=1){if(!Ge.includes(e))return null;let s=a=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...t,...a>1&&{page:String(a)}})}`);try{let a=await s(1);if(!a.ok)return null;let o=await a.json();if(!Array.isArray(o))return[];let i=Math.min(Number(a.headers.get("x-total-pages"))||1,n);for(let r=2;r<=i;r++){let l=await s(r).catch(()=>null);if(!l)break;l.ok&&o.push(...await l.json())}return o}catch{return null}}async function ve(e,{country:t,pin:n}){let s=await S({q:e,limit:"50",...ye(n,t)},t);return N(s.map(a=>a.properties).filter(a=>a.osm_key==="place"&&Ze.includes(a.osm_value)).map(a=>a.name))}async function we(e,t){let n=await V(t,{name:e,pageSize:"50"},Ke);if(n)return N(n.filter(r=>U(r.name,e)).map(r=>r.postalCode));let s=({properties:r})=>[r.city,r.name,r.town,r.village].some(l=>U(l,e)),a=await S({q:e,limit:"150"},t),o=M(a.filter(s).map(r=>r.properties.postcode)),i=a.find(({properties:r})=>r.osm_key==="place"&&[r.name,r.town,r.village].some(l=>U(l,e)))??a[0];if(o.length&&i?.geometry?.coordinates){let[r,l]=i.geometry.coordinates,c=o[0].slice(0,3),m=await S({q:c,limit:"50",lat:String(l),lon:String(r)},t);o.push(...m.filter(s).map(u=>u.properties.postcode).filter(u=>u?.startsWith(c)))}return N(o)}async function ge(e,t){let n=(await V(t,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await S({q:e,limit:"20"},t)).map(s=>s.properties.postcode);return N(n.filter(s=>s?.startsWith(e)))}async function ke(e,t){return M((await V(t,{postalCode:e,pageSize:"5"}))?.map(n=>n.name)??(await S({q:e,limit:"10"},t)).map(n=>n.properties.city||n.properties.name))}async function $e(e,{city:t,postcode:n,country:s,pin:a}){let o=await S({q:e,limit:"50",osm_tag:"highway",...ye(a,s)},s);return N(o.map(i=>i.properties).filter(i=>(!n||i.postcode===n)&&(a||!t||!i.city||i.city.toLowerCase().includes(t.toLowerCase()))).map(i=>i.name))}async function xe({street:e,number:t,city:n,country:s}){let a=await S({q:[t,e,n].filter(Boolean).join(" "),limit:"5"},s);return M(a.map(o=>o.properties.postcode))}async function Ee(e,t){let[n]=await S({q:e,limit:"1",...t&&{lat:String(t.lat),lon:String(t.lng)}});if(!n)return null;let[s,a]=n.geometry.coordinates;return[a,s]}async function Se([e,t]){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${t}&lat=${e}`),s=n.ok?(await n.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:B[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function C(e,t){let n;return Object.assign((...a)=>{clearTimeout(n),n=setTimeout(()=>e(...a),t)},{cancel:()=>clearTimeout(n)})}var j=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.style.position="relative",t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let a=document.createElement("div");return a.className="addspace-street-item",a.textContent=s,a.addEventListener("mousedown",o=>{o.preventDefault(),this.select(s)}),a})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,a)=>s.classList.toggle("is-active",a===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function Le(e){let t=h=>e.elements[h],n=t("city"),s=t("plz"),a=t("street_name"),o=t("street_number"),i=new j(n),r=new j(s),l=new j(a),c=h=>h.value.trim(),m=()=>be(t("country").value),u=()=>{let h=parseFloat(t("lat").value),k=parseFloat(t("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},v=(h,k)=>{h.value="",k?.hide()},f=[];async function g(){let h=c(n);f=h?await we(h,m()):[],!c(s)&&f.length===1&&(s.value=f[0],r.hide())}let $=h=>r.show(h,k=>{s.value=k,b(),a.focus()}),d=()=>{!c(s)&&f.length>1&&$(f)};async function b(){if(!c(s)||c(n))return;let h=await ke(c(s),m());!c(n)&&h.length===1&&(n.value=h[0])}async function w(){if(!c(n)||!c(a)||c(s))return;let h=await xe({street:c(a),number:c(o),city:c(n),country:m()});c(s)||!h.length||(h.length===1?(s.value=h[0],r.hide()):r.show(h,k=>{s.value=k}))}async function A(h){n.value=h,await g(),!(c(s)||f.length<2)&&(d(),s.focus())}let O=C(async h=>{i.show(await ve(h,{country:m(),pin:u()}),A),g()},300);n.addEventListener("input",()=>{if(c(s)&&(v(s,r),f=[]),v(a,l),v(o),O.cancel(),c(n).length>=2)return O(c(n));i.hide(),g()}),n.addEventListener("blur",()=>g().then(d));let I=C(async h=>$(await ge(h,m())),300),ee=C(b,500);s.addEventListener("input",()=>{v(n,i),v(a,l),v(o),r.hide(),I.cancel(),ee();let h=c(s);if(h.length<2)return;let k=f.filter(K=>K.startsWith(h));k.length?$(k):I(h)}),s.addEventListener("focus",d),s.addEventListener("blur",()=>{I.cancel(),ee.cancel(),b()});let te=C(async h=>{if(!c(n)&&!c(s))return l.hide();let k=await $e(h,{city:c(n),postcode:c(s),country:m(),pin:u()});l.show(k,K=>{a.value=K,w(),o.focus()})},300);a.addEventListener("input",()=>{te.cancel(),c(a)?te(c(a)):l.hide()});let ne=C(w,500);o.addEventListener("input",()=>ne()),o.addEventListener("blur",()=>{ne.cancel(),w()})}var Ce=[48.5,10.5],_e=5,Te=["city","plz","street_name","street_number"];function Ve(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:a,number:o,postcode:i,city:r}){let l=(...c)=>c.filter(Boolean).join(" ");n.textContent=[l(a,o),l(i,r)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function Xe(e,{street:t,number:n,postcode:s,city:a,country:o}){let[,i,r]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],l={city:a,plz:s,street_name:t,street_number:i??n,street_ext:r?.trim()??"",country:o};for(let[c,m]of Object.entries(l))m!=null&&(e.elements[c].value=m)}function Ae(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=d=>e.elements[d],s=n("lat"),a=n("long"),o=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(Ce,_e);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(o);let i=Ve(t),r=null,l=null,c=!1;function m(){let d=parseFloat(s.value),b=parseFloat(a.value);return Math.abs(d)<=90&&Math.abs(b)<=180?[d,b]:null}function u(d,b){s.value=d.toFixed(7),a.value=b.toFixed(7)}function v(d){r??=L.marker(d).addTo(o),r.setLatLng(d),o.setView(d,o.getZoom()<12?14:o.getZoom())}async function f(){let d=m();if(!d)return r?.remove(),r=l=null,o.setView(Ce,_e),i.hide();v(d),l=await Se(d),l?i.show(l):i.hide()}async function g(){let[d,b,w,A]=Te.map(I=>n(I).value.trim());if(c||!d)return;let O=await Ee([A,w,b,d].filter(Boolean).join(" "));O&&(u(...O),v(O),l=null,i.hide())}i.button.addEventListener("mousedown",()=>{c=!0}),i.button.addEventListener("click",()=>{l&&(Xe(e,l),i.markUsed(),setTimeout(()=>{c=!1},200))}),o.on("click",d=>{u(d.latlng.lat,d.latlng.lng),f()});let $=(d,b,w)=>{let A=C(b,w);d.addEventListener("input",()=>A()),d.addEventListener("blur",()=>{A.cancel(),b()})};for(let d of[s,a])$(d,f,400);for(let d of Te)$(n(d),g,700);return requestAnimationFrame(()=>{o.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>o.invalidateSize())}}var F=Object.entries(se).map(([e,{label:t}])=>[t,e]),Je=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],Qe={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},et=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],W=()=>`<span class="embed-pill embed-pill-required">${p("required","required")}</span>`,X=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,z=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,E=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,J=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),_=(e,t,n="")=>`
  ${E(t,W(),e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,tt=()=>`
  ${z(p("sectionSpaceInfo","Space info"))}
  ${_("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${E(T("filter.style","Style"),W(),"style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${J(Object.entries(Qe).map(([e,t])=>[e,T(`style.${t}`,e)]))}</select>
  ${E(p("labelWebsite","Website"),W(),"url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${_("url_text",p("labelLinkText","Link display text"))}`,nt=()=>`
  ${z(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${E(T("filter.country","Country"),W(),"country")}
      <select id="space-country" name="country" class="addspace-input">${J([...Je.map(e=>[e,T(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
    </div>
    <div>${_("city",p("labelCity","City"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${_("plz",p("labelPostalCode","Postal code"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${_("street_name",p("labelStreet","Street"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${_("street_number",p("labelStreetNo","Street no."),'autocomplete="off"')}</div>
    <div>
      ${E(p("labelAddressAddition","Address addition"),"","street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${_("lat",p("labelLatitude","Latitude"))}</div>
    <div>${_("long",p("labelLongitude","Longitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,st=()=>`
  ${z(T("filter.workshops","Workshops"),X())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${F.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${T(`workshops.${t}`,e)}
      </label>`).join("")}
  </div>`,at=()=>`
  ${z(p("sectionMeeting","Regular meetup"),X())}
  <div class="addspace-row">
    <div>
      ${E(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${J([["",p("weekdayNone","\u2014 none \u2014")],...et.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${E(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,ot=()=>`
  ${z(p("sectionOnline","Online presence"),X())}
  ${E(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${E(p("labelEventsUrl","Event calendar URL"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">`,Oe=()=>`
  <div class="embed-tab-panel" data-tab="addspace">
    <p class="embed-tab-intro addspace-intro">${p("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it.")}</p>
    <div class="addspace-top-area">
      <p class="addspace-note">${p("githubHint","To submit, GitHub opens in a new tab \u2014 you need a free GitHub account.")}</p>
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
      ${tt()}
      ${nt()}
      ${st()}
      ${at()}
      ${ot()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Submit to maintainers")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Pe="01msmr/makerspac.es",it=3e3;function rt(e,{space:t,workshopsAvailable:n,snapshot:s}){let a=m=>(e.elements[m]?.value||"").trim(),o=[...e.querySelectorAll('input[name="workshop"]:checked')].map(m=>m.value),i=!!t&&!!s,r=(m,u)=>{let v=a(u);if(i){let f=s[u]??"";return v===f?null:`### ${m}

~~${f||"_empty_"}~~ \u2192 **${v||"_empty_"}**`}return`### ${m}

${v||"_No response_"}`},l=null;if(n){let m=o.sort().join(",")!==s?._workshops;(!i||m)&&(l=F.map(([u])=>`- [${o.includes(u)?"x":" "}] ${u}`).join(`
`))}else i||(l="_No response_");let c=[t?`### Existing ID

${t.ID}`:null,r("Name","name"),r("Country","country"),r("City","city"),r("Postal code","plz"),r("Street","street_name"),r("Street number","street_number"),r("Address addition","street_ext"),r("Latitude","lat"),r("Longitude","long"),r("Style","style"),l&&`### Workshop types (optional)

${l}`,i?null:`### Workshops submitted

${n?"yes":"no"}`,r("Website (URL)","url"),r("Link display text","url_text"),r("Weekly open day (optional)","weekly_weekday"),r("Weekly open time (optional)","weekly_time"),r("SpaceAPI Endpoint (optional)","spaceapi"),r("Event calendar URL (optional)","events_url")].filter(Boolean);return i&&c.length===1&&c.push("_No changes detected._"),c.join(`

`)}function ct(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function lt(e,t,n,s=fetch){let a=await s(`https://api.github.com/repos/${Pe}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!a.ok)throw new Error(`GitHub ${a.status}`);let o=await a.json();if(!o?.number||!/^https:\/\/github\.com\//.test(o.html_url||""))throw new Error("unerwartete Antwort");return o}function dt(e,t,n){if(!t&&Date.now()-n<it)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...t?[]:["style"]].filter(a=>!e.elements[a].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):null}async function Ie(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),a=e.querySelector(".addspace-submit-btn"),o=!!t.space,i=dt(e,o,n);if(i){s.textContent=i;return}let r=e.elements.name.value.trim(),l=o?`update makerspace: ${r} (ID ${t.space.ID})`:`neuer Makerspace: ${r}`,c=rt(e,t),m=o?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),u=ct();if(u){a.disabled=!0;try{let f=await lt(u,l,c),g=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${m} \u2014 Issue `,g);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{a.disabled=!1}}let v=`https://github.com/${Pe}/issues/new?title=${encodeURIComponent(l)}&body=${encodeURIComponent(c)}`;window.open(v,"_blank","noopener")?s.textContent=`\u2705 ${m} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:v,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var G=e=>e?.plz?q.zfill(e.plz,e.country):"",De=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[G(n),n?.city].filter(Boolean).join(" ")}`;function R(e){let t=y.locationById?[...y.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((a,o)=>(a.name||"").localeCompare(o.name||""));if(/^\d+$/.test(n)){let a=o=>String(o.ID)===n?0:String(o.ID).includes(n)?1:G(o.loc).startsWith(n)?2:3;return t.filter(o=>a(o)<3).sort((o,i)=>a(o)-a(i)||o.ID-i.ID)}let s=n.split(/\s+/);return t.filter(a=>{let o=`${a.name||""} ${a.loc?.city||""} ${G(a.loc)}`.toLowerCase();return s.every(i=>o.includes(i))})}var Q=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:De(n)});return s.addEventListener("mousedown",a=>{a.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},qe;async function pt(){return qe??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),qe}function Ne(e,t){for(let[n,s]of Object.entries(t))s!=null&&s!==""&&(e.elements[n].value=s)}function ut(e,{name:t,style:n,loc:s,link:a}){Ne(e,{name:t,style:n,city:s?.city,plz:G(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:a?.url,url_text:a?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function mt(e,{workshops:t=[],weekly:n,spaceapi:s,events:a}){let o=new Set(F.filter(([,i])=>t.includes(i)).map(([i])=>i));e.querySelectorAll('input[name="workshop"]').forEach(i=>{i.checked=o.has(i.value)}),Ne(e,{weekly_weekday:ae[n?.weekday],weekly_time:n?.time,spaceapi:s?.endpoint,events_url:a})}function ht(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(n=>[n,e.elements[n].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function je(e){let t=d=>e.querySelector(d),n=t(".addspace-form"),s=t(".addspace-intro"),a=t(".addspace-lookup"),o=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),r=t(".addspace-enrich-warning"),l=Date.now(),c,m=(d=null)=>{c={space:d,workshopsAvailable:!0,snapshot:null}};m();let u=new Q(t(".addspace-lookup-results"),d=>{g(d),o.focus({preventScroll:!0}),o.select()}),v=Ae(n);Le(n);function f(){n.hidden=!1,v?.invalidate(),n.reset()}async function g(d){m(d),o.value=De(d),u.hide(),f(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),ut(n,d),i.textContent=p("submitCorrectionBtn","Submit correction");let b=c,w=await pt();c===b&&(c.workshopsAvailable=!!w,r.hidden=!!w,w&&(mt(n,w[d.ID]??{}),c.snapshot=ht(n)))}function $(d,{focus:b=!0}={}){if(s.textContent=d?p("editIntro","Pick an existing makerspace and change its details. A maintainer will review and publish the change."):p("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it."),a.hidden=!d,d){n.hidden=!0,b&&requestAnimationFrame(()=>o.focus());return}m(),o.value="",u.hide(),r.hidden=!0,i.textContent=p("submitBtn","Submit to maintainers"),f()}return o.addEventListener("input",()=>{c.space&&(m(),n.hidden=!0),u.show(R(o.value))}),o.addEventListener("click",()=>{c.space&&o.select(),u.show(R(c.space?"":o.value))}),o.addEventListener("focus",()=>{o.select(),u.show(R(""))}),o.addEventListener("blur",()=>setTimeout(()=>u.hide(),150)),o.addEventListener("keydown",d=>{d.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[d.key];b?(d.preventDefault(),b>0&&u.el.hidden&&u.show(R("")),u.el.hidden||u.move(b)):d.key==="Enter"&&u.active>=0&&(d.preventDefault(),u.onChoose(u.spaces[u.active]))}),n.addEventListener("submit",d=>{d.preventDefault(),Ie(n,c,l)}),{setEditMode:$,chooseSpace:g}}var ft={editspace:"addspace"};function mn(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&H(),bt(e,t)}function H(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function bt(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",x("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${x("moreTitle","more on makerspac.es")}</h2>
          ${le()}
        </div>
        ${oe(x("close","close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${Oe()}
        ${fe()}
        ${pe()}
        ${de()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",r=>{r.target===s&&H()}),s.querySelector(".embed-close-btn").addEventListener("click",H),vt(s),gt(s),$t(s);let a=je(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),o=kt(s,a),i=t==null?null:y.locationById?.get(t);i?(o("editspace",{focus:!1}),a.chooseSpace(i)):o(e)}var yt='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function vt(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&H(),n.key==="Tab"&&wt(e,n)};document.addEventListener("keydown",t,!0)}function wt(e,t){let n=[...e.querySelectorAll(yt)].filter(o=>o.offsetParent!==null),[s,a]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:a)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?a:s)?.focus())}function gt(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>t.classList.toggle("scrolled",n.scrollTop>=100),{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function kt(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],a=!1;function o(i,{focus:r=!0}={}){let l=ft[i]||i;n.forEach(c=>c.classList.toggle("active",c.dataset.tab===i)),s.forEach(c=>{c.hidden=c.dataset.tab!==l}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),l==="addspace"&&t.setEditMode(i==="editspace",{focus:r}),i==="changes"&&!a&&(a=!0,xt(e.querySelector(".changes-list")))}return n.forEach(i=>i.addEventListener("click",()=>o(i.dataset.tab))),o}function $t(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(he[n]),t.textContent=D().copied,setTimeout(()=>{t.textContent=D().copy},2500)}))}async function xt(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);re(e,t?.entries??[],{features:t?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:Et})}function Et(e){H(),y.searchHeader?.handleItemClick(e);let t=y.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),y.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=y.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{mn as openOverlayTab};
//# sourceMappingURL=embed-overlay-BO23RVR2.js.map
