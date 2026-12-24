import{a as c,c as u,e as p,f as v}from"./chunk-RII3Y73L.js";import{a as f}from"./chunk-ZZDRODQG.js";import{a as m}from"./chunk-JFJ65GYJ.js";var y=[{code:"de",flag:"de",name:"Deutsch"},{code:"en",flag:"gb",name:"English"},{code:"fr",flag:"fr",name:"Fran\xE7ais"},{code:"nl",flag:"nl",name:"Nederlands"},{code:"it",flag:"it",name:"Italiano"},{code:"da",flag:"dk",name:"Dansk"},{code:"uk",flag:"ua",name:"\u0423\u043A\u0440\u0430\u0457\u043D\u0441\u044C\u043A\u0430"}],$=[{tab:"addspace",icon:"fa-square-plus",key:"moreAdd"},{tab:"editspace",icon:"fa-pen-to-square",key:"moreEdit"},{tab:"embed",icon:"fa-code",key:"moreEmbed"},{tab:"about",icon:"fa-circle-info",key:"moreAbout"},{tab:"changes",icon:"fa-newspaper",key:"moreNews"}],h=(i,e,t)=>`
  <div class="settings-header-content">
    <i class="fas ${e}"></i>
    <span data-label="${t}">${i(t)}</span>
  </div>`,g=(i,{data:e,icon:t,key:s,name:a,pos:n="bottom-left",large:o,danger:r})=>`<span class="settings-icon-btn${r?" settings-icon-danger":""}" ${e} aria-label="${s?i(s):a}"${s?` data-aria="${s}"`:""} role="tooltip" data-microtip-position="${n}"${o?' data-microtip-size="large"':""}><i class="${t}"></i></span>`,d=(i,e,t,s)=>`
  <div class="settings-header">
    ${h(i,e,t)}
    <div class="settings-header-icons">${s.map(a=>g(i,a)).join("")}</div>
  </div>`,E=i=>`
  <div class="settings-header settings-title-header">
    ${h(i,"fa-gear","title")}
    <button class="settings-close-btn"><i class="fas fa-xmark"></i></button>
  </div>`,S=i=>`
  <div class="settings-header settings-header-languages">
    <div class="settings-header-row">${h(i,"fa-language","language")}</div>
    <div class="settings-header-row">
      <div class="settings-header-icons settings-language-icons">
        ${y.map(({code:e,flag:t,name:s},a)=>{let n=a>=y.length-2?"bottom-left":"bottom";return`<span class="fi fi-${t} settings-icon-btn settings-flag-btn" data-lang="${e}" aria-label="${s}" role="tooltip" data-microtip-position="${n}"></span>`}).join("")}
      </div>
    </div>
  </div>`,q=i=>`
  <div class="settings-header settings-header-notify is-hidden">
    ${h(i,"fa-bell","notifications")}
    <div class="settings-header-icons">
      ${g(i,{data:'data-push="on"',icon:"fas fa-bell",key:"notificationsOn",large:!0})}
      ${g(i,{data:'data-push="off"',icon:"fas fa-bell-slash",key:"notificationsOff",large:!0})}
    </div>
    <p class="settings-hint" hidden></p>
  </div>`,A=i=>`
  <div class="settings-header settings-title-header settings-more-heading">
    <div class="settings-header-content"><span data-label="moreTitle">${i("moreTitle")}</span></div>
  </div>
  ${$.map(({tab:e,icon:t,key:s})=>`
    <button type="button" class="settings-header settings-more-link" data-tab="${e}">
      <div class="settings-header-content"><i class="fas ${t}" aria-hidden="true"></i><span data-label="${s}">${i(s)}</span></div>
    </button>`).join("")}`,b=i=>[E(i),S(i),d(i,"fa-circle-half-stroke","colorScheme",[{data:'data-mode="auto"',icon:"fas fa-adjust",key:"auto",pos:"bottom"},{data:'data-mode="light"',icon:"far fa-circle",key:"light"},{data:'data-mode="dark"',icon:"fas fa-circle",key:"dark"}]),d(i,"fa-circle-nodes","clustering",[{data:'data-cluster="on"',icon:"fas fa-circle-nodes",key:"clusteringOn",pos:"bottom"},{data:'data-cluster="off"',icon:"fas fa-location-dot",key:"clusteringOff"}]),d(i,"fa-route","mapService",[{data:'data-nav="osm"',icon:"fas fa-map",name:"OpenStreetMap",pos:"bottom"},{data:'data-nav="google"',icon:"fab fa-google",name:"Google Maps",pos:"bottom"},{data:'data-nav="apple"',icon:"fab fa-apple",name:"Apple Maps",pos:"bottom"}]),q(i),d(i,"fa-floppy-disk","savedSettings",[{data:'data-action="qr-settings"',icon:"fas fa-qrcode",key:"qrSettings"},{data:'data-action="delete-all"',icon:"fas fa-trash",key:"deleteAll",danger:!0}]),A(i)].join("");async function k(i){await u("css/settings-TGGF7HAU.css");let e=window.currentLanguage||"de",t=window.translations||{},s=document.createElement("div");s.className="sync-dialog-overlay",s.innerHTML=`
    <div class="sync-dialog">
      <h2>${t.settings?.qrTitle?.[e]||"\xDCbergib Einstellungen und Lesezeichen an ein anderes Ger\xE4t"}</h2>
      <div class="sync-section">
        <div class="sync-qr-container" id="qr-settings-code"></div>
      </div>
      <div class="sync-actions">
        <button class="sync-btn sync-btn-primary" id="qr-settings-copy">
          <i class="fas fa-copy"></i> URL kopieren
        </button>
        <button class="sync-btn sync-btn-secondary" id="qr-settings-close">
          ${t.sync?.close?.[e]||"Schlie\xDFen"}
        </button>
      </div>
    </div>
  `,document.body.appendChild(s),p().then(a=>new a(s.querySelector("#qr-settings-code"),{text:i,width:200,height:200,colorDark:"#000000",colorLight:"#ffffff",correctLevel:a.CorrectLevel.M})).catch(()=>{}),s.querySelector("#qr-settings-close").addEventListener("click",()=>s.remove()),s.addEventListener("click",a=>{a.target===s&&s.remove()}),s.querySelector("#qr-settings-copy").addEventListener("click",()=>{navigator.clipboard.writeText(i).then(()=>f("\u2713 URL kopiert"))})}function w(i,{question:e,yes:t,onConfirm:s}){document.querySelector(".settings-confirm-tooltip")?.remove();let a=document.createElement("div");a.className="settings-confirm-tooltip",a.innerHTML=`<span>${e}</span> <button class="settings-confirm-yes">${t}</button>`,document.body.appendChild(a);let n=i.getBoundingClientRect();a.style.left=n.left+n.width/2+"px",a.style.top=n.top-8+"px",requestAnimationFrame(()=>a.classList.add("show"));let o=l=>{a.contains(l.target)||l.target===i||r()},r=()=>{a.remove(),document.removeEventListener("click",o,!0)};a.querySelector(".settings-confirm-yes").addEventListener("click",l=>{l.stopPropagation(),s(),r()}),setTimeout(()=>document.addEventListener("click",o,!0),0)}var L=class{constructor(e){this.store=e,this.push=null,this.el=document.createElement("div"),this.el.className="settings-popover is-hidden",this.el.innerHTML=b(t=>e.t(t)),this.connectRows(),m()&&this.makeMoreCollapsible(),e.container.appendChild(this.el)}get isOpen(){return!this.el.classList.contains("is-hidden")}toggle(){this.isOpen?this.close():this.open()}open(){this.el.classList.remove("is-hidden"),window.dispatchEvent(new Event("settingsPopoverOpened")),this.store.gearButton.style.visibility="hidden",this.refresh(),this.onKeydown=e=>{if(e.key!=="Escape")return;let t=document.querySelector(".sync-dialog-overlay");t?t.remove():this.close()},document.addEventListener("keydown",this.onKeydown),this.onOutsideClick=e=>{!this.store.container.contains(e.target)&&!e.target.closest(".sync-dialog-overlay")&&this.close()},this.outsideTimer=setTimeout(()=>document.addEventListener("click",this.onOutsideClick),100)}close(){this.el.classList.add("is-hidden"),this.store.gearButton.style.visibility="",clearTimeout(this.outsideTimer),document.removeEventListener("click",this.onOutsideClick),document.removeEventListener("keydown",this.onKeydown)}refresh(){let{store:e}=this;this.el.querySelectorAll("[data-label]").forEach(t=>{t.textContent=e.t(t.dataset.label)}),this.el.querySelectorAll("[data-aria]").forEach(t=>{t.setAttribute("aria-label",e.t(t.dataset.aria))}),this.markActive("lang",window.i18n?.currentLang??"de"),this.markActive("mode",c.get("color-scheme")||"auto"),this.markActive("nav",c.get("mapService")||"osm"),this.markActive("cluster",window.mapUtils?.isClusteringEnabled()??!0?"on":"off"),this.refreshNotifications().catch(()=>{})}markActive(e,t){this.el.querySelectorAll(`[data-${e}]`).forEach(s=>s.classList.toggle("active",s.dataset[e]===t))}onPick(e,t){this.el.querySelectorAll(`[data-${e}]`).forEach(s=>s.addEventListener("click",a=>{a.stopPropagation(),t(s.dataset[e],s)}))}connectRows(){let{store:e}=this;this.el.querySelector(".settings-close-btn").addEventListener("click",t=>{t.stopPropagation(),this.close()}),this.onPick("lang",t=>e.changeLanguage(t)),this.onPick("mode",t=>{e.setColorScheme(t),this.markActive("mode",t)}),this.onPick("cluster",t=>{window.mapUtils?.toggleClustering(t==="on"),this.refresh()}),this.onPick("nav",t=>this.setNavigationService(t)),this.onPick("push",t=>this.setNotifications(t==="on")),this.onPick("action",(t,s)=>{t==="qr-settings"?k(e.settingsLink()):this.confirmDeleteAll(s)}),this.onPick("tab",t=>{this.close(),v(t)})}setNavigationService(e){c.set("mapService",e),c.remove("mapServiceTimestamp"),this.markActive("nav",e),document.querySelectorAll(".navigation-icon").forEach(t=>t.setAttribute("data-service",e))}confirmDeleteAll(e){let{store:t}=this;w(e,{question:t.t("confirmDeleteSettings"),yes:t.t("confirmYes"),onConfirm:()=>t.resetAll()})}async loadPush(){return this.push||=await import("./push-notify-TOWAXO3C.js")}async refreshNotifications(){let e=await(await this.loadPush()).pushState();this.el.querySelector(".settings-header-notify").classList.toggle("is-hidden",e==="unsupported"),this.markActive("push",e==="on"?"on":"off");let t={"needs-install":"notificationsInstall",denied:"notificationsDenied"}[e];this.showHint(t?this.store.t(t):"")}async setNotifications(e){let t="";try{let s=await this.loadPush();e?await s.enable()&&s.initSync():await s.disable()}catch(s){console.warn("Push:",s),e&&(t=`${this.store.t("notificationsError")}: ${s?.message||s}`)}await this.refreshNotifications().catch(()=>{}),t&&this.showHint(t)}showHint(e){let t=this.el.querySelector(".settings-hint");t.textContent=e,t.hidden=!e}makeMoreCollapsible(){let e=this.el.querySelector(".settings-more-heading"),t=this.el.querySelectorAll(".settings-more-link");e.insertAdjacentHTML("beforeend",'<i class="fas fa-angle-down settings-more-chevron" aria-hidden="true"></i>'),e.setAttribute("role","button"),e.tabIndex=0;let s=n=>{t.forEach(o=>{o.hidden=!n}),e.setAttribute("aria-expanded",String(n)),e.classList.toggle("is-collapsed",!n)},a=n=>{n.stopPropagation(),s(t[0].hidden)};s(!1),e.addEventListener("click",a),e.addEventListener("keydown",n=>{(n.key==="Enter"||n.key===" ")&&(n.preventDefault(),a(n))})}};export{L as SettingsMenu};
//# sourceMappingURL=settings-menu-SFG5RINF.js.map
