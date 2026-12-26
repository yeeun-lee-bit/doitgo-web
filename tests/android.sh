#!/bin/bash
# GitHub Actions의 Android 에뮬레이터 안에서 실행합니다.
adb reverse tcp:4173 tcp:4173
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
node tests/device.mjs android > log.txt 2>&1; code=$?
cat log.txt
echo "::notice title=android::$(tail -1 log.txt)"
grep -A1 -E '^실패' log.txt | grep -v '^--' | head -8 | while IFS= read -r l; do echo "::error title=android::${l:0:400}"; done
exit $code
