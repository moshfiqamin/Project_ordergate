// Gmail API and Google Sheets API over plain fetch. Active only when the OAuth values are in .env
// (see `npm run google:connect`); otherwise callers fall back to the in-app inbox and CSV download.
const cfg = () => {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, GOOGLE_REFRESH_TOKEN: refresh } = process.env;
  return id && secret && refresh ? { id, secret, refresh } : null;
};
export const mailReady = () => !!cfg();
export const sheetsReady = () => !!cfg() && !!process.env.GOOGLE_SHEET_ID;

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000), cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: unknown };
  if (!res.ok) throw new Error(`Google API ${res.status}: ${JSON.stringify(body.error ?? "").slice(0, 200)}`);
  return body;
}

async function authHeader() {
  const c = cfg();
  if (!c) throw new Error("Google is not connected.");
  const body = new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: c.refresh, grant_type: "refresh_token" });
  const t = await call("https://oauth2.googleapis.com/token", { method: "POST", body });
  return { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" };
}

export async function sendMail(to: string[], subject: string, text: string) {
  const headers = await authHeader();
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ");
  const mime = [`To: ${clean(to.join(", "))}`, `Subject: =?UTF-8?B?${Buffer.from(clean(subject)).toString("base64")}?=`, "Content-Type: text/plain; charset=UTF-8", "", text].join("\r\n");
  await call("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { method: "POST", headers, body: JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }) });
}

/** Writes the rows to a new tab of the configured spreadsheet and returns the tab name. */
export async function writeSheet(title: string, rows: (string | number)[][]) {
  const headers = await authHeader();
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(process.env.GOOGLE_SHEET_ID!)}`;
  const tab = `${title} ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`.slice(0, 95);
  await call(`${base}:batchUpdate`, { method: "POST", headers, body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab } } }] }) });
  // RAW: cell text is never run as a formula
  await call(`${base}/values/${encodeURIComponent(`'${tab}'!A1`)}?valueInputOption=RAW`, { method: "PUT", headers, body: JSON.stringify({ values: rows }) });
  return tab;
}
