#!/usr/bin/env bash
# KKS Tugas 3 Part B: re-triggerable attack simulation against the OWNED lab VM only.
# Usage (from the laptop, Git Bash):  ./simulate-guessing.sh [all|bruteforce|probe|scan|benign]
# Synthetic data only. Never point this at any other host.
set -uo pipefail
TARGET="${TARGET:-192.168.56.10}"
[ "$TARGET" = "192.168.56.10" ] || { echo "refusing: only the lab VM 192.168.56.10 is in scope"; exit 2; }
BASE="https://$TARGET"
NMAP="${NMAP:-/c/Program Files (x86)/Nmap/nmap.exe}"
ts() { date '+%Y-%m-%dT%H:%M:%S%z'; }

bruteforce() {  # S1 -> rule R1: 8 wrong-password sign-ins for a synthetic account
  echo "$(ts) S1 bruteforce: 8 failed sign-ins"
  for i in $(seq 1 8); do
    curl -sk -o /dev/null -w "  attempt $i -> %{http_code}\n" -X POST "$BASE/api/auth/sign-in/email/" \
      -H "Content-Type: application/json" -H "Origin: $BASE" \
      -d "{\"email\":\"admin@contoh.test\",\"password\":\"wrong-guess-$i-$RANDOM\"}"
  done
}
probe() {  # S2 -> rule R2: enumerate meeting IDs on the API without a session (401s)
  echo "$(ts) S2 probe: 15 unauthenticated object-ID requests"
  for id in $(seq 1 15); do curl -sk -o /dev/null -w "%{http_code} " "$BASE/api/v1/meetings/$id/"; done; echo
}
scan() {  # S3 -> rule R3: TCP connect scan of 30 common ports
  echo "$(ts) S3 scan: top-30 TCP ports"
  if [ -x "$NMAP" ]; then "$NMAP" -sT -Pn --top-ports 30 -T4 --max-retries 1 "$TARGET" | grep -E "open|Not shown|done"
  else for p in 21 23 25 53 80 110 135 139 143 445 993 995 1433 1723 3000 3306 3389 5432 5900 8080; do timeout 1 bash -c "</dev/tcp/$TARGET/$p" 2>/dev/null; done; echo "  (bash fallback scan done)"; fi
}
benign() {  # S4 benign control: a real user mistyping page URLs (404 on pages, not on the API)
  echo "$(ts) S4 benign: 12 mistyped page URLs"
  for p in meetngs meting katalogg abuot acount sign-inn uplod live2 metings katalog1 about-us help; do
    curl -sk -o /dev/null -w "%{http_code} " "$BASE/$p/"; done; echo
}
case "${1:-all}" in
  all) bruteforce; sleep 2; probe; sleep 2; scan ;;
  bruteforce|probe|scan|benign) "$1" ;;
  *) echo "usage: $0 [all|bruteforce|probe|scan|benign]"; exit 1 ;;
esac
echo "$(ts) done. Alerts appear in /var/log/central/alerts.log within ~30 s (ps-detect.timer)."
