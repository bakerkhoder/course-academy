# Deploying the academy

Three stages, same code each time:

| Stage | Where | Cost | Good for |
|---|---|---|---|
| **A. Demo today** | Your own PC + Cloudflare Tunnel | Free | Showing the site to a few people. Only online while your PC is on. |
| **B. Launch** | Google Cloud e2-micro server + free DuckDNS address | $0–4 / month (first 90 days covered by the $300 trial credit) | Real customers, online 24/7 |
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

## B. Launch on Google Cloud (cheapest: e2-micro)

**What it costs (Dec 2026):** the **e2-micro** machine and a **30 GB standard disk** are in Google's *Always Free* tier, but **only in `us-central1`, `us-west1` or `us-east1`**. The public IPv4 address may add about **$3.65/month**: Google's free-tier page says it's free, but some users report being billed. New accounts get a **$300 credit for 90 days**, which covers your test month whatever happens. Videos stream from YouTube, not from your server, so traffic stays tiny.

Traps that make the "free" machine cost money, so pick exactly these:
- Region **us-central1** (or us-west1 / us-east1). Any other region is billed.
- Disk type **Standard persistent disk**. The default "Balanced" costs about $3/month.
- Machine **e2-micro** (1 GB memory). e2-small (2 GB) is smoother but about $12/month.

There is no annual plan to choose here: Google bills monthly for what you use. Later, a **1-year committed-use discount** can lower the price of a bigger machine.

### 1. Create the server
1. Go to **console.cloud.google.com**. You can use the same project as your YouTube keys. Activate billing (a card is needed; the trial credit is applied).
2. **Compute Engine → VM instances → Create instance** (enable the Compute Engine API if asked):
   - Name: `academy` · Region **us-central1** · Zone any
   - Machine: **E2 → e2-micro**
   - **OS and storage → Change:** **Ubuntu 24.04 LTS (x86/64)**, disk type **Standard persistent disk**, size **30 GB**
   - **Networking:** tick **Allow HTTP traffic** and **Allow HTTPS traffic**
   - Create, then note the **External IP**.
3. Make the IP permanent so it doesn't change on restart: **VPC network → IP addresses**, find the external IP, choose **⋮ → Promote to static IP address**. While the VM uses it, this costs the same as the normal IP. Release it if you ever delete the VM, or it's billed while unused.
4. **Budget alert** (recommended): **Billing → Budgets & alerts → Create budget**, $10/month, with email alerts at 50% and 90%.

### 2. Get a free address (DuckDNS)
1. Go to **duckdns.org**, sign in, create a subdomain (e.g. `myacademy` → `myacademy.duckdns.org`).
2. Put your server's **external IP** in "current ip" and click **update ip**.

### 3. Prepare the server
Click **SSH** next to the VM in the console; a terminal opens in the browser with no keys to manage. Then:
```bash
# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker

# e2-micro has 1 GB memory: add 2 GB swap so building the site doesn't run out
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```
Google's firewall rules from step 1 already open ports 80 and 443, so no `iptables` commands are needed.

### 4. Put the code on the server
Push the project to a **private GitHub repository** (see the README), then on the server:
```bash
sudo mkdir -p /opt/academy && sudo chown $USER /opt/academy
git clone https://github.com/YOUR_USER/YOUR_REPO.git /opt/academy
cd /opt/academy
```
GitHub asks for a username and a **personal access token** (github.com → Settings → Developer settings → Personal access tokens → *Fine-grained*, read-only access to this one repo) instead of your password.

### 5. Configure
```bash
cp whish-course-server/.env.example whish-course-server/.env
nano whish-course-server/.env
```
Fill in:
- `JWT_SECRET` and `ENCRYPTION_KEY`: two new random values. Generate each with `openssl rand -hex 32`.
- `WHISH_MODE=mock` (until Whish is ready; checkout stays off, codes work).
- `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`: same values as on your PC.

Save with Ctrl+O, Enter, Ctrl+X. Then set the site address:
```bash
echo "DOMAIN=myacademy.duckdns.org" > .env
echo "SITE_NAME=My Academy" >> .env
echo "DB_VIEWER_PASSWORD=$(openssl rand -base64 18)" >> .env   # for the private database viewer
chmod 600 .env whish-course-server/.env                   # only you can read the secrets
```

### 6. Start
```bash
docker compose up -d --build        # first build takes 5–10 minutes on e2-micro
docker compose logs -f app          # Ctrl+C to stop watching
```
Caddy gets the HTTPS certificate automatically. Open **https://myacademy.duckdns.org**.

Create your admin account (the server starts with an **empty database**, with no demo data):
```bash
docker compose exec app node --disable-warning=ExperimentalWarning src/cli/create-admin.js you@example.com "Your Name" "a-long-strong-password"
```

### 7. YouTube on the live site
1. Google Cloud Console → **APIs & Services → Credentials** → your OAuth client → **Authorized redirect URIs** → add
   `https://myacademy.duckdns.org/api/admin/youtube/oauth/callback` → Save.
2. On the live site: **Studio → Settings → Connect YouTube channel**. The connection on your PC is stored in your PC's database, so the server needs its own.

