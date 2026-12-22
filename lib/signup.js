// Shared pieces of the Act I signup: settings, private storage, sealed links, and mail.
// The reader list and daily counters live in the PRIVATE repo liquid1188/traddyland-readers, never in this one.
import crypto from "node:crypto";
import site from "../src/_data/site.json" with { type: "json" };

export { site };
export const SITE = site.url;
export const SENDER = site.sendFrom || "louis@traddyland.com";
export const FROM = `Lou Massett <${SENDER}>`;
export const LIMITS = { perDay: 25, perVisitor: 3, perAddress: 1, linkHours: 48 };
// Used only to check that the flow works: gets the emails, is never saved, and Lou is not notified.
export const TEST_ADDRESS = "arlikoudis+actonetest@gmail.com";

const STORE = "https://api.github.com/repos/liquid1188/traddyland-readers/contents";
const gh = () => ({ Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "traddyland-signup" });

export const configured = () => !!(process.env.RESEND_API_KEY && process.env.GITHUB_TOKEN);
export const cleanEmail = (s) => String(s || "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 200).toLowerCase();
export const isEmail = (e) => /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]{2,}$/.test(e);

export function parseBody(req) {
  return new Promise((resolve) => {
    let data = ""; req.on("data", (c) => { if (data.length < 10000) data += c; }); req.on("end", () => {
      const ct = req.headers["content-type"] || "";
      if (ct.includes("application/json")) { try { return resolve(JSON.parse(data) || {}); } catch { return resolve({}); } }
      resolve(Object.fromEntries(new URLSearchParams(data)));
    });
  });
}

const key = () => crypto.createHash("sha256").update(`act-one-confirm|${process.env.GITHUB_TOKEN}|${process.env.RESEND_API_KEY}`).digest();
export const tag = (s) => crypto.createHmac("sha256", key()).update(s).digest("hex").slice(0, 16);

// The link carries the address encrypted and tamper-proof, so nothing is stored until it is used.
export function seal(email) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ e: email, x: Date.now() + LIMITS.linkHours * 3600e3 }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal(token) {
  try {
    const b = Buffer.from(String(token || ""), "base64url"); if (b.length < 30 || b.length > 1000) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
    const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
    return o.x > Date.now() && isEmail(o.e) ? o.e : null;
  } catch { return null; }
}

// Read, change, and save a private file. If someone else saved first, reads again and retries.
// change(data) returns the new data, or null to leave the file alone.
export async function update(file, empty, change, message) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${STORE}/${file}`, { headers: gh(), cache: "no-store" });
    if (!r.ok && r.status !== 404) throw new Error(`read ${file} ${r.status}`);
    const j = r.ok ? await r.json() : null;
    const next = change(j ? JSON.parse(Buffer.from(j.content, "base64").toString("utf8")) : structuredClone(empty));
    if (next === null) return null;
    const body = { message, content: Buffer.from(JSON.stringify(next, null, 2) + "\n", "utf8").toString("base64"), committer: { name: "Traddyland Signup", email: "signup@traddyland.com" } };
    if (j) body.sha = j.sha;
    const w = await fetch(`${STORE}/${file}`, { method: "PUT", headers: { ...gh(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (w.ok) return next;
    if (w.status !== 409 && w.status !== 422) throw new Error(`save ${file} ${w.status}`);
    await new Promise((ok) => setTimeout(ok, 150 + Math.random() * 500));
  }
  throw new Error(`save ${file}: too busy`);
}

export async function send(payload) {
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (!r.ok) throw new Error(`resend ${r.status}: ${await r.text()}`);
}

export const actOneText = `Thank you for wanting to read Traddyland. Act I is attached, the prologue through chapter nine. It begins on a December night in 1983, when I was thirteen and my family knelt for the Rosary in a drafty house on Oneida Lake.

If it stays with you, the whole book is on Amazon in paperback and for Kindle, and I would be grateful if you kept going:
${site.amazon}

${site.telegram ? `Readers also talk with me and each other in a Telegram group. You are welcome there, whether you agree with me or not:
${site.telegram}` : `There is also a forum on the site where readers can post and talk about the book. You are welcome there, whether you agree with me or not:
${SITE}/forum/`}

Every few weeks I send a short letter about the book, the podcast, and the parts of this story still unfolding. Write back anytime. I read everything.

Lou Massett`;

export const actOneHtml = `<div style="font:17px/1.6 Georgia,serif;color:#1c1b18;max-width:560px">
<p>Thank you for wanting to read <em>Traddyland</em>. Act I is attached, the prologue through chapter nine. It begins on a December night in 1983, when I was thirteen and my family knelt for the Rosary in a drafty house on Oneida Lake.</p>
<p>If it stays with you, the whole book is <a href="${site.amazon}">on Amazon in paperback and for Kindle</a>, and I would be grateful if you kept going.</p>
${site.telegram ? `<p>Readers also talk with me and each other in <a href="${site.telegram}">a Telegram group</a>. You are welcome there, whether you agree with me or not.</p>` : `<p>There is also <a href="${SITE}/forum/">a forum on the site</a> where readers can post and talk about the book. You are welcome there, whether you agree with me or not.</p>`}
<p>Every few weeks I send a short letter about the book, the podcast, and the parts of this story still unfolding. Write back anytime. I read everything.</p>
<p>Lou Massett</p>
</div>`;

