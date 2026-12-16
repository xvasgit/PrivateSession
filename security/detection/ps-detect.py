#!/usr/bin/env python3
"""PrivateSession KKS detector: sliding-window rules over the central log.

Reads /var/log/central/nginx-access.log (JSON per line) and /var/log/central/ufw.log,
applies the rules in /etc/ps-detect/rules.json, and appends one JSON alert per
(rule, key, window) to /var/log/central/alerts.log (and syslog tag ps-detect).
Stateless except for a small dedupe file, so it is safe to run every 30 s.
"""
import collections, datetime as dt, json, os, re, subprocess, sys

CENTRAL = os.environ.get("PS_CENTRAL", "/var/log/central")
RULES = os.environ.get("PS_RULES", "/etc/ps-detect/rules.json")
STATE = os.environ.get("PS_STATE", "/var/lib/ps-detect/seen.json")
LOOKBACK = 600  # seconds of history examined per run
UFW_RE = re.compile(r"^(\S+) .*\[(?:UFW BLOCK|PS PROBE)\].*?SRC=(\S+) .*?DPT=(\d+)")


def tail(path, max_lines=20000):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.readlines()[-max_lines:]
    except FileNotFoundError:
        return []


def parse_ts(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def nginx_events():
    for line in tail(os.path.join(CENTRAL, "nginx-access.log")):
        try:
            e = json.loads(line[line.index("{") :])
            e["_ts"] = parse_ts(e["time"])
            e["status"] = int(e["status"])
            yield e
        except (ValueError, KeyError):
            continue


def ufw_events():
    for line in tail(os.path.join(CENTRAL, "ufw.log")):
        m = UFW_RE.search(line)
        if m:
            yield {"_ts": parse_ts(m.group(1)), "SRC": m.group(2), "DPT": m.group(3)}


def matches(rule, e):
    m = rule.get("match", {})
    if "method" in m and e.get("method") != m["method"]:
        return False
    if "status" in m and e.get("status") not in m["status"]:
        return False
    if "path_regex" in m and not re.search(m["path_regex"], e.get("path", "")):
        return False
    return True


def evaluate(rule, events, window, now):
    """Yield (key, first, last, count, samples) for every window that crosses the threshold."""
    by_key = collections.defaultdict(list)
    for e in events:
        if (now - e["_ts"]).total_seconds() <= LOOKBACK and matches(rule, e):
            by_key[e[rule["group_by"]]].append(e)
    for key, evs in by_key.items():
        evs.sort(key=lambda x: x["_ts"])
        start = 0
        for end in range(len(evs)):
            if start > end:
                continue
            while (evs[end]["_ts"] - evs[start]["_ts"]).total_seconds() > window:
                start += 1
            win = evs[start : end + 1]
            n = len({x[rule["distinct"]] for x in win}) if "distinct" in rule else len(win)
            if n >= rule["threshold"]:
                yield key, win[0]["_ts"], win[-1]["_ts"], n, win[:3]
                start = end + 1  # next alert only from events after this burst (fix v1.1: no early break)


def main():
    cfg = json.load(open(RULES))
    window = cfg["window_seconds"]
    now = dt.datetime.now(dt.timezone.utc).astimezone()
    try:
        seen = json.load(open(STATE))
    except (FileNotFoundError, ValueError):
        seen = {}
    # forget dedupe entries older than the lookback horizon
    seen = {k: v for k, v in seen.items() if (now - parse_ts(v)).total_seconds() < LOOKBACK}
    sources = {"nginx": list(nginx_events()), "ufw": list(ufw_events())}
    out = open(os.path.join(CENTRAL, "alerts.log"), "a", encoding="utf-8")
    for rule in cfg["rules"]:
        for key, first, last, n, samples in evaluate(rule, sources[rule["source"]], window, now):
            bucket = f'{rule["id"]}|v{rule["version"]}|{key}|{int(first.timestamp()) // window}'
            if bucket in seen:
                continue
            seen[bucket] = now.isoformat()
            alert = {
                "time": now.isoformat(timespec="seconds"),
                "rule": rule["id"],
                "rule_version": rule["version"],
                "severity": rule["severity"],
                "key": key,
                "count": n,
                "window_s": window,
                "first_seen": first.isoformat(timespec="seconds"),
                "last_seen": last.isoformat(timespec="seconds"),
                "sample": [
                    {k: s.get(k) for k in ("method", "path", "status", "SRC", "DPT") if k in s}
                    for s in samples
                ],
            }
            out.write(json.dumps(alert) + "\n")
            subprocess.run(["logger", "-t", "ps-detect", "-p", "auth.warning", json.dumps(alert)], check=False)
            print(json.dumps(alert))
    out.close()
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    json.dump(seen, open(STATE, "w"))


if __name__ == "__main__":
    sys.exit(main())
