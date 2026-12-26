#!/bin/bash
# Run on the server by GitHub (.github/workflows/site.yml): puts a new version in place, then restarts the site.
# Usage: serveur.sh site.tar.gz /home/account/hellorabat
# Only the names listed below are replaced. The database and the photos (DATA_DIR) are never touched.
set -eo pipefail

package=$1
root=$2
names=".next app components lib public scripts jsconfig.json next.config.mjs server.js"

mkdir -p "$root/tmp"
new=$(mktemp -d "$root/tmp/new.XXXXXX")
trap 'rm -rf "$new"' EXIT
tar -xzf "$package" -C "$new"
for name in $names package.json package-lock.json; do
  [ -e "$new/$name" ] || { echo "Incomplete package, nothing was changed: $name"; exit 1; }
done

# cPanel keeps the Node.js of each application in its own environment
for activate in "$HOME/nodevenv/$(basename "$root")"/*/bin/activate; do
  if [ -f "$activate" ]; then . "$activate"; fi
done
node -e 'if (!process.getBuiltinModule?.("node:sqlite")) process.exit(1)' || { echo "Node.js 22.13 or later is needed, found $(node -v)"; exit 1; }

# The packages are installed again only when their list has changed
cp "$new/package.json" "$new/package-lock.json" "$root/"
if ! cmp -s "$new/package-lock.json" "$root/tmp/installed.json"; then
  (cd "$root" && npm install --omit=dev --no-audit --no-fund)
  cp "$new/package-lock.json" "$root/tmp/installed.json"
fi

for name in $names; do
  rm -rf "$root/tmp/old"
  if [ -e "$root/$name" ]; then mv "$root/$name" "$root/tmp/old"; fi
  mv "$new/$name" "$root/$name"
done
rm -rf "$root/tmp/old"

touch "$root/tmp/restart.txt"
echo "New version in place"
