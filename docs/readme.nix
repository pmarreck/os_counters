{ pkgs }:
let
  ghostty = pkgs.fetchurl {
    url = "https://registry.npmjs.org/ghostty-web/-/ghostty-web-0.4.0.tgz";
    hash = "sha256-kL9HO2x/Q6teUu6Y2CleBPscawe5KOl5VInfHoy4gC4=";
  };
in
pkgs.runCommand "os-counters-readme" {
  nativeBuildInputs = [ pkgs.nodejs pkgs.pandoc pkgs.wabt ];
} ''
  tar xzf ${ghostty}
  cp ${../README.md} README.md
  cp ${../LICENSE} LICENSE
  cp ${./.}/{page.html,style.css,generate.mjs,terminal.js,demo.js,counter.wat,ghostty-LICENSE} .
  wat2wasm --enable-threads counter.wat -o counter.wasm
  node generate.mjs
  mkdir "$out"
  cp README.html "$out/"
  cp ${./.}/{counter.png,preview.png} "$out/"
  cp README.html "$out/index.html"
  touch "$out/.nojekyll"
''
