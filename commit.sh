#!/bin/sh
# cc is an interactive-shell alias for claude; scripts don't load aliases,
# so define it here as a function instead.

echo "git status"
git status

git add -A
git commit -m "backup $(date '+%d/%m/%Y %H:%M:%S')"
