#!/bin/bash
# GitHub Actions의 macOS에서 실제 Safari나 iPhone 시뮬레이터의 Safari를 움직입니다.
safaridriver -p 4444 & driver=$!
for i in $(seq 30); do curl -s http://127.0.0.1:4444/status >/dev/null && break; sleep 1; done
node tests/device.mjs "$1" > log.txt 2>&1; code=$?
kill $driver 2>/dev/null
cat log.txt
grep "^참고" log.txt | while IFS= read -r l; do echo "::notice title=$1::${l:0:900}"; done
echo "::notice title=$1::$(tail -1 log.txt)"
grep -A1 -E '^실패' log.txt | grep -v '^--' | head -8 | while IFS= read -r l; do echo "::error title=$1::${l:0:900}"; done
exit $code
