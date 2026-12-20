// Startup and synchronous engine boundary. Elm owns the schedule and validates replies.

let lua, atomic
try {
  lua = loadLua(undefined)
} catch {
  // Elm exposes the local CLI and keeps the race available.
}
try {
  const bytes = Uint8Array.from(atob(wasmBase64), c => c.charCodeAt(0))
  atomic = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
} catch {
  // Elm can simulate a single indivisible step without WebAssembly.
}

function execute({id, writes, args, reset}) {
  try {
    if (!Number.isSafeInteger(id) || !Number.isInteger(writes) || writes < 0 || writes > 6 ||
        typeof reset !== 'boolean' || !Array.isArray(args) || args.length > 3 ||
        !args.every(s => typeof s === 'string' && /^[ -~]{1,96}$/.test(s))) throw Error()
    // Replaying a bounded schedule also handles a preset replacing an old race.
    let total = writes
    if (atomic) {
      atomic.reset()
      total = 0
      for (let i = 0; i < writes; ++i) total = atomic.inc()
    }
    const [code, stdout, stderr] = args.length || (reset && lua)
      ? lua.invoke(null, args) : [0, '', '']
    app.ports.response.send({tag:'result', id, writes:total, code, stdout, stderr})
  } catch {
    app.ports.response.send({tag:'failure', id})
  }
}

const app = Elm.Main.init({
  node:document.getElementById('app'),
  flags:{atomic:!!atomic, lua:!!lua}
})
app.ports.execute.subscribe(execute)