### 8. Bring your existing courses (optional)
Usually you start clean on the server. To move your PC's database instead, stop the server on your PC first. Then, in the browser SSH window, use **⚙ → Upload file** to send `whish-course-server/data/app.db`. It lands in your home folder. Then:
```bash
cd /opt/academy
docker compose stop app
docker compose cp ~/app.db app:/data/app.db
docker compose start app
```
⚠️ Run `npm run clear-data -- --yes` on your PC first if you don't want the demo data on the live site (see [docs/DATABASE.md](docs/DATABASE.md)).

### 9. Nightly backups
```bash
chmod +x deploy/backup.sh
(crontab -l 2>/dev/null; echo "15 3 * * * /opt/academy/deploy/backup.sh >> /tmp/academy-backup.log 2>&1") | crontab -
```
Keeps 30 days on the server. For off-site copies, download one now and then (next section), or set up `rclone` to Cloudflare R2 or Backblaze B2.

### Security checklist (do these once, before inviting customers)

**Already built in, nothing to do:**
- Only ports 80/443 (Caddy) face the internet. The app and the database file aren't reachable from outside.
- HTTPS everywhere with an automatic certificate and HSTS; strict browser security headers (CSP, no sniffing, no framing).
- Passwords hashed with bcrypt. Sessions are httpOnly cookies that JavaScript can't steal.
- Login limited to 10 tries per 15 minutes per IP, and an account locks for 15 minutes after 8 wrong passwords.
- Every database query is parameterised (no SQL injection). All input is validated, and uploads are checked by their real content.
- Payments verified server-side; access codes are single-use; checkout is off in mock mode.
- The app container runs as a non-root user, on a read-only filesystem, with no extra Linux privileges and capped memory.
- The server refuses to start with weak or missing secrets. The YouTube token is stored encrypted.
- Audit log of admin actions (Studio → Activity log). Logs are size-capped so they can't fill the disk.

**Your part:**
1. **Turn on 2-step verification** for your **Google account** (it controls the server, the YouTube channel and billing) and your **GitHub account** (it holds the code). This matters more than anything else on this list.
2. **Allow SSH only through Google's login.** Go to **VPC network → Firewall**, edit the rule **default-allow-ssh**, set *Source IPv4 ranges* to `35.235.240.0/20` (Google's own range), and save. The **SSH** button in the console keeps working; random internet scanners can't reach port 22. If the SSH button ever stops connecting, set the range back to `0.0.0.0/0` for a moment.
   Also delete the rules **default-allow-rdp** and **default-allow-icmp** if they exist; they aren't needed.
3. **Lock the secrets files** (on the server, in `/opt/academy`):
   ```bash
   chmod 600 .env whish-course-server/.env
   ```
4. **Automatic security updates** for the server (Ubuntu usually has this on; this makes sure):
   ```bash
   sudo apt-get update && sudo apt-get install -y unattended-upgrades
   sudo dpkg-reconfigure -f noninteractive unattended-upgrades
   ```
5. **Strong, unique admin password** (16+ characters, from a password manager). Give employees their own *employee* accounts, never the admin login, and deactivate an account as soon as someone leaves (Studio → Users).
6. **Update the site monthly:** `cd /opt/academy && git pull && docker compose pull caddy && docker compose up -d --build`.
7. **Keep an off-site backup:** download a backup every week or two (*Look at the live database* below). A server-only backup doesn't help if the server is lost.
8. **Never** open port 8080 or any database port in the Google firewall. The database viewer is reached only through an SSH tunnel (next section).

### Look at the live database
Two safe ways: **browse/edit it live through an SSH tunnel** (see [docs/DATABASE.md → Read or edit the live database](docs/DATABASE.md#6-read-or-edit-the-live-database)), or **download a copy** and open it with the same tools as on your PC:
```bash
cd /opt/academy
docker compose exec app node --disable-warning=ExperimentalWarning src/cli/backup.js
mkdir -p ~/backups && docker compose cp app:/data/backups/. ~/backups/
ls ~/backups
```
Then **⚙ → Download file** in the SSH window, and enter e.g. `/home/YOUR_USER/backups/app-2027-01-05-10-30.db`. The copy is a consistent snapshot, safe to take while customers are using the site.

### Updating later
**Automatic:** once [docs/CI-CD.md](docs/CI-CD.md) is set up, merging into `main` on GitHub tests and deploys by itself (with a backup and automatic rollback). By hand:
```bash
cd /opt/academy && git pull && docker compose up -d --build
```

### Alternative: Oracle Cloud Always Free
Oracle's free Ampere server (up to 2 CPUs / 12 GB) is more powerful and costs nothing, but sign-up and capacity are less predictable. The steps are the same except:
- create the instance under **Compute → Instances** with **Ubuntu 24.04** and **VM.Standard.A1.Flex**;
- open ports 80/443 in the subnet's **Security List**;
- run these on the server before installing Docker:
  ```bash
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
  sudo netfilter-persistent save
  ```

---

## C. Moving to a paid server later
Same steps 3–9 on a bigger Google Cloud machine (e.g. e2-small, about $12/month) or a Hetzner / DigitalOcean Ubuntu server. Then:
1. Download the latest backup from the old server (*Look at the live database*) and upload it to the new one (step 8).
2. Point your domain (or the DuckDNS name) to the new IP.
3. Update `DOMAIN` in `.env` and the Google redirect URI.
