# Deploying the SV test host on a VPS

The emulator (`emulator/`) exposes **plain TCP ISO 8583**. Treat it as sensitive: prefer **VPN**, **Tailscale**, or **SSH local forwarding** over exposing the port to the entire internet.

## Layout on the server

1. Clone the repo (or rsync) to e.g. `/opt/iso-generator`.
2. On the VPS: `cd /opt/iso-generator && npm ci --omit=dev` (or full `npm install` if you build there).
3. Create a dedicated user (example below uses `svfe`).

## systemd

1. Copy [deploy/sv-test-host.service](../../deploy/sv-test-host.service) to `/etc/systemd/system/sv-test-host.service`.
2. Edit `User`, `Group`, `WorkingDirectory`, and `ExecStart` if your Node binary or repo path differs.
3. Optionally set `Environment=SV_EMULATOR_HOST=127.0.0.1` so the process only listens locally; access via SSH tunnel or reverse proxy on a private network.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sv-test-host
sudo journalctl -u sv-test-host -f
```

## Firewall

If you must listen on a public interface:

- Restrict the port to **your client IP** (e.g. UFW: `ufw allow from YOUR_HOME_IP to any port 19100 proto tcp`).
- Prefer **SSH port forward** from your notebook:  
  `ssh -L 19100:127.0.0.1:19100 user@vps`  
  Then set the generator `hostIp` to `127.0.0.1` and `hostPort` to `19100`.

## Generator on your notebook

Run `npm run dev` (or production `npm start`) locally and set **host IP** to the VPS address **or** `127.0.0.1` when using an SSH tunnel. Increase I/O timeouts in `server/config.js` if the WAN path is slow.
