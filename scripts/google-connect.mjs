// One-time sign-in: opens Google's consent page and saves GOOGLE_REFRESH_TOKEN into .env.
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (OAuth client of type "Desktop app") in .env.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const env = readFileSync(".env", "utf8");
const get = (k) => (env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1] ?? "").replace(/^["']|["']$/g, "").trim();
const id = get("GOOGLE_CLIENT_ID"), secret = get("GOOGLE_CLIENT_SECRET");
if (!id || !secret) { console.error("Put GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env first."); process.exit(1); }

const redirect = "http://127.0.0.1:5599";
const state = randomBytes(16).toString("hex");
const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
  client_id: id, redirect_uri: redirect, response_type: "code", access_type: "offline", prompt: "consent", state,
  scope: "https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/spreadsheets",
});

const server = createServer(async (req, res) => {
  const q = new URL(req.url, redirect).searchParams;
  if (q.get("state") !== state || !q.get("code")) { res.end("Waiting for Google..."); return; }
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ code: q.get("code"), client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }) });
  const t = await r.json();
  if (!t.refresh_token) { res.end("Google did not return a token. See the terminal."); console.error(t.error, t.error_description); process.exit(1); }
  const line = `GOOGLE_REFRESH_TOKEN=${t.refresh_token}`;
  writeFileSync(".env", /^GOOGLE_REFRESH_TOKEN=.*$/m.test(env) ? env.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line) : `${env}\n${line}\n`);
  res.end("Connected. You can close this tab and restart the app.");
  console.log("Saved GOOGLE_REFRESH_TOKEN to .env. Restart the app.");
  server.close();
});
server.listen(5599, "127.0.0.1", () => console.log(`Open this link and allow access:\n\n${url}\n`));
