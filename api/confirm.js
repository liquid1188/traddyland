// Act I signup, step two: the reader pressed the button on /confirm/.
// Adds them to the private list, emails Act I, and tells Lou.
// This is a button press (POST), not a plain link, so mail scanners that open links cannot confirm for someone.
import { site, SITE, FROM, SENDER, TEST_ADDRESS, configured, parseBody, unseal, update, send, actOneText, actOneHtml } from "../lib/signup.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("POST only");
  if (!site.signupOpen) return res.status(410).send("Act I signup is closed.");
  const go = (p) => { res.statusCode = 303; res.setHeader("Location", `${SITE}${p}`); res.end(); };
  const f = await parseBody(req);
  if (!configured()) return go("/confirm/?error=send");
  const email = unseal(f.k);
  if (!email) return go("/confirm/?error=expired");

  let list = null;
  if (email !== TEST_ADDRESS) {
    try {
      list = await update("readers.json", { readers: [] }, (d) => {
        const now = new Date().toISOString().slice(0, 10), old = d.readers.find((r) => r.email.toLowerCase() === email);
        if (old && old.status === "confirmed") return null; // already done; a second press sends nothing
        if (old) { old.status = "confirmed"; old.confirmed = now; } else d.readers.push({ email, date: now, source: "Act I signup", status: "confirmed", confirmed: now });
        return d;
      }, "Reader confirmed");
    } catch (e) { console.error(e); return go("/confirm/?error=send"); }
    if (!list) return go("/act-one/");
  }

  const jobs = [send({ from: FROM, to: [email], reply_to: site.email, subject: "Act I of Traddyland", text: actOneText, html: actOneHtml,
    attachments: [{ path: `${SITE}/files/traddyland-act-one.pdf`, filename: "Traddyland-Act-I.pdf" }] })];
  if (list) {
    // Everyone except the unsorted sign-ups from the December 2026 bot flood.
    const ok = list.readers.filter((r) => r.status === "confirmed" || r.status === "earlier");
    const csv = "email,date,status\n" + ok.map((r) => `${/^[=+\-@]/.test(r.email) ? "'" : ""}${r.email},${r.confirmed || r.date},${r.status}`).join("\n") + "\n";
    jobs.push(send({ from: `Traddyland <${SENDER}>`, to: [site.email], subject: `New confirmed reader: ${email}`,
      text: `${email} confirmed their email and was sent Act I.\n\nYour full reader list (${ok.length}) is attached. "Earlier" means they signed up before confirmation was added.`,
      attachments: [{ filename: "traddyland-readers.csv", content: Buffer.from(csv, "utf8").toString("base64") }] }));
  }
  const done = await Promise.allSettled(jobs);
  done.filter((r) => r.status === "rejected").forEach((r) => console.error(r.reason));
  return go(done[0].status === "rejected" ? "/act-one/?error=send" : "/act-one/");
}
