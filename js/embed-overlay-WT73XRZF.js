import{a as Q,b as ee,c as te,d as ne,e as se,f as ae,g as oe,h as ie,i as re}from"./chunk-U6234TTO.js";import{a as X}from"./chunk-S5NBMGUI.js";import{h as J,y as I}from"./chunk-724EMGBP.js";import{a as ce}from"./chunk-LGYCSCDF.js";import{a as y}from"./chunk-TDJSPTPS.js";var le=["added","name","address","link","style","weekly","workshops","events","spaceapi"],F=e=>y.i18n?.get("changes",e)||y.i18n?.get("changes","en");function Oe(e,n){let t=F(n),s=t.kinds[e.k]??e.k,a=t.gender?.[e.k]??"m",o=!1;if(e.k==="workshops"&&e.n){let c="other";try{c=new Intl.PluralRules(n).select(e.n)}catch{}let d=t.workshopForms[c]??t.workshopForms.other;s=`${e.n} ${d}`,e.more&&e.o==="add"&&(s=(t.more[c]??t.more.other).replace("{n}",e.n).replace("{w}",t.more.forms?.[c]??d)),a=c==="one"?"m":"mp",o=!0}if(!e.o)return[{text:s}];let r=t.ops.add?t.ops:t.ops[a];return[{text:s,nowrap:o},{text:` ${r[e.o]??e.o}`}]}function Ie(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function De(e,n){let[t,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(n,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(t,s-1,1)))}catch{return e}}function Pe(e,n){let[t,s,a]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(n,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(t,s-1,a)))}catch{return e}}function qe(e,n=[]){let t=[];for(let s of[...n,...e].sort((a,o)=>o.d.localeCompare(a.d))){let a=s.k==="position"?{...s,k:"address"}:s,o=a.d.slice(0,7),r=t[t.length-1];(!r||r.ym!==o)&&(r={ym:o,days:[]},t.push(r));let c=r.days[r.days.length-1];if((!c||c.d!==a.d)&&(c={d:a.d,rows:[]},r.days.push(c)),a.f){(c.features??=[]).push(a.f);continue}let d=c.rows.find(i=>i.id===a.id);d||(d={id:a.id,items:[]},c.rows.push(d)),d.items.some(i=>i.k===a.k&&i.o===a.o)||d.items.push(a)}for(let s of t)for(let a of s.days)for(let o of a.rows)o.items.sort((r,c)=>le.indexOf(r.k)-le.indexOf(c.k));return t}function de(e,n,{lang:t,locationById:s,onOpen:a,features:o=[]}){e.replaceChildren();let r=n.filter(d=>s.has(d.id)),c=o.map(d=>({d:d.d,f:d[t]??d.en}));if(!r.length&&!c.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:F(t).empty}));return}for(let d of qe(r,c)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:De(d.ym,t)}));for(let i of d.days){let u=document.createElement("div");u.className="changes-day-group",e.append(u),u.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:i.d,textContent:Pe(i.d,t)}));for(let v of i.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),w=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});w.setAttribute("aria-hidden","true"),f.append(w,Object.assign(document.createElement("span"),{textContent:v})),u.append(f)}let m=document.createElement("ol");m.className="changes-list-day";for(let v of i.rows){let f=s.get(v.id),w=document.createElement("li"),$=Ie(f),l=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let g=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});g.setAttribute("aria-hidden","true"),l.append(g)}l.append(f.name),l.addEventListener("click",()=>a(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});v.items.forEach((g,C)=>{C&&b.append(", ");for(let x of Oe(g,t))x.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:x.text})):b.append(x.text)}),w.append(l,b),m.append(w)}u.append(m)}}}var M=(e,n)=>y.i18n?.t(e)??n,p=(e,n)=>M(`addMakerspace.${e}`,n),A=M,E=(e,n)=>M(`settings.${e}`,n),D=()=>y.i18n?.get("embedGuide")||{},pe=()=>y.i18n?.get("about")||{};var W=()=>F(y.i18n?.currentLang),Ne=()=>[{id:"changes",icon:"fa-newspaper",short:W().tab,name:W().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:E("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:E("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:E("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:E("moreAbout","about")}],ue=()=>`
  <div class="embed-tabs">${Ne().map(({id:e,icon:n,short:t,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${n}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${t}</span></button>`).join("")}
  </div>`,me=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${W().intro}</p>
    <div class="changes-list"></div>
  </div>`;function he(){let e={feat:[],...pe()};return`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(n=>`<li>${n}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a> <a href="/${y.i18n?.currentLang==="de"?"de":"en"}/" class="embed-cta-link">${e.list}</a></p>
    </div>`}var fe=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,be=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`,ve=[fe,be];function ye(){let e=D(),n=y.i18n?.currentLang||"en";return`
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
            <pre class="embed-snippet">${I.escapeHtml(fe)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${I.escapeHtml(be)}</pre>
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
        </div><!-- /embed panel -->`}function _(e,n){let t;return Object.assign((...a)=>{clearTimeout(t),t=setTimeout(()=>e(...a),n)},{cancel:()=>clearTimeout(t)})}var P=class{constructor(n){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=t=>{},n.parentElement.style.position="relative",n.parentElement.appendChild(this.el),n.addEventListener("keydown",t=>this.onKey(t)),n.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(n,t){this.active=-1,this.onSelect=t,this.el.replaceChildren(...n.map(s=>{let a=document.createElement("div");return a.className="addspace-street-item",a.textContent=s,a.addEventListener("mousedown",o=>{o.preventDefault(),this.select(s)}),a})),this.el.hidden=!n.length}select(n){this.onSelect(n),this.hide()}onKey(n){if(this.el.hidden)return;let t=[...this.el.children];if(n.key==="Enter"&&this.active>=0)return n.preventDefault(),this.select(t[this.active].textContent);n.key!=="ArrowDown"&&n.key!=="ArrowUp"||(n.preventDefault(),this.active=n.key==="ArrowDown"?Math.min(this.active+1,t.length-1):Math.max(this.active-1,-1),t.forEach((s,a)=>s.classList.toggle("is-active",a===this.active)),t[this.active]?.scrollIntoView({block:"nearest"}))}};function we(e){let n=h=>e.elements[h],t=n("city"),s=n("plz"),a=n("street_name"),o=n("street_number"),r=new P(t),c=new P(s),d=new P(a),i=h=>h.value.trim(),u=()=>Q(n("country").value),m=()=>{let h=parseFloat(n("lat").value),k=parseFloat(n("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},v=(h,k)=>{h.value="",k?.hide()},f=[];async function w(){let h=i(t);f=h?await te(h,u()):[],!i(s)&&f.length===1&&(s.value=f[0],c.hide())}let $=h=>c.show(h,k=>{s.value=k,b(),a.focus()}),l=()=>{!i(s)&&f.length>1&&$(f)};async function b(){if(!i(s)||i(t))return;let h=await se(i(s),u());!i(t)&&h.length===1&&(t.value=h[0])}async function g(){if(!i(t)||!i(a)||i(s))return;let h=await oe({street:i(a),number:i(o),city:i(t),country:u()});i(s)||!h.length||(h.length===1?(s.value=h[0],c.hide()):c.show(h,k=>{s.value=k}))}async function C(h){t.value=h,await w(),!(i(s)||f.length<2)&&(l(),s.focus())}let x=_(async h=>{r.show(await ee(h,{country:u(),pin:m()}),C),w()},300);t.addEventListener("input",()=>{if(i(s)&&(v(s,c),f=[]),v(a,d),v(o),x.cancel(),i(t).length>=2)return x(i(t));r.hide(),w()}),t.addEventListener("blur",()=>w().then(l));let O=_(async h=>$(await ne(h,u())),300),Y=_(b,500);s.addEventListener("input",()=>{v(t,r),v(a,d),v(o),c.hide(),O.cancel(),Y();let h=i(s);if(h.length<2)return;let k=f.filter(U=>U.startsWith(h));k.length?$(k):O(h)}),s.addEventListener("focus",l),s.addEventListener("blur",()=>{O.cancel(),Y.cancel(),b()});let V=_(async h=>{if(!i(t)&&!i(s))return d.hide();let k=await ae(h,{city:i(t),postcode:i(s),country:u(),pin:m()});d.show(k,U=>{a.value=U,g(),o.focus()})},300);a.addEventListener("input",()=>{V.cancel(),i(a)?V(i(a)):d.hide()});let Z=_(g,500);o.addEventListener("input",()=>Z()),o.addEventListener("blur",()=>{Z.cancel(),g()})}var ge=[48.5,10.5],ke=5,$e=["city","plz","street_name","street_number"];function je(e){let n=document.createElement("div");n.className="addspace-map-addr";let t=document.createElement("span");t.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),n.append(t,s),e.appendChild(n),L.DomEvent.disableClickPropagation(n),{button:s,hide:()=>n.classList.remove("is-visible"),markUsed:()=>n.classList.add("is-used"),show({street:a,number:o,postcode:r,city:c}){let d=(...i)=>i.filter(Boolean).join(" ");t.textContent=[d(a,o),d(r,c)].filter(Boolean).join(", "),n.classList.add("is-visible"),n.classList.remove("is-used")}}}function Fe(e,{street:n,number:t,postcode:s,city:a,country:o}){let[,r,c]=t?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],d={city:a,plz:s,street_name:n,street_number:r??t,street_ext:c?.trim()??"",country:o};for(let[i,u]of Object.entries(d))u!=null&&(e.elements[i].value=u)}function xe(e){let n=e.querySelector(".addspace-map-preview");if(!n||!window.L)return null;let t=l=>e.elements[l],s=t("lat"),a=t("long"),o=L.map(n,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(ge,ke);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(o);let r=je(n),c=null,d=null,i=!1;function u(){let l=parseFloat(s.value),b=parseFloat(a.value);return Math.abs(l)<=90&&Math.abs(b)<=180?[l,b]:null}function m(l,b){s.value=l.toFixed(7),a.value=b.toFixed(7)}function v(l){c??=L.marker(l).addTo(o),c.setLatLng(l),o.setView(l,o.getZoom()<12?14:o.getZoom())}async function f(){let l=u();if(!l)return c?.remove(),c=d=null,o.setView(ge,ke),r.hide();v(l),d=await re(l),d?r.show(d):r.hide()}async function w(){let[l,b,g,C]=$e.map(O=>t(O).value.trim());if(i||!l)return;let x=await ie([C,g,b,l].filter(Boolean).join(" "));x&&(m(...x),v(x),d=null,r.hide())}r.button.addEventListener("mousedown",()=>{i=!0}),r.button.addEventListener("click",()=>{d&&(Fe(e,d),r.markUsed(),setTimeout(()=>{i=!1},200))}),o.on("click",l=>{m(l.latlng.lat,l.latlng.lng),f()});let $=(l,b,g)=>{let C=_(b,g);l.addEventListener("input",()=>C()),l.addEventListener("blur",()=>{C.cancel(),b()})};for(let l of[s,a])$(l,f,400);for(let l of $e)$(t(l),w,700);return requestAnimationFrame(()=>{o.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>o.invalidateSize())}}var q=Object.entries(J).map(([e,{label:n}])=>[n,e]),He=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],ze={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},Be=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],H=()=>`<span class="embed-pill embed-pill-required">${p("required","required")}</span>`,R=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,N=(e,n="")=>`<h3 class="embed-h3">${e} ${n}</h3>`,S=(e,n="",t="")=>`<label class="addspace-label"${t?` for="space-${t}"`:""}>${e} ${n}</label>`,K=e=>e.map(([n,t])=>`<option value="${n}">${t}</option>`).join(""),T=(e,n,t="")=>`
  ${S(n,H(),e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${t}>`,Ue=()=>`
  ${N(p("sectionSpaceInfo","Space info"))}
  ${T("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${S(A("filter.style","Style"),H(),"style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${K(Object.entries(ze).map(([e,n])=>[e,A(`style.${n}`,e)]))}</select>
  ${S(p("labelWebsite","Website"),H(),"url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${T("url_text",p("labelLinkText","Link display text"))}`,Me=()=>`
  ${N(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${S(A("filter.country","Country"),H(),"country")}
      <select id="space-country" name="country" class="addspace-input">${K([...He.map(e=>[e,A(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
    </div>
    <div>${T("city",p("labelCity","City"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${T("plz",p("labelPostalCode","Postal code"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${T("street_name",p("labelStreet","Street"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${T("street_number",p("labelStreetNo","Street no."),'autocomplete="off"')}</div>
    <div>
      ${S(p("labelAddressAddition","Address addition"),"","street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${T("lat",p("labelLatitude","Latitude"))}</div>
    <div>${T("long",p("labelLongitude","Longitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,We=()=>`
  ${N(A("filter.workshops","Workshops"),R())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${q.map(([e,n])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${A(`workshops.${n}`,e)}
      </label>`).join("")}
  </div>`,Re=()=>`
  ${N(p("sectionMeeting","Regular meetup"),R())}
  <div class="addspace-row">
    <div>
      ${S(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${K([["",p("weekdayNone","\u2014 none \u2014")],...Be.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${S(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,Ke=()=>`
  ${N(p("sectionOnline","Online presence"),R())}
  ${S(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${S(p("labelEventsUrl","Event calendar URL"),"","events_url")}
  <input type="url" id="space-events_url" name="events_url" class="addspace-input" placeholder="https://">`,Ee=()=>`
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
      ${Ue()}
      ${Me()}
      ${We()}
      ${Re()}
      ${Ke()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Submit to maintainers")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Se="01msmr/makerspac.es",Ge=3e3;function Ye(e,{space:n,workshopsAvailable:t,snapshot:s}){let a=u=>(e.elements[u]?.value||"").trim(),o=[...e.querySelectorAll('input[name="workshop"]:checked')].map(u=>u.value),r=!!n&&!!s,c=(u,m)=>{let v=a(m);if(r){let f=s[m]??"";return v===f?null:`### ${u}

~~${f||"_empty_"}~~ \u2192 **${v||"_empty_"}**`}return`### ${u}

${v||"_No response_"}`},d=null;if(t){let u=o.sort().join(",")!==s?._workshops;(!r||u)&&(d=q.map(([m])=>`- [${o.includes(m)?"x":" "}] ${m}`).join(`
`))}else r||(d="_No response_");let i=[n?`### Existing ID

${n.ID}`:null,c("Name","name"),c("Country","country"),c("City","city"),c("Postal code","plz"),c("Street","street_name"),c("Street number","street_number"),c("Address addition","street_ext"),c("Latitude","lat"),c("Longitude","long"),c("Style","style"),d&&`### Workshop types (optional)

${d}`,r?null:`### Workshops submitted

${t?"yes":"no"}`,c("Website (URL)","url"),c("Link display text","url_text"),c("Weekly open day (optional)","weekly_weekday"),c("Weekly open time (optional)","weekly_time"),c("SpaceAPI Endpoint (optional)","spaceapi"),c("Event calendar URL (optional)","events_url")].filter(Boolean);return r&&i.length===1&&i.push("_No changes detected._"),i.join(`

`)}function Ve(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function Ze(e,n,t,s=fetch){let a=await s(`https://api.github.com/repos/${Se}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:n,body:t})});if(!a.ok)throw new Error(`GitHub ${a.status}`);let o=await a.json();if(!o?.number||!/^https:\/\/github\.com\//.test(o.html_url||""))throw new Error("unerwartete Antwort");return o}function Je(e,n,t){if(!n&&Date.now()-t<Ge)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...n?[]:["style"]].filter(a=>!e.elements[a].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):null}async function Le(e,n,t){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),a=e.querySelector(".addspace-submit-btn"),o=!!n.space,r=Je(e,o,t);if(r){s.textContent=r;return}let c=e.elements.name.value.trim(),d=o?`update makerspace: ${c} (ID ${n.space.ID})`:`neuer Makerspace: ${c}`,i=Ye(e,n),u=o?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),m=Ve();if(m){a.disabled=!0;try{let f=await Ze(m,d,i),w=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${u} \u2014 Issue `,w);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{a.disabled=!1}}let v=`https://github.com/${Se}/issues/new?title=${encodeURIComponent(d)}&body=${encodeURIComponent(i)}`;window.open(v,"_blank","noopener")?s.textContent=`\u2705 ${u} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:v,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var B=e=>e?.plz?I.zfill(e.plz,e.country):"",_e=({ID:e,name:n,loc:t})=>`ID ${e} - ${n} - ${[B(t),t?.city].filter(Boolean).join(" ")}`;function z(e){let n=y.locationById?[...y.locationById.values()]:[],t=e.trim().toLowerCase();if(!t)return n.sort((a,o)=>(a.name||"").localeCompare(o.name||""));if(/^\d+$/.test(t)){let a=o=>String(o.ID)===t?0:String(o.ID).includes(t)?1:B(o.loc).startsWith(t)?2:3;return n.filter(o=>a(o)<3).sort((o,r)=>a(o)-a(r)||o.ID-r.ID)}let s=t.split(/\s+/);return n.filter(a=>{let o=`${a.name||""} ${a.loc?.city||""} ${B(a.loc)}`.toLowerCase();return s.every(r=>o.includes(r))})}var G=class{constructor(n,t){this.el=n,this.onChoose=t,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(n){this.spaces=n,this.active=-1,this.el.replaceChildren(...n.map(t=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:_e(t)});return s.addEventListener("mousedown",a=>{a.preventDefault(),this.onChoose(t)}),s})),this.el.hidden=!n.length}move(n){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+n)),[...this.el.children].forEach((t,s)=>t.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Ce;async function Xe(){return Ce??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Ce}function Te(e,n){for(let[t,s]of Object.entries(n))s!=null&&s!==""&&(e.elements[t].value=s)}function Qe(e,{name:n,style:t,loc:s,link:a}){Te(e,{name:n,style:t,city:s?.city,plz:B(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:a?.url,url_text:a?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function et(e,{workshops:n=[],weekly:t,spaceapi:s,events:a}){let o=new Set(q.filter(([,r])=>n.includes(r)).map(([r])=>r));e.querySelectorAll('input[name="workshop"]').forEach(r=>{r.checked=o.has(r.value)}),Te(e,{weekly_weekday:X[t?.weekday],weekly_time:t?.time,spaceapi:s?.endpoint,events_url:a})}function tt(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(t=>[t,e.elements[t].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(t=>t.value).sort().join(",")}}function Ae(e){let n=l=>e.querySelector(l),t=n(".addspace-form"),s=n(".addspace-intro"),a=n(".addspace-lookup"),o=n(".addspace-lookup-input"),r=n(".addspace-submit-btn"),c=n(".addspace-enrich-warning"),d=Date.now(),i,u=(l=null)=>{i={space:l,workshopsAvailable:!0,snapshot:null}};u();let m=new G(n(".addspace-lookup-results"),l=>{w(l),o.focus({preventScroll:!0}),o.select()}),v=xe(t);we(t);function f(){t.hidden=!1,v?.invalidate(),t.reset()}async function w(l){u(l),o.value=_e(l),m.hide(),f(),requestAnimationFrame(()=>t.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),Qe(t,l),r.textContent=p("submitCorrectionBtn","Submit correction");let b=i,g=await Xe();i===b&&(i.workshopsAvailable=!!g,c.hidden=!!g,g&&(et(t,g[l.ID]??{}),i.snapshot=tt(t)))}function $(l,{focus:b=!0}={}){if(s.textContent=l?p("editIntro","Pick an existing makerspace and change its details. A maintainer will review and publish the change."):p("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it."),a.hidden=!l,l){t.hidden=!0,b&&requestAnimationFrame(()=>o.focus());return}u(),o.value="",m.hide(),c.hidden=!0,r.textContent=p("submitBtn","Submit to maintainers"),f()}return o.addEventListener("input",()=>{i.space&&(u(),t.hidden=!0),m.show(z(o.value))}),o.addEventListener("click",()=>{i.space&&o.select(),m.show(z(i.space?"":o.value))}),o.addEventListener("focus",()=>{o.select(),m.show(z(""))}),o.addEventListener("blur",()=>setTimeout(()=>m.hide(),150)),o.addEventListener("keydown",l=>{l.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[l.key];b?(l.preventDefault(),b>0&&m.el.hidden&&m.show(z("")),m.el.hidden||m.move(b)):l.key==="Enter"&&m.active>=0&&(l.preventDefault(),m.onChoose(m.spaces[m.active]))}),t.addEventListener("submit",l=>{l.preventDefault(),Le(t,i,d)}),{setEditMode:$,chooseSpace:w}}var nt={editspace:"addspace"};function Jt(e,{editId:n=null}={}){let t=document.querySelector(".embed-overlay");if(t&&n==null){t.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}t&&j(),st(e,n)}function j(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function st(e,n){let t=document.createElement("div");t.className="map-backdrop embed-backdrop",t.style.zIndex="99999",document.body.appendChild(t),requestAnimationFrame(()=>t.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",E("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${E("moreTitle","more on makerspac.es")}</h2>
          ${ue()}
        </div>
        ${ce(E("close","close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${Ee()}
        ${ye()}
        ${he()}
        ${me()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",c=>{c.target===s&&j()}),s.querySelector(".embed-close-btn").addEventListener("click",j),ot(s),rt(s),lt(s);let a=Ae(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),o=ct(s,a),r=n==null?null:y.locationById?.get(n);r?(o("editspace",{focus:!1}),a.chooseSpace(r)):o(e)}var at='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function ot(e){let n=t=>{if(!e.isConnected){document.removeEventListener("keydown",n,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||t.key==="Escape"||t.key==="Tab")&&t.stopImmediatePropagation(),t.key==="Escape"&&j(),t.key==="Tab"&&it(e,t)};document.addEventListener("keydown",n,!0)}function it(e,n){let t=[...e.querySelectorAll(at)].filter(o=>o.offsetParent!==null),[s,a]=[t[0],t.at(-1)];document.activeElement!==(n.shiftKey?s:a)&&e.contains(document.activeElement)||(n.preventDefault(),(n.shiftKey?a:s)?.focus())}function rt(e){let n=e.querySelector(".embed-modal-header"),t=e.querySelector(".embed-modal-scroll");t.addEventListener("scroll",()=>n.classList.toggle("scrolled",t.scrollTop>=100),{passive:!0}),n.addEventListener("wheel",s=>{t.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function ct(e,n){let t=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],a=!1;function o(r,{focus:c=!0}={}){let d=nt[r]||r;t.forEach(i=>i.classList.toggle("active",i.dataset.tab===r)),s.forEach(i=>{i.hidden=i.dataset.tab!==d}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),d==="addspace"&&n.setEditMode(r==="editspace",{focus:c}),r==="changes"&&!a&&(a=!0,dt(e.querySelector(".changes-list")))}return t.forEach(r=>r.addEventListener("click",()=>o(r.dataset.tab))),o}function lt(e){e.querySelectorAll(".embed-copy-btn").forEach((n,t)=>n.addEventListener("click",()=>{navigator.clipboard.writeText(ve[t]),n.textContent=D().copied,setTimeout(()=>{n.textContent=D().copy},2500)}))}async function dt(e){let n=await fetch("./data/changes.json").then(async t=>t.ok?await t.json():null).catch(()=>null);de(e,n?.entries??[],{features:n?.features,lang:y.i18n?.currentLang||"en",locationById:y.locationById,onOpen:pt})}function pt(e){j(),y.searchHeader?.handleItemClick(e);let n=y.markerById.get(e.ID);if(!n)return;let t=()=>{n.isPopupOpen()||(n._openedByItemClick=!0,n.openPopup()),y.mapUtils?.setStickyPopup?.(n)};setTimeout(()=>{let s=y.clusterGroup;n._map||n._icon||!s?.zoomToShowLayer?t():s.zoomToShowLayer(n,t)},500)}export{Jt as openOverlayTab};
//# sourceMappingURL=embed-overlay-WT73XRZF.js.map
