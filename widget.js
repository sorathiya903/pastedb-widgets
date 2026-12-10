(() => {
  "use strict";
  const API_URL = "https://pastedb.netlify.app/api";
  const SITE_URL = "https://pastedb.netlify.app";

  class PasteDBWidget extends HTMLElement {
    static get observedAttributes(){ return ["pid","mode","theme","height","width","position","title"]; }
    constructor(){
      super();
      this.attachShadow({mode:"open"});
      this.isOpen=false; this.loading=false; this.contentText=""; this.pasteData=null; this.view="content";
      this.abortController=null; this.closeTimer=null;
    }
    connectedCallback(){
      if(this.mode==="floating" && !this.hasAttribute("position")) this.setAttribute("position","bottom-right");
      this.render(); this.loadPaste();
    }
    disconnectedCallback(){ if(this.abortController) this.abortController.abort(); clearTimeout(this.closeTimer); }
    attributeChangedCallback(name,oldValue,newValue){
      if(oldValue===newValue || !this.isConnected) return;
      this.render();
      if(name==="pid"){ this.contentText=""; this.pasteData=null; this.view="content"; this.loadPaste(); }
    }
    getAttr(n,f){ return this.getAttribute(n) || f; }
    get mode(){ return this.getAttr("mode","inline").toLowerCase(); }
    get theme(){ return this.getAttr("theme","light").toLowerCase(); }
    get isFloating(){ return this.mode==="floating"; }

    get styles(){
      const dark = this.theme==="dark";
      const bg = dark ? "#0a0a0c" : "#ffffff";
      const panel = dark ? "#121315" : "#f8fafc";
      const text = dark ? "#faf8f9" : "#111111";
      const muted = dark ? "#a1a1aa" : "#64748b";
      const border = dark ? "#232326" : "#e5e7eb";
      const codeBg = dark ? "#101012" : "#f8fafc";
      const accent = "#c8303a";
      const hover = dark ? "#1a1a1d" : "#f1f5f9";

      return `
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=JetBrains+Mono:wght@500;600&display=swap');
        :host{display:block;color:${text};font-family:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:500;font-size:14px;letter-spacing:-0.01em;box-sizing:border-box;z-index:999999;color-scheme:${dark ? "dark" : "light"}}
        *,*::before,*::after{box-sizing:border-box}
        button{border:1px solid ${border};background:${bg};color:${text};border-radius:10px;padding:8px 12px;font-family:"Inter",sans-serif;font-size:12.5px;font-weight:600;cursor:pointer;transition:.15s}
        button:hover{border-color:${dark ? "#3f3f46" : "#cbd5e1"};background:${hover}}
        button:active{transform:scale(.97)}
        button:focus-visible{outline:2px solid ${accent};outline-offset:2px}

        .widget{width:100%;height:${this.getAttr("height","400px")};min-height:160px;display:flex;flex-direction:column;overflow:hidden;background:${bg};border:1px solid ${border};border-radius:14px;color:${text};box-shadow:0 10px 30px rgba(0,0,0,.08)}

        .header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 12px 11px 14px;background:${panel};border-bottom:1px solid ${border};min-height:56px}
        .brand{display:flex;align-items:center;gap:10px;min-width:0}
        .logo-mark{width:30px;height:30px;flex-shrink:0;background:${accent};color:#fff;display:grid;place-items:center;font-weight:700;font-size:13px;border-radius:8px}
        .head-text{min-width:0;line-height:1.25}
        .heading{font-size:14px;font-weight:600;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .heading-sub{font-size:11px;color:${muted};font-weight:500}
        .actions{display:flex;align-items:center;gap:7px;flex-shrink:0}
        .copy-button{background:#111;color:#fff;border-color:#111}
        .copy-button:hover{background:#000;color:#fff}

        .content{flex:1;min-height:0;overflow:auto;padding:14px;background:${bg}}
        pre{margin:0;padding:16px;min-height:100%;overflow:auto;background:${codeBg};border:1px solid ${border};border-radius:10px;color:${text};font-family:"JetBrains Mono","SFMono-Regular",Consolas,monospace;font-size:13.5px;font-weight:500;line-height:1.7;white-space:pre;tab-size:2}
        .message{padding:18px;color:${muted};font-size:13px;line-height:1.6;font-weight:500}
        .error{color:${dark ? "#ff7a7a" : "#b91c1c"}}
        .footer{padding:10px 14px;border-top:1px solid ${border};color:${muted};font-size:11px;font-weight:500;display:flex;justify-content:space-between;align-items:center}
        .footer a{color:${text};font-weight:600;text-decoration:none}
        .footer a:hover{color:${accent}}

        .floating-button{position:fixed;width:56px;height:56px;padding:0;border:1px solid #27272a;border-radius:14px;background:#0a0a0c;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,.35);font-size:19px;font-weight:700;display:flex;align-items:center;justify-content:center;z-index:1000001;transition:.25s}
        .floating-button:hover{background:#1a1a1d}
        .floating-button.morphed{opacity:0;transform:scale(.7) rotate(-8deg);pointer-events:none}
        :host([position="bottom-right"]) .floating-button{right:20px;bottom:20px}
        :host([position="bottom-left"]) .floating-button{left:20px;bottom:20px}
        :host([position="top-right"]) .floating-button{right:20px;top:20px}
        :host([position="top-left"]) .floating-button{left:20px;top:20px}

        .floating-panel{position:fixed;width:min(420px,calc(100vw - 28px));height:min(520px,calc(100vh - 100px));z-index:1000000;display:flex;flex-direction:column;background:${bg};border:1px solid ${border};border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.35);overflow:hidden;opacity:0;transform:translateY(10px) scale(.98);visibility:hidden;pointer-events:none;transition:.25s}
        .floating-panel[hidden]{display:none}
        .floating-panel.visible{opacity:1;transform:translateY(0) scale(1);visibility:visible;pointer-events:auto}
        :host([position="bottom-right"]) .floating-panel{right:18px;bottom:88px}
        :host([position="bottom-left"]) .floating-panel{left:18px;bottom:88px}
        :host([position="top-right"]) .floating-panel{right:18px;top:88px}
        :host([position="top-left"]) .floating-panel{left:18px;top:88px}
        .floating-panel .widget{height:100%;border:none;border-radius:0;box-shadow:none}

        .tools-toggle{width:36px;height:36px;padding:0;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;border-radius:10px}
        .tools-toggle.active{background:${accent};border-color:${accent};color:#fff}
        .close-button{width:36px;height:36px;padding:0;font-size:18px;border-radius:10px}

        .toolbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:start}
        .tool-card{min-width:0;min-height:112px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:8px;padding:16px;text-align:left;border:1px solid ${border};border-radius:12px;background:${panel};animation:toolEnter .3s both}
        .tool-card:hover{background:${hover};border-color:${dark ? "#3f3f46" : "#cbd5e1"};transform:translateY(-1px)}
        .tool-card:nth-child(2){animation-delay:.04s}.tool-card:nth-child(3){animation-delay:.08s}.tool-card:nth-child(4){animation-delay:.12s}
        .tool-icon{width:32px;height:32px;display:grid;place-items:center;border-radius:8px;background:${dark ? "#2a1214" : "#fee2e2"};color:${accent};font-size:16px;font-weight:700}
        .tool-name{font-size:13px;font-weight:600}
        .tool-description{font-size:11.5px;color:${muted};line-height:1.4;font-weight:500}
        @keyframes toolEnter{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}

        .details{display:flex;flex-direction:column;gap:8px}
        .detail-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:${panel};border:1px solid ${border};border-radius:10px;font-size:12.5px;font-weight:500}
        .detail-label{color:${muted}}
        .detail-value{font-weight:600;text-align:right;overflow-wrap:anywhere}
        .details-back{margin-bottom:12px}
        @media(max-width:480px){.floating-panel{width:calc(100vw - 24px);height:min(70dvh,520px)}.content{padding:12px}.tool-card{min-height:104px;padding:13px}}
        @media(max-width:290px){.toolbar{grid-template-columns:1fr}}
        @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
      `;
    }

    render(){
      const title=this.getAttr("title","PasteDB");
      if(this.isFloating) this.renderFloating(title);
      else this.renderInline(title);
    }
    renderInline(title){
      this.shadowRoot.innerHTML=`
        <style>${this.styles}</style>
        <section class="widget">
          <header class="header">
            <div class="brand"><div class="logo-mark">P</div><div class="head-text"><div class="heading">${this.escapeHTML(title)}</div><div class="heading-sub">PasteDB • Shared paste</div></div></div>
            <div class="actions"><button class="copy-button" type="button">Copy</button></div>
          </header>
          <main class="content"></main>
          <footer class="footer"><span>Powered by <a href="${SITE_URL}" target="_blank" rel="noopener">PasteDB</a></span><span>● Live</span></footer>
        </section>`;
      this.shadowRoot.querySelector(".copy-button").addEventListener("click",()=>this.copyContent());
      this.renderCurrentView();
    }
    renderFloating(title){
      const pos=["bottom-right","bottom-left","top-right","top-left"];
      const p=this.getAttr("position","bottom-right");
      if(!pos.includes(p)) this.setAttribute("position","bottom-right");
      this.shadowRoot.innerHTML=`
        <style>${this.styles}</style>
        <section class="floating-panel" ${this.isOpen ? "" : "hidden"}>
          <div class="widget">
            <header class="header">
              <div class="brand"><div class="logo-mark">P</div><div class="head-text"><div class="heading">${this.escapeHTML(title)}</div><div class="heading-sub">PasteDB • Shared paste</div></div></div>
              <div class="actions">
                <button class="tools-toggle ${this.view==="tools" ? "active" : ""}" type="button" aria-label="Toggle tools" aria-pressed="${this.view==="tools"}">T</button>
                <button class="close-button" type="button" aria-label="Close">×</button>
              </div>
            </header>
            <main class="content"></main>
            <footer class="footer"><span>Powered by <a href="${SITE_URL}" target="_blank" rel="noopener">PasteDB</a></span><span>● Live</span></footer>
          </div>
        </section>
        <button class="floating-button ${this.isOpen ? "morphed" : ""}" type="button" aria-label="Open PasteDB" aria-expanded="${this.isOpen}">⌘</button>`;
      const panel=this.shadowRoot.querySelector(".floating-panel");
      const toggle=this.shadowRoot.querySelector(".floating-button");
      toggle.addEventListener("click",()=>this.openPanel());
      this.shadowRoot.querySelector(".close-button").addEventListener("click",()=>this.closePanel());
      this.shadowRoot.querySelector(".tools-toggle").addEventListener("click",()=>this.toggleTools());
      if(this.isOpen) requestAnimationFrame(()=>panel.classList.add("visible"));
      this.renderCurrentView();
    }
    openPanel(){ clearTimeout(this.closeTimer); this.isOpen=true; const panel=this.shadowRoot.querySelector(".floating-panel"); const btn=this.shadowRoot.querySelector(".floating-button"); if(!panel||!btn) return; panel.hidden=false; btn.setAttribute("aria-expanded","true"); requestAnimationFrame(()=>{panel.classList.add("visible");btn.classList.add("morphed");}); }
    closePanel(){ this.isOpen=false; const panel=this.shadowRoot.querySelector(".floating-panel"); const btn=this.shadowRoot.querySelector(".floating-button"); if(!panel||!btn) return; panel.classList.remove("visible"); btn.classList.remove("morphed"); btn.setAttribute("aria-expanded","false"); clearTimeout(this.closeTimer); this.closeTimer=setTimeout(()=>{if(!this.isOpen) panel.hidden=true;},380); }
    toggleTools(){ this.view=this.view==="tools" ? "content" : "tools"; const b=this.shadowRoot.querySelector(".tools-toggle"); if(b){b.classList.toggle("active",this.view==="tools"); b.setAttribute("aria-pressed",String(this.view==="tools"));} this.renderCurrentView(); }
    renderCurrentView(){ const area=this.shadowRoot.querySelector(".content"); if(!area) return; if(this.loading){this.showMessage("Loading paste...");return;} if(!this.contentText && !this.pasteData){this.showMessage("Paste content will appear here.");return;} if(this.view==="tools" && this.isFloating){this.renderToolbar(area);return;} if(this.view==="details" && this.isFloating){this.renderDetails(area);return;} this.displayContent(this.contentText); }
    renderToolbar(area){
      const tools=[{id:"copy",icon:"⧉",name:"Copy",description:"Copy paste content"},{id:"download",icon:"↓",name:"Download",description:"Save as a file"},{id:"open",icon:"↗",name:"Open",description:"Open on PasteDB"},{id:"details",icon:"ⓘ",name:"More details",description:"View paste information"}];
      area.innerHTML=`<div class="toolbar">${tools.map(t=>`<button class="tool-card" type="button" data-tool="${t.id}"><span class="tool-icon">${t.icon}</span><span class="tool-name">${t.name}</span><span class="tool-description">${t.description}</span></button>`).join("")}</div>`;
      area.querySelectorAll("[data-tool]").forEach(btn=>{ btn.addEventListener("click",()=>{ const a=btn.dataset.tool; if(a==="copy") this.copyContent(); else if(a==="download") this.downloadContent(); else if(a==="open") this.openOriginal(); else if(a==="details"){this.view="details"; this.renderCurrentView();} }); });
    }
    renderDetails(area){
      const data=this.pasteData||{}; const pid=this.getAttr("pid","");
      const words=this.contentText.trim() ? this.contentText.trim().split(/\s+/).length : 0;
      const details=[["Paste ID",pid],["Characters",this.contentText.length],["Words",words],["Lines",this.contentText.split("\n").length],["Language",data.language||data.lang||"Unknown"],["Visibility",data.visibility||"Public"]];
      area.innerHTML=`<button class="details-back" type="button">← Back to tools</button><div class="details">${details.map(([l,v])=>`<div class="detail-row"><span class="detail-label">${this.escapeHTML(l)}</span><span class="detail-value">${this.escapeHTML(v)}</span></div>`).join("")}</div>`;
      area.querySelector(".details-back").addEventListener("click",()=>{this.view="tools"; this.renderCurrentView();});
    }
    escapeHTML(v){ return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
    showMessage(m,isError=false){ const c=this.shadowRoot.querySelector(".content"); if(!c) return; const box=document.createElement("div"); box.className=isError ? "message error" : "message"; box.textContent=m; c.replaceChildren(box); }
    async loadPaste(){
      const pid=this.getAttr("pid","").trim();
      if(!pid){ this.loading=false; this.showMessage('Missing paste ID. Add pid="your-paste-id".',true); return; }
      if(this.abortController) this.abortController.abort();
      const controller=new AbortController(); this.abortController=controller;
      this.loading=true; this.contentText=""; this.pasteData=null; this.showMessage("Loading paste...");
      try{
        const res=await fetch(`${API_URL}/p/${encodeURIComponent(pid)}`,{method:"GET",headers:{"Accept":"application/json"},signal:controller.signal});
        if(!res.ok){ if(res.status===404) throw new Error("Paste not found or you don't have access to it."); throw new Error(`PasteDB returned HTTP ${res.status}.`); }
        const data=await res.json();
        if(controller!==this.abortController) return;
        if(data.password||data.pattern) throw new Error("This protected paste cannot be embedded.");
        if(data.e2ee||data.encrypted_pek) throw new Error("This encrypted paste cannot be displayed by this widget.");
        if(typeof data.content!=="string") throw new Error("Paste content is unavailable.");
        this.contentText=data.content; this.pasteData=data; this.loading=false; this.renderCurrentView();
      }catch(e){ if(e.name==="AbortError") return; if(controller!==this.abortController) return; this.loading=false; this.showMessage(e.message||"Unable to load this paste.",true); }
      finally{ if(controller===this.abortController) this.loading=false; }
    }
    displayContent(content){ const area=this.shadowRoot.querySelector(".content"); if(!area) return; const pre=document.createElement("pre"); pre.textContent=content; area.replaceChildren(pre); }
    async copyContent(){
      if(typeof this.contentText!=="string") return;
      try{
        await navigator.clipboard.writeText(this.contentText);
        const b=this.shadowRoot.querySelector(".copy-button");
        if(b){ const old=b.textContent; b.textContent="Copied!"; setTimeout(()=>{if(b.isConnected) b.textContent=old;},1200); } else this.showToast("Copied to clipboard!");
      }catch{ this.showToast("Clipboard access was blocked."); }
    }
    downloadContent(){
      if(typeof this.contentText!=="string") return;
      const blob=new Blob([this.contentText],{type:"text/plain;charset=utf-8"});
      const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`${this.getAttr("pid","pastedb")}.txt`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); this.showToast("Download started.");
    }
    openOriginal(){ const pid=this.getAttr("pid",""); const url=new URL(SITE_URL); url.searchParams.set("id",pid); window.open(url.href,"_blank","noopener,noreferrer"); }
    showToast(msg){
      const area=this.shadowRoot.querySelector(".content"); if(!area) return;
      const toast=document.createElement("div"); toast.className="message"; toast.textContent=msg;
      toast.style.cssText="position:absolute;bottom:55px;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;padding:10px 16px;background:#1e293b;color:#fff;border-radius:9px;z-index:10;box-shadow:0 5px 20px rgba(0,0,0,.2)";
      const panel=this.shadowRoot.querySelector(".floating-panel"); if(panel) panel.style.position="fixed";
      area.style.position="relative"; area.appendChild(toast); setTimeout(()=>toast.remove(),1800);
    }
  }
  if(!customElements.get("pdb-widget")) customElements.define("pdb-widget",PasteDBWidget);
})();
