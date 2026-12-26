#!/usr/bin/env bash
# Tag a commit whose CI is green with the version in its package.json. The tag is the release: publish.yml publishes it to npm.
# Refuses when that version is already tagged, or when CHANGELOG.md at that commit has no "## [X.Y.Z]" section with at least one entry.
#
# By hand (`task release`): the newest green commit among the last 15 on origin/main, and only if it carries the version main has now.
# In CI (publish.yml sets RELEASE_SHA): that one commit. "Already tagged" and "CI not green yet" are normal there (every push to main
# gets here, and two workflows finish at different times), so they exit 0; an empty CHANGELOG section still fails the job.
# With GITHUB_OUTPUT set, the tag it made is written there as `tag=vX.Y.Z`.
set -euo pipefail

REPO=${GITHUB_REPOSITORY:-CodeLit/snow-seasons}
WORKFLOWS='["tests","build"]' # must all succeed on the commit; demo and publish don't gate a release
FROM_CI=${RELEASE_SHA:+1}

git fetch -q origin main --tags
if [ -n "$FROM_CI" ]; then
  shas=$RELEASE_SHA
  target=$(git show "$RELEASE_SHA:package.json" | jq -r .version)
else
  shas=$(git rev-list --max-count=15 origin/main)
  target=$(git show origin/main:package.json | jq -r .version)
fi
# Where a refusal is routine in CI it is not an error.
skip() { echo "$1" >&2; [ -n "$FROM_CI" ] && exit 0; exit 1; }

for sha in $shas; do
  version=$(git show "$sha:package.json" | jq -r .version)
  tag="v$version"
  # Never fall back to an older version: only commits carrying the version on main are candidates.
  if [ "$version" != "$target" ]; then
    echo "No green commit carries $target yet. Wait for CI." >&2
    exit 1
  fi
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    skip "Nothing to release: $tag is already tagged. Bump package.json and add a CHANGELOG section first."
  fi

  # The section for this version must exist and hold at least one "- " line before the next section.
  entries=$(git show "$sha:CHANGELOG.md" | awk -v v="$version" '
    $0 ~ "^## \\[" v "\\]" { on = 1; next }
    on && /^## \[/ { exit }
    on && /^[-*] / { n++ }
    END { print n + 0 }')
  if [ "$entries" -eq 0 ]; then
    echo "CHANGELOG.md at ${sha:0:7} has no entries under ## [$version]. Write them before releasing." >&2
    exit 1
  fi

  green=$(gh run list -R "$REPO" --commit "$sha" --json workflowName,conclusion \
    -q "[.[] | select(.workflowName as \$w | $WORKFLOWS | index(\$w))] as \$r
        | (\$r | length) >= ($WORKFLOWS | length) and (\$r | all(.conclusion == \"success\"))")
  if [ "$green" = "true" ]; then
    echo "Tagging ${sha:0:7} as $tag ($entries changelog entries)."
    [ -n "${DRY_RUN:-}" ] && { echo "DRY_RUN: not tagging."; exit 0; }
    git tag -a "$tag" "$sha" -m "$version"
    git push origin "$tag"
    [ -n "${GITHUB_OUTPUT:-}" ] && echo "tag=$tag" >> "$GITHUB_OUTPUT"
    echo "Pushed $tag. It is published to npm by publish.yml: gh run watch -R $REPO"
    exit 0
  fi
  echo "${sha:0:7} ($tag): CI not green yet." >&2
  [ -n "$FROM_CI" ] && exit 0
done

echo "No green commit among the last 15 on origin/main. Wait for CI." >&2
exit 1
