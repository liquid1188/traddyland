// Act I signup, step one: sends a short "confirm your email" message and nothing else.
// Act I goes out, and the reader joins the list, only in api/confirm.js after they confirm.
import { site, SITE, FROM, LIMITS, TEST_ADDRESS, configured, cleanEmail, isEmail, parseBody, tag, seal, update, send } from "../lib/signup.js";

const visitor = (req) => {
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "none").split(",")[0].trim();
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("POST only");
  // Switched off in Site settings (signupOpen): send nothing, record nothing.
  if (!site.signupOpen) return res.status(410).send("Act I signup is closed.");
  const go = (q) => { res.statusCode = 303; res.setHeader("Location", `${SITE}/confirm/${q}`); res.end(); };
  const f = await parseBody(req);
  if (f.website) return go("?sent=1"); // honeypot: pretend success
  const email = cleanEmail(f.email);
  if (!isEmail(email)) return go("?error=email");
  if (!configured()) return go("?error=send");

  // Count first, send second. If the count cannot be saved, nothing is sent.
  const day = new Date().toISOString().slice(0, 10), who = `v${tag(visitor(req))}`, addr = `a${tag(email)}`;
  let verdict = "ok";
  try {
    await update("counters.json", { day, sent: 0, seen: {} }, (c) => {
      if (c.day !== day) c = { day, sent: 0, seen: {} };
      verdict = c.sent >= LIMITS.perDay ? "full" : (c.seen[who] || 0) >= LIMITS.perVisitor ? "visitor" : email !== TEST_ADDRESS && (c.seen[addr] || 0) >= LIMITS.perAddress ? "repeat" : "ok";
      if (verdict !== "ok") return null;
      c.sent++; c.seen[who] = (c.seen[who] || 0) + 1; c.seen[addr] = (c.seen[addr] || 0) + 1;
      return c;
    }, "Count a signup");
  } catch (e) { console.error(e); return go("?error=send"); }
  if (verdict === "repeat") return go("?sent=1"); // one is already on its way
  if (verdict !== "ok") { console.warn(`signup limit: ${verdict}`); return go("?error=busy"); }

  const link = `${SITE}/confirm/?k=${seal(email)}`;
  try {
    await send({ from: FROM, to: [email], reply_to: site.email, subject: "Confirm your email for Act I of Traddyland",
      text: `Someone, I hope you, asked for Act I of Traddyland at this address.\n\nConfirm here and I will send it.\n${link}\n\nThe link works for ${LIMITS.linkHours} hours. If this wasn't you, ignore this email. You won't be added to any list.\n\nLou Massett`,
      html: `<div style="font:17px/1.6 Georgia,serif;color:#1c1b18;max-width:560px"><p>Someone, I hope you, asked for Act I of <em>Traddyland</em> at this address. Confirm below and I will send it.</p><p><a href="${link}" style="display:inline-block;background:#9b1c1f;color:#fff;padding:12px 22px;text-decoration:none">Confirm and send me Act I</a></p><p>The link works for ${LIMITS.linkHours} hours. If this wasn't you, ignore this email. You won't be added to any list.</p><p>Lou Massett</p></div>` });
  } catch (e) { console.error(e); return go("?error=send"); }
  return go("?sent=1");
}
