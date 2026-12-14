#!/usr/bin/env bash
# Bad Connection regression runner. Requires Node 18+. No browser or network needed.
# Every suite runs in an independent process. Report all failures, then fail CI.
set -e
cd "$(dirname "$0")/.."
failed=()
run_suite() {
  if node "$@"; then
    printf 'PASS suite: %s\n' "$1"
  else
    failed+=("$1")
    printf 'FAIL suite: %s\n' "$1" >&2
  fi
}
run_suite tests/m24.5-a.mjs
run_suite tests/m24.5-b.mjs
run_suite tests/m24.5-c.mjs
run_suite tests/m24.5-d.mjs
run_suite tests/profile-backup.mjs
run_suite tests/m24.5-f.mjs
run_suite tests/m24.6.mjs
run_suite tests/m25-a.mjs
run_suite tests/m25-b.mjs
run_suite tests/m25-c.mjs
run_suite tests/m25-d.mjs
run_suite tests/m25-e.mjs
run_suite tests/m25-f.mjs
run_suite tests/m25-g.mjs
run_suite tests/m25-h.mjs
run_suite tests/m25.1.mjs
run_suite tests/m25.2.mjs
run_suite tests/m25.3-a.mjs
run_suite tests/m25.4-a.mjs
run_suite tests/m25.4-bcd.mjs
run_suite tests/m25.4-e.mjs
run_suite tests/m26-ab.mjs
run_suite tests/m26-c.mjs
run_suite tests/m26-d.mjs
run_suite tests/m27-a.mjs
run_suite tests/m27-wiki.mjs
run_suite tests/m27-c.mjs
run_suite tests/m27-d.mjs
run_suite tests/m27-final.mjs
run_suite tests/m28-playtest.mjs
run_suite tests/m28.2-connectivity.mjs
run_suite tests/m28.3-opening.mjs
run_suite tests/m28.3-files.mjs
run_suite tests/m28.3-sites.mjs
run_suite tests/m29-desktop.mjs
run_suite tests/m30-filters.mjs
run_suite tests/m31-checkout.mjs
run_suite tests/m32-clients.mjs
run_suite tests/m32-inquiries.mjs
run_suite tests/m32-police.mjs
run_suite tests/m33-shop.mjs
run_suite tests/m33-practice.mjs
run_suite tests/m33-site.mjs
run_suite tests/m33-employment.mjs
run_suite tests/m34-referrals.mjs
run_suite tests/m34-staff.mjs
run_suite tests/m34-books.mjs
run_suite tests/m35-coverage.mjs
run_suite tests/m36-rivals.mjs
run_suite tests/m36-opening.mjs
run_suite tests/m37-terminal.mjs
run_suite tests/m37-leads.mjs
run_suite tests/m38-dispatch.mjs
run_suite tests/m38-continuity.mjs
run_suite tests/m39-deskbrief.mjs
run_suite tests/m40-work.mjs
run_suite tests/m41-contacts.mjs
run_suite tests/m43-credit.mjs
run_suite tests/m44-recovery.mjs
run_suite tests/m24.mjs
run_suite tests/m17.mjs
run_suite tests/balance.mjs
run_suite tests/wifi.mjs
run_suite tests/m18.mjs
run_suite tests/m18-focused.mjs
run_suite tests/m18-performance.mjs
run_suite tests/m18-system.mjs
run_suite tests/m19.mjs
run_suite tests/m20.mjs
run_suite tests/m20.5.mjs
run_suite tests/m21.7.mjs
run_suite tests/m21.mjs
run_suite tests/m22.mjs
run_suite tests/regression.mjs "${REGRESSION_MODE:-full}"
if (("${#failed[@]}" > 0)); then
  printf '\nFailed suites (%s):\n' "${#failed[@]}" >&2
  printf '  %s\n' "${failed[@]}" >&2
  exit 1
fi
printf '\nAll configured native suites passed.\n'
