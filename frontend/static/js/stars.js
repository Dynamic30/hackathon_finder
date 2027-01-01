/* Starred hackathons, kept in this browser only (localStorage, key "stars"). Used by the list page and the calendar page.
   A star keeps a small copy of the card, newest first, so it can be drawn later even after it has left the list. */
const STARS_KEY = "stars", STARS_MAX = 100;
const STAR_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

const starId = h => h.source + ":" + h.source_id;
const okId = s => typeof s === "string" && /^[\p{L}\p{N}_.-]{1,100}$/u.test(s) && !/^\.+$/.test(s);   // the shape the server accepts for a source and an id
const starText = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

function starCopy(h) {                      // only what a card needs; odd values are dropped, so saved data can't break the page
  if (!h || typeof h !== "object") return null;
  const source = h.source, id = typeof h.source_id === "number" ? String(h.source_id) : h.source_id, title = starText(h.title, 200).trim();
  if (!okId(source) || !okId(id) || !title) return null;
  const when = starText(h.reg_end_at || h.end_at, 40), prize = Number.isFinite(h.prize_amount) && h.prize_amount >= 1 && h.prize_amount < 1e12 ? h.prize_amount : 0;
  const link = typeof h.source_url === "string" && h.source_url.length <= 500 ? httpUrl(h.source_url) : "";
  return {
    source, source_id: id, title, organizer: starText(h.organizer, 120),
    reg_end_at: /^\d{4}-\d{2}-\d{2}/.test(when) && !isNaN(Date.parse(when)) ? when : "",
    source_url: link.length <= 500 ? link : "",
    prize_amount: prize, prize_currency: prize ? starText(h.prize_currency, 5) : "",
    mode: ["online", "offline", "hybrid"].includes(h.mode) ? h.mode : "",
    priority_tier: ["high", "medium", "low"].includes(h.priority_tier) ? h.priority_tier : "low",
    city: starText(h.city, 60), state: starText(h.state, 60), country: starText(h.country, 60), location_raw: starText(h.location_raw, 120),
    tags: Array.isArray(h.tags) ? h.tags.slice(0, 6).map(tag => starText(tag, 40)).filter(Boolean) : [],   // the card shows two; the rest are for search
    is_paid: h.is_paid === true, is_active: h.is_active !== false,
  };
}

const Stars = (() => {
  let list = load(), broken = false;        // broken: this browser won't keep them, so they last until the tab closes

  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STARS_KEY));
      const seen = new Set();
      return Array.isArray(data) ? data.slice(0, STARS_MAX).map(starCopy).filter(h => h && !seen.has(starId(h)) && seen.add(starId(h))) : [];
    } catch (e) {
      return [];
    }
  }
  function save() {
    try {
      localStorage.setItem(STARS_KEY, JSON.stringify(list));
      broken = false;
    } catch (e) {                           // private mode, or full
      broken = true;
    }
  }
  try {
    const raw = localStorage.getItem(STARS_KEY);
    if (raw && raw !== JSON.stringify(list)) save();      // junk or an older format is rewritten clean
  } catch (e) {
    broken = true;
  }

  const at = id => list.findIndex(s => starId(s) === id);
  const has = id => at(id) >= 0;

  function paint(button) {
    if (!button) return;
    const on = has(button.dataset.id);
    button.setAttribute("aria-pressed", on);
    button.title = on ? "Remove star" : "Star";
  }
  function sync(external = false) {
    document.querySelectorAll(".star").forEach(paint);
    document.dispatchEvent(new CustomEvent("starschange", { detail: { external } }));
  }

  function toggle(h) {
    const i = at(starId(h)), copy = i < 0 && starCopy(h);
    if (i >= 0) list.splice(i, 1);
    else if (copy) list = [copy, ...list].slice(0, STARS_MAX);   // past the cap the oldest one drops off
    save();
    sync();
  }
  function refresh(h) {                     // a card seen again with newer details (a moved deadline) updates its saved copy
    const i = at(starId(h)), copy = i >= 0 && starCopy(h);
    if (copy && JSON.stringify(copy) !== JSON.stringify(list[i])) {
      list[i] = copy;
      save();
    }
  }
  function button(h) {
    const star = Object.assign(document.createElement("button"), { type: "button", className: "star", innerHTML: STAR_ICON });
    star.dataset.id = starId(h);
    star.setAttribute("aria-label", "Star " + h.title.trim());   // the name stays the same, aria-pressed says if it is on
    star.addEventListener("click", () => toggle(h));
    paint(star);
    return star;
  }

  const reload = external => { list = load(); sync(external); };
  addEventListener("storage", e => { if (e.key === STARS_KEY || e.key === null) reload(true); });   // another tab
  addEventListener("pageshow", e => { if (e.persisted) reload(true); });                             // Back, from the page cache
  return { all: () => list, has, button, refresh, paint, get broken() { return broken; } };
})();

function withStar(card, h) {                // the star sits beside the card, not inside it: a card is already a button
  Stars.refresh(h);
  const wrap = Object.assign(document.createElement("div"), { className: "card-wrap" });
  wrap.append(card, Stars.button(h));
  return wrap;
}
