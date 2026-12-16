#!/bin/bash
# Install the PrivateSession KKS central logging + detection stack on the lab VM (run as root from the copied detection/ dir).
set -euo pipefail
cd "$(dirname "$0")"
install -d -m 0750 -o syslog -g adm /var/log/central
install -d -m 0755 /etc/ps-detect /var/lib/ps-detect
install -m 0644 config/10-privatesession-central.conf /etc/rsyslog.d/10-privatesession-central.conf
install -m 0644 config/nginx-json-log.conf /etc/nginx/conf.d/ps-json-log.conf
install -d /etc/systemd/system/privatesession.service.d
install -m 0644 config/privatesession-syslog.conf /etc/systemd/system/privatesession.service.d/syslog.conf
install -m 0755 ps-detect.py /usr/local/sbin/ps-detect.py
install -m 0644 rules.json /etc/ps-detect/rules.json
install -m 0644 config/ps-detect.service /etc/systemd/system/ps-detect.service
install -m 0644 config/ps-detect.timer /etc/systemd/system/ps-detect.timer
install -m 0644 config/logrotate-central /etc/logrotate.d/privatesession-central
# nginx: add the JSON access log to syslog (central) next to the local file log, once.
SITE=/etc/nginx/sites-available/privatesession
grep -q "nginx_access" "$SITE" || sed -i 's|^    server_tokens off;|    server_tokens off;\n    access_log syslog:server=unix:/dev/log,tag=nginx_access,severity=info ps_json;\n    access_log /var/log/nginx/privatesession-access.json ps_json;|' "$SITE"
ufw logging medium >/dev/null
nginx -t 2>&1 | tail -1
systemctl daemon-reload
systemctl restart rsyslog
systemctl reload nginx
systemctl restart privatesession
systemctl enable --now ps-detect.timer >/dev/null 2>&1
sleep 4
curl -sk -o /dev/null https://192.168.56.10/ && sleep 2
echo "== central store"; ls -l /var/log/central/
echo "== last nginx JSON line"; tail -1 /var/log/central/nginx-access.log
echo "== app log lines: $(wc -l < /var/log/central/app.log 2>/dev/null || echo 0)"
systemctl is-active rsyslog nginx privatesession ps-detect.timer
ufw status verbose | grep -i logging
