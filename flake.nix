{
  description = "os_counters — atomic file counters and POSIX and System V shared memory CLIs in LuaJIT";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/78cc855faf4382e44b781c23bf9f456b924ef0e2";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};

        runtimeTools = [ pkgs.luajit ];
        testTools = with pkgs; [ bashInteractive coreutils gnugrep gawk ];

        os_counters = pkgs.stdenv.mkDerivation {
          pname = "os_counters";
          version = "0.1.0";
          src = ./.;
          buildInputs = runtimeTools;
          dontBuild = true;
          installPhase = ''
            runHook preInstall
            mkdir -p $out/bin $out/lib $out/share/os_counters/tests
            cp bin/fs-counter bin/posix-counter bin/sysv-counter $out/bin/
            cp lib/truthy.lua lib/fs_commands.lua $out/lib/
            cp tests/counter_test $out/share/os_counters/tests/counter_test
            chmod +x $out/bin/fs-counter $out/bin/posix-counter $out/bin/sysv-counter
            # `counter` is the default (filesystem) backend
            ln -s fs-counter $out/bin/counter
            # Nix sandbox has no /usr/bin/env; resolve the luajit shebangs
            patchShebangs $out/bin
            runHook postInstall
          '';
          meta = with pkgs.lib; {
            description = "Atomic file counters for shell workers, plus POSIX and System V shared memory CLIs";
            license = licenses.mit;
            platforms = platforms.unix;
            mainProgram = "counter";
          };
        };
      in {
        packages.default = os_counters;
        packages.os_counters = os_counters;
        packages.readme = import ./docs/readme.nix { inherit pkgs; };
        packages.web = import ./docs/elm { inherit pkgs; };
        packages.terminal = import ./docs/shared.nix { inherit pkgs; };
        checks.web = self.packages.${system}.web;
        checks.readme = self.packages.${system}.readme;
        checks.elm = import ./docs/elm/checks.nix { inherit pkgs; };
        checks.browser-cli = pkgs.runCommand "check-browser-cli" { nativeBuildInputs = [ pkgs.nodejs ]; } ''
          node ${./tests/engine.mjs} ${import ./docs/cli.nix { inherit pkgs; }}/cli.js
          touch "$out"
        '';

        # Garnix runs this. Only the fs backend is exercised hermetically: posix shm is
        # macOS-limited and System V IPC depends on the host IPC namespace.
        # The posix/sysv backends remain runnable locally via `COUNTER_TYPE=… ./test`.
        checks.counter-test = pkgs.runCommand "counter-test"
          { nativeBuildInputs = runtimeTools ++ testTools; } ''
            cp -r ${./.} work
            chmod -R u+w work
            cd work
            patchShebangs bin tests
            export HOME="$TMPDIR"
            export PATH="$PWD/bin:$PATH"
            export COUNTER_TEST_FILE="$PWD/tests/counter_test"
            export COUNTER_TYPE=fs
            export FS_COUNTER_DIR="$TMPDIR/fs-counter"
            bash tests/counter_test
            touch $out
          '';

        devShells.default = pkgs.mkShell {
          packages = runtimeTools ++ testTools;
        };
      });
}
