(() => {
  "use strict";

  const API_URL = "https://pastedb.netlify.app/api";
  const SITE_URL = "https://pastedb.netlify.app";

  /* 2. Fix Font Loading in Shadow DOM - inject once in <head> */
  let __pdbFontsInjected = false;
  function ensurePasteDBFonts() {
    if (__pdbFontsInjected) return;
    if (typeof document === "undefined") return;
    if (document.querySelector('link[data-pastedb-fonts]')) { __pdbFontsInjected = true; return; }
    const link = document.createElement("link");
    link.setAttribute("data-pastedb-fonts", "");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap";
    document.head.appendChild(link);
    __pdbFontsInjected = true;
  }
  ensurePasteDBFonts();

  const ICONS = {
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    open: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    paste: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>',
    tools: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  class PasteDBWidget extends HTMLElement {
    static get observedAttributes() { return ["pid","mode","theme","height","width","position","title"]; }
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.isOpen = false;
      this.loading = false;
      this.contentText = "";
      this.pasteData = null;
      this.view = "content";
      this.abortController = null;
      this.closeTimer = null;
      ensurePasteDBFonts();
    }
    connectedCallback() {
      if (this.mode === "floating" && !this.hasAttribute("position")) this.setAttribute("position", "bottom-right");
      this.render();
      this.loadPaste();
    }
    disconnectedCallback() {
      if (this.abortController) this.abortController.abort();
      clearTimeout(this.closeTimer);
    }
    attributeChangedCallback(name, oldValue, newValue) {
      if (oldValue === newValue || !this.isConnected) return;
      this.render();
      if (name === "pid") { this.contentText = ""; this.pasteData = null; this.view = "content"; this.loadPaste(); }
    }
    getAttr(name, fallback) { return this.getAttribute(name) || fallback; }
    get mode() { return this.getAttr("mode", "inline").toLowerCase(); }
    get theme() { return this.getAttr("theme", "light").toLowerCase(); }
    get isFloating() { return this.mode === "floating"; }

    get styles() {
      const dark = this.theme === "dark";
      const bg = dark ? "#0a0a0c" : "#ffffff";
      const panel = dark ? "#111113" : "#f8f8f8";
      const codeBg = dark ? "#0a0a0c" : "#ffffff";
      const text = dark ? "#fafafa" : "#171717";
      const muted = dark ? "#8b8b8f" : "#737373";
      const border = dark ? "#1f1f23" : "#e5e5e5";
      const pillBg = dark ? "#1a1a1e" : "#f0f0f0";
      const hover = dark ? "#1c1c20" : "#f5f5f5";
      const accent = "#c8303a";
      const copyBg = dark ? "#fafafa" : "#171717";
      const copyText = dark ? "#0a0a0c" : "#ffffff";
      const copyBorder = dark ? "#fafafa" : "#171717";
      const scrollThumb = dark ? "#2a2a2e" : "#d4d4d4";
      const shadow = dark ? "0 8px 24px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.06)" : "0 4px 12px rgba(0,0,0,.08)";

      return `
        :host{ display:block; color:${text}; font-family:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif; font-weight:500; font-size:14px; letter-spacing:-0.01em; box-sizing:border-box; z-index:999999; color-scheme:${dark ? "dark" : "light"}; }
        *,*::before,*::after{ box-sizing:border-box; }
        button{ border:1px solid ${border}; background:${bg}; color:${text}; border-radius:6px; padding:6px 10px; font-family:"Inter",sans-serif; font-size:12.5px; font-weight:600; cursor:pointer; transition:background .12s ease,border-color .12s ease; }
        button:hover{ background:${hover}; }
        button:active{ transform:translateY(0.5px); }
        button:focus-visible{ outline:2px solid ${accent}; outline-offset:2px; }
        button svg{ display:block; flex-shrink:0; }

        /* 1. Tight geometry */
        .widget{ width:100%; height:${this.getAttr("height", "400px")}; min-height:160px; display:flex; flex-direction:column; overflow:hidden; background:${bg}; border:1px solid ${border}; border-radius:8px; color:${text}; box-shadow:${shadow}; }

        /* 3. IDE / Utility Bar - 44px */
        .header{ display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; background:${panel}; border-bottom:1px solid ${border}; min-height:44px; }
        .brand{ display:flex; align-items:center; gap:8px; min-width:0; flex:1; }
        .logo-mark{ width:22px; height:22px; flex-shrink:0; background:${accent}; color:#fff; display:grid; place-items:center; font-weight:700; font-size:11px; border-radius:5px; letter-spacing:-.02em; }
        .heading{ font-size:13px; font-weight:600; letter-spacing:-.01em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:220px; }
        .meta{ display:flex; align-items:center; gap:6px; flex-shrink:0; }
        .mono-tag{ font-family:"JetBrains Mono",monospace; font-size:11px; font-weight:500; color:${muted}; background:${pillBg}; border:1px solid ${border}; border-radius:6px; padding:3px 6px; white-space:nowrap; }
        .mono-tag.accent{ color:${accent}; }
        .actions{ display:flex; align-items:center; gap:6px; flex-shrink:0; }
        .copy-button{ display:inline-flex; align-items:center; gap:6px; background:${copyBg}; color:${copyText}; border:1px solid ${copyBorder}; border-radius:6px; padding:6px 10px; height:28px; }
        .copy-button:hover{ background:${dark ? "#e5e5e5" : "#000"}; color:${dark ? "#000" : "#fff"}; }
        .icon-btn{ width:28px; height:28px; padding:0; display:inline-flex; align-items:center; justify-content:center; border-radius:6px; color:${muted}; }
        .icon-btn:hover{ color:${text}; }
        .icon-btn.active{ background:${pillBg}; color:${text}; border-color:${border}; }

        /* 4. Real code viewer - edge to edge */
        .content{ flex:1; min-height:0; overflow:auto; padding:0; background:${codeBg}; }
        .content::-webkit-scrollbar{ width:8px; height:8px; }
        .content::-webkit-scrollbar-track{ background:transparent; }
        .content::-webkit-scrollbar-thumb{ background:${scrollThumb}; border-radius:6px; border:2px solid ${codeBg}; }
        .content::-webkit-scrollbar-thumb:hover{ background:${dark ? "#3a3a3e" : "#a3a3a3"}; }
        .content{ scrollbar-width:thin; scrollbar-color:${scrollThumb} transparent; }
        pre{ margin:0; padding:16px; min-height:100%; overflow:auto; background:transparent; border:none; border-radius:0; color:${text}; font-family:"JetBrains Mono","SFMono-Regular",Consolas,monospace; font-size:13px; font-weight:500; line-height:1.6; font-variant-ligatures:none; white-space:pre; tab-size:2; }
        pre::-webkit-scrollbar{ width:8px; height:8px; }
        pre::-webkit-scrollbar-thumb{ background:${scrollThumb}; border-radius:6px; }
        .message{ padding:18px; color:${muted}; font-size:13px; line-height:1.6; font-weight:500; }
        .error{ color:${dark ? "#ff7a7a" : "#b91c1c"}; }
        .footer{ padding:8px 12px; border-top:1px solid ${border}; color:${muted}; font-size:11px; font-weight:500; display:flex; justify-content:space-between; align-items:center; background:${panel}; }
        .footer a{ color:${text}; font-weight:600; text-decoration:none; }
        .footer a:hover{ color:${accent}; }
        .live-dot{ width:6px; height:6px; border-radius:50%; background:#22c55e; display:inline-block; }

        /* 6. Floating launcher - 44px */
        .floating-button{ position:fixed; width:44px; height:44px; padding:0; border:1px solid ${dark ? "#27272a" : "#e5e5e5"}; border-radius:10px; background:${dark ? "#111113" : "#ffffff"}; color:${text}; box-shadow:${shadow}; display:flex; align-items:center; justify-content:center; z-index:1000001; transition:transform .18s ease, opacity .18s ease, background .12s ease; }
        .floating-button:hover{ background:${hover}; }
        .floating-button.morphed{ opacity:0; transform:scale(.9); pointer-events:none; }
        :host([position="bottom-right"]) .floating-button{ right:20px; bottom:20px; }
        :host([position="bottom-left"]) .floating-button{ left:20px; bottom:20px; }
        :host([position="top-right"]) .floating-button{ right:20px; top:20px; }
        :host([position="top-left"]) .floating-button{ left:20px; top:20px; }

        .floating-panel{ position:fixed; width:min(420px, calc(100vw - 28px)); height:min(520px, calc(100vh - 100px)); z-index:1000000; display:flex; flex-direction:column; background:${bg}; border:1px solid ${border}; border-radius:8px; box-shadow:${shadow}; overflow:hidden; opacity:0; transform:translateY(6px); visibility:hidden; pointer-events:none; transition:opacity .18s ease, transform .18s ease, visibility .18s; }
        .floating-panel[hidden]{ display:none; }
        .floating-panel.visible{ opacity:1; transform:translateY(0); visibility:visible; pointer-events:auto; }
        :host([position="bottom-right"]) .floating-panel{ right:18px; bottom:76px; }
        :host([position="bottom-left"]) .floating-panel{ left:18px; bottom:76px; }
        :host([position="top-right"]) .floating-panel{ right:18px; top:76px; }
        :host([position="top-left"]) .floating-panel{ left:18px; top:76px; }
        .floating-panel .widget{ height:100%; border:none; border-radius:0; box-shadow:none; }

        .tools-toggle{ width:28px; height:28px; padding:0; display:inline-flex; align-items:center; justify-content:center; border-radius:6px; color:${muted}; }
        .tools-toggle.active{ background:${pillBg}; color:${text}; }
        .close-button{ width:28px; height:28px; padding:0; display:inline-flex; align-items:center; justify-content:center; border-radius:6px; color:${muted}; }

        /* 5. Command palette - replaces 2x2 grid */
        .toolbar{ display:flex; flex-direction:column; padding:6px; gap:2px; }
        .tool-row{ width:100%; display:flex; align-items:center; gap:10px; padding:9px 10px; text-align:left; border:1px solid transparent; border-radius:6px; background:transparent; cursor:pointer; }
        .tool-row:hover{ background:${hover}; border-color:${border}; }
        .tool-row svg{ color:${muted}; }
        .tool-row:hover svg{ color:${text}; }
        .tool-main{ flex:1; min-width:0; display:flex; flex-direction:column; gap:1px; }
        .tool-name{ font-size:13px; font-weight:600; color:${text}; }
        .tool-description{ font-size:12px; color:${muted}; font-weight:400; }
        .kbd{ font-family:"JetBrains Mono",monospace; font-size:11px; color:${muted}; background:${pillBg}; border:1px solid ${border}; border-bottom-width:2px; border-radius:4px; padding:2px 5px; }
        .toolbar-divider{ height:1px; background:${border}; margin:6px 10px; }

        /* 5. Details - hairline table */
        .details-wrap{ padding:6px; }
        .details{ display:flex; flex-direction:column; border:1px solid ${border}; border-radius:6px; overflow:hidden; background:${bg}; }
        .detail-row{ display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 12px; font-size:12.5px; font-weight:500; border-bottom:1px solid ${border}; }
        .detail-row:last-child{ border-bottom:none; }
        .detail-label{ color:${muted}; font-weight:500; }
        .detail-value{ font-family:"JetBrains Mono",monospace; font-size:12px; font-weight:500; color:${text}; text-align:right; overflow-wrap:anywhere; }
        .details-back{ margin:6px 6px 8px 6px; display:inline-flex; align-items:center; gap:6px; }
        @media (max-width:480px){ .floating-panel{ width:calc(100vw - 24px); height:min(70dvh,520px); } .heading{ max-width:140px; } .meta .mono-tag:nth-child(2){ display:none; } }
        @media (prefers-reduced-motion:reduce){ *,*::before,*::after{ animation-duration:.01ms!important; transition-duration:.01ms!important; } }
      `;
    }

    render() {
      const title = this.getAttr("title", "PasteDB");
      if (this.isFloating) this.renderFloating(title);
      else this.renderInline(title);
    }

    _metaHTML() {
      const pid = this.getAttr("pid", "");
      const lang = (this.pasteData && (this.pasteData.language || this.pasteData.lang)) || "txt";
      return `<div class="meta"><span class="mono-tag accent">${this.escapeHTML(String(lang).toLowerCase())}</span><span class="mono-tag">${this.escapeHTML(pid || "—")}</span></div>`;
    }

    renderInline(title) {
      this.shadowRoot.innerHTML = `
        <style>${this.styles}</style>
        <section class="widget">
          <header class="header">
            <div class="brand">
              <div class="logo-mark">P</div>
              <div class="heading">${this.escapeHTML(title)}</div>
              ${this._metaHTML()}
            </div>
            <div class="actions">
              <button class="copy-button" type="button">${ICONS.copy}<span>Copy</span></button>
            </div>
          </header>
          <main class="content"></main>
          <footer class="footer"><span>Powered by <a href="${SITE_URL}" target="_blank" rel="noopener">PasteDB</a></span><span style="display:inline-flex;align-items:center;gap:6px"><span class="live-dot"></span>Live</span></footer>
        </section>`;
      this.shadowRoot.querySelector(".copy-button").addEventListener("click", () => this.copyContent());
      this.renderCurrentView();
    }

    renderFloating(title) {
      const positions = ["bottom-right","bottom-left","top-right","top-left"];
      const position = this.getAttr("position", "bottom-right");
      if (!positions.includes(position)) this.setAttribute("position", "bottom-right");
      this.shadowRoot.innerHTML = `
        <style>${this.styles}</style>
        <section class="floating-panel" ${this.isOpen ? "" : "hidden"}>
          <div class="widget">
            <header class="header">
              <div class="brand">
                <div class="logo-mark">P</div>
                <div class="heading">${this.escapeHTML(title)}</div>
                ${this._metaHTML()}
              </div>
              <div class="actions">
                <button class="tools-toggle ${this.view === "tools" ? "active" : ""}" type="button" aria-label="Toggle tools" aria-pressed="${this.view === "tools"}">${ICONS.tools}</button>
                <button class="close-button" type="button" aria-label="Close">${ICONS.close}</button>
              </div>
            </header>
            <main class="content"></main>
            <footer class="footer"><span>Powered by <a href="${SITE_URL}" target="_blank" rel="noopener">PasteDB</a></span><span style="display:inline-flex;align-items:center;gap:6px"><span class="live-dot"></span>Live</span></footer>
          </div>
        </section>
        <button class="floating-button ${this.isOpen ? "morphed" : ""}" type="button" aria-label="Open PasteDB" aria-expanded="${this.isOpen}">${ICONS.paste}</button>`;
      const panel = this.shadowRoot.querySelector(".floating-panel");
      const toggle = this.shadowRoot.querySelector(".floating-button");
      toggle.addEventListener("click", () => this.openPanel());
      this.shadowRoot.querySelector(".close-button").addEventListener("click", () => this.closePanel());
      this.shadowRoot.querySelector(".tools-toggle").addEventListener("click", () => this.toggleTools());
      if (this.isOpen) requestAnimationFrame(() => panel.classList.add("visible"));
      this.renderCurrentView();
    }

    openPanel() {
      clearTimeout(this.closeTimer);
      this.isOpen = true;
      const panel = this.shadowRoot.querySelector(".floating-panel");
      const button = this.shadowRoot.querySelector(".floating-button");
      if (!panel || !button) return;
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => { panel.classList.add("visible"); button.classList.add("morphed"); });
    }
    closePanel() {
      this.isOpen = false;
      const panel = this.shadowRoot.querySelector(".floating-panel");
      const button = this.shadowRoot.querySelector(".floating-button");
      if (!panel || !button) return;
      panel.classList.remove("visible");
      button.classList.remove("morphed");
      button.setAttribute("aria-expanded", "false");
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => { if (!this.isOpen) panel.hidden = true; }, 200);
    }
    toggleTools() {
      this.view = this.view === "tools" ? "content" : "tools";
      const button = this.shadowRoot.querySelector(".tools-toggle");
      if (button) { button.classList.toggle("active", this.view === "tools"); button.setAttribute("aria-pressed", String(this.view === "tools")); }
      this.renderCurrentView();
    }
    renderCurrentView() {
      const area = this.shadowRoot.querySelector(".content");
      if (!area) return;
      if (this.loading) { this.showMessage("Loading paste..."); return; }
      if (!this.contentText && !this.pasteData) { this.showMessage("Paste content will appear here."); return; }
      if (this.view === "tools" && this.isFloating) { this.renderToolbar(area); return; }
      if (this.view === "details" && this.isFloating) { this.renderDetails(area); return; }
      this.displayContent(this.contentText);
    }
    renderToolbar(area) {
      const tools = [
        { id: "copy", icon: ICONS.copy, name: "Copy", description: "Copy paste to clipboard", kbd: "⌘C" },
        { id: "download", icon: ICONS.download, name: "Download", description: "Save as .txt file", kbd: "⌘S" },
        { id: "open", icon: ICONS.open, name: "Open in PasteDB", description: "Open original paste", kbd: "↵" },
        { id: "details", icon: ICONS.info, name: "Details", description: "Paste ID, size & language", kbd: "⌘I" }
      ];
      area.innerHTML = `<div class="toolbar">${tools.map((tool, i) => `
        ${i === 3 ? `<div class="toolbar-divider"></div>` : ""}
        <button class="tool-row" type="button" data-tool="${tool.id}">
          ${tool.icon}
          <span class="tool-main"><span class="tool-name">${tool.name}</span><span class="tool-description">${tool.description}</span></span>
          <span class="kbd">${tool.kbd}</span>
        </button>`).join("")}</div>`;
      area.querySelectorAll("[data-tool]").forEach(button => {
        button.addEventListener("click", () => {
          const action = button.dataset.tool;
          switch (action) {
            case "copy": this.copyContent(); break;
            case "download": this.downloadContent(); break;
            case "open": this.openOriginal(); break;
            case "details": this.view = "details"; this.renderCurrentView(); break;
          }
        });
      });
    }
    renderDetails(area) {
      const data = this.pasteData || {};
      const pid = this.getAttr("pid", "");
      const words = this.contentText.trim() ? this.contentText.trim().split(/\s+/).length : 0;
      const details = [
        ["Paste ID", pid],
        ["Characters", String(this.contentText.length)],
        ["Words", String(words)],
        ["Lines", String(this.contentText.split("\n").length))],
        ["Language", data.language || data.lang || "Unknown"],
        ["Visibility", data.visibility || "Public"]
      ];
      area.innerHTML = `
        <button class="details-back" type="button">← Back</button>
        <div class="details-wrap"><div class="details">${details.map(([label, value]) => `
          <div class="detail-row"><span class="detail-label">${this.escapeHTML(label)}</span><span class="detail-value">${this.escapeHTML(value)}</span></div>`).join("")}</div></div>`;
      area.querySelector(".details-back").addEventListener("click", () => { this.view = "tools"; this.renderCurrentView(); });
    }
    escapeHTML(value) { return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
    showMessage(message, isError = false) {
      const content = this.shadowRoot.querySelector(".content");
      if (!content) return;
      const box = document.createElement("div");
      box.className = isError ? "message error" : "message";
      box.textContent = message;
      content.replaceChildren(box);
    }
    async loadPaste() {
      const pid = this.getAttr("pid", "").trim();
      if (!pid) { this.loading = false; this.showMessage('Missing paste ID. Add pid="your-paste-id".', true); return; }
      if (this.abortController) this.abortController.abort();
      const controller = new AbortController();
      this.abortController = controller;
      this.loading = true; this.contentText = ""; this.pasteData = null;
      this.showMessage("Loading paste...");
      try {
        const response = await fetch(`${API_URL}/p/${encodeURIComponent(pid)}`, { method: "GET", headers: { "Accept": "application/json" }, signal: controller.signal });
        if (!response.ok) {
          if (response.status === 404) throw new Error("Paste not found or you don't have access to it.");
          throw new Error(`PasteDB returned HTTP ${response.status}.`);
        }
        const data = await response.json();
        if (controller !== this.abortController) return;
        if (data.password || data.pattern) throw new Error("This protected paste cannot be embedded.");
        if (data.e2ee || data.encrypted_pek) throw new Error("This encrypted paste cannot be displayed by this widget.");
        if (typeof data.content !== "string") throw new Error("Paste content is unavailable.");
        this.contentText = data.content; this.pasteData = data; this.loading = false;
        this.renderCurrentView();
        /* Re-render header meta once language is known */
        if (this.isConnected) this.render();
      } catch (error) {
        if (error.name === "AbortError") return;
        if (controller !== this.abortController) return;
        this.loading = false;
        this.showMessage(error.message || "Unable to load this paste.", true);
      } finally { if (controller === this.abortController) this.loading = false; }
    }
    displayContent(content) {
      const area = this.shadowRoot.querySelector(".content");
      if (!area) return;
      const pre = document.createElement("pre");
      pre.textContent = content;
      area.replaceChildren(pre);
    }
    async copyContent() {
      if (typeof this.contentText !== "string") return;
      try {
        await navigator.clipboard.writeText(this.contentText);
        const button = this.shadowRoot.querySelector(".copy-button");
        if (button) {
          const span = button.querySelector("span");
          const old = span ? span.textContent : button.textContent;
          if (span) span.textContent = "Copied!"; else button.textContent = "Copied!";
          setTimeout(() => { if (button.isConnected) { if (span) span.textContent = old; else button.textContent = old; } }, 1200);
        } else this.showToast("Copied to clipboard!");
      } catch { this.showToast("Clipboard access was blocked."); }
    }
    downloadContent() {
      if (typeof this.contentText !== "string") return;
      const blob = new Blob([this.contentText], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `${this.getAttr("pid", "pastedb")}.txt`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.showToast("Download started.");
    }
    openOriginal() {
      const pid = this.getAttr("pid", "");
      const url = new URL(SITE_URL);
      url.searchParams.set("id", pid);
      window.open(url.href, "_blank", "noopener,noreferrer");
    }
    showToast(message) {
      const area = this.shadowRoot.querySelector(".content");
      if (!area) return;
      const toast = document.createElement("div");
      toast.className = "message"; toast.textContent = message;
      toast.style.cssText = "position:absolute;bottom:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;padding:8px 12px;background:#171717;color:#fff;border-radius:6px;z-index:10;box-shadow:0 4px 12px rgba(0,0,0,.2);font-family:Inter,sans-serif;font-size:12px;font-weight:600";
      const panel = this.shadowRoot.querySelector(".floating-panel");
      if (panel) panel.style.position = "fixed";
      area.style.position = "relative"; area.appendChild(toast);
      setTimeout(() => toast.remove(), 1800);
    }
  }
  if (!customElements.get("pdb-widget")) customElements.define("pdb-widget", PasteDBWidget);
})();
