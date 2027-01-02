#!/bin/bash
# Fixes the server findings of the v1.0 assessment on the owned lab VM, installs the
# pending Ubuntu updates and restarts the VM. Run on the VM as root:
#
#   sudo bash harden-vm.sh
#
# Findings: security/findings.md. Running it again is safe. Secrets are never printed.
set -Eeuo pipefail

VM_IP=192.168.56.10
ENV_FILE=/etc/privatesession/app.env
SITE=/etc/nginx/sites-enabled
ALERTS=/var/log/central/alerts.log
OWNER=vboxuser
REPORT=/home/$OWNER/harden-$(date +%Y%m%d-%H%M%S).txt

fail() { echo "STOP: $*" >&2; exit 1; }
step() { echo; echo "== $(date '+%H:%M:%S') $*"; }

[ "$(id -u)" = 0 ] || fail "run this with sudo."
ip -4 -o addr show | grep -qw "$VM_IP" || fail "this is not the lab VM $VM_IP."
[ -f "$ENV_FILE" ] || fail "PrivateSession is not installed here."
( umask 077; : >"$REPORT" ); chown $OWNER: "$REPORT"
exec > >(tee -a "$REPORT") 2>&1
trap 'code=$?; [ $code = 0 ] || echo "STOPPED (code $code). The steps above are done, the rest is not."' EXIT
echo "PrivateSession VM fixes, $(date '+%Y-%m-%d %H:%M:%S %z')"

step "1/6 backup waits for the database, tries again, and reports a failure"
install -d -m 0755 /etc/systemd/system/privatesession-backup.service.d
cat >/etc/systemd/system/privatesession-backup.service.d/10-after-database.conf <<'UNIT'
[Unit]
Wants=postgresql@16-main.service
After=postgresql@16-main.service
StartLimitIntervalSec=1h
StartLimitBurst=4
OnFailure=privatesession-backup-failed.service

[Service]
Restart=on-failure
RestartSec=60
TimeoutStopSec=10
UNIT
cat >/usr/local/sbin/privatesession-backup-failed <<'ALERT'
#!/bin/bash
# Adds an alert next to those of ps-detect when the daily backup has finally failed.
printf '{"time": "%s", "rule": "OPS-backup-failed", "rule_version": 1, "severity": "high", "key": "%s"}\n' \
  "$(date '+%Y-%m-%dT%H:%M:%S+07:00')" "${1:-privatesession-backup.service}" >>/var/log/central/alerts.log
ALERT
chmod 0755 /usr/local/sbin/privatesession-backup-failed
cat >/etc/systemd/system/privatesession-backup-failed.service <<'UNIT'
[Unit]
Description=Alert: the PrivateSession backup failed

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/privatesession-backup-failed
UNIT
systemctl daemon-reload
systemctl start privatesession-backup.service
echo "backup service: $(systemctl show -P Result privatesession-backup.service), runs after:$(systemctl show -P After privatesession-backup.service | grep -o ' postgresql@16-main.service')"
/usr/local/sbin/privatesession-backup-failed "test by harden-vm.sh"
echo "alert test: $(tail -1 $ALERTS)"

step "2/6 rotated logs are no longer readable by every user"
find /var/log/central -type f -exec chown syslog:adm {} + -exec chmod 0640 {} +
echo "files readable by others: $(find /var/log/central -type f -perm /o+r | wc -l)"

step "3/6 no membership in the lxd group, no LXD"
# The installer adds the first user to this group, which equals root without a password.
if id -nG $OWNER | grep -qw lxd; then gpasswd -d $OWNER lxd; fi
if [ -x /snap/bin/lxc ]; then
  # Installed by mistake on 2027-01-02 22:27: Ubuntu adds LXD when somebody types "lxc".
  [ -z "$(/snap/bin/lxc list --format csv)" ] || fail "LXD holds containers; look at them first."
  snap remove --purge lxd
  snap remove core24 || true
  snap remove snapd || true
fi
DEBIAN_FRONTEND=noninteractive apt-get purge -y -q lxd-installer >/dev/null
echo "groups of $OWNER: $(id -nG $OWNER)"
echo "snaps: $(snap list 2>/dev/null | awk 'NR>1{print $1}' | tr '\n' ' ')"

step "4/6 sign-in limit per client address"
grep -RqE 'X-Forwarded-For +\$remote_addr;' $SITE/ || fail "nginx does not overwrite X-Forwarded-For."
[ -z "$(tail -c1 "$ENV_FILE")" ] || echo >>"$ENV_FILE"
grep -q '^TRUSTED_PROXY=' "$ENV_FILE" || echo 'TRUSTED_PROXY=1' >>"$ENV_FILE"
echo "$(grep '^TRUSTED_PROXY=' "$ENV_FILE") (used by the release that contains the fix)"

step "5/6 SSH without port forwarding"
echo 'AllowTcpForwarding no' >/etc/ssh/sshd_config.d/01-kks-v1.conf
chmod 0644 /etc/ssh/sshd_config.d/01-kks-v1.conf
sshd -t
systemctl reload ssh
sshd -T | grep -E '^(allowtcpforwarding|passwordauthentication|permitrootlogin) '

step "6/6 Ubuntu updates (a few minutes)"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt-get update -q >/dev/null
apt-get upgrade -y -q -o Dpkg::Options::=--force-confold >/dev/null
echo "packages still waiting:"
apt list --upgradable 2>/dev/null | grep -v '^Listing' || echo "none"
echo "services $(systemctl is-active privatesession nginx postgresql ps-detect.timer privatesession-backup.timer | tr '\n' ' ')"
echo
echo "DONE. The VM restarts now; the application is back in about a minute."
sync
systemctl reboot
