
(() => {
  "use strict";

  const API_URL = "https://pastedb-rw62.onrender.com";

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
      this.abortController = null;
    }

    connectedCallback() {
  // Set the default floating position
  if (
    this.mode === "floating" &&
    !this.hasAttribute("position")
  ) {
    this.setAttribute("position", "bottom-right");
  }

  this.render();
  this.loadPaste();
}
    attributeChangedCallback(name, oldValue, newValue) {
      if (oldValue === newValue || !this.isConnected) return;

      this.render();

      if (name === "pid") {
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

      return `
        :host {
          display: block;
          color: ${text};
          font-family: Inter, system-ui, -apple-system,
            BlinkMacSystemFont, "Segoe UI", sans-serif;
          box-sizing: border-box;
          z-index: 999999;
        }

        *, *::before, *::after {
          box-sizing: border-box;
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
          min-height: 48px;
        }

        .heading {
          min-width: 0;
          font-size: 14px;
          font-weight: 650;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        button {
          border: 1px solid ${border};
          background: ${bg};
          color: ${text};
          border-radius: 7px;
          padding: 6px 10px;
          font: inherit;
          font-size: 12px;
          cursor: pointer;
        }

        button:hover {
          border-color: ${accent};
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
          padding: 8px 12px;
          border-top: 1px solid ${border};
          color: ${muted};
          font-size: 11px;
          text-align: right;
        }

        .floating-button {
          width: 54px;
          height: 54px;
          padding: 0;
          border: none;
          border-radius: 50%;
          background: ${accent};
          color: white;
          box-shadow: 0 5px 22px rgba(0,0,0,.2);
          font-size: 21px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .floating-button:hover {
          background: #1d4ed8;
        }

        .floating-panel {
          position: fixed;
          width: min(420px, calc(100vw - 28px));
          height: min(520px, calc(100vh - 100px));
          z-index: 999999;
          display: flex;
          flex-direction: column;
          background: ${bg};
          border: 1px solid ${border};
          border-radius: 13px;
          box-shadow: 0 12px 45px rgba(0,0,0,.22);
          overflow: hidden;
        }

        .floating-panel[hidden] {
          display: none;
        }

        :host([position="bottom-right"]) .floating-panel {
          right: 18px;
          bottom: 84px;
        }

        :host([position="bottom-left"]) .floating-panel {
          left: 18px;
          bottom: 84px;
        }

        :host([position="top-right"]) .floating-panel {
          right: 18px;
          top: 84px;
        }

        :host([position="top-left"]) .floating-panel {
          left: 18px;
          top: 84px;
        }

        :host([position="bottom-right"]) .floating-button,
        :host([position="bottom-left"]) .floating-button,
        :host([position="top-right"]) .floating-button,
        :host([position="top-left"]) .floating-button {
          position: fixed;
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

        .floating-panel .widget {
          height: 100%;
          border: none;
          border-radius: 0;
        }

        @media (max-width: 480px) {
          .floating-panel {
            width: calc(100vw - 24px);
            height: min(70vh, 520px);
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

          <main class="content">
            <div class="message">Loading paste...</div>
          </main>

          <footer class="footer">Powered by PasteDB</footer>
        </section>
      `;

      this.shadowRoot.querySelector(".copy-button")
        .addEventListener("click", () => this.copyContent());
    }

    renderFloating(title, pid) {
      const position = this.getAttr("position", "bottom-right");

      if (!["bottom-right", "bottom-left", "top-right", "top-left"].includes(position)) {
        this.setAttribute("position", "bottom-right");
      }

      this.shadowRoot.innerHTML = `
        <style>${this.styles}</style>

        <section class="floating-panel" hidden>
          <div class="widget">
            <header class="header">
              <div class="heading">${this.escapeHTML(title)}</div>
              <div class="actions">
                <button class="copy-button" type="button">Copy</button>
                <button class="close-button" type="button" aria-label="Close">✕</button>
              </div>
            </header>

            <main class="content">
              <div class="message">Loading paste...</div>
            </main>

            <footer class="footer">Powered by PasteDB</footer>
          </div>
        </section>

        <button class="floating-button" type="button"
          aria-label="Open PasteDB">⌘</button>
      `;

      const panel = this.shadowRoot.querySelector(".floating-panel");
      const toggle = this.shadowRoot.querySelector(".floating-button");

      toggle.addEventListener("click", () => {
        this.isOpen = !this.isOpen;
        panel.hidden = !this.isOpen;
        toggle.textContent = this.isOpen ? "×" : "⌘";
      });

      this.shadowRoot.querySelector(".close-button")
        .addEventListener("click", () => {
          this.isOpen = false;
          panel.hidden = true;
          toggle.textContent = "⌘";
        });

      this.shadowRoot.querySelector(".copy-button")
        .addEventListener("click", () => this.copyContent());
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
        this.showMessage('Missing paste ID. Add pid="your-paste-id".', true);
        return;
      }

      if (this.abortController) {
        this.abortController.abort();
      }

      this.abortController = new AbortController();
      this.loading = true;
      this.contentText = "";

      this.showMessage("Loading paste...");

      try {
        const response = await fetch(
          `${API_URL}/p/${encodeURIComponent(pid)}`,
          {
            method: "GET",
            headers: { "Accept": "application/json" },
            signal: this.abortController.signal
          }
        );

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error("Paste not found or you don't have access to it.");
          }

          throw new Error(`PasteDB returned HTTP ${response.status}.`);
        }

        const data = await response.json();

        if (data.password) {
          throw new Error("This paste is password-protected and cannot be embedded yet.");
        }

        if (data.e2ee || data.encrypted_pek) {
          throw new Error("This encrypted paste cannot be displayed by this basic widget.");
        }

        if (typeof data.content !== "string") {
          throw new Error("Paste content is unavailable.");
        }

        this.contentText = data.content;
        this.displayContent(data.content);

      } catch (error) {
        if (error.name === "AbortError") return;

        this.showMessage(
          error.message || "Unable to load this paste.",
          true
        );
      } finally {
        this.loading = false;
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

      const button = this.shadowRoot.querySelector(".copy-button");

      try {
        await navigator.clipboard.writeText(this.contentText);

        if (button) {
          const oldText = button.textContent;
          button.textContent = "Copied!";
          setTimeout(() => {
            button.textContent = oldText;
          }, 1200);
        }
      } catch {
        this.showMessage("Clipboard access was blocked by the browser.", true);
      }
    }
  }

    // Register the custom element
  if (!customElements.get("pdb-widget")) {
    customElements.define("pdb-widget", PasteDBWidget);
  }
})();
})();
