import{a as fe}from"./chunk-EZZFLWVG.js";import{a as ie,b as he,n as se}from"./chunk-ISO5TAHD.js";var be=["added","name","address","link","style","weekly","workshops","events","spaceapi"],Z=t=>window.i18n?.get("changes",t)||window.i18n?.get("changes","en");function qe(t,o){let n=Z(o),s=n.kinds[t.k]??t.k,l=n.gender?.[t.k]??"m",r=!1;if(t.k==="workshops"&&t.n){let i="other";try{i=new Intl.PluralRules(o).select(t.n)}catch{}let p=n.workshopForms[i]??n.workshopForms.other;s=`${t.n} ${p}`,t.more&&t.o==="add"&&(s=(n.more[i]??n.more.other).replace("{n}",t.n).replace("{w}",n.more.forms?.[i]??p)),l=i==="one"?"m":"mp",r=!0}if(!t.o)return[{text:s}];let m=n.ops.add?n.ops:n.ops[l];return[{text:s,nowrap:r},{text:` ${m[t.o]??t.o}`}]}function xe(t){return t?.isOpen===!0?{cls:"space-open",icon:"fa-door-open"}:t?.isOpen===!1?{cls:"space-closed",icon:"fa-lock"}:t?.spaceapi?.endpoint?{cls:"space-unknown",icon:"fa-question-circle"}:{cls:"",icon:""}}function Ce(t,o){let[n,s]=t.split("-").map(Number);try{return new Intl.DateTimeFormat(o,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,1)))}catch{return t}}function Te(t,o){let[n,s,l]=t.split("-").map(Number);try{return new Intl.DateTimeFormat(o,{day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(n,s-1,l)))}catch{return t}}function _e(t){let o=[];for(let n of t){let s=n.k==="position"?{...n,k:"address"}:n,l=s.d.slice(0,7),r=o[o.length-1];(!r||r.ym!==l)&&(r={ym:l,days:[]},o.push(r));let m=r.days[r.days.length-1];(!m||m.d!==s.d)&&(m={d:s.d,rows:[]},r.days.push(m));let i=m.rows.find(p=>p.id===s.id);i||(i={id:s.id,items:[]},m.rows.push(i)),i.items.some(p=>p.k===s.k&&p.o===s.o)||i.items.push(s)}for(let n of o)for(let s of n.days)for(let l of s.rows)l.items.sort((r,m)=>be.indexOf(r.k)-be.indexOf(m.k));return o}function ye(t,o,{lang:n,locationById:s,onOpen:l}){t.replaceChildren();let r=o.filter(m=>s.has(m.id));if(!r.length){t.append(Object.assign(document.createElement("p"),{className:"changes-empty",textContent:Z(n).empty}));return}for(let m of _e(r)){t.append(Object.assign(document.createElement("h3"),{className:"embed-h3 changes-month-title",textContent:Ce(m.ym,n)}));for(let i of m.days){let p=document.createElement("div");p.className="changes-day-group",t.append(p),p.append(Object.assign(document.createElement("time"),{className:"changes-day",dateTime:i.d,textContent:Te(i.d,n)}));let f=document.createElement("ol");f.className="changes-list-day";for(let $ of i.rows){let S=s.get($.id),q=document.createElement("li"),E=xe(S),D=Object.assign(document.createElement("button"),{type:"button",className:`changes-space ${E.cls}`.trim()});if(E.icon){let A=Object.assign(document.createElement("i"),{className:`fas ${E.icon} changes-space-icon`});A.setAttribute("aria-hidden","true"),D.append(A)}D.append(S.name),D.addEventListener("click",()=>l(S));let T=Object.assign(document.createElement("span"),{className:"changes-what"});$.items.forEach((A,z)=>{z&&T.append(", ");for(let N of qe(A,n))N.nowrap?T.append(Object.assign(document.createElement("span"),{className:"nowrap",textContent:N.text})):T.append(N.text)}),q.append(D,T),f.append(q)}p.append(f)}}}var we="01msmr/makerspac.es",ce=Object.entries(he).map(([t,{label:o}])=>[o,t]),X=(t,o)=>window.i18n?.t(`addMakerspace.${t}`)??o,Ae=new Set(["de","en","fr","it"]),re=()=>{let t=window.i18n?.getLanguage?.()||"en";return Ae.has(t)?t:"en"},oe=null;async function ge(){if(oe!==null)return oe;try{let t=await fetch("/loc-enrichment.json");oe=t.ok?await t.json():!1}catch{oe=!1}return oe}var Q=(t,o)=>o?[...t].sort((n,s)=>(n[o]||"").localeCompare(s[o]||"")):[...t].sort((n,s)=>n.localeCompare(s)),te=t=>t?.plz?se.zfill(t.plz,t.country):"";function le(t){let o=window.locationById?[...window.locationById.values()]:[],n=t.trim().toLowerCase();if(!n)return Q(o,"name");if(/^\d+$/.test(n)){let l=r=>String(r.ID)===n?0:String(r.ID).includes(n)?1:te(r.loc).startsWith(n)?2:3;return o.filter(r=>l(r)<3).sort((r,m)=>l(r)-l(m)||r.ID-m.ID)}let s=n.split(/\s+/);return o.filter(l=>{let r=`${l.name||""} ${l.loc?.city||""} ${te(l.loc)}`.toLowerCase();return s.every(m=>r.includes(m))})}var ue={de:"Germany",at:"Austria",ch:"Switzerland",fr:"France",nl:"Netherlands",be:"Belgium",dk:"Denmark",ua:"Ukraine"},ve={de:[51,10],at:[47.5,14],ch:[46.8,8.2],fr:[46.5,2],nl:[52.3,5.3],be:[50.5,4.5],dk:[56,10],ua:[49,32]};async function De(t,o){try{let n=await fetch(`https://photon.komoot.io/reverse?lon=${o}&lat=${t}`),l=(n.ok?await n.json():null)?.features?.[0]?.properties;return l?{address:{road:l.street,house_number:l.housenumber,postcode:l.postcode,city:l.city,town:l.town,village:l.village,municipality:l.municipality,country_code:l.countrycode}}:null}catch{return null}}function ke(t){let o=t.querySelector('input[name="lat"]'),n=t.querySelector('input[name="long"]'),s=t.querySelector(".addspace-map-preview"),l=t.querySelector(".addspace-form");if(!s||!window.L)return null;let r=[48.5,10.5],m=5,i=L.map(s,{zoomControl:!0,attributionControl:!1,scrollWheelZoom:!1}).setView(r,m);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(i);let p=document.createElement("div");p.className="addspace-map-addr";let f=document.createElement("span");f.className="addspace-map-addr-text";let $=document.createElement("button");$.className="addspace-map-addr-btn",$.type="button",$.textContent=X("useAddress","use address"),p.append(f,$),s.appendChild(p),L.DomEvent.disableClickPropagation(p);let S=null,q=null,E=!1;function D(){let b=parseFloat(o.value),y=parseFloat(n.value);return isNaN(b)||isNaN(y)||b<-90||b>90||y<-180||y>180?null:[b,y]}function T(b){S?S.setLatLng(b):S=L.marker(b).addTo(i),i.setView(b,i.getZoom()<12?14:i.getZoom())}async function A(){let b=D();if(b){T(b);let y=await De(b[0],b[1]);if(q=y,y?.address){let I=y.address,U=[I.road,I.house_number].filter(Boolean).join(" "),j=[I.postcode,I.city||I.town||I.village||I.municipality].filter(Boolean).join(" ");f.textContent=[U,j].filter(Boolean).join(", "),p.classList.add("is-visible"),p.classList.remove("is-used")}else p.classList.remove("is-visible")}else S&&(S.remove(),S=null),i.setView(r,m),p.classList.remove("is-visible"),q=null}async function z(){if(E)return;let b=F=>(l?.elements[F]?.value||"").trim(),y=b("city"),I=b("plz"),U=b("street_name"),j=b("street_number");if(!y)return;let W=[[j,U].filter(Boolean).join(" "),I,y].filter(Boolean).join(" "),Y=Object.entries(ue).find(([,F])=>F===b("country"))?.[0],ee=new URLSearchParams({q:W,limit:"1",lang:re()});try{let F=await fetch(`https://photon.komoot.io/api/?${ee}`),e=(F.ok?await F.json():null)?.features?.[0];if(!e)return;let[a,d]=e.geometry.coordinates;o.value=d.toFixed(7),n.value=a.toFixed(7),T([d,a]),p.classList.remove("is-visible"),q=null}catch{}}$.addEventListener("mousedown",()=>{E=!0}),$.addEventListener("click",()=>{if(!q?.address)return;let b=q.address,y=(j,W)=>{W!=null&&l?.elements[j]&&(l.elements[j].value=W)};y("city",b.city||b.town||b.village||b.municipality),y("plz",b.postcode),y("street_name",b.road);let I=(b.house_number||"").match(/^(\d+)\s*([^\d\s].*)?\s*$/);y("street_number",I?I[1]:b.house_number),y("street_ext",I?.[2]?.trim()??"");let U=ue[b.country_code?.toLowerCase()]||"other";l?.elements.country&&(l.elements.country.value=U),p.classList.add("is-used"),setTimeout(()=>{E=!1},200)}),i.on("click",b=>{o.value=b.latlng.lat.toFixed(7),n.value=b.latlng.lng.toFixed(7),A()});let N,k=()=>{clearTimeout(N),N=setTimeout(A,400)},x=()=>{clearTimeout(N),A()};o.addEventListener("input",k),n.addEventListener("input",k),o.addEventListener("blur",x),n.addEventListener("blur",x);let R,M=()=>{clearTimeout(R),R=setTimeout(z,700)},_=()=>{clearTimeout(R),z()};["city","plz","street_name","street_number"].forEach(b=>{let y=l?.elements[b];y&&(y.addEventListener("input",M),y.addEventListener("blur",_))});let G=()=>requestAnimationFrame(()=>i.invalidateSize());return requestAnimationFrame(()=>{i.invalidateSize(),A()}),{invalidate:G}}function $e(t){let o=t.querySelector(".addspace-form"),n=o?.elements.street_name,s=o?.elements.street_number,l=o?.elements.city,r=o?.elements.plz,m=o?.elements.country;if(!n)return;let i=document.createElement("div");i.className="addspace-street-dropdown",i.hidden=!0,n.parentElement.appendChild(i);let p=document.createElement("div");p.className="addspace-street-dropdown",p.hidden=!0,l?.parentElement&&(l.parentElement.style.position="relative",l.parentElement.appendChild(p));let f=document.createElement("div");f.className="addspace-street-dropdown",f.hidden=!0,r?.parentElement&&(r.parentElement.style.position="relative",r.parentElement.appendChild(f));let $=o?.elements.lat,S=o?.elements.long;function q(){return Object.entries(ue).find(([,e])=>e===m?.value)?.[0]}function E(e,a,d){if(e.innerHTML="",!a.length){e.hidden=!0;return}let c=-1;return a.forEach(h=>{let v=document.createElement("div");v.className="addspace-street-item",v.textContent=h,v.addEventListener("mousedown",g=>{g.preventDefault(),d(h),e.hidden=!0}),e.appendChild(v)}),e.hidden=!1,{nav(h){if(e.hidden)return!1;let v=[...e.querySelectorAll(".addspace-street-item")];if(h.key==="ArrowDown")h.preventDefault(),c=Math.min(c+1,v.length-1);else if(h.key==="ArrowUp")h.preventDefault(),c=Math.max(c-1,-1);else if(h.key==="Enter"&&c>=0)h.preventDefault(),d(v[c].textContent),e.hidden=!0;else if(h.key==="Escape")e.hidden=!0;else return!1;return v.forEach((g,w)=>g.classList.toggle("is-active",w===c)),c>=0&&v[c].scrollIntoView({block:"nearest"}),!0}}}let D=null;async function T(e){let a=(l?.value||"").trim(),d=(r?.value||"").trim();if(!a&&!d)return[];let c=new URLSearchParams({q:e,limit:"50",lang:re()});c.set("osm_tag","highway");let h=parseFloat($?.value),v=parseFloat(S?.value),g=!isNaN(h)&&!isNaN(v),w=g?[h,v]:ve[q()]||null;w&&(c.set("lat",String(w[0])),c.set("lon",String(w[1])));try{let P=await fetch(`https://photon.komoot.io/api/?${c}`),C=P.ok?await P.json():{features:[]},K=q(),V=C.features.filter(ae=>{let J=ae.properties;return!(K&&J.countrycode?.toLowerCase()!==K||!g&&a&&J.city&&!J.city.toLowerCase().includes(a.toLowerCase())||d&&J.postcode!==d)});return Q([...new Set(V.map(ae=>ae.properties.name).filter(Boolean))])}catch{return[]}}function A(e){n.value=e,i.hidden=!0,D=null,z(),s?.focus()}async function z(){let e=(l?.value||"").trim(),a=(n?.value||"").trim(),d=(s?.value||"").trim();if(!e||!a)return;let c=[[d,a].filter(Boolean).join(" "),e].join(" "),h=await N(c,5),v=[...new Set(h.map(g=>g.properties.postcode).filter(Boolean))];v.length&&(r?.value.trim()||(v.length===1?(r.value=v[0],f.hidden=!0):E(f,v,g=>{r.value=g})))}async function N(e,a=10){let d=new URLSearchParams({q:e,limit:String(a),lang:re()});try{let c=await fetch(`https://photon.komoot.io/api/?${d}`),h=c.ok?(await c.json()).features||[]:[],v=q();return v?h.filter(g=>g.properties.countrycode?.toLowerCase()===v):h}catch{return[]}}let k=[],x;function R(e,a){return e.city?.toLowerCase()===a||e.name?.toLowerCase()===a||e.town?.toLowerCase()===a||e.village?.toLowerCase()===a}let M=new Set(["de","at","ch"]);async function _(e){let a=q();if(!M.has(a))return null;let d=new URLSearchParams({name:e,pageSize:"50"});try{let c=await fetch(`https://openplzapi.org/${a}/Localities?${d}`);if(!c.ok)return null;let h=await c.json(),v=parseInt(c.headers.get("x-total-pages")||"1",10),g=Array.isArray(h)?[...h]:[];for(let C=2;C<=Math.min(v,5);C++){let K=new URLSearchParams({name:e,pageSize:"50",page:String(C)});try{let V=await fetch(`https://openplzapi.org/${a}/Localities?${K}`);V.ok&&g.push(...await V.json())}catch{break}}let w=e.toLowerCase(),P=g.filter(C=>C.name?.toLowerCase()===w).map(C=>C.postalCode).filter(Boolean);return Q([...new Set(P)])}catch{return null}}async function G(){let e=(l?.value||"").trim();if(!e){k=[];return}let a=await _(e);if(a!==null){k=a,r?.value.trim()||a.length===1&&(r.value=a[0],f.hidden=!0);return}let d=e.toLowerCase(),c=await N(e,150),h=[...new Set(c.filter(w=>R(w.properties,d)).map(w=>w.properties.postcode).filter(Boolean))],v=c.find(w=>w.properties.osm_key==="place"&&(w.properties.name?.toLowerCase()===d||w.properties.town?.toLowerCase()===d||w.properties.village?.toLowerCase()===d))||c[0];if(h.length>0&&v?.geometry?.coordinates){let[w,P]=v.geometry.coordinates,C=h[0].slice(0,3),K=new URLSearchParams({q:C,limit:"50",lang:re()});K.set("lat",String(P)),K.set("lon",String(w));try{let V=await fetch(`https://photon.komoot.io/api/?${K}`),ae=V.ok?await V.json():{features:[]},J=q();ae.features.filter(ne=>(!J||ne.properties.countrycode?.toLowerCase()===J)&&R(ne.properties,d)&&ne.properties.postcode?.startsWith(C)).forEach(ne=>h.push(ne.properties.postcode))}catch{}}let g=Q([...new Set(h)]);k=g,r?.value.trim()||g.length===1&&(r.value=g[0],f.hidden=!0)}let b=new Set(["city","town","village","municipality","borough","suburb"]),y=null;async function I(e){let a=new URLSearchParams({q:e,limit:"50",lang:re()}),d=parseFloat($?.value),c=parseFloat(S?.value),h=!isNaN(d)&&!isNaN(c)?[d,c]:ve[q()]||null;h&&(a.set("lat",String(h[0])),a.set("lon",String(h[1])));try{let v=await fetch(`https://photon.komoot.io/api/?${a}`),g=v.ok?await v.json():{features:[]},w=q(),P=g.features.filter(C=>C.properties.osm_key==="place"&&b.has(C.properties.osm_value)&&(!w||C.properties.countrycode?.toLowerCase()===w));return Q([...new Set(P.map(C=>C.properties.name).filter(Boolean))])}catch{return[]}}function U(e){l.value=e,p.hidden=!0,y=null,G().then(()=>{!r?.value.trim()&&k.length>1?(H=E(f,k,a=>{r.value=a,f.hidden=!0,n?.focus()})||null,r?.focus()):!r?.value.trim()&&k.length===1&&r?.focus()})}l?.addEventListener("input",()=>{r?.value.trim()&&(r.value="",f.hidden=!0,k=[]),n?.value.trim()&&(n.value="",i.hidden=!0),s?.value.trim()&&(s.value="");let e=l.value.trim();if(clearTimeout(x),e.length<2){p.hidden=!0,G();return}x=setTimeout(async()=>{let a=await I(e);y=E(p,a,U)||null,G()},300)}),l?.addEventListener("keydown",e=>{y?.nav(e)}),l?.addEventListener("blur",()=>{setTimeout(()=>{p.hidden=!0},150),G().then(()=>{!r?.value.trim()&&k.length>1&&(H=E(f,k,e=>{r.value=e,f.hidden=!0,n?.focus()})||null)})});let j;async function W(e){let a=q();if(M.has(a))try{let c=new URLSearchParams({postalCode:e,pageSize:"50"}),h=await fetch(`https://openplzapi.org/${a}/Localities?${c}`);if(h.ok){let v=await h.json();return Q([...new Set((Array.isArray(v)?v:[]).map(g=>g.postalCode).filter(g=>g?.startsWith(e)))])}}catch{}let d=await N(e,20);return Q([...new Set(d.map(c=>c.properties.postcode).filter(c=>c?.startsWith(e)))])}async function Y(){let e=(r?.value||"").trim();if(!e)return;let a=q();if(M.has(a))try{let h=new URLSearchParams({postalCode:e,pageSize:"5"}),v=await fetch(`https://openplzapi.org/${a}/Localities?${h}`);if(v.ok){let g=await v.json(),w=[...new Set((Array.isArray(g)?g:[]).map(P=>P.name).filter(Boolean))];!l?.value.trim()&&w.length===1&&(l.value=w[0]);return}}catch{}let d=await N(e),c=[...new Set(d.map(h=>h.properties.city||h.properties.name).filter(Boolean))];!l?.value.trim()&&c.length===1&&(l.value=c[0])}r?.addEventListener("input",()=>{l?.value.trim()&&(l.value="",p.hidden=!0),n?.value.trim()&&(n.value="",i.hidden=!0),s?.value.trim()&&(s.value="");let e=(r.value||"").trim();if(clearTimeout(j),f.hidden=!0,e.length<2){j=setTimeout(Y,500);return}let a=k.filter(d=>d.startsWith(e));a.length?H=E(f,a,d=>{r.value=d,f.hidden=!0,Y(),n?.focus()})||null:e.length>=2&&(j=setTimeout(async()=>{let d=await W(e);H=E(f,d,c=>{r.value=c,f.hidden=!0,Y(),n?.focus()})||null},300)),j=setTimeout(Y,500)}),r?.addEventListener("blur",()=>{clearTimeout(j),setTimeout(()=>{f.hidden=!0},150),Y()});let ee;n.addEventListener("input",()=>{let e=n.value.trim();if(clearTimeout(ee),e.length<1){i.hidden=!0;return}ee=setTimeout(async()=>{let a=await T(e);D=E(i,a,A)||null},300)}),n.addEventListener("keydown",e=>{D?.nav(e)}),n.addEventListener("blur",()=>setTimeout(()=>{i.hidden=!0},150));let F;s?.addEventListener("input",()=>{clearTimeout(F),F=setTimeout(z,500)}),s?.addEventListener("blur",()=>{clearTimeout(F),z()});let H=null;r?.addEventListener("focus",()=>{!r.value.trim()&&k.length>1&&(H=E(f,k,e=>{r.value=e,f.hidden=!0,Y(),n?.focus()})||null)}),r?.addEventListener("keydown",e=>{H?.nav(e)})}function Ie(t,o,n,s=null){let l=$=>(t.elements[$]?.value||"").trim(),r=[...t.querySelectorAll('input[name="workshop"]:checked')].map($=>$.value),m=!!o&&!!s,i=($,S,q="_No response_")=>{let E=l(S)||"";if(m){let D=s[S]??"";return E===D?null:`### ${$}

~~${D||"_empty_"}~~ \u2192 **${E||"_empty_"}**`}return`### ${$}

${E||q}`},p=null;if(n){let $=ce.map(([S])=>`- [${r.includes(S)?"x":" "}] ${S}`).join(`
`);m?r.sort().join(",")!==s._workshops&&(p=`### Workshop types (optional)

${$}`):p=`### Workshop types (optional)

${$}`}else m||(p=`### Workshop types (optional)

_No response_`);let f=[o?`### Existing ID

${o.ID}`:null,i("Name","name"),i("Country","country"),i("City","city"),i("Postal code","plz"),i("Street","street_name"),i("Street number","street_number"),i("Address addition","street_ext"),i("Latitude","lat"),i("Longitude","long"),i("Style","style"),p,m?null:`### Workshops submitted

${n?"yes":"no"}`,i("Website (URL)","url"),i("Link display text","url_text"),i("Weekly open day (optional)","weekly_weekday"),i("Weekly open time (optional)","weekly_time"),i("SpaceAPI Endpoint (optional)","spaceapi"),i("Event calendar URL (optional)","events_url")].filter(Boolean);return m&&f.length===1&&f.push("_No changes detected._"),f.join(`

`)}function Ne(){try{return localStorage.getItem("admin-pat")||""}catch{return""}}async function Pe(t,o,n,s=fetch){let l=await s(`https://api.github.com/repos/${we}/issues`,{method:"POST",headers:{Authorization:`Bearer ${t}`,Accept:"application/vnd.github+json","Content-Type":"application/json"},body:JSON.stringify({title:o,body:n})});if(!l.ok)throw new Error(`GitHub ${l.status}`);let r=await l.json();if(!r?.number||!/^https:\/\/github\.com\//.test(r.html_url||""))throw new Error("unerwartete Antwort");return r}async function Ee(t,o,n,s=null,l=!0,r=null){let m=n.querySelector(".addspace-status"),i=n.querySelector(".addspace-submit-btn");if(t.elements.hp_url.value!=="")return;if(!s&&Date.now()-o<3e3){m.textContent=X("statusTooFast","Please take a moment to fill in the form completely.");return}let p=t.elements.name.value.trim(),f=t.elements.lat.value.trim(),$=t.elements.long.value.trim(),S=t.elements.url.value.trim(),q=t.elements.style;if(!p||!f||!$||!S||!s&&!q.value){p&&f&&$&&S&&q.focus(),m.textContent=X("statusRequired","Please fill in all required fields.");return}let E=!!s,D=E?`update makerspace: ${p} (ID ${s.ID})`:`neuer Makerspace: ${p}`,T=Ie(t,s,l,r),A=E?X("statusCorrectionSuccess","Correction submitted"):X("statusSuccess","Submitted"),z=Ne();if(z){i&&(i.disabled=!0);try{let x=await Pe(z,D,T),R=Object.assign(document.createElement("a"),{href:x.html_url,target:"_blank",rel:"noopener",textContent:`#${x.number} \u2197`});m.replaceChildren(`\u2705 ${A} \u2014 Issue `,R);return}catch(x){console.warn("Issue per Token nicht angelegt \u2014 Fallback auf GitHub-Tab:",x.message)}finally{i&&(i.disabled=!1)}}let N=`https://github.com/${we}/issues/new?title=${encodeURIComponent(D)}&body=${encodeURIComponent(T)}`;window.open(N,"_blank","noopener")?m.innerHTML=`\u2705 ${A} \u2014 ${X("statusGitHubOpened","GitHub opened in new tab")}.`:m.innerHTML=`<a href="${N}" target="_blank" rel="noopener">${X("statusViewIssue","Open on GitHub")} \u2197</a>`}var u=(t,o)=>window.i18n?.t(`addMakerspace.${t}`)??o,O=(t,o)=>window.i18n?.t(t)??o,B=(t,o)=>window.i18n?.t(`settings.${t}`)??o,me=()=>window.i18n?.get("embedGuide")||{},ze=()=>window.i18n?.get("about")||{};function Oe(){let t={feat:[],...ze()};return`
    <div class="embed-tab-panel" data-tab="about" hidden>
      <p class="embed-tab-intro">${t.lead}</p>
      <h3 class="embed-h3">${t.featH}</h3>
      <ul class="about-features">${t.feat.map(o=>`<li>${o}</li>`).join("")}</ul>
      <h3 class="embed-h3">${t.makerH}</h3><p>${t.makerP}</p>
      <h3 class="embed-h3">${t.fablabH}</h3><p>${t.fablabP}</p>
      <h3 class="embed-h3">${t.hackH}</h3><p>${t.hackP}</p>
      <h3 class="embed-h3">${t.diffH}</h3><p>${t.diffP}</p>
      <p style="margin-top:24px;"><a href="/" class="embed-cta-link">${t.cta}</a></p>
    </div>`}function je(){let t=me();return`
        <div class="embed-tab-panel" data-tab="embed" hidden>
          <p class="embed-tab-intro">${t.lead}</p>
          <h3 class="embed-h3">${t.previewH}</h3>

          <h4 class="embed-h4">${t.m440}</h4>
          <div class="embed-preview embed-preview-440">
            <iframe src="embed.html?id=1&friends=73,187,45,67&noscroll=1" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h4 class="embed-h4">${t.m640}</h4>
          <div class="embed-preview embed-preview-640">
            <iframe src="embed.html?id=1&friends=2,45,67&noscroll=1&minimap" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
          </div>

          <h3 class="embed-h3">${t.iframeH}</h3>
          <p>${t.iframeP}</p>

          <h4 class="embed-h4">${t.m440}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${se.escapeHtml(Se)}</pre>
            <button class="embed-copy-btn">${t.copy}</button>
          </div>

          <h4 class="embed-h4">${t.m640}</h4>
          <div class="embed-code-block">
            <pre class="embed-snippet">${se.escapeHtml(Le)}</pre>
            <button class="embed-copy-btn">${t.copy}</button>
          </div>

          <h4 class="embed-h4">${t.paramH}</h4>
          <table class="embed-param-table">
            <thead><tr><th>${t.thParam}</th><th>${t.thDesc}</th><th>${t.thEx}</th></tr></thead>
            <tbody>
              <tr>
                <td><code>id</code> <span class="embed-pill embed-pill-required">${t.required}</span></td>
                <td>${t.idDesc}</td>
                <td><code>id=1</code></td>
              </tr>
              <tr>
                <td><code>friends</code> <span class="embed-pill">${t.optional}</span></td>
                <td>${t.friendsDesc}</td>
                <td><code>friends=12,34,56</code></td>
              </tr>
            </tbody>
          </table>

          <h3 class="embed-h3">${t.faqH}</h3>
          <p><strong>${t.q1}</strong><br>
            ${t.a1}</p>
          <p><strong>${t.q2}</strong><br>
            ${t.a2}</p>
          <p><strong>${t.q3}</strong><br>
            ${t.a3}</p>
        </div><!-- /embed panel -->`}function Fe(t){de(),ie.searchHeader?.handleItemClick(t);let o=ie.markerById.get(t.ID);if(!o)return;let n=()=>{o.isPopupOpen()||(o._openedByItemClick=!0,o.openPopup()),window.mapUtils?.setStickyPopup?.(o)};setTimeout(()=>{let s=window.clusterGroup;o._map||o._icon||!s?.zoomToShowLayer?n():s.zoomToShowLayer(o,n)},500)}function Ve(t,{editId:o=null}={}){let n=document.querySelector(".embed-overlay");if(n&&o==null){n.querySelector(`.embed-tab[data-tab="${t}"]`)?.click();return}n&&de(),Be(t,{editId:o})}document.addEventListener("keydown",t=>{t.key==="Escape"&&de()});function de(){let t=document.querySelector(".embed-backdrop");t&&(t.classList.remove("show"),t.classList.add("fade-out"),setTimeout(()=>t.remove(),300)),document.querySelector(".embed-overlay")?.remove(),document.body.style.overflow=""}function pe(t,o=""){return t.map(n=>{let[s,l]=Array.isArray(n)?n:[n,n];return`<option value="${s}"${s===o?" selected":""}>${l}</option>`}).join("")}var Se=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2"
  width="100%"
  height="440px"
  frameborder="0">
</iframe>`,Le=`<iframe
  src="https://makerspac.es/embed.html?id=YOUR_ID&friends=ID1,ID2&minimap"
  width="100%"
  height="640px"
  frameborder="0">
</iframe>`;function Be(t="addspace",{editId:o=null}={}){if(document.querySelector(".embed-overlay"))return;let n=document.createElement("div");n.className="map-backdrop embed-backdrop",n.style.zIndex="99999",document.body.appendChild(n),requestAnimationFrame(()=>n.classList.add("show"));let s=document.createElement("div");s.className="embed-overlay",s.innerHTML=`
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${B("moreTitle","more on makerspac.es")}</h2>
          <div class="embed-tabs">
            <!-- F\xFCnf feste Reiter; auf dem Handy nur Icons, nur der aktive zeigt sein Wort (CSS). aria-label/title f\xFCr die reinen Icons. -->
            <button class="embed-tab active" data-tab="addspace" aria-label="${B("moreAdd","add space")}" title="${B("moreAdd","add space")}"><i class="fas fa-square-plus"></i> <span class="tab-label-full">${B("moreAdd","add space")}</span><span class="tab-label-short">add</span></button>
            <button class="embed-tab" data-tab="editspace" aria-label="${B("moreEdit","edit space")}" title="${B("moreEdit","edit space")}"><i class="fas fa-pen-to-square"></i> <span class="tab-label-full">${B("moreEdit","edit space")}</span><span class="tab-label-short">edit</span></button>
            <button class="embed-tab" data-tab="embed" aria-label="${B("moreEmbed","embed")}" title="${B("moreEmbed","embed")}"><i class="fas fa-code"></i> <span class="tab-label-full">${B("moreEmbed","embed")}</span><span class="tab-label-short">embed</span></button>
            <button class="embed-tab" data-tab="about" aria-label="${B("moreAbout","about")}" title="${B("moreAbout","about")}"><i class="fas fa-circle-info"></i> <span class="tab-label-full">${B("moreAbout","about")}</span><span class="tab-label-short">about</span></button>
            <button class="embed-tab" data-tab="changes" aria-label="${Z(window.i18n?.currentLang).tab}" title="${Z(window.i18n?.currentLang).tab}"><i class="fas fa-newspaper"></i> <span class="tab-label-full">${Z(window.i18n?.currentLang).tab}</span><span class="tab-label-short">${Z(window.i18n?.currentLang).tab}</span></button>
          </div>
        </div>
        <button class="embed-close-btn" aria-label="Close"><i class="fas fa-times"></i></button>
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        <!-- \u2500\u2500 Tab: Add Space \u2500\u2500 -->
        <div class="embed-tab-panel" data-tab="addspace">
          <p class="embed-tab-intro addspace-intro">${u("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it.")}</p>
          <!-- Top area: silver background -->
          <div class="addspace-top-area">
            <!-- Search (edit mode only) -->
            <div class="addspace-lookup" hidden>
              <div class="addspace-lookup-field">
                <input type="text" class="addspace-input addspace-lookup-input"
                       placeholder="${u("lookupPlaceholder","Name, city, postal code or ID")}"
                       autocomplete="off" spellcheck="false">
                <div class="addspace-lookup-results" hidden></div>
              </div>
            </div>

          </div><!-- /addspace-top-area -->
          <hr class="addspace-lookup-divider">

          <form class="addspace-form" novalidate>
            <!-- Honeypot: bots fill this, humans don't -->
            <input name="hp_url" autocomplete="off" tabindex="-1" aria-hidden="true"
                   style="position:absolute;left:-9999px;opacity:0;height:0;pointer-events:none">

            <h3 class="embed-h3">${u("sectionSpaceInfo","Space info")}</h3>

            <label class="addspace-label">${u("labelName","Name")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
            <input type="text" name="name" class="addspace-input" required placeholder="${u("namePlaceholder","Your Makerspace Name")}">

            <label class="addspace-label">${O("filter.style","Style")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
            <select name="style" class="addspace-input" required><option value="" disabled selected hidden>${u("stylePlaceholder","\u2014 please choose \u2014")}</option>${pe([["for all",O("style.forAll","for all")],["for youth",O("style.forYouth","for youth")],["for students",O("style.forStudents","for students")],["commercial",O("style.commercial","commercial")]])}</select>

            <label class="addspace-label">${u("labelWebsite","Website")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
            <input type="url" name="url" class="addspace-input" required placeholder="https://">

            <label class="addspace-label">${u("labelLinkText","Link display text")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
            <input type="text" name="url_text" class="addspace-input" required>

            <h3 class="embed-h3">${u("sectionLocation","Location")}</h3>

            <div class="addspace-row">
              <div>
                <label class="addspace-label">${u("labelLatitude","Latitude")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="lat" class="addspace-input" required>
              </div>
              <div>
                <label class="addspace-label">${u("labelLongitude","Longitude")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="long" class="addspace-input" required>
              </div>
            </div>
            <div class="addspace-map-preview"></div>

            <div class="addspace-row">
              <div>
                <label class="addspace-label">${O("filter.country","Country")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <select name="country" class="addspace-input">${pe([["Germany",O("countries.Germany","Germany")],["Austria",O("countries.Austria","Austria")],["Switzerland",O("countries.Switzerland","Switzerland")],["Netherlands",O("countries.Netherlands","Netherlands")],["Belgium",O("countries.Belgium","Belgium")],["Denmark",O("countries.Denmark","Denmark")],["Ukraine",O("countries.Ukraine","Ukraine")],["other",u("countryOther","other")]])}</select>
              </div>
              <div>
                <label class="addspace-label">${u("labelCity","City")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="city" class="addspace-input" required autocomplete="off">
              </div>
              <div class="addspace-col-narrow">
                <label class="addspace-label">${u("labelPostalCode","Postal code")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="plz" class="addspace-input" required autocomplete="off">
              </div>
            </div>

            <div class="addspace-row">
              <div class="addspace-street-wrap">
                <label class="addspace-label">${u("labelStreet","Street")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="street_name" class="addspace-input" required autocomplete="off">
              </div>
              <div class="addspace-col-narrow">
                <label class="addspace-label">${u("labelStreetNo","Street no.")} <span class="embed-pill embed-pill-required">${u("required","required")}</span></label>
                <input type="text" name="street_number" class="addspace-input" required autocomplete="off">
              </div>
              <div>
                <label class="addspace-label">${u("labelAddressAddition","Address addition")}</label>
                <input type="text" name="street_ext" class="addspace-input" autocomplete="off">
              </div>
            </div>

            <h3 class="embed-h3">${O("filter.workshops","Workshops")} <span class="embed-pill">${u("optional","optional")}</span></h3>
            <p class="addspace-enrich-warning" hidden>${u("workshopLoadError","\u26A0 Workshop data could not be loaded \u2014 please check all workshops that apply manually.")}</p>
            <div class="addspace-checkboxes">
              ${ce.map(([e,a])=>`
                <label class="addspace-checkbox-label">
                  <input type="checkbox" name="workshop" value="${e}"> ${O(`workshops.${a}`,e)}
                </label>`).join("")}
            </div>

            <h3 class="embed-h3">${u("sectionMeeting","Regular meeting")} <span class="embed-pill">${u("optional","optional")}</span></h3>
            <div class="addspace-row">
              <div>
                <label class="addspace-label">${u("labelWeekday","Weekday")}</label>
                <select name="weekly_weekday" class="addspace-input">
                  <option value="">${u("weekdayNone","\u2014 none \u2014")}</option>
                  ${pe([["Monday",u("weekdayMonday","Monday")],["Tuesday",u("weekdayTuesday","Tuesday")],["Wednesday",u("weekdayWednesday","Wednesday")],["Thursday",u("weekdayThursday","Thursday")],["Friday",u("weekdayFriday","Friday")],["Saturday",u("weekdaySaturday","Saturday")],["Sunday",u("weekdaySunday","Sunday")]])}
                </select>
              </div>
              <div>
                <label class="addspace-label">${u("labelTime","Time")}</label>
                <input type="text" name="weekly_time" class="addspace-input">
              </div>
            </div>

            <h3 class="embed-h3">${u("sectionOnline","Online presence")} <span class="embed-pill">${u("optional","optional")}</span></h3>

            <label class="addspace-label">${u("labelSpaceAPI","SpaceAPI Endpoint")}</label>
            <input type="url" name="spaceapi" class="addspace-input" placeholder="https://">

            <label class="addspace-label">${u("labelEventsUrl","Event calendar URL")}</label>
            <input type="url" name="events_url" class="addspace-input" placeholder="https://">

            <div class="addspace-submit-row">
              <button type="submit" class="addspace-submit-btn">${u("submitBtn","Submit to maintainers")}</button>
              <span class="addspace-status"></span>
            </div>
          </form>
        </div><!-- /addspace panel -->

        <!-- \u2500\u2500 Tab: Embed guide \u2500\u2500 -->
        ${je()}

        ${Oe()}

        <!-- \u2500\u2500 Tab: new (letzte \xC4nderungen, nach Monaten) \u2500\u2500 -->
        <div class="embed-tab-panel" data-tab="changes" hidden>
          <p class="embed-tab-intro">${Z(window.i18n?.currentLang).intro}</p>
          <div class="changes-list"></div>
        </div>

      </div><!-- /.embed-modal-scroll -->
    </div>`,document.body.appendChild(s),document.body.style.overflow="hidden";let l=Date.now(),r=s.querySelector(".embed-modal-header"),m=s.querySelector(".embed-modal-scroll"),i=e=>{if(!s.isConnected){document.removeEventListener("keydown",i,!0);return}if((!["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName)||e.key==="Escape"||e.key==="Tab")&&e.stopImmediatePropagation(),e.key==="Escape"){p();return}if(e.key==="Tab"){let d=[...s.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(h=>h.offsetParent!==null);if(!d.length){e.preventDefault();return}((e.shiftKey?document.activeElement===d[0]:document.activeElement===d.at(-1))||!s.contains(document.activeElement))&&(e.preventDefault(),(e.shiftKey?d.at(-1):d[0]).focus())}};document.addEventListener("keydown",i,!0);let p=()=>{de(),document.removeEventListener("keydown",i,!0)};s.addEventListener("click",e=>{e.target===s&&p()}),s.querySelector(".embed-close-btn").addEventListener("click",p),m.addEventListener("scroll",()=>{r.classList.toggle("scrolled",m.scrollTop>=100)},{passive:!0});let f=e=>{m.scrollTop+=e.deltaY,e.preventDefault()};r.addEventListener("wheel",f,{passive:!1});let $=!1;async function S(){if($)return;$=!0;let e=s.querySelector(".changes-list"),a=[];try{let d=await fetch("./data/changes.json");d.ok&&(a=(await d.json()).entries||[])}catch{}ye(e,a,{lang:window.i18n?.currentLang||"en",locationById:ie.locationById,onOpen:Fe})}let q={editspace:"addspace"};function E(e,{focus:a=!0}={}){s.querySelectorAll(".embed-tab").forEach(c=>c.classList.toggle("active",c.dataset.tab===e));let d=q[e]||e;s.querySelectorAll(".embed-tab-panel").forEach(c=>{c.hidden=c.dataset.tab!==d}),m.scrollTop=0,r.classList.remove("scrolled"),d==="addspace"&&b(e==="editspace",{focus:a}),e==="changes"&&S()}s.querySelectorAll(".embed-tab").forEach(e=>{e.addEventListener("click",()=>E(e.dataset.tab))});let D=[Se,Le];s.querySelectorAll(".embed-copy-btn").forEach((e,a)=>{e.addEventListener("click",()=>{navigator.clipboard.writeText(D[a]),e.textContent=me().copied,setTimeout(()=>{e.textContent=me().copy},2500)})});let T=null,A=!0,z=null,N=s.querySelector(".addspace-lookup"),k=s.querySelector(".addspace-lookup-input"),x=s.querySelector(".addspace-lookup-results"),R=s.querySelector(".addspace-submit-btn"),M=s.querySelector(".addspace-enrich-warning"),_=s.querySelector(".addspace-form"),G=s.querySelector(".addspace-intro");function b(e,{focus:a=!0}={}){G&&(G.textContent=e?u("editIntro","Pick an existing makerspace and change its details. A maintainer will review and publish the change."):u("tabIntro","Submit your makerspace to the map. A maintainer will review and publish it.")),N.hidden=!e,_.hidden=e,e||ee(),e&&a&&requestAnimationFrame(()=>k.focus())}let y=-1;function I(e){let a=[...x.querySelectorAll(".addspace-lookup-item")];y=Math.max(-1,Math.min(a.length-1,e)),a.forEach((d,c)=>d.classList.toggle("is-active",c===y)),y>=0&&a[y].scrollIntoView({block:"nearest"})}function U(e){if(x.innerHTML="",y=-1,!e.length){x.hidden=!0;return}e.forEach(a=>{let d=document.createElement("button");d.type="button",d.className="addspace-lookup-item",d.textContent=`ID ${a.ID} - ${a.name} - ${a.loc?.plz?te(a.loc)+" ":""}${a.loc?.city||""}`,d._loc=a,d.addEventListener("mousedown",c=>{c.preventDefault(),W(a,{refocus:!0})}),x.appendChild(d)}),x.hidden=!1}function j(e){T=e,k.value=`ID ${e.ID} - ${e.name} - ${e.loc?.plz?te(e.loc)+" ":""}${e.loc?.city||""}`,x.hidden=!0}function W(e,{refocus:a=!1}={}){j(e),Y(),a&&(k.focus({preventScroll:!0}),k.select())}async function Y(){if(!T)return;let e=T;_.hidden=!1,F?.invalidate(),_.reset(),requestAnimationFrame(()=>{_.querySelector(".embed-h3")?.scrollIntoView({behavior:"smooth",block:"start"})});let a=(w,P)=>{let C=_.elements[w];C&&P!=null&&P!==""&&(C.value=P)};a("name",e.name),a("city",e.loc?.city),a("plz",te(e.loc)),a("street_name",e.loc?.street?.name),a("street_number",e.loc?.street?.number),a("street_ext",e.loc?.street?.ext),a("lat",e.loc?.lat),a("long",e.loc?.long),_.querySelector('input[name="lat"]').dispatchEvent(new Event("blur")),a("url",e.link?.url),a("url_text",e.link?.text),e.style&&(_.elements.style.value=e.style),e.loc?.country&&(_.elements.country.value=e.loc.country),R.textContent=u("submitCorrectionBtn","Submit correction");let d=await ge();if(d===!1){A=!1,M.hidden=!1;return}A=!0,M.hidden=!0;let c=d[String(e.ID)]||{},h=new Set(c.workshops||[]);_.querySelectorAll('input[name="workshop"]').forEach(w=>{let P=ce.find(([C])=>C===w.value)?.[1];w.checked=P?h.has(P):!1});let v=fe[c.weekly?.weekday];v&&(_.elements.weekly_weekday.value=v),c.weekly?.time&&a("weekly_time",c.weekly.time),c.spaceapi?.endpoint&&a("spaceapi",c.spaceapi.endpoint),c.events&&a("events_url",c.events);let g={};["name","city","plz","street_name","street_number","street_ext","lat","long","url","url_text","style","country","weekly_weekday","weekly_time","spaceapi","events_url"].forEach(w=>{g[w]=(_.elements[w]?.value||"").trim()}),g._workshops=[..._.querySelectorAll('input[name="workshop"]:checked')].map(w=>w.value).sort().join(","),z=g}function ee(){T=null,A=!0,z=null,k.value="",x.hidden=!0,M.hidden=!0,R.textContent=u("submitBtn","Submit to maintainers"),_.hidden=!1,F?.invalidate(),_.reset()}k.addEventListener("input",()=>{T&&(T=null,_.hidden=!0),U(le(k.value))}),k.addEventListener("click",()=>{T&&k.select(),U(le(T?"":k.value))}),k.addEventListener("focus",()=>{k.select(),U(le(""))}),k.addEventListener("keydown",e=>{if(e.stopPropagation(),e.key==="ArrowDown")e.preventDefault(),x.hidden&&U(le("")),I(y+1);else if(e.key==="ArrowUp")e.preventDefault(),x.hidden||I(y-1);else if(e.key==="Enter"&&y>=0){e.preventDefault();let a=[...x.querySelectorAll(".addspace-lookup-item")];a[y]?._loc&&W(a[y]._loc,{refocus:!0})}else e.key==="Escape"&&(x.hidden=!0,y=-1)}),k.addEventListener("blur",()=>{setTimeout(()=>{x.hidden=!0},150)});let F=ke(s);$e(s),_.addEventListener("submit",async e=>{e.preventDefault(),await Ee(e.target,l,s,T,A,z)});let H=o!=null?window.locationById?.get(o):null;H?(E("editspace",{focus:!1}),W(H)):t!=="addspace"&&E(t)}export{Ve as openOverlayTab};
//# sourceMappingURL=embed-overlay-VZXZECD7.js.map
