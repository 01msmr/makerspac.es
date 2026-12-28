import{a as Q,b as ee,c as te,d as ne,e as se,f as ae,g as oe,h as ie,i as re}from"./chunk-U6234TTO.js";import{a as X}from"./chunk-S5NBMGUI.js";import{B as D,h as J}from"./chunk-YHAJQIXH.js";import{a as ce}from"./chunk-LGYCSCDF.js";import"./chunk-HVR7LPI6.js";import{a as v}from"./chunk-TDJSPTPS.js";var le=["added","name","address","link","style","weekly","workshops","events","spaceapi"],O=e=>v.i18n?.get("changes",e)||v.i18n?.get("changes","en");function Oe(e,t){let n=O(t);if(e.k!=="workshops"||!e.n)return{text:n.kinds[e.k]??e.k,gender:n.gender?.[e.k]??"m",counted:!1};let s="other";try{s=new Intl.PluralRules(t).select(e.n)}catch{}let a=n.workshopForms[s]??n.workshopForms.other,o=`${e.n} ${a}`;return e.more&&e.o==="add"&&(o=(n.more[s]??n.more.other).replace("{n}",e.n).replace("{w}",n.more.forms?.[s]??a)),{text:o,gender:s==="one"?"m":"mp",counted:!0}}function Ie(e,t,n){let s=O(n),a=t.length===1?t[0].gender:t.every(o=>o.gender==="f")?"fp":"mp";return` ${(s.ops.add?s.ops:s.ops[a])[e]??e}`}function De(e,t){let n=O(t),s=new Map;for(let o of e){let i=o.o??o.k;s.has(i)||s.set(i,[]),s.get(i).push(o)}let a=[];for(let o of s.values()){a.length&&a.push({text:", "});let i=o.map(c=>Oe(c,t));i.forEach((c,d)=>{d&&a.push({text:d===i.length-1?` ${n.and} `:", "});let r=d&&t!=="de"?c.text.charAt(0).toLocaleLowerCase(t)+c.text.slice(1):c.text;a.push(o[0].o?{text:r,nowrap:c.counted}:{text:r})}),o[0].o&&a.push({text:Ie(o[0].o,i,t)})}return a}function Pe(e){return e?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:e?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:e?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function qe(e,t){let[n,s]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return e}}function Ne(e,t){let[n,s,a]=e.split("-").map(Number);try{return new Intl.DateTimeFormat(t,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,a)))}catch{return e}}function je(e,t=[]){let n=[];for(let s of[...t,...e].sort((a,o)=>o.d.localeCompare(a.d))){let a=s.k==="position"?{...s,k:"address"}:s,o=a.d.slice(0,7),i=n[n.length-1];(!i||i.ym!==o)&&(i={ym:o,days:[]},n.push(i));let c=i.days[i.days.length-1];if((!c||c.d!==a.d)&&(c={d:a.d,rows:[]},i.days.push(c)),a.f){(c.features??=[]).push(a.f);continue}let d=c.rows.find(r=>r.id===a.id);d||(d={id:a.id,items:[]},c.rows.push(d)),d.items.some(r=>r.k===a.k&&r.o===a.o)||d.items.push(a)}for(let s of n)for(let a of s.days)for(let o of a.rows)o.items.sort((i,c)=>le.indexOf(i.k)-le.indexOf(c.k));return n}function de(e,t,{lang:n,locationById:s,onOpen:a,features:o=[]}){e.replaceChildren();let i=t.filter(d=>s.has(d.id)),c=o.map(d=>({d:d.d,f:d[n]??d.en}));if(!i.length&&!c.length){e.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:O(n).empty}));return}for(let d of je(i,c)){e.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:qe(d.ym,n)}));for(let r of d.days){let u=document.createElement("div");u.className="changes-day-group",e.append(u),u.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:r.d,textContent:Ne(r.d,n)}));for(let y of r.features??[]){let f=Object.assign(document.createElement("p"),{className:"changes-feature"}),g=Object.assign(document.createElement("i"),{className:"fas fa-wand-magic-sparkles"});g.setAttribute("aria-hidden","true"),f.append(g,Object.assign(document.createElement("span"),{textContent:y})),u.append(f)}let m=document.createElement("ol");m.className="changes-list-day";for(let y of r.rows){let f=s.get(y.id),g=document.createElement("li"),$=Pe(f),l=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${$.cls}`.trim()});if($.icon){let w=Object.assign(document.createElement("i"),{className:`fas ${$.icon} changes-space-icon`});w.setAttribute("aria-hidden","true"),l.append(w)}l.append(f.name),l.addEventListener("click",()=>a(f));let b=Object.assign(document.createElement("span"),{className:"changes-what"});for(let w of De(y.items,n))w.nowrap?b.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:w.text})):b.append(w.text);g.append(l,b),m.append(g)}u.append(m)}}}var U=(e,t)=>v.i18n?.t(e)??t,p=(e,t)=>U(`addMakerspace.${e}`,t),_=U,x=(e,t)=>U(`settings.${e}`,t),P=()=>v.i18n?.get("embedGuide")||{},pe=()=>v.i18n?.get("about")||{};var W=()=>O(v.i18n?.currentLang),Fe=()=>[{id:"changes",icon:"fa-newspaper",short:W().tab,name:W().tab},{id:"addspace",icon:"fa-square-plus",short:"add",name:x("moreAdd","add makerspace")},{id:"editspace",icon:"fa-pen-to-square",short:"edit",name:x("moreEdit","edit makerspace")},{id:"embed",icon:"fa-code",short:"embed",name:x("moreEmbed","embed")},{id:"about",icon:"fa-circle-info",short:"about",name:x("moreAbout","about")}],ue=()=>`
  <div class="embed-tabs">${Fe().map(({id:e,icon:t,short:n,name:s})=>`
    <button class="embed-tab" data-tab="${e}" aria-label="${s}" title="${s}"><i class="fas ${t}"></i> <span class="tab-label-full">${s}</span><span class="tab-label-short">${n}</span></button>`).join("")}
  </div>`,me=()=>`
  <div class="embed-tab-panel" data-tab="changes" hidden>
    <p class="embed-tab-intro">${W().intro}</p>
    <div class="changes-list"></div>
  </div>`;function he(){let e={feat:[],...pe()};return`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${e.lead}</p>
      <h3 class="embed-h3">${e.featH}</h3>
      <ul class="about-features">${e.feat.map(t=>`<li>${t}</li>`).join("")}</ul>
      <h3 class="embed-h3">${e.makerH}</h3><p>${e.makerP}</p>
      <h3 class="embed-h3">${e.fablabH}</h3><p>${e.fablabP}</p>
      <h3 class="embed-h3">${e.hackH}</h3><p>${e.hackP}</p>
      <h3 class="embed-h3">${e.diffH}</h3><p>${e.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${e.cta}</a> <a href="/${v.i18n?.currentLang==="de"?"de":"en"}/" class="embed-cta-link">${e.list}</a></p>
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
</iframe>`,ye=[fe,be];function ve(){let e=P(),t=v.i18n?.currentLang||"en";return`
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
            <pre class="embed-snippet">${D.escapeHtml(fe)}</pre>
            <button class="embed-copy-btn">${e.copy}</button>
          </div>

          <h4 class="embed-h4">${e.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${D.escapeHtml(be)}</pre>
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
        </div><!-- /embed panel -->`}function S(e,t){let n;return Object.assign((...a)=>{clearTimeout(n),n=setTimeout(()=>e(...a),t)},{cancel:()=>clearTimeout(n)})}var q=class{constructor(t){this.el=document.createElement("div"),this.el.className="addspace-street-dropdown",this.el.hidden=!0,this.active=-1,this.onSelect=n=>{},t.parentElement.style.position="relative",t.parentElement.appendChild(this.el),t.addEventListener("keydown",n=>this.onKey(n)),t.addEventListener("blur",()=>setTimeout(()=>this.hide(),150))}hide(){this.el.hidden=!0}show(t,n){this.active=-1,this.onSelect=n,this.el.replaceChildren(...t.map(s=>{let a=document.createElement("div");return a.className="addspace-street-item",a.textContent=s,a.addEventListener("mousedown",o=>{o.preventDefault(),this.select(s)}),a})),this.el.hidden=!t.length}select(t){this.onSelect(t),this.hide()}onKey(t){if(this.el.hidden)return;let n=[...this.el.children];if(t.key==="Enter"&&this.active>=0)return t.preventDefault(),this.select(n[this.active].textContent);t.key!=="ArrowDown"&&t.key!=="ArrowUp"||(t.preventDefault(),this.active=t.key==="ArrowDown"?Math.min(this.active+1,n.length-1):Math.max(this.active-1,-1),n.forEach((s,a)=>s.classList.toggle("is-active",a===this.active)),n[this.active]?.scrollIntoView({block:"nearest"}))}};function we(e){let t=h=>e.elements[h],n=t("city"),s=t("plz"),a=t("street_name"),o=t("street_number"),i=new q(n),c=new q(s),d=new q(a),r=h=>h.value.trim(),u=()=>Q(t("country").value),m=()=>{let h=parseFloat(t("lat").value),k=parseFloat(t("long").value);return isNaN(h)||isNaN(k)?null:[h,k]},y=(h,k)=>{h.value="",k?.hide()},f=[];async function g(){let h=r(n);f=h?await te(h,u()):[],!r(s)&&f.length===1&&(s.value=f[0],c.hide())}let $=h=>c.show(h,k=>{s.value=k,b(),a.focus()}),l=()=>{!r(s)&&f.length>1&&$(f)};async function b(){if(!r(s)||r(n))return;let h=await se(r(s),u());!r(n)&&h.length===1&&(n.value=h[0])}async function w(){if(!r(n)||!r(a)||r(s))return;let h=await oe({street:r(a),number:r(o),city:r(n),country:u()});r(s)||!h.length||(h.length===1?(s.value=h[0],c.hide()):c.show(h,k=>{s.value=k}))}async function T(h){n.value=h,await g(),!(r(s)||f.length<2)&&(l(),s.focus())}let A=S(async h=>{i.show(await ee(h,{country:u(),pin:m()}),T),g()},300);n.addEventListener("input",()=>{if(r(s)&&(y(s,c),f=[]),y(a,d),y(o),A.cancel(),r(n).length>=2)return A(r(n));i.hide(),g()}),n.addEventListener("blur",()=>g().then(l));let I=S(async h=>$(await ne(h,u())),300),Y=S(b,500);s.addEventListener("input",()=>{y(n,i),y(a,d),y(o),c.hide(),I.cancel(),Y();let h=r(s);if(h.length<2)return;let k=f.filter(M=>M.startsWith(h));k.length?$(k):I(h)}),s.addEventListener("focus",l),s.addEventListener("blur",()=>{I.cancel(),Y.cancel(),b()});let V=S(async h=>{if(!r(n)&&!r(s))return d.hide();let k=await ae(h,{city:r(n),postcode:r(s),country:u(),pin:m()});d.show(k,M=>{a.value=M,w(),o.focus()})},300);a.addEventListener("input",()=>{V.cancel(),r(a)?V(r(a)):d.hide()});let Z=S(w,500);o.addEventListener("input",()=>Z()),o.addEventListener("blur",()=>{Z.cancel(),w()})}var ge=[48.5,10.5],ke=5,$e=["city","plz","street_name","street_number"];function He(e){let t=document.createElement("div");t.className="addspace-map-addr";let n=document.createElement("span");n.className="addspace-map-addr-text";let s=document.createElement("button");return s.className="addspace-map-addr-btn",s.type="button",s.textContent=p("useAddress","use address"),t.append(n,s),e.appendChild(t),L.DomEvent.disableClickPropagation(t),{button:s,hide:()=>t.classList.remove("is-visible"),markUsed:()=>t.classList.add("is-used"),show({street:a,number:o,postcode:i,city:c}){let d=(...r)=>r.filter(Boolean).join(" ");n.textContent=[d(a,o),d(i,c)].filter(Boolean).join(", "),t.classList.add("is-visible"),t.classList.remove("is-used")}}}function ze(e,{street:t,number:n,postcode:s,city:a,country:o}){let[,i,c]=n?.match(/^(\d+)\s*([^\d\s].*)?\s*$/)??[],d={city:a,plz:s,street_name:t,street_number:i??n,street_ext:c?.trim()??"",country:o};for(let[r,u]of Object.entries(d))u!=null&&(e.elements[r].value=u)}function xe(e){let t=e.querySelector(".addspace-map-preview");if(!t||!window.L)return null;let n=l=>e.elements[l],s=n("lat"),a=n("long"),o=L.map(t,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(ge,ke);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(o);let i=He(t),c=null,d=null,r=!1;function u(){let l=parseFloat(s.value),b=parseFloat(a.value);return Math.abs(l)<=90&&Math.abs(b)<=180?[l,b]:null}function m(l,b){s.value=l.toFixed(7),a.value=b.toFixed(7)}function y(l){c??=L.marker(l).addTo(o),c.setLatLng(l),o.setView(l,o.getZoom()<12?14:o.getZoom())}async function f(){let l=u();if(!l)return c?.remove(),c=d=null,o.setView(ge,ke),i.hide();y(l),d=await re(l),d?i.show(d):i.hide()}async function g(){let[l,b,w,T]=$e.map(I=>n(I).value.trim());if(r||!l)return;let A=await ie([T,w,b,l].filter(Boolean).join(" "));A&&(m(...A),y(A),d=null,i.hide())}i.button.addEventListener("mousedown",()=>{r=!0}),i.button.addEventListener("click",()=>{d&&(ze(e,d),i.markUsed(),setTimeout(()=>{r=!1},200))}),o.on("click",l=>{m(l.latlng.lat,l.latlng.lng),f()});let $=(l,b,w)=>{let T=S(b,w);l.addEventListener("input",()=>T()),l.addEventListener("blur",()=>{T.cancel(),b()})};for(let l of[s,a])$(l,f,400);for(let l of $e)$(n(l),g,700);return requestAnimationFrame(()=>{o.invalidateSize(),f()}),{invalidate:()=>requestAnimationFrame(()=>o.invalidateSize())}}var N=Object.entries(J).map(([e,{label:t}])=>[t,e]),Be=["Germany","Austria","Switzerland","Netherlands","Belgium","Denmark","Ukraine"],Me={"for all":"forAll","for youth":"forYouth","for students":"forStudents",commercial:"commercial"},Ue=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],H=()=>`<span class="embed-pill embed-pill-required">${p("required","required")}</span>`,R=()=>`<span class="embed-pill">${p("optional","optional")}</span>`,j=(e,t="")=>`<h3 class="embed-h3">${e} ${t}</h3>`,E=(e,t="",n="")=>`<label class="addspace-label"${n?` for="space-${n}"`:""}>${e} ${t}</label>`,K=e=>e.map(([t,n])=>`<option value="${t}">${n}</option>`).join(""),C=(e,t,n="")=>`
  ${E(t,H(),e)}
  <input type="text" id="space-${e}" name="${e}" class="addspace-input" required ${n}>`,We=()=>`
  ${j(p("sectionSpaceInfo","Space info"))}
  ${C("name",p("labelName","Name"),`placeholder="${p("namePlaceholder","Your Makerspace Name")}"`)}
  ${E(_("filter.style","Style"),H(),"style")}
  <select id="space-style" name="style" class="addspace-input" required><option value="" disabled selected hidden>${p("stylePlaceholder","\u2014 please choose \u2014")}</option>${K(Object.entries(Me).map(([e,t])=>[e,_(`style.${t}`,e)]))}</select>
  ${E(p("labelWebsite","Website"),H(),"url")}
  <input type="url" id="space-url" name="url" class="addspace-input" required placeholder="https://">
  ${C("url_text",p("labelLinkText","Link display text"))}`,Re=()=>`
  ${j(p("sectionLocation","Location"))}
  <div class="addspace-row">
    <div>
      ${E(_("filter.country","Country"),H(),"country")}
      <select id="space-country" name="country" class="addspace-input">${K([...Be.map(e=>[e,_(`countries.${e}`,e)]),["other",p("countryOther","other")]])}</select>
    </div>
    <div>${C("city",p("labelCity","City"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${C("plz",p("labelPostalCode","Postal code"),'autocomplete="off"')}</div>
  </div>
  <div class="addspace-row">
    <div class="addspace-street-wrap">${C("street_name",p("labelStreet","Street"),'autocomplete="off"')}</div>
    <div class="addspace-col-narrow">${C("street_number",p("labelStreetNo","Street no."),'autocomplete="off"')}</div>
    <div>
      ${E(p("labelAddressAddition","Address addition"),"","street_ext")}
      <input type="text" id="space-street_ext" name="street_ext" class="addspace-input" autocomplete="off">
    </div>
  </div>
  <div class="addspace-row">
    <div>${C("lat",p("labelLatitude","Latitude"))}</div>
    <div>${C("long",p("labelLongitude","Longitude"))}</div>
  </div>
  <div class="addspace-map-preview"></div>`,Ke=()=>`
  ${j(_("filter.workshops","Workshops"),R())}
  <p class="addspace-enrich-warning" hidden>${p("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
  <div class="addspace-checkboxes">
    ${N.map(([e,t])=>`
      <label class="addspace-checkbox-label">
        <input type="checkbox" name="workshop" value="${e}"> ${_(`workshops.${t}`,e)}
      </label>`).join("")}
  </div>`,Ge=()=>`
  ${j(p("sectionMeeting","Regular meetup"),R())}
  <div class="addspace-row">
    <div>
      ${E(p("labelWeekday","Weekday"),"","weekly_weekday")}
      <select id="space-weekly_weekday" name="weekly_weekday" class="addspace-input">${K([["",p("weekdayNone","\u2014 none \u2014")],...Ue.map(e=>[e,p(`weekday${e}`,e)])])}</select>
    </div>
    <div>
      ${E(p("labelTime","Time"),"","weekly_time")}
      <input type="text" id="space-weekly_time" name="weekly_time" class="addspace-input">
    </div>
  </div>`,Ye=()=>`
  ${j(p("sectionOnline","Online presence"),R())}
  ${E(p("labelSpaceAPI","SpaceAPI Endpoint"),"","spaceapi")}
  <input type="url" id="space-spaceapi" name="spaceapi" class="addspace-input" placeholder="https://">
  ${E(p("labelEventsUrl","Event calendar URL"),"","events_url")}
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
      ${We()}
      ${Re()}
      ${Ke()}
      ${Ge()}
      ${Ye()}
      <div class="addspace-submit-row">
        <button type="submit" class="addspace-submit-btn">${p("submitBtn","Submit to maintainers")}</button>
        <span class="addspace-status"></span>
      </div>
    </form>
  </div>`;var Le="01msmr/makerspac.es",Ve=3e3;function Ze(e,{space:t,workshopsAvailable:n,snapshot:s}){let a=u=>(e.elements[u]?.value||"").trim(),o=[...e.querySelectorAll('input[name="workshop"]:checked')].map(u=>u.value),i=!!t&&!!s,c=(u,m)=>{let y=a(m);if(i){let f=s[m]??"";return y===f?null:`### ${u}

~~${f||"_empty_"}~~ \u2192 **${y||"_empty_"}**`}return`### ${u}

${y||"_No response_"}`},d=null;if(n){let u=o.sort().join(",")!==s?._workshops;(!i||u)&&(d=N.map(([m])=>`- [${o.includes(m)?"x":" "}] ${m}`).join(`
`))}else i||(d="_No response_");let r=[t?`### Existing ID

${t.ID}`:null,c("Name","name"),c("Country","country"),c("City","city"),c("Postal code","plz"),c("Street","street_name"),c("Street number","street_number"),c("Address addition","street_ext"),c("Latitude","lat"),c("Longitude","long"),c("Style","style"),d&&`### Workshop types (optional)

${d}`,i?null:`### Workshops submitted

${n?"yes":"no"}`,c("Website (URL)","url"),c("Link display text","url_text"),c("Weekly open day (optional)","weekly_weekday"),c("Weekly open time (optional)","weekly_time"),c("SpaceAPI Endpoint (optional)","spaceapi"),c("Event calendar URL (optional)","events_url")].filter(Boolean);return i&&r.length===1&&r.push("_No changes detected._"),r.join(`

`)}function Je(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function Xe(e,t,n,s=fetch){let a=await s(`https://api.github.com/repos/${Le}/issues`,{method:"POST",headers:{Authorization:`Bearer ${e}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:t,body:n})});if(!a.ok)throw new Error(`GitHub ${a.status}`);let o=await a.json();if(!o?.number||!/^https:\/\/github\.com\//.test(o.html_url||""))throw new Error("unerwartete Antwort");return o}function Qe(e,t,n){if(!t&&Date.now()-n<Ve)return p("statusTooFast","Please take a moment to fill in the form completely.");let s=["name","lat","long","url",...t?[]:["style"]].filter(a=>!e.elements[a].value.trim());return s.length?(s.join()==="style"&&e.elements.style.focus(),p("statusRequired","Please fill in all required fields.")):null}async function Se(e,t,n){if(e.elements.hp_url.value!=="")return;let s=e.querySelector(".addspace-status"),a=e.querySelector(".addspace-submit-btn"),o=!!t.space,i=Qe(e,o,n);if(i){s.textContent=i;return}let c=e.elements.name.value.trim(),d=o?`update makerspace: ${c} (ID ${t.space.ID})`:`neuer Makerspace: ${c}`,r=Ze(e,t),u=o?p("statusCorrectionSuccess","Correction submitted"):p("statusSuccess","Submitted"),m=Je();if(m){a.disabled=!0;try{let f=await Xe(m,d,r),g=Object.assign(document.createElement("a"),{href:f.html_url,target:"_blank",rel:"noopener",textContent:`#${f.number} \u2197`});s.replaceChildren(`\u2705 ${u} \u2014 Issue `,g);return}catch(f){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",f.message)}finally{a.disabled=!1}}let y=`https://github.com/${Le}/issues/new?title=${encodeURIComponent(d)}&body=${encodeURIComponent(r)}`;window.open(y,"_blank","noopener")?s.textContent=`\u2705 ${u} \u2014 ${p("statusGitHubOpened","GitHub opened in new tab")}.`:s.replaceChildren(Object.assign(document.createElement("a"),{href:y,target:"_blank",rel:"noopener",textContent:`${p("statusViewIssue","Open on GitHub")} \u2197`}))}var B=e=>e?.plz?D.zfill(e.plz,e.country):"",_e=({ID:e,name:t,loc:n})=>`ID ${e} - ${t} - ${[B(n),n?.city].filter(Boolean).join(" ")}`;function z(e){let t=v.locationById?[...v.locationById.values()]:[],n=e.trim().toLowerCase();if(!n)return t.sort((a,o)=>(a.name||"").localeCompare(o.name||""));if(/^\d+$/.test(n)){let a=o=>String(o.ID)===n?0:String(o.ID).includes(n)?1:B(o.loc).startsWith(n)?2:3;return t.filter(o=>a(o)<3).sort((o,i)=>a(o)-a(i)||o.ID-i.ID)}let s=n.split(/\s+/);return t.filter(a=>{let o=`${a.name||""} ${a.loc?.city||""} ${B(a.loc)}`.toLowerCase();return s.every(i=>o.includes(i))})}var G=class{constructor(t,n){this.el=t,this.onChoose=n,this.spaces=[],this.active=-1}hide(){this.el.hidden=!0}show(t){this.spaces=t,this.active=-1,this.el.replaceChildren(...t.map(n=>{let s=Object.assign(document.createElement("button"),{type:"button",className:"addspace-lookup-item",textContent:_e(n)});return s.addEventListener("mousedown",a=>{a.preventDefault(),this.onChoose(n)}),s})),this.el.hidden=!t.length}move(t){this.active=Math.max(-1,Math.min(this.spaces.length-1,this.active+t)),[...this.el.children].forEach((n,s)=>n.classList.toggle("is-active",s===this.active)),this.el.children[this.active]?.scrollIntoView({block:"nearest"})}},Ce;async function et(){return Ce??=await fetch("/loc-enrichment.json").then(e=>e.ok?e.json():null).catch(()=>null),Ce}function Te(e,t){for(let[n,s]of Object.entries(t))s!=null&&s!==""&&(e.elements[n].value=s)}function tt(e,{name:t,style:n,loc:s,link:a}){Te(e,{name:t,style:n,city:s?.city,plz:B(s),country:s?.country,street_name:s?.street?.name,street_number:s?.street?.number,street_ext:s?.street?.ext,lat:s?.lat,long:s?.long,url:a?.url,url_text:a?.text}),e.elements.lat.dispatchEvent(new Event("blur"))}function nt(e,{workshops:t=[],weekly:n,spaceapi:s,events:a}){let o=new Set(N.filter(([,i])=>t.includes(i)).map(([i])=>i));e.querySelectorAll('input[name="workshop"]').forEach(i=>{i.checked=o.has(i.value)}),Te(e,{weekly_weekday:X[n?.weekday],weekly_time:n?.time,spaceapi:s?.endpoint,events_url:a})}function st(e){return{...Object.fromEntries(["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].map(n=>[n,e.elements[n].value.trim()])),_workshops:[...e.querySelectorAll('input[name="workshop"]:checked')].map(n=>n.value).sort().join(",")}}function Ae(e){let t=l=>e.querySelector(l),n=t(".addspace-form"),s=t(".addspace-intro"),a=t(".addspace-lookup"),o=t(".addspace-lookup-input"),i=t(".addspace-submit-btn"),c=t(".addspace-enrich-warning"),d=Date.now(),r,u=(l=null)=>{r={space:l,workshopsAvailable:!0,snapshot:null}};u();let m=new G(t(".addspace-lookup-results"),l=>{g(l),o.focus({preventScroll:!0}),o.select()}),y=xe(n);we(n);function f(){n.hidden=!1,y?.invalidate(),n.reset()}async function g(l){u(l),o.value=_e(l),m.hide(),f(),requestAnimationFrame(()=>n.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})),tt(n,l),i.textContent=p("submitCorrectionBtn","Submit correction");let b=r,w=await et();r===b&&(r.workshopsAvailable=!!w,c.hidden=!!w,w&&(nt(n,w[l.ID]??{}),r.snapshot=st(n)))}function $(l,{focus:b=!0}={}){if(s.textContent=l?p("editIntro","Pick an existing makerspace and change its details. A maintainer will review and publish the change."):p("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it."),a.hidden=!l,l){n.hidden=!0,b&&requestAnimationFrame(()=>o.focus());return}u(),o.value="",m.hide(),c.hidden=!0,i.textContent=p("submitBtn","Submit to maintainers"),f()}return o.addEventListener("input",()=>{r.space&&(u(),n.hidden=!0),m.show(z(o.value))}),o.addEventListener("click",()=>{r.space&&o.select(),m.show(z(r.space?"":o.value))}),o.addEventListener("focus",()=>{o.select(),m.show(z(""))}),o.addEventListener("blur",()=>setTimeout(()=>m.hide(),150)),o.addEventListener("keydown",l=>{l.stopPropagation();let b={ArrowDown:1,ArrowUp:-1}[l.key];b?(l.preventDefault(),b>0&&m.el.hidden&&m.show(z("")),m.el.hidden||m.move(b)):l.key==="Enter"&&m.active>=0&&(l.preventDefault(),m.onChoose(m.spaces[m.active]))}),n.addEventListener("submit",l=>{l.preventDefault(),Se(n,r,d)}),{setEditMode:$,chooseSpace:g}}var at={editspace:"addspace"};function Qt(e,{editId:t=null}={}){let n=document.querySelector(".embed-overlay");if(n&&t==null){n.querySelector(`.embed-tab[data-tab="${e}"]`)?.click();return}n&&F(),ot(e,t)}function F(){let e=document.querySelector(".embed-backdrop");e&&(e.classList.remove("show"),e.classList.add("fade-out"),setTimeout(()=>e.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function ot(e,t){let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.setAttribute("role","dialog"),s.setAttribute("aria-modal","true"),s.setAttribute("aria-label",x("moreTitle","more on makerspac.es")),s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${x("moreTitle","more on makerspac.es")}</h2>
          ${ue()}
        </div>
        ${ce(x("close","close"),"embed-close-btn")}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${Ee()}
        ${ve()}
        ${he()}
        ${me()}
      </div>
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden",s.addEventListener("click",c=>{c.target===s&&F()}),s.querySelector(".embed-close-btn").addEventListener("click",F),rt(s),lt(s),pt(s);let a=Ae(s.querySelector('.embed-tab-panel[data-tab="addspace"]')),o=dt(s,a),i=t==null?null:v.locationById?.get(t);i?(o("editspace",{focus:!1}),a.chooseSpace(i)):o(e)}var it='a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';function rt(e){let t=n=>{if(!e.isConnected){document.removeEventListener("keydown",t,!0);return}(!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||n.key==="Escape"||n.key==="Tab")&&n.stopImmediatePropagation(),n.key==="Escape"&&F(),n.key==="Tab"&&ct(e,n)};document.addEventListener("keydown",t,!0)}function ct(e,t){let n=[...e.querySelectorAll(it)].filter(o=>o.offsetParent!==null),[s,a]=[n[0],n.at(-1)];document.activeElement!==(t.shiftKey?s:a)&&e.contains(document.activeElement)||(t.preventDefault(),(t.shiftKey?a:s)?.focus())}function lt(e){let t=e.querySelector(".embed-modal-header"),n=e.querySelector(".embed-modal-scroll");n.addEventListener("scroll",()=>t.classList.toggle("scrolled",n.scrollTop>=100),{passive:!0}),t.addEventListener("wheel",s=>{n.scrollTop+=s.deltaY,s.preventDefault()},{passive:!1})}function dt(e,t){let n=[...e.querySelectorAll(".embed-tab")],s=[...e.querySelectorAll(".embed-tab-panel")],a=!1;function o(i,{focus:c=!0}={}){let d=at[i]||i;n.forEach(r=>r.classList.toggle("active",r.dataset.tab===i)),s.forEach(r=>{r.hidden=r.dataset.tab!==d}),e.querySelector(".embed-modal-scroll").scrollTop=0,e.querySelector(".embed-modal-header").classList.remove("scrolled"),d==="addspace"&&t.setEditMode(i==="editspace",{focus:c}),i==="changes"&&!a&&(a=!0,ut(e.querySelector(".changes-list")))}return n.forEach(i=>i.addEventListener("click",()=>o(i.dataset.tab))),o}function pt(e){e.querySelectorAll(".embed-copy-btn").forEach((t,n)=>t.addEventListener("click",()=>{navigator.clipboard.writeText(ye[n]),t.textContent=P().copied,setTimeout(()=>{t.textContent=P().copy},2500)}))}async function ut(e){let t=await fetch("./data/changes.json").then(async n=>n.ok?await n.json():null).catch(()=>null);de(e,t?.entries??[],{features:t?.features,lang:v.i18n?.currentLang||"en",locationById:v.locationById,onOpen:mt})}function mt(e){F(),v.searchHeader?.handleItemClick(e);let t=v.markerById.get(e.ID);if(!t)return;let n=()=>{t.isPopupOpen()||(t._openedByItemClick=!0,t.openPopup()),v.mapUtils?.setStickyPopup?.(t)};setTimeout(()=>{let s=v.clusterGroup;t._map||t._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(t,n)},500)}export{Qt as openOverlayTab};
//# sourceMappingURL=embed-overlay-XLQBYZNP.js.map
