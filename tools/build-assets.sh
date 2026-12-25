#!/bin/bash
# Builds asset groups in parallel Blender processes. Usage: build-assets.sh [player] [wildlife] [environment]
cd "$(dirname "$0")/.."
B="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
run() { "$B" -b --factory-startup --python-exit-code 1 --python "blender/scripts/$1.py" -- "${@:2}" 2>&1 | grep -E "Error|Traceback|^  File" | grep -v Deprecation; return "${PIPESTATUS[0]}"; }
groups="${*:-player wildlife environment}"
pids=()
for g in $groups; do
  case $g in
    player) run player slime armored1 armored2 & pids+=($!); run player amphibious1 amphibious2 & pids+=($!); run player venomous1 venomous2 & pids+=($!)
      run player armored3 amphibious3 venomous3 & pids+=($!); run player tideshell mirefang thornshell & pids+=($!);;
    wildlife) run wildlife beetle frog spider & pids+=($!); run wildlife mantis boar & pids+=($!);;
    environment) run environment & pids+=($!);;
  esac
done
rc=0; for p in "${pids[@]}"; do wait "$p" || rc=1; done; exit $rc
