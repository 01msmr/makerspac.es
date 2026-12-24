import{a as r,c as m,e as u,f as p}from"./chunk-SD3G57RI.js";import{a as v,b as y}from"./chunk-QSCKDSZF.js";import{a as b}from"./chunk-ZISQAPBN.js";import{a as c}from"./chunk-TDJSPTPS.js";var k=[{code:"de",flag:"de",name:"Deutsch"},{code:"en",flag:"gb",name:"English"},{code:"fr",flag:"fr",name:"Fran\xE7ais"},{code:"nl",flag:"nl",name:"Nederlands"},{code:"it",flag:"it",name:"Italiano"},{code:"da",flag:"dk",name:"Dansk"},{code:"uk",flag:"ua",name:"\u0423\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0430"}],A=[{tab:"addspace",icon:"fa-square-plus",key:"moreAdd"},{tab:"editspace",icon:"fa-pen-to-square",key:"moreEdit"},{tab:"embed",icon:"fa-code",key:"moreEmbed"},{tab:"about",icon:"fa-circle-info",key:"moreAbout"},{tab:"changes",icon:"fa-newspaper",key:"moreNews"}],l=(i,t,e)=>`
  <div class="settings-header-content">
    <i class="fas ${t}"></i>
    <span data-label="${e}">${i(e)}</span>
  </div>`,f=(i,{data:t,icon:e,key:s,name:a,pos:n="bottom-left",large:o,danger:d})=>`<span class="settings-icon-btn${d?" settings-icon-danger":""}" ${t} aria-label="${s?i(s):a}"${s?` data-aria="${s}"`:""} role="button tooltip" tabindex="0" data-microtip-position="${n}"${o?' data-microtip-size="large"':""}><i class="${e}"></i></span>`,g=(i,t,e,s)=>`
  <div class="settings-header">
    ${l(i,t,e)}
    <div class="settings-header-icons">${s.map(a=>f(i,a)).join("")}</div>
  </div>`,S=i=>`
  <div class="settings-header settings-title-header">
    ${l(i,"fa-gear","title")}
    <button class="settings-close-btn" aria-label="${i("close")}" data-aria="close"><i class="fas fa-xmark"></i></button>
  </div>`,q=i=>`
  <div class="settings-header settings-header-languages">
    <div class="settings-header-row">${l(i,"fa-language","language")}</div>
    <div class="settings-header-row">
      <div class="settings-header-icons settings-language-icons">
        ${k.map(({code:t,flag:e,name:s},a)=>{let n=a>=k.length-2?"bottom-left":"bottom";return`<span class="fi fi-${e} settings-icon-btn settings-flag-btn" data-lang="${t}" aria-label="${s}" role="button tooltip" tabindex="0" data-microtip-position="${n}"></span>`}).join("")}
      </div>
    </div>
  </div>`,C=[{icon:"fa-door-open",color:"--space-open",key:"legendOpen"},{icon:"fa-lock",color:"--space-closed",key:"legendClosed"},{icon:"fa-question-circle",color:"--space-unknown",key:"legendUnknown"},{icon:"fa-location-dot",color:"--space-hover",key:"legendNone"}],T=i=>`
  <div class="settings-header settings-header-languages">
    <div class="settings-header-row">${l(i,"fa-location-dot","legend")}</div>
    <ul class="settings-legend">${C.map(({icon:t,color:e,key:s})=>`<li><i class="fas ${t}" style="color:var(${e})" aria-hidden="true"></i><span data-label="${s}">${i(s)}</span></li>`).join("")}</ul>
  </div>`,x=i=>`
  <div class="settings-header settings-header-notify is-hidden">
    ${l(i,"fa-bell","notifications")}
    <div class="settings-header-icons">
      ${f(i,{data:'data-push="on"',icon:"fas fa-bell",key:"notificationsOn",large:!0})}
      ${f(i,{data:'data-push="off"',icon:"fas fa-bell-slash",key:"notificationsOff",large:!0})}
    </div>
    <p class="settings-hint" hidden></p>
  </div>`,P=i=>`
  <div class="settings-header settings-title-header settings-more-heading">
    <div class="settings-header-content"><span data-label="moreTitle">${i("moreTitle")}</span></div>
  </div>
  ${A.map(({tab:t,icon:e,key:s})=>`
    <button type="button" class="settings-header settings-more-link" data-tab="${t}">
      <div class="settings-header-content"><i class="fas ${e}" aria-hidden="true"></i><span data-label="${s}">${i(s)}</span></div>
    </button>`).join("")}`,w=i=>[S(i),T(i),q(i),g(i,"fa-circle-half-stroke","colorScheme",[{data:'data-mode="auto"',icon:"fas fa-adjust",key:"auto",pos:"bottom"},{data:'data-mode="light"',icon:"far fa-circle",key:"light"},{data:'data-mode="dark"',icon:"fas fa-circle",key:"dark"}]),g(i,"fa-circle-nodes","clustering",[{data:'data-cluster="on"',icon:"fas fa-circle-nodes",key:"clusteringOn",pos:"bottom"},{data:'data-cluster="off"',icon:"fas fa-location-dot",key:"clusteringOff"}]),g(i,"fa-route","mapService",[{data:'data-nav="osm"',icon:"fas fa-map",name:"OpenStreetMap",pos:"bottom"},{data:'data-nav="google"',icon:"fab fa-google",name:"Google Maps",pos:"bottom"},{data:'data-nav="apple"',icon:"fab fa-apple",name:"Apple Maps",pos:"bottom"}]),x(i),g(i,"fa-floppy-disk","savedSettings",[{data:'data-action="qr-settings"',icon:"fas fa-qrcode",key:"qrSettings"},{data:'data-action="delete-all"',icon:"fas fa-trash",key:"deleteAll",danger:!0}]),P(i)].join("");async function $(i){await m("css/settings-QZTHT5A3.css");let{i18n:t}=c,e=document.createElement("div");e.className="sync-dialog-overlay",e.innerHTML=`
    <div class="sync-dialog">
      <h2>${t?.get("settings.qrTitle")||"\xDCbergib Einstellungen und Lesezeichen an ein anderes Ger\xE4t"}</h2>
      <div class="sync-section">
        <div class="sync-qr-container" id="qr-settings-code"></div>
      </div>
      <div class="sync-actions">
        <button class="sync-btn sync-btn-primary" id="qr-settings-copy">
          <i class="fas fa-copy"></i> URL kopieren
        </button>
        <button class="sync-btn sync-btn-secondary" id="qr-settings-close">
          ${t?.get("sync.close")||"Schlie\xDFen"}
        </button>
      </div>
    </div>
  `,document.body.appendChild(e),u().then(s=>new s(e.querySelector("#qr-settings-code"),{text:i,width:200,height:200,colorDark:"#000000",colorLight:"#ffffff",correctLevel:s.CorrectLevel.M})).catch(()=>{}),e.querySelector("#qr-settings-close").addEventListener("click",()=>e.remove()),e.addEventListener("click",s=>{s.target===e&&e.remove()}),e.querySelector("#qr-settings-copy").addEventListener("click",()=>{navigator.clipboard.writeText(i).then(()=>y("\u2713 URL kopiert"))})}function E(i,{question:t,yes:e,onConfirm:s}){document.querySelector(".settings-confirm-tooltip")?.remove();let a=document.createElement("div");a.className="settings-confirm-tooltip",a.innerHTML=`<span>${t}</span> <button class="settings-confirm-yes">${e}</button>`,document.body.appendChild(a);let n=i.getBoundingClientRect();a.style.left=n.left+n.width/2+"px",a.style.top=n.top-8+"px",requestAnimationFrame(()=>a.classList.add("show"));let o=h=>{a.contains(h.target)||h.target===i||d()},d=()=>{a.remove(),document.removeEventListener("click",o,!0)};a.querySelector(".settings-confirm-yes").addEventListener("click",h=>{h.stopPropagation(),s(),d()}),setTimeout(()=>document.addEventListener("click",o,!0),0)}var L=class{constructor(t){this.store=t,this.push=null,this.el=document.createElement("div"),this.el.className="settings-popover is-hidden",this.el.setAttribute("role","dialog"),this.el.setAttribute("aria-label",t.t("title")),this.el.innerHTML=w(e=>t.t(e)),this.connectRows(),b()&&this.makeMoreCollapsible(),t.container.appendChild(this.el)}get isOpen(){return!this.el.classList.contains("is-hidden")}toggle(){this.isOpen?this.close():this.open()}open(){let t=this.store.gearButton.matches(":focus-visible");this.el.classList.remove("is-hidden"),v(),window.dispatchEvent(new Event("settingsPopoverOpened")),this.store.gearButton.style.visibility="hidden",this.refresh(),t&&this.el.querySelector(".settings-close-btn").focus(),this.onKeydown=e=>{if(e.key!=="Escape")return;let s=document.querySelector(".sync-dialog-overlay");s?s.remove():this.close()},document.addEventListener("keydown",this.onKeydown),this.onOutsideClick=e=>{!this.store.container.contains(e.target)&&!e.target.closest(".sync-dialog-overlay")&&this.close()},this.outsideTimer=setTimeout(()=>document.addEventListener("click",this.onOutsideClick),100)}close(){let t=this.el.contains(document.activeElement?.closest(":focus-visible")??null);if(this.el.classList.add("is-hidden"),this.store.gearButton.style.visibility="",t){let{gearButton:e}=this.store;e.style.transition="none",e.focus(),e.style.transition=""}clearTimeout(this.outsideTimer),document.removeEventListener("click",this.onOutsideClick),document.removeEventListener("keydown",this.onKeydown)}refresh(){let{store:t}=this;this.el.querySelectorAll("[data-label]").forEach(e=>{e.textContent=t.t(e.dataset.label)}),this.el.querySelectorAll("[data-aria]").forEach(e=>{e.setAttribute("aria-label",t.t(e.dataset.aria))}),this.markActive("lang",c.i18n?.currentLang??"de"),this.markActive("mode",r.get("color-scheme")||"auto"),this.markActive("nav",r.get("mapService")||"osm"),this.markActive("cluster",c.mapUtils?.isClusteringEnabled()??!0?"on":"off"),this.refreshNotifications().catch(()=>{})}markActive(t,e){this.el.querySelectorAll(`[data-${t}]`).forEach(s=>{let a=s.dataset[t]===e;s.classList.toggle("active",a),s.setAttribute("aria-pressed",String(a))})}onPick(t,e){this.el.querySelectorAll(`[data-${t}]`).forEach(s=>s.addEventListener("click",a=>{a.stopPropagation(),e(s.dataset[t],s)}))}connectRows(){let{store:t}=this;this.el.querySelector(".settings-close-btn").addEventListener("click",e=>{e.stopPropagation(),this.close()}),this.onPick("lang",e=>t.changeLanguage(e)),this.onPick("mode",e=>{t.setColorScheme(e),this.markActive("mode",e)}),this.onPick("cluster",e=>{c.mapUtils?.toggleClustering(e==="on"),this.refresh()}),this.onPick("nav",e=>this.setNavigationService(e)),this.onPick("push",e=>this.setNotifications(e==="on")),this.onPick("action",(e,s)=>{e==="qr-settings"?$(t.settingsLink()):this.confirmDeleteAll(s)}),this.onPick("tab",e=>{this.close(),p(e)})}setNavigationService(t){r.set("mapService",t),r.remove("mapServiceTimestamp"),this.markActive("nav",t),document.querySelectorAll(".navigation-icon").forEach(e=>e.setAttribute("data-service",t))}confirmDeleteAll(t){let{store:e}=this;E(t,{question:e.t("confirmDeleteSettings"),yes:e.t("confirmYes"),onConfirm:()=>e.resetAll()})}async loadPush(){return this.push||=await import("./push-notify-YQR7TCFJ.js")}async refreshNotifications(){let t=await(await this.loadPush()).pushState();this.el.querySelector(".settings-header-notify").classList.toggle("is-hidden",t==="unsupported"),this.markActive("push",t==="on"?"on":"off");let e={"needs-install":"notificationsInstall",denied:"notificationsDenied"}[t];this.showHint(e?this.store.t(e):"")}async setNotifications(t){let e="";try{let s=await this.loadPush();t?await s.enable()&&s.initSync():await s.disable()}catch(s){console.warn("Push:",s),t&&(e=`${this.store.t("notificationsError")}: ${s?.message||s}`)}await this.refreshNotifications().catch(()=>{}),e&&this.showHint(e)}showHint(t){let e=this.el.querySelector(".settings-hint");e.textContent=t,e.hidden=!t}makeMoreCollapsible(){let t=this.el.querySelector(".settings-more-heading"),e=this.el.querySelectorAll(".settings-more-link");t.insertAdjacentHTML("beforeend",'<i class="fas fa-angle-down settings-more-chevron" aria-hidden="true"></i>'),t.setAttribute("role","button"),t.tabIndex=0;let s=n=>{e.forEach(o=>{o.hidden=!n}),t.setAttribute("aria-expanded",String(n)),t.classList.toggle("is-collapsed",!n)},a=n=>{n.stopPropagation(),s(e[0].hidden)};s(!1),t.addEventListener("click",a),t.addEventListener("keydown",n=>{(n.key==="Enter"||n.key===" ")&&(n.preventDefault(),a(n))})}};export{L as SettingsMenu};
//# sourceMappingURL=settings-menu-RZBLLMEH.js.map
