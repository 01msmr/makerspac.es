import{a as ae}from"./chunk-S5NBMGUI.js";import{h as se,y as I}from"./chunk-66CEXC3A.js";import{a as y}from"./chunk-TDJSPTPS.js";var oe=["added","name","address","link","style","weekly","workshops","events","spaceapi"],H=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function je(e,n){let t=H(n),s=t.kinds[e.k]??e.k,a=t.gender?.[e.k]??"m",o=!1;if(e.k==="workshops"&&e.n){let i="other";try{i=new Intl.PluralRules(n).select(e.n)}catch{}let l=t.workshopForms[i]??t.workshopForms.other;s=`${e.n} ${l}`,e.more&&e.o==="add"&&(s=(t.more[i]??t.more.other).replace("{n}",e.n).replace("{w}",t.more.forms?.[i]??l)),a=i==="one"?"m":"mp",o=!0}if(!e.o)return[{text:s}];let r=t.ops.add?t.ops:t.ops[a];return[{text:s,nowrap:o},{text:` ${r[e.o]??e.o}`}]}function Fe(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function ze(e,n){let[t,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(n,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(t,s-1,1)))}catch{return e}}function He(e,n){let[t,s,a]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(n,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(t,s-1,a)))}catch{return e}}function Ue(e,n=[]){let t=[];for(let s of[...n,...e].sort((a,o)=>o.d.localeCompare(a.d))){let a=s.k==="position"?{...s,k:"address"}:s,o=a.d.slice(0,7),r=t[t.length-1];(!r||r.ym!==o)&&(r={ym:o,days:[]},t.push(r));let i=r.days[r.days.length-1];if((!i||i.d!==a.d)&&(i={d:a.d,rows:[]},r.days.push(i)),a.f){(i.features??=[]).push(a.f);continue}let l=i.rows.find(c=>c.id===a.id);l||(l={id:a.id,items:[]},i.rows.push(l)),l.items.some(c=>c.k===a.k&&c.o===a.o)||l.items.push(a)}for(let s of t)for(let a of s.days)for(let o of a.rows)o.items.sort((r,i)=>oe.indexOf(r.k)-oe.indexOf(i.k));return t}function ie(e,n,{lang:t,locationById:s,onOpen:a,features:o=[]}){e.replaceChildren();let r=n.filter(l=>s.has(l.id)),i=o.map(l=>({d:l.d,f:l[t]??l.en}));if(!r.length&&!i.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:H(t).empty}));return}for(let l of Ue(r,i)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:ze(l.ym,t)}));for(let c of l.days){let m=document.createElement("div");m.className="changes-day-group",e.append(m),m.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:c.d,textContent:He(c.d,t)}));for(let v of c.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),w=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});w.setAttribute("aria-hidden","true"),f.append(w,Object.assign(document.createElement("span"),{textContent:v})),m.append(f)}let u=document.createElement("ol");u.className="changes-list-day";for(let v of c.rows){let f=s.get(v.id),w=document.createElement("li"),$=Fe(f),d=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let g=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});g.setAttribute("aria-hidden","true"),d.append(g)}d.append(f.name),d.addEventListener("click",()=>a(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});v.items.forEach((g,C)=>{C&&b.append(", ");for(let x of je(g,t))x.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:x.text})):b.append(x.text)}),w.append(d,b),u.append(w)}m.append(u)}}}var Y=(e,n)=>y.i18n?.t(e)??n,p=(e,n)=>Y(`addMakerspace.${e}`,n),O=Y,E=(e,n)=>Y(`settings.${e}`,n),q=()=>y.i18n?.get("embedGuide")||{},re=()=>y.i18n?.get("about")||{};var Z=()=>H(y.i18n?.currentLang),Be=()=>[{id:"addspace",icon:"fa-square-plus",short:"add",name:E("moreAdd","add space")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:E("moreEdit","edit space")},{id:"embed",icon:"fa-code",short:"embed",name:E("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:E("moreAbout","about")},{id:"changes",icon:"fa-newspaper",short:Z().tab,name:Z().tab}],ce=()=>`
  <div class="embed-tabs">${Be().map(({id:e,icon:n,short:t,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${n}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${t}</span></button>`).join("")}
  </div>`,le=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${Z().intro}</p>
    <div class="changes-list"></div>
  </div>`;function de(){let e={feat:[],...re()};return`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(n=>`<li>${n}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a> <a href="/${y.i18n?.currentLang==="de"?"de":"en"}/" class="embed-cta-link">${e.list}</a></p>
    </div>`}var pe=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,ue=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,me=[pe,ue];function he(){let e=q(),n=y.i18n?.currentLang||"en";return`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${e.lead}</p>
          <h3 class="embed-h3">${e.previewH}</h3>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-preview embed-preview-440">
            <iframe src="embed.html?id=1&friends=73,187,45,67&noscroll=1&lang=${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-preview embed-preview-640">
            <iframe src="embed.html?id=1&friends=2,45,67&noscroll=1&minimap&lang=${n}" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h3 class="embed-h3">${e.iframeH}</h3>
          <p>${e.iframeP}</p>

          <h4 class="embed-h4">${e.m440}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${I.escapeHtml(pe)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${I.escapeHtml(ue)}</pre>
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
        </div><!-- /embed panel -->`}var B={de:{name:"Germany",center:[51,10]},at:{name:"Austria",center:[47.5,14]},ch:{name:"Switzerland",center:[46.8,8.2]},fr:{name:"France",center:[46.5,2]},nl:{name:"Netherlands",center:[52.3,5.3]},be:{name:"Belgium",center:[50.5,4.5]},dk:{name:"Denmark",center:[56,10]},ua:{name:"Ukraine",center:[49,32]}},Me=["de","at","ch"],We=5,Re=["de","en","fr","it"],Ge=["city","town","village","municipality","borough","suburb"],fe=e=>Object.keys(B).find(n=>B[n].name===e),M=e=>[...new Set(e.filter(Boolean))],D=e=>M(e).sort((n,t)=>n.localeCompare(t)),U=(e,n)=>e?.toLowerCase()===n.toLowerCase();async function _(e,n){let t=y.i18n?.getLanguage?.();try{let s=await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({lang:Re.includes(t)?t:"en",...e})}`),a=s.ok?(await s.json()).features||[]:[];return n?a.filter(o=>U(o.properties.countrycode,n)):a}catch{return[]}}function be(e,n){let t=e??B[n]?.center;return t?{lat:String(t[0]),lon:String(t[1])}:{}}async function V(e,n,t=1){if(!Me.includes(e))return null;let s=a=>fetch(`https://openplzapi.org/${e}/Localities?${new URLSearchParams({...n,...a>1&&{page:String(a)}})}`);try{let a=await s(1);if(!a.ok)return null;let o=await a.json();if(!Array.isArray(o))return[];let r=Math.min(Number(a.headers.get("x-total-pages"))||1,t);for(let i=2;i<=r;i++){let l=await s(i).catch(()=>null);if(!l)break;l.ok&&o.push(...await l.json())}return o}catch{return null}}async function ye(e,{country:n,pin:t}){let s=await _({q:e,limit:"50",...be(t,n)},n);return D(s.map(a=>a.properties).filter(a=>a.osm_key==="place"&&Ge.includes(a.osm_value)).map(a=>a.name))}async function ve(e,n){let t=await V(n,{name:e,pageSize:"50"},We);if(t)return D(t.filter(i=>U(i.name,e)).map(i=>i.postalCode));let s=({properties:i})=>[i.city,i.name,i.town,i.village].some(l=>U(l,e)),a=await _({q:e,limit:"150"},n),o=M(a.filter(s).map(i=>i.properties.postcode)),r=a.find(({properties:i})=>i.osm_key==="place"&&[i.name,i.town,i.village].some(l=>U(l,e)))??a[0];if(o.length&&r?.geometry?.coordinates){let[i,l]=r.geometry.coordinates,c=o[0].slice(0,3),m=await _({q:c,limit:"50",lat:String(l),lon:String(i)},n);o.push(...m.filter(s).map(u=>u.properties.postcode).filter(u=>u?.startsWith(c)))}return D(o)}async function we(e,n){let t=(await V(n,{postalCode:e,pageSize:"50"}))?.map(s=>s.postalCode)??(await _({q:e,limit:"20"},n)).map(s=>s.properties.postcode);return D(t.filter(s=>s?.startsWith(e)))}async function ge(e,n){return M((await V(n,{postalCode:e,pageSize:"5"}))?.map(t=>t.name)??(await _({q:e,limit:"10"},n)).map(t=>t.properties.city||t.properties.name))}async function ke(e,{city:n,postcode:t,country:s,pin:a}){let o=await _({q:e,limit:"50",osm_tag:"highway",...be(a,s)},s);return D(o.map(r=>r.properties).filter(r=>(!t||r.postcode===t)&&(a||!n||!r.city||r.city.toLowerCase().includes(n.toLowerCase()))).map(r=>r.name))}async function $e({street:e,number:n,city:t,country:s}){let a=await _({q:[n,e,t].filter(Boolean).join(" "),limit:"5"},s);return M(a.map(o=>o.properties.postcode))}async function xe(e){let[n]=await _({q:e,limit:"1"});if(!n)return null;let[t,s]=n.geometry.coordinates;return[s,t]}async function Ee([e,n]){try{let t=await fetch(`https://photon.komoot.io/reverse?lon=${n}&lat=${e}`),s=t.ok?(await t.json()).features?.[0]?.properties:null;return s?{street:s.street,number:s.housenumber,postcode:s.postcode,city:s.city||s.town||s.village||s.municipality,country:B[s.countrycode?.toLowerCase()]?.name??"other"}:null}catch{return null}}function T(e,n){let t;return Object.assign((...a)=>{clearTimeout(t),t=setTimeout(()=>e(...a),n)},{cancel:()=>clearTimeout(t)})}var N=class{constructor(n){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=t=>{},n.parentElement.style.position="relative",n.parentElement.appendChild(this.el),n.addEventListener("keydown",t=>this.onKey(t)),n.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(n,t){this.active=-1,this.onSelect=t,this.el.replaceChildren(...n.map(s=>{let a=document.createElement("div");return a.className="addspace-street-item",a.textContent=s,a.addEventListener("mousedown",o=>{o.preventDefault(),this.select(s)}),a})),this.el.hidden=!n.length}select(n){this.onSelect(n),this.hide()}onKey(n){if(this.el.hidden)return;let t=[...this.el.children];if(n.key==="Enter"&&this.active>=0)return n.preventDefault(),this.select(t[this.active].textContent);n.key!=="ArrowDown"&&n.key!=="ArrowUp"||(n.preventDefault(),this.active=n.key==="ArrowDown"?Math.min(this.active+1,t.length-1):Math.max(this.active-1,-1),t.forEach((s,a)=>s.classList.toggle("is-active",a===this.active)),t[this.active]?.scrollIntoView({block:"nearest"}))}};function Se(e){let n=h=>e.elements[h],t=n("city"),s=n("plz"),a=n("street_name"),o=n("street_number"),r=new N(t),i=new N(s),l=new N(a),c=h=>h.value.trim(),m=()=>fe(n("country").value),u=()=>{let h=parseFloat(n("lat").value),k=parseFloat(n("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},v=(h,k)=>{h.value="",k?.hide()},f=[];async function w(){let h=c(t);f=h?await ve(h,m()):[],!c(s)&&f.length===1&&(s.value=f[0],i.hide())}let $=h=>i.show(h,k=>{s.value=k,b(),a.focus()}),d=()=>{!c(s)&&f.length>1&&$(f)};async function b(){if(!c(s)||c(t))return;let h=await ge(c(s),m());!c(t)&&h.length===1&&(t.value=h[0])}async function g(){if(!c(t)||!c(a)||c(s))return;let h=await $e({street:c(a),number:c(o),city:c(t),country:m()});c(s)||!h.length||(h.length===1?(s.value=h[0],i.hide()):i.show(h,k=>{s.value=k}))}async function C(h){t.value=h,await w(),!(c(s)||f.length<2)&&(d(),s.focus())}let x=T(async h=>{r.show(await ye(h,{country:m(),pin:u()}),C),w()},300);t.addEventListener("input",()=>{if(c(s)&&(v(s,i),f=[]),v(a,l),v(o),x.cancel(),c(t).length>=2)return x(c(t));r.hide(),w()}),t.addEventListener("blur",()=>w().then(d));let P=T(async h=>$(await we(h,m())),300),ee=T(b,500);s.addEventListener("input",()=>{v(t,r),v(a,l),v(o),i.hide(),P.cancel(),ee();let h=c(s);if(h.length<2)return;let k=f.filter(K=>K.startsWith(h));k.length?$(k):P(h)}),s.addEventListener("focus",d),s.addEventListener("blur",()=>{P.cancel(),ee.cancel(),b()});let te=T(async h=>{if(!c(t)&&!c(s))return l.hide();let k=await ke(h,{city:c(t),postcode:c(s),country:m(),pin:u()});l.show(k,K=>{a.value=K,g(),o.focus()})},300);a.addEventListener("input",()=>{te.cancel(),c(a)?te(c(a)):l.hide()});let ne=T(g,500);o.addEventListener("input",()=>ne()),o.addEventListener("blur",()=>{ne.cancel(),g()})}var Le=[48.5,10.5],Ce=5,_e=["city","plz","street_name","street_number"];function Ke(e){let n=document.createElement("div");n.className="addspace-map-addr";let t=document.createElement("span");t.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),n.append(t,s),e.appendChild(n),L.DomEvent.disableClickPropagation(n),{button:s,hide:()=>n.classList.remove("is-visible"),markUsed:()=>n.classList.add("is-used"),show({street:a,number:o,postcode:r,city:i}){let l=(...c)=>c.filter(Boolean).join(" ");t.textContent=[l(a,o),l(r,i)].filter(Boolean).join(", "),n.classList.add("is-visible"),n.classList.remove("is-used")}}}function Ye(e,{street:n,number:t,postcode:s,city:a,country:o}){let[,r,i]=t?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],l={city:a,plz:s,street_name:n,street_number:r??t,street_ext:i?.trim()??"",country:o};for(let[c,m]of Object.entries(l))m!=null&&(e.elements[c].value=m)}function Te(e){let n=e.querySelector(".addspace-map-preview");if(!n||!window.L)return null;let t=d=>e.elements[d],s=t("lat"),a=t("long"),o=L.map(n,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(Le,Ce);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(o);let r=Ke(n),i=null,l=null,c=!1;function m(){let d=parseFloat(s.value),b=parseFloat(a.value);return Math.abs(d)<=90&&Math.abs(b)<=180?[d,b]:null}function u(d,b){s.value=d.toFixed(7),a.value=b.toFixed(7)}function v(d){i??=L.marker(d).addTo(o),i.setLatLng(d),o.setView(d,o.getZoom()<12?14:o.getZoom())}async function f(){let d=m();if(!d)return i?.remove(),i=l=null,o.setView(Le,Ce),r.hide();v(d),l=await Ee(d),l?r.show(l):r.hide()}async function w(){let[d,b,g,C]=_e.map(P=>t(P).value.trim());if(c||!d)return;let x=await xe([C,g,b,d].filter(Boolean).join(" "));x&&(u(...x),v(x),l=null,r.hide())}r.button.addEventListener("mousedown",()=>{c=!0}),r.button.addEventListener("click",()=>{l&&(Ye(e,l),r.markUsed(),setTimeout(()=>{c=!1},200))}),o.on("click",d=>{u(d.latlng.lat,d.latlng.lng),f()});let $=(d,b,g)=>{let C=T(b,g);d.addEventListener("input",()=>C()),d.addEventListener("blur",()=>{C.cancel(),b()})};for(let d of[s,a])$(d,f,400);for(let d of _e)$(t(d),w,700);return requestAnimationFrame(()=>{o.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>o.invalidateSize())}}var j=Object.entries(se).map(([e,{label:n}])=>[n,e]),Ze=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],Ve={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},Xe=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],W=()=>`<span class="embed-pill embed-pill-required">${p("required","required")}</span>`,X=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,F=(e,n="")=>`<h3 class="embed-h3">${e} ${n}</h3>`,S=(e,n="",t="")=>`<label class="addspace-label"${t?` for="space-${t}"`:""}>${e} ${n}</label>`,J=e=>e.map(([n,t])=>`<option value="${n}">${t}</option>`).join(""),A=(e,n,t="")=>`
  ${S(n,W(),e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${t}>`,Je=()=>`
  ${F(p("sectionSpaceInfo","Space info"))}
  ${A("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${S(O("filter.style","Style"),W(),"style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${J(Object.entries(Ve).map(([e,n])=>[e,O(`style.${n}`,e)]))}</select>
  ${S(p("labelWebsite","Website"),W(),"url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${A("url_text",p("labelLinkText","Link display text"))}`,Qe=()=>`
  ${F(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${S(O("filter.country","Country"),W(),"country")}
      <select id="space-country" name="country" class="addspace-input">${J([...Ze.map(e=>[e,O(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
    </div>
    <div>${A("city",p("labelCity","City"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${A("plz",p("labelPostalCode","Postal code"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${A("street_name",p("labelStreet","Street"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${A("street_number",p("labelStreetNo","Street no."),'autocomplete="off"')}</div>
    <div>
      ${S(p("labelAddressAddition","Address addition"),"","street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${A("lat",p("labelLatitude","Latitude"))}</div>
    <div>${A("long",p("labelLongitude","Longitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,et=()=>`
  ${F(O("filter.workshops","Workshops"),X())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${j.map(([e,n])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${O(`workshops.${n}`,e)}
      </label>`).join("")}
  </div>`,tt=()=>`
  ${F(p("sectionMeeting","Regular meeting"),X())}
  <div class="addspace-row">
    <div>
      ${S(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${J([["",p("weekdayNone","\u2014 none \u2014")],...Xe.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${S(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,nt=()=>`
  ${F(p("sectionOnline","Online presence"),X())}
  ${S(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(p("labelEventsUrl","Event calendar URL"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">`,Ae=()=>`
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
      ${Je()}
      ${Qe()}
      ${et()}
      ${tt()}
      ${nt()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Submit to maintainers")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Oe="01msmr/makerspac.es",st=3e3;function at(e,{space:n,workshopsAvailable:t,snapshot:s}){let a=m=>(e.elements[m]?.value||"").trim(),o=[...e.querySelectorAll('input[name="workshop"]:checked')].map(m=>m.value),r=!!n&&!!s,i=(m,u)=>{let v=a(u);if(r){let f=s[u]??"";return v===f?null:`### ${m}

~~${f||"_empty_"}~~ \u2192 **${v||"_empty_"}**`}return`### ${m}

${v||"_No response_"}`},l=null;if(t){let m=o.sort().join(",")!==s?._workshops;(!r||m)&&(l=j.map(([u])=>`- [${o.includes(u)?"x":" "}] ${u}`).join(`
`))}else r||(l="_No response_");let c=[n?`### Existing ID

${n.ID}`:null,i("Name","name"),i("Country","country"),i("City","city"),i("Postal code","plz"),i("Street","street_name"),i("Street number","street_number"),i("Address addition","street_ext"),i("Latitude","lat"),i("Longitude","long"),i("Style","style"),l&&`### Workshop types (optional)

${l}`,r?null:`### Workshops submitted

${t?"yes":"no"}`,i("Website (URL)","url"),i("Link display text","url_text"),i("Weekly open day (optional)","weekly_weekday"),i("Weekly open time (optional)","weekly_time"),i("SpaceAPI Endpoint (optional)","spaceapi"),i("Event calendar URL (optional)","events_url")].filter(Boolean);return r&&c.length===1&&c.push("_No changes detected._"),c.join(`

`)}function ot(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function it(e,n,t,s=fetch){let a=await s(`https://api.github.com/repos/${Oe}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:n,body:t})});if(!a.ok)throw new Error(`GitHub ${a.status}`);let o=await a.json();if(!o?.number||!/^https:\/\/github\.com\//.test(o.html_url||""))throw new Error("unerwartete Antwort");return o}function rt(e,n,t){if(!n&&Date.now()-t<st)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...n?[]:["style"]].filter(a=>!e.elements[a].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):null}async function Pe(e,n,t){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),a=e.querySelector(".addspace-submit-btn"),o=!!n.space,r=rt(e,o,t);if(r){s.textContent=r;return}let i=e.elements.name.value.trim(),l=o?`update makerspace: ${i} (ID ${n.space.ID})`:`neuer Makerspace: ${i}`,c=at(e,n),m=o?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),u=ot();if(u){a.disabled=!0;try{let f=await it(u,l,c),w=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${m} \u2014 Issue `,w);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{a.disabled=!1}}let v=`https://github.com/${Oe}/issues/new?title=${encodeURIComponent(l)}&body=${encodeURIComponent(c)}`;window.open(v,"_blank","noopener")?s.textContent=`\u2705 ${m} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:v,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var G=e=>e?.plz?I.zfill(e.plz,e.country):"",qe=({ID:e,name:n,loc:t})=>`ID ${e} - ${n} - ${[G(t),t?.city].filter(Boolean).join(" ")}`;function R(e){let n=y.locationById?[...y.locationById.values()]:[],t=e.trim().toLowerCase();if(!t)return n.sort((a,o)=>(a.name||"").localeCompare(o.name||""));if(/^\d+$/.test(t)){let a=o=>String(o.ID)===t?0:String(o.ID).includes(t)?1:G(o.loc).startsWith(t)?2:3;return n.filter(o=>a(o)<3).sort((o,r)=>a(o)-a(r)||o.ID-r.ID)}let s=t.split(/\s+/);return n.filter(a=>{let o=`${a.name||""} ${a.loc?.city||""} ${G(a.loc)}`.toLowerCase();return s.every(r=>o.includes(r))})}var Q=class{constructor(n,t){this.el=n,this.onChoose=t,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(n){this.spaces=n,this.active=-1,this.el.replaceChildren(...n.map(t=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:qe(t)});return s.addEventListener("mousedown",a=>{a.preventDefault(),this.onChoose(t)}),s})),this.el.hidden=!n.length}move(n){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+n)),[...this.el.children].forEach((t,s)=>t.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Ie;async function ct(){return Ie??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Ie}function De(e,n){for(let[t,s]of Object.entries(n))s!=null&&s!==""&&(e.elements[t].value=s)}function lt(e,{name:n,style:t,loc:s,link:a}){De(e,{name:n,style:t,city:s?.city,plz:G(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:a?.url,url_text:a?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function dt(e,{workshops:n=[],weekly:t,spaceapi:s,events:a}){let o=new Set(j.filter(([,r])=>n.includes(r)).map(([r])=>r));e.querySelectorAll('input[name="workshop"]').forEach(r=>{r.checked=o.has(r.value)}),De(e,{weekly_weekday:ae[t?.weekday],weekly_time:t?.time,spaceapi:s?.endpoint,events_url:a})}function pt(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(t=>[t,e.elements[t].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(t=>t.value).sort().join(",")}}function Ne(e){let n=d=>e.querySelector(d),t=n(".addspace-form"),s=n(".addspace-intro"),a=n(".addspace-lookup"),o=n(".addspace-lookup-input"),r=n(".addspace-submit-btn"),i=n(".addspace-enrich-warning"),l=Date.now(),c,m=(d=null)=>{c={space:d,workshopsAvailable:!0,snapshot:null}};m();let u=new Q(n(".addspace-lookup-results"),d=>{w(d),o.focus({preventScroll:!0}),o.select()}),v=Te(t);Se(t);function f(){t.hidden=!1,v?.invalidate(),t.reset()}async function w(d){m(d),o.value=qe(d),u.hide(),f(),requestAnimationFrame(()=>t.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),lt(t,d),r.textContent=p("submitCorrectionBtn","Submit correction");let b=c,g=await ct();c===b&&(c.workshopsAvailable=!!g,i.hidden=!!g,g&&(dt(t,g[d.ID]??{}),c.snapshot=pt(t)))}function $(d,{focus:b=!0}={}){if(s.textContent=d?p("editIntro","Pick an existing makerspace and change its details. A maintainer will review and publish the change."):p("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it."),a.hidden=!d,d){t.hidden=!0,b&&requestAnimationFrame(()=>o.focus());return}m(),o.value="",u.hide(),i.hidden=!0,r.textContent=p("submitBtn","Submit to maintainers"),f()}return o.addEventListener("input",()=>{c.space&&(m(),t.hidden=!0),u.show(R(o.value))}),o.addEventListener("click",()=>{c.space&&o.select(),u.show(R(c.space?"":o.value))}),o.addEventListener("focus",()=>{o.select(),u.show(R(""))}),o.addEventListener("blur",()=>setTimeout(()=>u.hide(),150)),o.addEventListener("keydown",d=>{d.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[d.key];b?(d.preventDefault(),b>0&&u.el.hidden&&u.show(R("")),u.el.hidden||u.move(b)):d.key==="Enter"&&u.active>=0&&(d.preventDefault(),u.onChoose(u.spaces[u.active]))}),t.addEventListener("submit",d=>{d.preventDefault(),Pe(t,c,l)}),{setEditMode:$,chooseSpace:w}}var ut={editspace:"addspace"};function ln(e,{editId:n=null}={}){let t=document.querySelector(".embed-overlay");if(t&&n==null){t.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}t&&z(),mt(e,n)}function z(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function mt(e,n){let t=document.createElement("div");t.className="map-backdrop embed-backdrop",t.style.zIndex="99999",document.body.appendChild(t),requestAnimationFrame(()=>t.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",E("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${E("moreTitle","more on makerspac.es")}</h2>
          ${ce()}
        </div>
        <button class="embed-close-btn" aria-label="${E("close","close")}"><i class="fas fa-times"></i></button>
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${Ae()}
        ${he()}
        ${de()}
        ${le()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",i=>{i.target===s&&z()}),s.querySelector(".embed-close-btn").addEventListener("click",z),ft(s),yt(s),wt(s);let a=Ne(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),o=vt(s,a),r=n==null?null:y.locationById?.get(n);r?(o("editspace",{focus:!1}),a.chooseSpace(r)):o(e)}var ht='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function ft(e){let n=t=>{if(!e.isConnected){document.removeEventListener("keydown",n,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||t.key==="Escape"||t.key==="Tab")&&t.stopImmediatePropagation(),t.key==="Escape"&&z(),t.key==="Tab"&&bt(e,t)};document.addEventListener("keydown",n,!0)}function bt(e,n){let t=[...e.querySelectorAll(ht)].filter(o=>o.offsetParent!==null),[s,a]=[t[0],t.at(-1)];document.activeElement!==(n.shiftKey?s:a)&&e.contains(document.activeElement)||(n.preventDefault(),(n.shiftKey?a:s)?.focus())}function yt(e){let n=e.querySelector(".embed-modal-header"),t=e.querySelector(".embed-modal-scroll");t.addEventListener("scroll",()=>n.classList.toggle("scrolled",t.scrollTop>=100),{passive:!0}),n.addEventListener("wheel",s=>{t.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function vt(e,n){let t=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],a=!1;function o(r,{focus:i=!0}={}){let l=ut[r]||r;t.forEach(c=>c.classList.toggle("active",c.dataset.tab===r)),s.forEach(c=>{c.hidden=c.dataset.tab!==l}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),l==="addspace"&&n.setEditMode(r==="editspace",{focus:i}),r==="changes"&&!a&&(a=!0,gt(e.querySelector(".changes-list")))}return t.forEach(r=>r.addEventListener("click",()=>o(r.dataset.tab))),o}function wt(e){e.querySelectorAll(".embed-copy-btn").forEach((n,t)=>n.addEventListener("click",()=>{navigator.clipboard.writeText(me[t]),n.textContent=q().copied,setTimeout(()=>{n.textContent=q().copy},2500)}))}async function gt(e){let n=await fetch("./data/changes.json").then(async t=>t.ok?await t.json():null).catch(()=>null);ie(e,n?.entries??[],{features:n?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:kt})}function kt(e){z(),y.searchHeader?.handleItemClick(e);let n=y.markerById.get(e.ID);if(!n)return;let t=()=>{n.isPopupOpen()||(n._openedByItemClick=!0,n.openPopup()),y.mapUtils?.setStickyPopup?.(n)};setTimeout(()=>{let s=y.clusterGroup;n._map||n._icon||!s?.zoomToShowLayer?t():s.zoomToShowLayer(n,t)},500)}export{ln as openOverlayTab};
//# sourceMappingURL=embed-overlay-RJWANAH5.js.map
