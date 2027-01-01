/* "Big hackathons, dates not announced yet": a hand-written list, see README-upcoming.md.
   Any problem (no file, bad file, nothing left after the dates) leaves the box hidden. */
(async function () {
  const box = document.getElementById("upcoming");
  if (!box) return;
  const MAX = 6;
  const d = new Date();
  const today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");

  const clean = (v, max) => (typeof v === "string" && v.trim().length <= max ? v.trim() : "");
  const link = v => {
    try { const u = new URL(v); return u.protocol === "https:" || u.protocol === "http:" ? u.href : ""; } catch (e) { return ""; }
  };
  const ok = e => e && clean(e.name, 80) && clean(e.month, 30) && link(e.url) && /^\d{4}-\d{2}-\d{2}$/.test(e.until) && e.until >= today;

  let events = [];
  try {
    const res = await fetch("/static/data/upcoming.json", { cache: "no-cache" });
    const data = res.ok ? await res.json() : [];
    events = (Array.isArray(data) ? data : []).filter(ok).slice(0, MAX);
  } catch (e) {}
  if (!events.length) return;

  const tpl = document.getElementById("upcomingTpl");
  box.querySelector(".upcoming-list").replaceChildren(...events.map(e => {
    const li = tpl.content.firstElementChild.cloneNode(true);
    const set = (name, text) => { li.querySelector(`[data-f="${name}"]`).textContent = text; };
    li.querySelector("a").href = link(e.url);
    set("name", clean(e.name, 80));
    set("org", clean(e.organizer, 60));
    set("month", clean(e.month, 30));
    return li;
  }));
  box.hidden = false;
})();
