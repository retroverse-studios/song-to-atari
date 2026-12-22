#!/bin/sh
# Every check, side by side. Prints what each one said, and stops with an error if any failed.
mkdir -p build; rm -f build/test-*
run() { name=$1; shift; "$@" > "build/test-$name.log" 2>&1 || touch "build/test-$name.failed"; }
run pages node ../landing-kit/pages.mjs check &
run parts node --test 'test/*.test.mjs' &
run page node tools/test-page.mjs &
run mic node tools/test-mic.mjs &
wait
for t in pages parts page mic; do
  if [ -e "build/test-$t.failed" ]; then echo "FAILED: $t"; cat "build/test-$t.log"; bad=1; else echo "passed: $t"; grep -iE 'skip|compared|loudness|microphone:' "build/test-$t.log" | grep -v 'skipped 0'; fi
done
[ -z "$bad" ]
