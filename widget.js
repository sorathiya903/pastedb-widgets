
(() => {
  "use strict";

  const API_URL = "https://pastedb.netlify.app/api";
  const SITE_URL = "https://pastedb.netlify.app";

  class PasteDBWidget extends HTMLElement {
    static get observedAttributes() {
      return [
        "pid",
        "mode",
        "theme",
        "height",
        "width",
        "position",
        "title"
      ];
    }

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
    }

    connectedCallback() {
      if (
        this.mode === "floating" &&
        !this.hasAttribute("position")
      ) {
        this.setAttribute("position", "bottom-right");
      }

      this.render();
      this.loadPaste();
    }

    disconnectedCallback() {
      if (this.abortController) {
        this.abortController.abort();
      }

      clearTimeout(this.closeTimer);
    }

    attributeChangedCallback(name, oldValue, newValue) {
      if (oldValue === newValue || !this.isConnected) return;

      this.render();

      if (name === "pid") {
        this.contentText = "";
        this.pasteData = null;
        this.view = "content";
        this.loadPaste();
      }
    }

    getAttr(name, fallback) {
      return this.getAttribute(name) || fallback;
    }

    get mode() {
      return this.getAttr("mode", "inline").toLowerCase();
    }

    get theme() {
      return this.getAttr("theme", "light").toLowerCase();
    }

    get isFloating() {
      return this.mode === "floating";
    }

    get styles() {
      const dark = this.theme === "dark";

      const bg = dark ? "#111827" : "#ffffff";
      const panel = dark ? "#1f2937" : "#f8fafc";
      const text = dark ? "#e5e7eb" : "#1e293b";
      const muted = dark ? "#9ca3af" : "#64748b";
      const border = dark ? "#374151" : "#e2e8f0";
      const code = dark ? "#0b1220" : "#f1f5f9";
      const accent = "#2563eb";
      const hover = dark ? "#29384d" : "#eff6ff";

      return `
        :host {
          display: block;
          color: ${text};
          font-family: Inter, system-ui, -apple-system,
            BlinkMacSystemFont, "Segoe UI", sans-serif;
          box-sizing: border-box;
          z-index: 999999;
          color-scheme: ${dark ? "dark" : "light"};
        }

        *, *::before, *::after {
          box-sizing: border-box;
        }

        button {
          border: 1px solid ${border};
          background: ${bg};
          color: ${text};
          border-radius: 8px;
          padding: 7px 11px;
          font: inherit;
          font-size: 12px;
          cursor: pointer;
          transition:
            background .2s ease,
            border-color .2s ease,
            transform .2s ease;
        }

        button:hover {
          border-color: ${accent};
        }

        button:active {
          transform: scale(.96);
        }

        button:focus-visible {
          outline: 2px solid ${accent};
          outline-offset: 3px;
        }

        .widget {
          width: 100%;
          height: ${this.getAttr("height", "400px")};
          min-height: 160px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          background: ${bg};
          border: 1px solid ${border};
          border-radius: 12px;
          color: ${text};
        }

        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 15px;
          background: ${panel};
          border-bottom: 1px solid ${border};
          min-height: 52px;
        }

        .heading {
          min-width: 0;
          font-size: 14px;
          font-weight: 700;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .actions {
          display: flex;
          align-items: center;
          gap: 7px;
          flex-shrink: 0;
        }

        .content {
          flex: 1;
          min-height: 0;
          overflow: auto;
          padding: 14px;
        }

        pre {
          margin: 0;
          padding: 14px;
          min-height: 100%;
          overflow: auto;
          background: ${code};
          border: 1px solid ${border};
          border-radius: 8px;
          color: ${text};
          font-family: "SFMono-Regular", Consolas,
            "Liberation Mono", monospace;
          font-size: 13px;
          line-height: 1.65;
          white-space: pre;
          tab-size: 4;
        }

        .message {
          padding: 16px;
          color: ${muted};
          font-size: 13px;
          line-height: 1.6;
        }

        .error {
          color: ${dark ? "#fca5a5" : "#b91c1c"};
        }

        .footer {
          padding: 9px 12px;
          border-top: 1px solid ${border};
          color: ${muted};
          font-size: 11px;
          text-align: right;
        }

        .primary-button {
          background: ${accent};
          color: white;
          border-color: ${accent};
        }

        .primary-button:hover {
          background: #1d4ed8;
          color: white;
        }

        /* Floating button */

        .floating-button {
          position: fixed;
          width: 56px;
          height: 56px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: ${accent};
          color: white;
          box-shadow: 0 5px 24px rgba(0,0,0,.22);
          font-size: 23px;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000001;
          transition:
            transform .35s cubic-bezier(.2,.8,.2,1),
            opacity .25s ease,
            box-shadow .25s ease;
        }

        .floating-button:hover {
          background: #1d4ed8;
          box-shadow: 0 8px 30px rgba(0,0,0,.28);
        }

        .floating-button.morphed {
          opacity: 0;
          transform: scale(.3) rotate(90deg);
          pointer-events: none;
        }

        :host([position="bottom-right"]) .floating-button {
          right: 20px;
          bottom: 20px;
        }

        :host([position="bottom-left"]) .floating-button {
          left: 20px;
          bottom: 20px;
        }

        :host([position="top-right"]) .floating-button {
          right: 20px;
          top: 20px;
        }

        :host([position="top-left"]) .floating-button {
          left: 20px;
          top: 20px;
        }

        /* Floating dialog */

        .floating-panel {
          position: fixed;
          width: min(420px, calc(100vw - 28px));
          height: min(520px, calc(100vh - 100px));
          z-index: 1000000;
          display: flex;
          flex-direction: column;
          background: ${bg};
          border: 1px solid ${border};
          border-radius: 16px;
          box-shadow: 0 18px 55px rgba(0,0,0,.25);
          overflow: hidden;

          opacity: 0;
          transform: scale(.12);
          visibility: hidden;
          pointer-events: none;

          transition:
            opacity .25s ease,
            transform .38s cubic-bezier(.2,.8,.2,1),
            visibility .38s;
        }

        .floating-panel[hidden] {
          display: none;
        }

        .floating-panel.visible {
          opacity: 1;
          transform: scale(1);
          visibility: visible;
          pointer-events: auto;
        }

        :host([position="bottom-right"]) .floating-panel {
          right: 18px;
          bottom: 88px;
          transform-origin: bottom right;
        }

        :host([position="bottom-left"]) .floating-panel {
          left: 18px;
          bottom: 88px;
          transform-origin: bottom left;
        }

        :host([position="top-right"]) .floating-panel {
          right: 18px;
          top: 88px;
          transform-origin: top right;
        }

        :host([position="top-left"]) .floating-panel {
          left: 18px;
          top: 88px;
          transform-origin: top left;
        }

        .floating-panel .widget {
          height: 100%;
          border: none;
          border-radius: 0;
        }

        /* T toggle */

        .tools-toggle {
          width: 34px;
          height: 34px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 15px;
          font-weight: 800;
          border-radius: 9px;
        }

        .tools-toggle.active {
          background: ${accent};
          border-color: ${accent};
          color: white;
        }

        .close-button {
          width: 34px;
          height: 34px;
          padding: 0;
          font-size: 17px;
        }

        /* Toolbar grid */

        .toolbar {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          align-content: start;
        }

        .tool-card {
          min-width: 0;
          min-height: 112px;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: 9px;
          padding: 16px;
          text-align: left;
          border: 1px solid ${border};
          border-radius: 12px;
          background: ${panel};
          animation: toolEnter .35s both;
        }

        .tool-card:hover {
          background: ${hover};
          border-color: ${accent};
          transform: translateY(-2px);
        }

        .tool-card:nth-child(2) {
          animation-delay: .04s;
        }

        .tool-card:nth-child(3) {
          animation-delay: .08s;
        }

        .tool-card:nth-child(4) {
          animation-delay: .12s;
        }

        .tool-icon {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          border-radius: 9px;
          background: ${dark ? "#263449" : "#dbeafe"};
          color: ${dark ? "#93c5fd" : "#1d4ed8"};
          font-size: 17px;
          font-weight: 750;
        }

        .tool-name {
          font-size: 13px;
          font-weight: 700;
        }

        .tool-description {
          font-size: 11px;
          color: ${muted};
          line-height: 1.4;
        }

        @keyframes toolEnter {
          from {
            opacity: 0;
            transform: translateY(12px) scale(.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        /* Details */

        .details {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .detail-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 12px;
          background: ${panel};
          border: 1px solid ${border};
          border-radius: 9px;
          font-size: 12px;
        }

        .detail-label {
          color: ${muted};
        }

        .detail-value {
          font-weight: 650;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .details-back {
          margin-bottom: 12px;
        }

        @media (max-width: 480px) {
          .floating-panel {
            width: calc(100vw - 24px);
            height: min(70dvh, 520px);
          }

          .content {
            padding: 12px;
          }

          .tool-card {
            min-height: 104px;
            padding: 13px;
          }
        }

        @media (max-width: 290px) {
          .toolbar {
            grid-template-columns: 1fr;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: .01ms !important;
            transition-duration: .01ms !important;
          }
        }
      `;
    }

    render() {
      const title = this.getAttr("title", "PasteDB");
      const pid = this.getAttr("pid", "");

      if (this.isFloating) {
        this.renderFloating(title, pid);
      } else {
        this.renderInline(title, pid);
      }
    }

    renderInline(title, pid) {
      this.shadowRoot.innerHTML = `
        <style>${this.styles}</style>

        <section class="widget">
          <header class="header">
            <div class="heading">${this.escapeHTML(title)}</div>

            <div class="actions">
              <button class="copy-button" type="button">Copy</button>
            </div>
          </header>

          <main class="content"></main>

          <footer class="footer">Powered by PasteDB</footer>
        </section>
      `;

      this.shadowRoot.querySelector(".copy-button")
        .addEventListener("click", () => this.copyContent());

      this.renderCurrentView();
    }

    renderFloating(title, pid) {
      const positions = [
        "bottom-right",
        "bottom-left",
        "top-right",
        "top-left"
      ];

      const position = this.getAttr("position", "bottom-right");

      if (!positions.includes(position)) {
        this.setAttribute("position", "bottom-right");
      }

      this.shadowRoot.innerHTML = `
        <style>${this.styles}</style>

        <section class="floating-panel" ${this.isOpen ? "" : "hidden"}>
          <div class="widget">

            <header class="header">
              <div class="heading">${this.escapeHTML(title)}</div>

              <div class="actions">
                <button
                  class="tools-toggle ${this.view === "tools" ? "active" : ""}"
                  type="button"
                  aria-label="Toggle tools"
                  aria-pressed="${this.view === "tools"}"
                >T</button>

                <button
                  class="close-button"
                  type="button"
                  aria-label="Close"
                >×</button>
              </div>
            </header>

            <main class="content"></main>

            <footer class="footer">Powered by PasteDB</footer>

          </div>
        </section>

        <button
          class="floating-button ${this.isOpen ? "morphed" : ""}"
          type="button"
          aria-label="Open PasteDB"
          aria-expanded="${this.isOpen}"
        >⌘</button>
      `;

      const panel = this.shadowRoot.querySelector(".floating-panel");
      const toggle = this.shadowRoot.querySelector(".floating-button");

      toggle.addEventListener("click", () => this.openPanel());

      this.shadowRoot.querySelector(".close-button")
        .addEventListener("click", () => this.closePanel());

      this.shadowRoot.querySelector(".tools-toggle")
        .addEventListener("click", () => this.toggleTools());

      if (this.isOpen) {
        requestAnimationFrame(() => {
          panel.classList.add("visible");
        });
      }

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

      requestAnimationFrame(() => {
        panel.classList.add("visible");
        button.classList.add("morphed");
      });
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

      this.closeTimer = setTimeout(() => {
        if (!this.isOpen) {
          panel.hidden = true;
        }
      }, 380);
    }

    toggleTools() {
      if (this.view === "tools") {
        this.view = "content";
      } else {
        this.view = "tools";
      }

      const button = this.shadowRoot.querySelector(".tools-toggle");

      if (button) {
        button.classList.toggle("active", this.view === "tools");
        button.setAttribute("aria-pressed", String(this.view === "tools"));
      }

      this.renderCurrentView();
    }

    renderCurrentView() {
      const area = this.shadowRoot.querySelector(".content");
      if (!area) return;

      if (this.loading) {
        this.showMessage("Loading paste...");
        return;
      }

      if (!this.contentText && !this.pasteData) {
        this.showMessage("Paste content will appear here.");
        return;
      }

      if (this.view === "tools" && this.isFloating) {
        this.renderToolbar(area);
        return;
      }

      if (this.view === "details" && this.isFloating) {
        this.renderDetails(area);
        return;
      }

      this.displayContent(this.contentText);
    }

    renderToolbar(area) {
      const tools = [
        {
          id: "copy",
          icon: "⧉",
          name: "Copy",
          description: "Copy paste content"
        },
        {
          id: "download",
          icon: "↓",
          name: "Download",
          description: "Save as a file"
        },
        {
          id: "open",
          icon: "↗",
          name: "Open",
          description: "Open on PasteDB"
        },
        {
          id: "details",
          icon: "ⓘ",
          name: "More details",
          description: "View paste information"
        }
      ];

      area.innerHTML = `
        <div class="toolbar">
          ${tools.map(tool => `
            <button class="tool-card" type="button" data-tool="${tool.id}">
              <span class="tool-icon">${tool.icon}</span>
              <span class="tool-name">${tool.name}</span>
              <span class="tool-description">${tool.description}</span>
            </button>
          `).join("")}
        </div>
      `;

      area.querySelectorAll("[data-tool]").forEach(button => {
        button.addEventListener("click", () => {
          const action = button.dataset.tool;

          switch (action) {
            case "copy":
              this.copyContent();
              break;

            case "download":
              this.downloadContent();
              break;

            case "open":
              this.openOriginal();
              break;

            case "details":
              this.view = "details";
              this.renderCurrentView();
              break;
          }
        });
      });
    }

    renderDetails(area) {
      const data = this.pasteData || {};
      const pid = this.getAttr("pid", "");

      const words = this.contentText.trim()
        ? this.contentText.trim().split(/\s+/).length
        : 0;

      const details = [
        ["Paste ID", pid],
        ["Characters", this.contentText.length],
        ["Words", words],
        ["Lines", this.contentText.split("\n").length],
        ["Language", data.language || data.lang || "Unknown"],
        ["Visibility", data.visibility || "Public"]
      ];

      area.innerHTML = `
        <button class="details-back" type="button">← Back to tools</button>

        <div class="details">
          ${details.map(([label, value]) => `
            <div class="detail-row">
              <span class="detail-label">${this.escapeHTML(label)}</span>
              <span class="detail-value">${this.escapeHTML(value)}</span>
            </div>
          `).join("")}
        </div>
      `;

      area.querySelector(".details-back")
        .addEventListener("click", () => {
          this.view = "tools";
          this.renderCurrentView();
        });
    }

    escapeHTML(value) {
      return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]);
    }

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

      if (!pid) {
        this.loading = false;
        this.showMessage(
          'Missing paste ID. Add pid="your-paste-id".',
          true
        );
        return;
      }

      if (this.abortController) {
        this.abortController.abort();
      }

      const controller = new AbortController();
      this.abortController = controller;

      this.loading = true;
      this.contentText = "";
      this.pasteData = null;

      this.showMessage("Loading paste...");

      try {
        const response = await fetch(
          `${API_URL}/p/${encodeURIComponent(pid)}`,
          {
            method: "GET",
            headers: {
              "Accept": "application/json"
            },
            signal: controller.signal
          }
        );

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error(
              "Paste not found or you don't have access to it."
            );
          }

          throw new Error(`PasteDB returned HTTP ${response.status}.`);
        }

        const data = await response.json();

        if (controller !== this.abortController) return;

        if (data.password || data.pattern) {
          throw new Error(
            "This protected paste cannot be embedded."
          );
        }

        if (data.e2ee || data.encrypted_pek) {
          throw new Error(
            "This encrypted paste cannot be displayed by this widget."
          );
        }

        if (typeof data.content !== "string") {
          throw new Error("Paste content is unavailable.");
        }

        this.contentText = data.content;
        this.pasteData = data;
        this.loading = false;

        this.renderCurrentView();

      } catch (error) {
        if (error.name === "AbortError") return;
        if (controller !== this.abortController) return;

        this.loading = false;

        this.showMessage(
          error.message || "Unable to load this paste.",
          true
        );

      } finally {
        if (controller === this.abortController) {
          this.loading = false;
        }
      }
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
          const oldText = button.textContent;
          button.textContent = "Copied!";

          setTimeout(() => {
            if (button.isConnected) {
              button.textContent = oldText;
            }
          }, 1200);
        } else {
          this.showToast("Copied to clipboard!");
        }

      } catch {
        this.showToast("Clipboard access was blocked.");
      }
    }

    downloadContent() {
      if (typeof this.contentText !== "string") return;

      const blob = new Blob(
        [this.contentText],
        { type: "text/plain;charset=utf-8" }
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = `${this.getAttr("pid", "pastedb")}.txt`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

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
      toast.className = "message";
      toast.textContent = message;

      toast.style.position = "absolute";
      toast.style.bottom = "55px";
      toast.style.left = "50%";
      toast.style.transform = "translateX(-50%)";
      toast.style.width = "max-content";
      toast.style.maxWidth = "90%";
      toast.style.padding = "10px 16px";
      toast.style.background = this.theme === "dark"
        ? "#334155"
        : "#1e293b";
      toast.style.color = "#ffffff";
      toast.style.borderRadius = "9px";
      toast.style.zIndex = "10";
      toast.style.boxShadow = "0 5px 20px rgba(0,0,0,.2)";

      const panel = this.shadowRoot.querySelector(".floating-panel");

      if (panel) {
        panel.style.position = "fixed";
      }

      area.style.position = "relative";
      area.appendChild(toast);

      setTimeout(() => toast.remove(), 1800);
    }
  }

  if (!customElements.get("pdb-widget")) {
    customElements.define("pdb-widget", PasteDBWidget);
  }
})();
