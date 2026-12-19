# Deploying the academy

Three stages, same code each time:

| Stage | Where | Cost | Good for |
|---|---|---|---|
| **A. Demo today** | Your own PC + Cloudflare Tunnel | Free | Showing the site to a few people. Only online while your PC is on. |
| **B. Free launch** | Oracle Cloud "Always Free" server + free DuckDNS address | Free | Real customers, online 24/7 |
| **C. Paid** | Hetzner / DigitalOcean server + your own domain | ≈ $75–100 / year | Reliability, your own .com |

Free hosts checked and **not** suitable for this app (as of Dec 2026):
- **Render free:** no persistent disk. The database is erased when the app sleeps (after 15 minutes idle) and on every deploy.
- **Netlify:** runs back-end code only as short-lived functions with no disk. It can't keep the SQLite database or finish long video uploads, and the free plan suspends the site for the rest of the month if you exceed its 300 credits.

> **Payments while live:** keep `WHISH_MODE=mock` until your Whish merchant account is approved. In production, mock mode automatically **turns online checkout off**, so customers can't use the test "Approve" button. They see "pay by transfer or cash, then enter your access code", and you sell with **access codes**. When Whish gives you credentials, set `WHISH_MODE=sandbox` (to test) or `production`, plus `WHISH_CHANNEL`, `WHISH_SECRET` and `WHISH_WEBSITE_URL`, then restart.

---

## A. Demo today from your PC (10 minutes)

1. Install Cloudflare's tunnel tool once (PowerShell):
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. Build the website and start the server in production mode (Git Bash, from the project folder):
   ```bash
   npm run build
   cd whish-course-server
   NODE_ENV=production PORT=5060 STATIC_DIR=../whish-course-frontend/dist npm start
   ```
   The server reads your `.env`. In production it requires real `JWT_SECRET` and `ENCRYPTION_KEY` values, which your `.env` already has.
3. In a second terminal:
   ```bash
   cloudflared tunnel --url http://localhost:5060
   ```
   It prints an address like `https://random-words.trycloudflare.com`. Share that link.
4. Optional: to make payment redirects and YouTube connect use that address, stop the server and start it again with `PUBLIC_URL=https://random-words.trycloudflare.com` added to the command. The address changes every time you start the tunnel.

Your current data (`whish-course-server/data/app.db`) is what people will see. Use `npm run create-admin -- …` to make your real admin account.

---

## B. Free 24/7 launch on Oracle Cloud

### 1. Create the server
1. Sign up at **cloud.oracle.com/free**. A card is needed for identity checks; Always Free resources are not charged. Pick a **home region** near your customers; you can't change it later.
2. **Compute → Instances → Create instance**
   - Image: **Ubuntu 24.04**
   - Shape: **Ampere → VM.Standard.A1.Flex**, **1 OCPU, 6 GB** (the free allowance is 2 OCPU / 12 GB total; check *Governance → Limits*).
     If it says "out of capacity", try again later, try another availability domain, or use **VM.Standard.E2.1.Micro** (also free, 1 GB; add swap, see below).
   - **Add SSH keys:** let it generate a key pair and download the private key.
   - Create, then note the **Public IP address**.
3. **Open the web ports:** instance → Subnet → Security List → **Add Ingress Rules**: source `0.0.0.0/0`, TCP, destination ports **80** and **443**.

### 2. Get a free address (DuckDNS)
1. Go to **duckdns.org**, sign in, create a subdomain (e.g. `myacademy` → `myacademy.duckdns.org`).
2. Put your server's **public IP** in "current ip" and click **update ip**.

### 3. Prepare the server
Connect via SSH (Windows PowerShell):
```powershell
ssh -i C:\path\to\private-key.key ubuntu@YOUR_PUBLIC_IP
```
Then on the server:
```bash
# Oracle's Ubuntu image blocks ports in its own firewall too: open 80/443
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

# Only on the 1 GB Micro shape: add 2 GB swap so the build has enough memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 4. Put the code on the server
Easiest: push the project to a **private GitHub repository**, then on the server:
```bash
sudo mkdir -p /opt/academy && sudo chown ubuntu /opt/academy
git clone https://github.com/YOUR_USER/YOUR_REPO.git /opt/academy
cd /opt/academy
```
(`.gitignore` already keeps `.env`, `node_modules` and the database out of git.)

### 5. Configure
```bash
cp whish-course-server/.env.example whish-course-server/.env
nano whish-course-server/.env
```
Fill in:
- `JWT_SECRET` and `ENCRYPTION_KEY`: two new random values. Generate each with `openssl rand -hex 32`.
- `WHISH_MODE=mock` (until Whish is ready; checkout stays off, codes work).
- `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`: same values as on your PC.

Then the site address:
```bash
echo "DOMAIN=myacademy.duckdns.org" > .env
echo "SITE_NAME=My Academy" >> .env
```

### 6. Start
```bash
docker compose up -d --build        # first build takes a few minutes
docker compose logs -f app          # Ctrl+C to stop watching
```
Caddy gets the HTTPS certificate automatically. Open **https://myacademy.duckdns.org**.

Create your admin account:
```bash
docker compose exec app node --disable-warning=ExperimentalWarning src/cli/create-admin.js you@example.com "Your Name" "a-long-strong-password"
```

### 7. YouTube on the live site
1. Google Cloud Console → Credentials → your OAuth client → **Authorized redirect URIs** → add
   `https://myacademy.duckdns.org/api/admin/youtube/oauth/callback` → Save.
2. On the live site: **Studio → Settings → Connect YouTube channel**. The connection on your PC is stored in your PC's database, so the server needs its own.

### 8. Bring your existing courses (optional)
To move your PC's data instead of starting empty, stop the server on your PC and copy the database into the server's data volume:
```bash
# on your PC (Git Bash)
scp -i /c/path/to/private-key.key whish-course-server/data/app.db ubuntu@YOUR_PUBLIC_IP:/tmp/app.db
# on the server
docker compose stop app
docker compose cp /tmp/app.db app:/data/app.db
docker compose start app
```
⚠️ This includes the demo users and test data. Reset them first, or start clean and re-create your courses.

### 9. Nightly backups
```bash
chmod +x deploy/backup.sh
(crontab -l 2>/dev/null; echo "15 3 * * * /opt/academy/deploy/backup.sh >> /var/log/academy-backup.log 2>&1") | crontab -
```
Keeps 30 days on the server. For off-site copies, install `rclone` and configure a remote named `offsite` (Cloudflare R2 or Backblaze B2 free tier).

### Updating later
```bash
cd /opt/academy && git pull && docker compose up -d --build
```

---

## C. Moving to a paid server later
Same steps 3–9 on a Hetzner or DigitalOcean Ubuntu server. Then:
1. Copy the latest backup from the Oracle server to the new one (step 8).
2. Point your domain (or the DuckDNS name) to the new IP.
3. Update `DOMAIN` in `.env` and the Google redirect URI.
