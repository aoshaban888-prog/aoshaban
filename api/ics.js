// GET /cal/<token>.ics  (rewritten to /api/ics?t=<token>)  →  the person's calendar as an ICS subscription feed.
// Google Calendar, Outlook and Apple Calendar subscribe to this link ("From URL") and refresh it on their own.
// The feed text is written by the site itself (from the person's own browser) into Firestore icsFeeds/<token>;
// that document can only be fetched by whoever holds the secret token (no listing), so nothing secret lives here.
const PROJECT = "aoshaban-87979";

export default async function handler(req, res){
  const t = String((req.query && req.query.t) || "").replace(/\.ics$/i, "").toLowerCase();
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (!/^[a-f0-9]{40}$/.test(t)){ res.status(404).send("Not found"); return; }
  try {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/icsFeeds/${t}`);
    if (!r.ok){ res.status(404).send("Not found"); return; }
    const j = await r.json();
    const ics = j.fields && j.fields.ics && j.fields.ics.stringValue;
    if (!ics){ res.status(404).send("Not found"); return; }
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", 'inline; filename="nasaq.ics"');
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");
    res.status(200).send(ics);
  } catch (e){
    console.error("ics", e);
    res.status(502).send("Unavailable");
  }
}
