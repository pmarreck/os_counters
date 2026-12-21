// Elm owns the line, history, cursor and output. The pinned adapter owns
// the canvas, focus, layout, selection and animation.
class CounterTerminal extends HTMLElement {
  static observedAttributes = ['data-frame']

  send(detail) {
    this.dispatchEvent(new CustomEvent('terminal', {detail}))
  }

  async connectedCallback() {
    const mount = this.mount = Symbol()
    let term
    try {
      await GhosttyWeb.init()
      if (this.mount !== mount) return
      term = new GhosttyWeb.Terminal({
        cols:32, rows:6, fontSize:14, fontFamily:ghosttyFont, cursorBlink:false,
        theme:{background:'#132738',foreground:'#ffffff',yellow:'#ffe50a',cursor:'#f0cc09'}
      })
      this.renderer = openGhostty(term, this, {
        rows:6, minCols:22, autoFocus:true,
        label:this.getAttribute('aria-label'),
        onData:data => this.send({tag:'keys', data:data.slice(0,4096)}),
        onPaste:data => this.send({tag:'paste', data:data.slice(0,4096)})
      })
      this.paint()
      this.send({tag:'mounted'})
    } catch {
      if (term && !this.renderer) term.dispose()
      if (this.mount === mount) this.send({tag:'failed'})
    }
  }

  attributeChangedCallback() {
    if (!this.renderer) return
    try { this.paint() } catch { this.send({tag:'failed'}) }
  }

  paint() {
    this.renderer.paint(JSON.parse(this.dataset.frame))
  }

  disconnectedCallback() {
    this.mount = null
    this.renderer?.dispose()
    this.renderer = null
  }
}
customElements.define('counter-terminal', CounterTerminal)
