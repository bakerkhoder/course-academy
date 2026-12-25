# Automatic testing and deployment (CI/CD)

## How you work from now on

```
enhancements branch ──push──▶ GitHub runs the checks (tests, lint, Arabic, build)
        │
        └── Pull request → main ──merge──▶ checks run again ──all pass──▶ deploys to the live site
```

1. Work on the **`enhancements`** branch (or any other branch), commit and push. GitHub runs the checks; you see ✓ or ✗ next to the commit, and the details under the **Actions** tab.
2. When you're ready to go live: on GitHub, open a **Pull request** from `enhancements` into `main`. The checks run on it too.
3. **Merge** it. GitHub tests `main` once more and, if everything passes, deploys automatically:
   a backup is taken, the server updates to that exact commit and rebuilds, and the site is checked.
   **If the new version doesn't start, the server rolls back to the previous version by itself.**
4. To re-deploy without a new commit: **Actions → CI/CD → Run workflow → main**.

Nothing is deployed from other branches, and a failing check always stops the deploy.

What the checks run (`.github/workflows/ci-cd.yml`): the server's automated tests, the website linter, `npm run i18n:check` (every text has Arabic), the production build, and a scan of the server's libraries for known vulnerabilities.

Cost: GitHub gives private repositories 2,000 free Action minutes a month. A check run takes about 3 minutes and a deploy about 10 (the small server builds slowly), which is plenty.

---

## One-time setup (about 20 minutes, after the server from DEPLOY.md is running)

Until this is done, pushes to `main` still run the checks but **skip** the deploy (it waits for the settings below).

### How it stays secure
- GitHub signs in to Google with **Workload Identity Federation**: short-lived tokens, so no Google password or key is stored anywhere, and only **your repository's `main` branch** is accepted.
- The Google account GitHub uses can only **open a private tunnel** to the server, not change anything in your cloud project.
- GitHub reaches the server through Google's tunnel, so **port 22 stays closed to the internet**.
- The SSH key stored in GitHub is locked to one command: it can **only deploy a commit that is on `main`**. It can't open a shell or do anything else, even if it leaked.
- The server pulls code with a **read-only** key.

### 1. On the server (SSH button in the Google Cloud console)

**a. Your username**: you'll need it later as `DEPLOY_USER`:
```bash
whoami
```

**b. Let the server pull from GitHub with a read-only key** (replaces the personal access token):
```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_read -N "" -C academy-server
cat ~/.ssh/github_read.pub
```
Copy the printed line. On GitHub go to your repository → **Settings → Deploy keys → Add deploy key**, paste it as the key, title it `academy server`, and **leave "Allow write access" unticked**. Then, back on the server:
```bash
printf 'Host github.com\n  IdentityFile ~/.ssh/github_read\n  IdentitiesOnly yes\n' >> ~/.ssh/config
chmod 600 ~/.ssh/config
ssh -o StrictHostKeyChecking=accept-new -T git@github.com    # says "successfully authenticated"
cd /opt/academy
git remote set-url origin git@github.com:bakerkhoder/course-academy.git
git fetch origin && git checkout main
```

**c. Create the key GitHub will use, locked to the deploy command:**
```bash
ssh-keygen -t ed25519 -f ~/gha_deploy -N "" -C github-actions-deploy
echo "restrict,command=\"sh /opt/academy/deploy/ci-deploy.sh\" $(cat ~/gha_deploy.pub)" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
cat ~/gha_deploy
```
Copy **everything** printed, from `-----BEGIN OPENSSH PRIVATE KEY-----` to `-----END OPENSSH PRIVATE KEY-----`, for step 3. Then delete the files from the server:
```bash
rm ~/gha_deploy ~/gha_deploy.pub
```

### 2. In Google Cloud Shell (the `>_` icon at the top of the console)
Paste this block. Change `ZONE` if your VM isn't in `us-central1-a`.
```bash
REPO=bakerkhoder/course-academy
ZONE=us-central1-a
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
gcloud services enable iap.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

# The identity GitHub uses: may only read VM details and open the private tunnel
gcloud iam service-accounts create github-deployer --display-name="GitHub Actions deploy"
SA="github-deployer@$PROJECT_ID.iam.gserviceaccount.com"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" --role=roles/compute.viewer --condition=None
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" --role=roles/iap.tunnelResourceAccessor --condition=None

# Trust GitHub, but only for this repository's main branch
gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc github-repo --location=global --workload-identity-pool=github \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"

echo; echo "Copy these into GitHub:"
echo "GCP_PROJECT=$PROJECT_ID"
echo "GCP_SERVICE_ACCOUNT=$SA"
echo "GCP_WIF_PROVIDER=projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github-repo"
echo "GCE_ZONE=$ZONE"
```
The firewall must allow SSH from Google's tunnel range `35.235.240.0/20`. This is already the case if you followed the security checklist in DEPLOY.md, or if you left the default SSH rule.

### 3. On GitHub: repository → Settings → Secrets and variables → Actions
**Secrets** tab → *New repository secret*:

| Name | Value |
|---|---|
| `DEPLOY_SSH_KEY` | the private key from step 1c (all lines) |

**Variables** tab → *New repository variable* (one each):

| Name | Value |
|---|---|
| `GCP_PROJECT` | printed by step 2 |
| `GCP_SERVICE_ACCOUNT` | printed by step 2 |
| `GCP_WIF_PROVIDER` | printed by step 2 |
| `GCE_ZONE` | printed by step 2 |
| `GCE_INSTANCE` | `academy` (your VM's name) |
| `DEPLOY_USER` | the `whoami` result from step 1a |
| `SITE_URL` | `https://myacademy.duckdns.org` (your address, no slash at the end) |

`GCE_INSTANCE` switches deploying on: while it's empty, deploys are skipped.

### 4. Test it
**Actions → CI/CD → Run workflow → Branch: main → Run workflow.** Open the run to watch it: *Test & build*, then *Deploy to production*, ending with "Live site is healthy".

---

## Recommended GitHub settings
- **Turn on 2-step verification** on your GitHub account. The repository controls what runs on your server.
- **Protect `main`** so changes go through a pull request with passing checks: **Settings → Branches → Add rule** for `main`, tick *Require a pull request* and *Require status checks → Test & build*.
  GitHub only offers this for private repositories on a paid plan (Pro, about $4/month). Without it, the deploy still only happens after the checks pass, but a direct push to `main` is allowed.

## When something goes wrong
- **A check failed (✗):** open the run in **Actions** and click the red step; the log shows which test or file failed. Fix it on your branch and push again. Nothing was deployed.
- **The deploy failed and rolled back:** the log shows the app's last lines before the rollback. The live site keeps running the previous version, and the database backup from just before the deploy is in the server's backups.
- **Deploy by hand on the server:** `sh /opt/academy/deploy/deploy.sh` (latest main), or `sh /opt/academy/deploy/deploy.sh <commit>`.
