# TranscribeHere AI verification Worker

This Worker receives only flagged word substitutions from TranscribeHere, asks Gemini whether the candidate spelling is an accepted British/American spelling of the exact same word, and returns IDs that may have their false-positive penalties removed.

It does not receive the full passage, does not rewrite candidate text, and does not change alignment. The app discloses that flagged pairs and short context are sent to Gemini after submission; review Google's current Gemini API data-use terms before enabling it for real candidates.

## Data privacy note

The app sends only the flagged reference/candidate word pairs and a short surrounding context window to Gemini after submission. Do not use this on confidential or sensitive candidate material unless you have an appropriate disclosure/consent and have reviewed Google's current API data-use terms. Google's current pricing page distinguishes free and paid tier data use; verify the terms for the tier you choose because policies can change.

## 1. Create a Gemini API key

1. Open Google AI Studio: https://aistudio.google.com/app/apikey
2. Create an API key for the Gemini API.
3. Keep the key private. Do not put it in `script.js`, GitHub Pages, or `wrangler.toml`.

## 2. Configure the allowed website origin

Edit `wrangler.toml` and replace:

`https://YOUR-GITHUB-USERNAME.github.io`

with the origin of your GitHub Pages site. The origin has no repository path. For example, a site at `https://example.github.io/transcribehere/` has the origin `https://example.github.io`.

## 3. Deploy the Worker

Install Node.js if it is not already installed. Open a terminal in this `cloudflare-worker` folder and run:

```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
```

Paste your Gemini API key when prompted. Then deploy:

```bash
npx wrangler deploy
```

Copy the deployed Worker URL printed by Wrangler. It will look similar to:

`https://transcribehere-ai-verifier.<your-subdomain>.workers.dev`

## 4. Connect the app to the Worker

In the app's `script.js`, find:

```js
const AI_VERIFICATION_ENDPOINT = "PASTE_CLOUDFLARE_WORKER_URL_HERE";
```

Replace the placeholder with your deployed Worker URL, keeping the quotes. Commit and push the changed `script.js` to GitHub Pages.

## 5. Add a Cloudflare rate limit

The Worker validates origin, request size, and number of word pairs. CORS is not an authentication system: a public endpoint can still be called outside a browser. In Cloudflare, add a rate-limiting rule for the Worker route to limit repeated requests and protect your Gemini quota. Start conservatively, then adjust based on genuine test usage.

## Behaviour and fallback

- Only flagged word substitutions are sent, with a short local context window.
- A maximum of 25 flagged pairs is accepted per request; the browser batches larger sets (up to 100 flagged pairs) into parallel requests.
- The Worker approves only same-word British/American spelling variants; it is instructed not to approve synonyms, inflections, or uncertain cases.
- The browser accepts only returned IDs that correspond to pairs it actually submitted.
- If the Worker or Gemini is unavailable, the original JavaScript assessment is retained.
- The Gemini API key remains a Cloudflare secret and is never sent to the browser.

## Model

The Worker currently uses `gemini-3.5-flash-lite`. If Google changes model availability, update the model ID in `worker.js` to a currently available Gemini Flash-Lite model.
