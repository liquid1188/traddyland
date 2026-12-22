// Temporary: reports only whether each permission works (true/false). Shows no data.
export default async function handler(req, res) {
  const h = { Authorization: `Bearer ${process.env.RESEND_API_KEY}` };
  const ok = async (u, o) => { try { return (await fetch(u, o)).status; } catch { return 0; } };
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    contacts: await ok("https://api.resend.com/contacts?limit=1", { headers: h }),
    emails: await ok("https://api.resend.com/emails?limit=1", { headers: h }),
    github: await ok("https://api.github.com/repos/liquid1188/traddyland", { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": "traddyland" } }),
    privateRepo: await ok("https://api.github.com/repos/liquid1188/likoudis-workbench", { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "User-Agent": "traddyland" } }),
    blob: !!process.env.BLOB_READ_WRITE_TOKEN, turnstile: !!process.env.TURNSTILE_SECRET,
  });
}
