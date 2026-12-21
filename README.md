# os_counters

Count completed jobs across parallel shell scripts without losing an update.
The LuaJIT `counter` CLI locks the file while it reads, adds one and writes the result.
It completed [160 increments in 284 ms with eight workers](#native-run) on Linux.
Here two background jobs each finish once, so the final count is **2**.

```sh
(
  set -e
  dir=$(mktemp -d)
  export FS_COUNTER_DIR="$dir"
  counter create done 0
  counter inc done >/dev/null & a=$!
  counter inc done >/dev/null & b=$!
  wait "$a" "$b"
  counter get done
  counter destroy done >/dev/null 2>&1
  rmdir "$dir"
)
```

```text
Counter 'done' created with value 0
2
```

[Try the two-client demo](https://pmarreck.github.io/os_counters/README.html#demo) and see how two updates can leave a total of one.

## Why one command matters

Suppose both workers run `counter get done` and see 0. If each then runs
`counter set done 1`, two jobs finish but the total is 1. Each command holds
a lock only for its own duration. Use `counter inc done` to keep the lock
through the entire update. It prints the new value, so each worker can also
claim a distinct sequence number.

## Install

Install all four command names with Nix.

```sh
nix profile install github:pmarreck/os_counters
```

Or install [LuaJIT](https://luajit.org/), clone this repository and run
`export PATH="$PWD/bin:$PATH"` from the checkout. Keep `bin/` and `lib/` together.
For a single invocation, try `nix run github:pmarreck/os_counters -- --help`.

## Choose a backend

| Command | Storage | Concurrent increments |
|---|---|---|
| `counter` or `fs-counter` | File with an exclusive `flock` | Atomic for cooperating workers |
| `posix-counter` | POSIX shared memory via `shm_open` and `mmap` | Separate read and write can lose updates |
| `sysv-counter` | System V shared memory via `shmget` and `shmat` | Separate read and write can lose updates |

Use the same backend and name in every worker. All three support `create`,
`inc`, `dec`, `get`, `set` and `destroy`. Only the file backend supports `list`.
Create once before starting workers and destroy after they finish. Creating
a shared memory counter can replace an existing one. Use distinct names.
System V uses a numeric key derived from the name and creates owner-only segments.

For files, choose a private directory with `FS_COUNTER_DIR` as in the example.
The default is `${TMPDIR:-/tmp}/fs-counter` and files have mode `0666`.
Use simple, trusted names. Set `FS_COUNTER_FSYNC=1` to request an `fsync`
after writes. A lock protects against concurrent updates. A crash during
a write can still leave an empty file.

Prefer the file backend on macOS. The shared memory commands have reported
permission limitations there. The run below covers Linux only.

## Native run

Eight Bash workers each launched 20 separate `inc` processes against one
counter starting at zero. Each row is one run of the real LuaJIT CLI.
Wall time includes process startup and waiting for workers. It excludes
creation, the final read and cleanup.

| Backend | Final count | Elapsed |
|---|---:|---:|
| `fs-counter` | 160 / 160 | 284 ms |
| `posix-counter` | 160 / 160 | 229 ms |
| `sysv-counter` | 160 / 160 | 244 ms |

All three reached 160 in this run. Scheduling can hide a race, so a matching
total alone cannot establish atomicity. Timing varies with system load.

Measured on an AMD Ryzen Threadripper 3990X, Linux 6.18.66 x86-64,
LuaJIT 2.1.1791890110 and Bash 5.3.15, with the file on tmpfs and
`FS_COUNTER_FSYNC` unset. To repeat the [workload](https://github.com/pmarreck/os_counters/blob/5b574132b240b8e7e1ce132d09219b222b5b22ff/tests/measure)
on Linux, run `nix develop -c bash tests/measure` in this checkout.

## Development

```sh
nix develop
./test                       # file locking, Elm, browser CLI and README build
COUNTER_TYPE=fs ./test       # file tests only, including 32 × 10 increments
COUNTER_TYPE=posix ./test    # shared memory CLI
COUNTER_TYPE=sysv ./test     # System V CLI
nix build .#readme           # open result/README.html offline
node tests/readme.mjs result/README.html  # requires Node and Chromium
node tests/terminal-v1.mjs result/README.html  # shared renderer and editor checks
```

The page builds from this README. Elm manages the race, command input and
results. The browser runs the same Lua operations as the file CLI using
Fengari and a private table. Try `counter create jobs 37`, then `counter inc jobs`.
Use the arrow keys to edit or recall a command. Reset clears the table,
command history and race. The browser accepts 16 counters, ASCII
names of up to 32 letters, digits, underscores or hyphens and signed integers
of up to nine digits. Use the native tools to test file locks and shared memory.

On macOS the System V suite skips if `sudo -n` is unavailable.
The two shared memory suites check the command interface sequentially.

## License

[MIT](https://github.com/pmarreck/os_counters/blob/yolo/LICENSE) © Peter Marreck
