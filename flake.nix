{
  description = "Checks for the os_counters Pages release";
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/78cc855faf4382e44b781c23bf9f456b924ef0e2";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { nixpkgs, flake-utils, ... }:
    flake-utils.lib.eachDefaultSystem (system:
      let pkgs = nixpkgs.legacyPackages.${system};
      in {
        checks.site = pkgs.runCommand "os-counters-site-check" {
          nativeBuildInputs = [ pkgs.nodejs ];
        } ''
          cd ${./docs}
          cmp index.html README.html
          test -f .nojekyll
          node ${./verify.mjs}
          touch "$out"
        '';
      });
}
