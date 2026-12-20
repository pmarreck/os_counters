// Optional line input. The caller owns command interpretation and reset.
async function openTerminal(element, prompt, submit) {
  await GhosttyWeb.init()
  const term = new GhosttyWeb.Terminal({
    cols:32, rows:4, fontSize:14, fontFamily:'"Berkeley Mono",monospace',
    theme:{background:'#132738',foreground:'#ffffff',yellow:'#ffe50a',cursor:'#f0cc09'}
  })
  element.parentElement.hidden = false
  // Ghostty Web 0.4 focuses twice during open, even on touch screens.
  const focus = term.focus
  term.focus = () => {}
  try { term.open(element) } finally { term.focus = focus }
  // Ghostty can route keystrokes through the host or its hidden textarea.
  const syncCursor = () => {
    term.options.cursorBlink = document.hasFocus() && element.contains(document.activeElement)
  }
  element.addEventListener('focusin', syncCursor)
  element.addEventListener('focusout', syncCursor)
  window.addEventListener('focus', syncCursor)
  window.addEventListener('blur', syncCursor)
  syncCursor()
  element.setAttribute("aria-label", "Step a client with A or B, or type reset")
  const fit = () => term.resize(Math.max(22,Math.floor(element.clientWidth/9)),4)
  fit()
  new ResizeObserver(fit).observe(element)
  let line = ''
  function show(message) {
    line = ''
    term.clear()
    term.write('\r\x1b[2K')
    term.writeln(message)
    term.write('\x1b[33m' + prompt + '\x1b[0m')
  }
  term.onData(data => {
    if (data.length > 32 || data.includes('\x1b')) return
    for (const c of data.replaceAll('\r\n','\n')) {
      if (c === '\r' || c === '\n') {
        show(submit(line.trim()))
      } else if (c === '\x7f' || c === '\b') {
        if (line) {
          line = line.slice(0,-1)
          term.write('\b \b')
        }
      } else if (/^[ -~]$/.test(c) && line.length < 16) {
        line += c
        term.write(c)
      }
    }
  })
  if (matchMedia('(min-width: 851px) and (not (pointer: coarse))').matches &&
      !location.hash && document.activeElement === document.body) {
    element.focus({preventScroll:true})
  }
  return show
}
