#!/bin/bash
# Run on the server by GitHub (.github/workflows/site.yml): puts a new version in place, then restarts the site.
# Usage: serveur.sh site.tar.gz /home/account/hellorabat /home/account/hellorabat-data
# Only the names listed below are replaced. The database and the photos (the third folder) are never touched: the database is only copied first.
set -eo pipefail

package=$1
root=$2
data=${3:?the folder of the database is needed}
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

# Without a good copy of the database, nothing changes
node --no-warnings "$new/scripts/sauvegarde.mjs" copier "$data"

# The packages are installed again only when their list has changed
cp "$new/package.json" "$new/package-lock.json" "$root/"
if ! cmp -s "$new/package-lock.json" "$root/tmp/installed.json"; then
  (cd "$root" && npm install --omit=dev --no-audit --no-fund)
  cp "$new/package-lock.json" "$root/tmp/installed.json"
fi

# The photos already made at each size stay: making them again would keep the next visitors waiting
if [ -d "$root/.next/cache/images" ]; then
  mkdir -p "$new/.next/cache"
  mv "$root/.next/cache/images" "$new/.next/cache/images"
  find "$new/.next/cache/images" -mindepth 1 -maxdepth 1 -type d -mtime +60 -exec rm -rf {} +
fi

for name in $names; do
  rm -rf "$root/tmp/old"
  if [ -e "$root/$name" ]; then mv "$root/$name" "$root/tmp/old"; fi
  mv "$new/$name" "$root/$name"
done
rm -rf "$root/tmp/old"

# The file alone can take minutes to be noticed. The command is the one behind cPanel's Restart button.
touch "$root/tmp/restart.txt"
if command -v cloudlinux-selector > /dev/null; then
  cloudlinux-selector restart --json --interpreter nodejs --app-root "$(basename "$root")" || echo "The restart command failed, the server will restart the site by itself"
fi
echo "New version in place"
