# Deploy from Windows 11

Open PowerShell in the project folder.

1. Install Node.js 20+ from https://nodejs.org/ and reopen PowerShell.
2. Run:
   ```powershell
   npm install
   npx wrangler login
   ```
3. Set the NVIDIA key. Use a newly generated key only:
   ```powershell
   npx wrangler secret put NVIDIA_API_KEY
   ```
4. Set the private app password:
   ```powershell
   npx wrangler secret put APP_PASSWORD
   ```
5. Generate a session secret:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
   Copy the output, then run `npx wrangler secret put SESSION_SECRET` and paste it at the prompt. Do not post it in chat or commit it.
6. Deploy:
   ```powershell
   npm run deploy
   ```
7. Open the Worker URL Wrangler prints. Sign in with the APP_PASSWORD you set.

## Verify

- Visit `https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/api/health`; expect JSON with `"ok":true`.
- Open the root URL; the login screen should appear.
- Sign in and send a short test prompt.
- If the API reports an error, check NVIDIA account model access, API credits/limits, and the Worker secrets.

The old exposed NVIDIA key must be revoked and must never be used. Do not add secrets to GitHub.