#!/usr/bin/env bash
# tools/publish-live.sh — baut den Branch `live`: die fertige Website, wie sie auf den Webspace gehört (ADR-013).
#
# Inhalt = HEAD ohne Dev-/Repo-Dateien + erzeugte Dateien in data/ (nicht in main eingecheckt). Netcup (Plesk) holt `live` per git-pull ab.
# Immer ein normaler Folge-Commit, nie Force-Push: sonst scheitert das Abholen. Arbeitsverzeichnis und Index bleiben unberührt.
# Danach fasst tools/build-site.js JS zusammen und verkleinert (ADR-016); NO_BUILD=1 schaltet das ab → die Quelldateien gehen online wie sie sind.
# Aufruf: tools/publish-live.sh            Voraussetzung: npm run generate, build-changelog.js, build-push-plan.js sind gelaufen
#         DRY_RUN=1 tools/publish-live.sh  baut nur und listet die Dateien, ohne Push; OUT=<leerer Ordner> legt sie dort zum Ansehen/Testen ab
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# Nicht auf den Webspace. locations.json (SW-Precache) und sitemap.xml gehören dazu und bleiben!
EXCLUDE='^(\.github|_OLD|tests|tools|adr|docs|images/origin|AI logs|\.claude|\.vscode|_design)/|^(package(-lock)?\.json|jsconfig\.json|globals\.d\.ts|status(-memory)?\.json)$|(^|/)(\.gitignore|\.DS_Store)$|\.(md|py|afdesign)$'
# Ausnahmen aus tools/: Module, die die Admin-Seite im Browser importiert (Wächter: tests/publish-live.test.js)
BROWSER_TOOLS=(tools/lib/weekly-extract.js tools/lib/crawl-original.js)
GENERATED=(data/spaces-all.json data/changes.json data/push-plan.json data/lang.*.json)

for f in "${GENERATED[@]}"; do
  [ -s "$f" ] || { echo "❌ $f fehlt oder ist leer: erst die Generatoren ausführen"; exit 1; }
done

SOURCE=$(git rev-parse HEAD)
GIT_DIR_ABS=$(git rev-parse --absolute-git-dir)
GIT_INDEX_FILE=$(mktemp -u); export GIT_INDEX_FILE
DIST=${OUT:-$(mktemp -d)}
if [ -n "$(ls -A "$DIST")" ]; then echo "❌ $DIST ist nicht leer"; exit 1; fi
trap 'rm -f -- "$GIT_INDEX_FILE"; [ -n "${OUT:-}" ] || rm -rf -- "${DIST:?}"' EXIT
git read-tree HEAD
git -c core.quotePath=false ls-files | { grep -E "$EXCLUDE" || true; } | git update-index --force-remove --stdin
git add -f -- "${GENERATED[@]}" "${BROWSER_TOOLS[@]}"
git checkout-index --all --prefix="$DIST/"
if [ -z "${NO_BUILD:-}" ]; then
  node tools/build-site.js "$DIST"
  (cd "$DIST" && git --git-dir="$GIT_DIR_ABS" --work-tree=. add -A -f .)
fi
# version.txt: welcher Stand von main online ist (https://makerspac.es/version.txt); zählt unten nicht als Änderung
BLOB=$(git log -1 --format='%H%n%cI%n%s' HEAD | git hash-object -w --stdin)
git update-index --add --cacheinfo "100644,$BLOB,version.txt"

# Gebaute Dateien der letzten 30 Tage bleiben liegen: noch offene Seiten laden daraus nach (Einstellungen, „+“-Fenster …), die Namen gibt es sonst nicht mehr
if [ -z "${NO_BUILD:-}" ] && git ls-remote --exit-code --heads origin live >/dev/null; then
  git fetch --quiet origin live
  for c in $(git rev-list --first-parent --since='30 days ago' FETCH_HEAD); do
    { git show "$c:built-files.txt" 2>/dev/null || true; } | while read -r f; do   # Stände vor ADR-016 haben keine Liste
      git cat-file -e ":$f" 2>/dev/null || git update-index --add --cacheinfo "100644,$(git rev-parse "$c:$f"),$f"
    done
  done
fi
TREE=$(git write-tree)

if [ -n "${DRY_RUN:-}" ]; then git ls-tree -r --name-only "$TREE"; exit 0; fi

PARENT=()
if git ls-remote --exit-code --heads origin live >/dev/null; then
  git fetch --quiet origin live
  LIVE=$(git rev-parse FETCH_HEAD)
  if git diff --quiet "$LIVE" "$TREE" -- . ':!version.txt'; then echo "ℹ️ live ist schon aktuell"; exit 0; fi
  # Neustart eines alten Laufs: nie einen neueren Stand überschreiben
  PUBLISHED=$(git log -1 --format='%(trailers:key=Quelle,valueonly)' "$LIVE" | tr -d '[:space:]')
  if [ -n "$PUBLISHED" ] && [ "$PUBLISHED" != "$SOURCE" ] && git merge-base --is-ancestor "$SOURCE" "$PUBLISHED" 2>/dev/null; then
    echo "ℹ️ live enthält bereits den neueren Stand $PUBLISHED"; exit 0
  fi
  PARENT=(-p "$LIVE")
fi

export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
COMMIT=$(printf '%s\n\nQuelle: %s\n' "$(git log -1 --format=%s HEAD)" "$SOURCE" | git commit-tree "$TREE" "${PARENT[@]}")
git push --quiet origin "$COMMIT:refs/heads/live"
echo "✅ live aktualisiert: $COMMIT ($(git ls-tree -r --name-only "$TREE" | wc -l) Dateien)"
