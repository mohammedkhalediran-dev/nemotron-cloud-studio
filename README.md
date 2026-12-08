# Nemotron Cloud Studio

A standalone, password-protected web chat interface for NVIDIA's hosted Nemotron API, deployed as a Cloudflare Worker with static assets.

**Model:** `nvidia/nemotron-3-ultra-550b-a55b`  
**API:** `https://integrate.api.nvidia.com/v1`

Inference is performed by NVIDIA's hosted API. The browser and your local computer do not download or run the model. Cloudflare Worker proxies requests so the NVIDIA key is never exposed to the browser.

## Requirements

- Node.js 20.0.0 or newer
- A Cloudflare account with Workers enabled
- A new NVIDIA API key with access to the selected model

## Deploy

1. Clone this repository and install dependencies:
   `npm install`
2. Authenticate Wrangler:
   `npx wrangler login`
3. Add the three secrets (you will be prompted to enter each value):
   `npx wrangler secret put NVIDIA_API_KEY`
   `npx wrangler secret put APP_PASSWORD`
   `npx wrangler secret put SESSION_SECRET`
4. Deploy:
   `npm run deploy`
5. Open the `workers.dev` URL printed by Wrangler.

Generate a strong session secret locally, for example with Node:
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

Never paste secrets into source files, GitHub, chat, or screenshots. Do not reuse any previously exposed NVIDIA key; revoke it in NVIDIA's dashboard and create a fresh one.

## Local development

Create `.dev.vars` from `.dev.vars.example`, enter development-only credentials and run `npm run dev`. Do not commit `.dev.vars`.

## API routes

- `GET /api/health` — health and session status
- `POST /api/login` — establish a signed HttpOnly session
- `POST /api/logout` — clear the session
- `POST /api/chat` — authenticated streaming chat proxy

## Security notes

- NVIDIA key is server-side only.
- Session cookie is HttpOnly, Secure and SameSite=Strict.
- API requests require same-origin POST requests.
- This starter does not include rate limiting, user accounts, usage quotas, or billing controls. Before broad public use, add rate limiting (for example Cloudflare rate limiting/WAF rules), monitor NVIDIA spend, and restrict access to trusted users.
- API errors may include a short provider diagnostic. Review operational logs and avoid sharing them publicly.

## Cost and availability

NVIDIA API access, model availability, rate limits, and pricing are controlled by NVIDIA and may change. Cloudflare Workers usage may also be subject to account limits or charges. This project does not imply free or unlimited inference.