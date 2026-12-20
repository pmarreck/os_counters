{ pkgs }:
let
  fengari = pkgs.fetchurl {
    url = "https://registry.npmjs.org/fengari-web/-/fengari-web-0.1.4.tgz";
    hash = "sha256-rZ3DA4rPLiyg0lzuvLFgeupOIYkre/K1Kc9UQm8gX9s=";
  };
in
pkgs.runCommand "counter-browser-cli" { nativeBuildInputs = [ pkgs.nodejs ]; } ''
  tar xzf ${fengari}
  mkdir "$out"
  cp package/LICENSE "$out/fengari-LICENSE"
  cat ${./fengari-LICENSE} >> "$out/fengari-LICENSE"
  node ${./bundle-cli.mjs} package/dist/fengari-web.bundle.js ${../lib/fs_commands.lua} ${./memory.lua} > "$out/cli.js"
''
