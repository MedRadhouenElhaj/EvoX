#!/bin/bash
# Builds asset groups in parallel Blender processes. Usage: build-assets.sh [player] [wildlife] [environment]
cd "$(dirname "$0")/.."
B="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
run() { "$B" -b --factory-startup --python-exit-code 1 --python "blender/scripts/$1.py" -- "${@:2}" 2>&1 | grep -E "Error|Traceback|^  File" | grep -v Deprecation; return "${PIPESTATUS[0]}"; }
groups="${*:-player wildlife environment}"
pids=()
for g in $groups; do
  case $g in
    player) run player slime armored1 armored2 armored3 amphibious1 amphibious2 amphibious3 & pids+=($!); run player venomous1 venomous2 venomous3 ember1 ember2 ember3 winged1 & pids+=($!)
      run player winged2 winged3 tideshell tideshell3 mirefang mirefang3 thornshell & pids+=($!); run player thornshell3 magmashell magmashell3 galehorn galehorn3 steamfin steamfin3 & pids+=($!)
      run player skyfin skyfin3 hexflame hexflame3 duskwing duskwing3 cinderwing cinderwing3 & pids+=($!);;
    wildlife) run wildlife beetle frog spider salamander moth & pids+=($!); run wildlife mantis boar scorpion hornet & pids+=($!);;
    environment) run environment & pids+=($!);;
  esac
done
rc=0; for p in "${pids[@]}"; do wait "$p" || rc=1; done; exit $rc
