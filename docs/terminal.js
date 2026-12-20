// Keep the existing Ghostty Web 0.4 prompt until the shared v1 modules ship.
// Only Elm interprets submitted lines and provides the counter summary.
class CounterTerminal extends HTMLElement {
  static observedAttributes = ['data-frame']
  line = ''

  send(detail) {
    this.dispatchEvent(new CustomEvent('terminal', {detail}))
  }

  async connectedCallback() {
    const controller = this.controller = new AbortController()
    const {signal} = controller
    try {
      await GhosttyWeb.init()
      if (signal.aborted) return
      const term = this.term = new GhosttyWeb.Terminal({
        cols:32, rows:6, fontSize:14, fontFamily:'"Berkeley Mono",monospace',
        theme:{background:'#132738',foreground:'#ffffff',yellow:'#ffe50a',cursor:'#f0cc09'}
      })
      // Suppress both open-time focus attempts, including the deferred one.
      const focus = term.focus
      term.focus = () => {}
      try { term.open(this) } finally { term.focus = focus }

      const media = matchMedia('(prefers-reduced-motion: reduce)')
      const sync = () => {
        term.options.cursorBlink = !media.matches && !document.hidden &&
          document.hasFocus() && this.contains(document.activeElement)
      }
      for (const [node, event] of [[this,'focusin'],[this,'focusout'],[window,'focus'],
          [window,'blur'],[document,'visibilitychange'],[media,'change']]) {
        node.addEventListener(event, sync, {signal})
      }
      const fit = () => {
        term.resize(Math.max(22, Math.floor(this.clientWidth / 9)), 6)
        this.paint()
      }
      this.observer = new ResizeObserver(fit)
      this.observer.observe(this)
      fit()
      this.input = term.onData(data => {
        if (data.length > 96 || data.includes('\x1b')) return
        for (const c of data.replaceAll('\r\n','\n')) {
          if (c === '\r' || c === '\n') {
            this.send({tag:'submit', line:this.line})
            this.line = ''
          } else if (c === '\x7f' || c === '\b') {
            this.line = this.line.slice(0,-1)
          } else if (/^[ -~]$/.test(c) && this.line.length < 96) {
            this.line += c
          }
        }
        this.paint()
      })
      if (matchMedia('(min-width: 851px) and (not (pointer: coarse))').matches &&
          !location.hash && document.activeElement === document.body) {
        this.focus({preventScroll:true})
      }
      sync()
      this.send({tag:'mounted'})
    } catch {
      if (!signal.aborted) this.send({tag:'failed'})
    }
  }

  attributeChangedCallback() {
    if (this.term) this.paint()
  }

  paint() {
    const {summary, prompt} = JSON.parse(this.dataset.frame)
    if (![summary,prompt].every(s => typeof s === 'string' && /^[ -~]{1,22}$/.test(s))) {
      this.send({tag:'failed'})
      return
    }
    this.term.write(`\x1b[2J\x1b[H${summary}\r\n\x1b[33m${prompt}\x1b[0m${this.line}`)
  }

  disconnectedCallback() {
    this.controller.abort()
    this.observer?.disconnect()
    this.input?.dispose()
    this.term?.dispose()
  }
}
customElements.define('counter-terminal', CounterTerminal)
