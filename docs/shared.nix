{ pkgs }:
let
  revision = "2a8de03c5ae2be483050ce973470c8e43b057d2c";
  base = "https://raw.githubusercontent.com/pmarreck/xattr_stream/${revision}/web/shared/ghostty/v1";
  files = {
    "LineEditor.elm" = "sha256-+H6eCpHD1NW6vtiRHkPFMDZdXzPGyyDT5eCYjaQPxmc=";
    "ghostty.mjs" = "sha256-3CG7IXtkSqONn3oQ4/4rXpOmhl3Pca7pR+JGvHASpv8=";
    "frames.mjs" = "sha256-pJ+VkPcmFxC+PQKKR9UZ4XeatfO1KPYN2cOXWMvjVTE=";
    "renderer-check.mjs" = "sha256-kowDzz7ihc0MXZRfOOXBmU3V73J/DDd0788hGnSdSdc=";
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
