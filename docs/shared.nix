{ pkgs }:
let
  revision = "9bc6368c499c60d5c1f307ad6afacb800ba555a2";
  base = "https://raw.githubusercontent.com/pmarreck/xattr_stream/${revision}/web/shared/ghostty/v1";
  files = {
    "LineEditor.elm" = "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
    "ghostty.mjs" = "sha256-4sC0jIh7OLUTU6kNE2cW43DKs7nJf4/pnHjfZ3X5mZI=";
    "frames.mjs" = "sha256-aIaC/F1UfAqbbsEfs9tyN+wVppqRdd6cUPbwopE0Ick=";
    "renderer-check.mjs" = "sha256-VTvg0TzjEjCL4CJZ9m3s5yh2IRkfZhgj972G3AmzjqM=";
    "LICENSE" = "sha256-Iz258IS7MCPDDBtGWsLOo6GMHKr2vEVcyrMWx/IxYnY=";
  };
  install = name: hash:
    let source = pkgs.fetchurl { url = "${base}/${name}"; inherit hash; };
    in "cp ${source} $out/${name}";
in
pkgs.runCommand "counter-terminal-v1" { } ''
  mkdir -p "$out"
  ${pkgs.lib.concatStringsSep "\n" (pkgs.lib.mapAttrsToList install files)}
''
