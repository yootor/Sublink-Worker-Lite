<div align="center">
  <h1><b>Sublink Worker Lite</b></h1>
  <h5><i>One Worker, All Subscriptions</i></h5>
</div>

Based on the [sublink-worker](https://github.com/sublink-network/sublink) project and refactored with the assistance of **Gemini**, this is a minimalist, high-performance subscription converter and node processing tool supporting both **Cloudflare Workers** and **VPS (Node.js)** deployments. It strips away bulky web UIs and redundant components, focusing entirely on **"protocol parsing + remote template merging + intelligent node filtering"**, with full support for modern proxy protocols like AnyTLS (including `sni` retention).

---

## 🚀 Usage Guide

Once deployed to your Cloudflare Worker or VPS, you can dynamically control the subscription conversion via URL parameters.

| Feature / Scenario | Parameter Description | Request URL Example |
| :--- | :--- | :--- |
| **Default Conversion** (Uses built-in `Adblock.yaml`) | Pass the subscription link via `sub` | `https://your-domain.com/?sub=<url-encoded-sub-link>` |
| **Switch to OpenWrt Template** | Use `config=openwrt` | `https://your-domain.com/?sub=<sub-link>&config=openwrt` |
| **Specify Adblock Template** | Explicitly load built-in `Adblock` template | `https://your-domain.com/?sub=<sub-link>&config=adblock` |
| **Fetch Remote GitHub Template** | Pass a complete remote YAML link | `https://your-domain.com/?sub=<sub-link>&config=https%3A%2F%2Fraw.githubusercontent.com%2F...` |
| **Dynamic Node Filtering** | Use `exclude` with regex (supports `\|`) | `https://your-domain.com/?sub=<sub-link>&exclude=multiplier%7Cgame%7CIPLC` |
| **Custom Config Filename** | Use `filename` to set profile/download name | `https://your-domain.com/?sub=<sub-link>&filename=Nikki_Home` |
| **Multi-Subscription Merge** | Use `\|` to combine multiple links | `https://your-domain.com/?sub=<sub1>%7C<sub2>&config=openwrt` |

> **⚠️ Notes**:
> 1. **URL Encoding**: Separators like `:`, `/`, `?`, `&`, `=`, and `|` in parameters must be URL-encoded (e.g., via `encodeURIComponent`), while non-reserved characters like `.` and `-` do not need encoding.
> 2. **Automatic Blacklist & Country Flags**: A built-in global blacklist automatically removes invalid info nodes (e.g., version, traffic, expiration, announcements) and automatically prepends country flag emojis to valid nodes.

---

## 🛠️ Built-in Configuration Templates

The project comes with two ready-to-use Mihomo (Clash Meta) YAML templates located in the `src/config/` directory:

1. **`Adblock.yaml`** (Default):
   * Includes comprehensive ad-blocking rules, routing rule sets, and full regional auto-test proxy groups.
2. **`OpenWrt.yaml`**:
   * A streamlined template optimized for soft routers and specific routing requirements.

---

## ☁️ Option 1: Cloudflare Workers Deployment

You can easily deploy this project using Cloudflare's native Git integration:

1. Authorize GitHub in your Cloudflare dashboard and select your forked `sublink-worker` repository.
2. In **Build settings**:
   * **Framework preset**: `None`
   * **Build command**: `npm run deploy`
   * **Build output directory**: Keep default
3. Bind a custom domain (optional) to avoid `*.workers.dev` accessibility issues in certain regions.

> **💡 Tip**: Make sure the `name` field in `wrangler.toml` matches the Worker name created in your Cloudflare dashboard.

---

## 🖥️ Option 2: VPS Native Deployment (Node.js 22 + systemd + Caddy)

If certain upstream providers block Cloudflare Worker IPs or you prefer lower latency on your own Linux VPS (e.g., Google Cloud Compute Engine), you can run the exact same codebase natively via `server.js` without Docker.

> **⚠️ Node.js Version Requirement**: `server.js` uses `module.registerHooks` to load `.yaml` templates natively, which requires **Node.js >= 22.15**.

### 1. Install Node.js 22 LTS & Caddy
```bash
sudo apt update && sudo apt install -y curl git debian-keyring debian-archive-keyring apt-transport-https

# Install Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v

# Install Caddy (Automatic HTTPS)
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

### 2. Clone Repository & Install Production Dependencies
```bash
sudo useradd -m -s /bin/bash deploy
sudo mkdir -p /opt/apps && sudo chown -R deploy:deploy /opt/apps

sudo -u deploy git clone https://github.com/yootor/Sublink-Worker-Lite.git /opt/apps/sublink
sudo -u deploy bash -c 'cd /opt/apps/sublink && npm install --omit=dev'
```

### 3. Configure systemd Service
```bash
sudo tee /etc/systemd/system/sublink.service > /dev/null <<'EOF'
[Unit]
Description=Sublink-Worker-Lite (Node.js 22)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=deploy
WorkingDirectory=/opt/apps/sublink
Environment=HOST=127.0.0.1
Environment=PORT=3002
ExecStart=/usr/bin/node /opt/apps/sublink/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now sublink
```

### 4. Configure Caddy Reverse Proxy
Add to `/etc/caddy/Caddyfile`:
```caddyfile
url.example.com {
	header X-Robots-Tag "noindex, nofollow"
	reverse_proxy 127.0.0.1:3002
}
```
Reload Caddy:
```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

### 5. Enable Automatic GitHub Updates (Choose One)

#### Method A: GitHub Actions + Least-Privilege SSH (Recommended)
1. On the VPS, generate a dedicated SSH key for `deploy` and restrict `sudo` to restarting `sublink` only:
   ```bash
   sudo -u deploy ssh-keygen -t ed25519 -f /home/deploy/.ssh/github_deploy -N ""
   sudo -u deploy bash -c 'cat /home/deploy/.ssh/github_deploy.pub >> /home/deploy/.ssh/authorized_keys'
   sudo -u deploy chmod 600 /home/deploy/.ssh/authorized_keys
   echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart sublink' | sudo tee /etc/sudoers.d/deploy-sublink
   sudo chmod 440 /etc/sudoers.d/deploy-sublink
   ```
2. Add `GCP_HOST`, `GCP_USER` (`deploy`), and `GCP_SSH_KEY` (contents of `/home/deploy/.ssh/github_deploy`) in **Settings → Secrets and variables → Actions**.
3. Create `.github/workflows/deploy.yml`:
   ```yaml
   name: Auto Deploy Sublink
   on:
     push:
       branches: ["main"]
     workflow_dispatch:
   jobs:
     deploy:
       runs-on: ubuntu-latest
       steps:
         - uses: appleboy/ssh-action@v1.2.0
           with:
             host: ${{ secrets.GCP_HOST }}
             username: ${{ secrets.GCP_USER }}
             key: ${{ secrets.GCP_SSH_KEY }}
             script: |
               set -e
               cd /opt/apps/sublink
               git fetch origin
               git reset --hard origin/main
               npm install --omit=dev
               sudo /usr/bin/systemctl restart sublink
   ```

#### Method B: Built-in GitHub Webhook (`/webhook`)
If you prefer webhook-based updates, set `Environment=WEBHOOK_SECRET=<your-random-secret>` in `sublink.service`, then add a GitHub Webhook pointing to `https://url.example.com/webhook` (`application/json`, `push` event). Without `WEBHOOK_SECRET`, `/webhook` is disabled (`403`) by default.

---

## 💻 Local Development & Debugging

### 1. Install dependencies
```bash
npm install
```

### 2. Run locally in Node.js mode (`server.js`)
```bash
npm start
```

### 3. Run locally in Cloudflare Worker mode
```bash
npm run dev
```

✨ Features
Supported Protocols: ShadowSocks • VMess • VLESS • Hysteria2 • Trojan • TUIC • AnyTLS

Client Support: Clash / Mihomo (Clash.Meta)

Input Formats:

Base64 encoded subscriptions

Standalone proxy share links (vless://, anytls://, hy2://, etc.)

Full configuration files (Sing-Box JSON, Clash YAML)

Core Capabilities:

Multi-subscription merging and automatic node deduplication

Built-in & remote YAML template injection

Regex-based node filtering and automatic country flag emoji generation

🙏 Acknowledgments & Credits
This lightweight project is derived from sublink-worker and customized with Gemini. Huge thanks to the original authors and contributors for their outstanding protocol parsing modules and community contributions!

🤝 Contributing
Issues and Pull Requests are welcome to improve this project.

📄 License
This project is licensed under the MIT License - see the LICENSE file for details.

⚠️ Disclaimer
This project is for learning and exchange purposes only. Please do not use it for illegal purposes. All consequences resulting from the use of this project are solely the responsibility of the user and are not related to the developer.