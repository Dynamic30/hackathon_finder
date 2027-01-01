/* The calendar pop-up, on the list page and the calendar page: pick a month and filters, then view or download. */
const TODAY = startOfDay(new Date());
const two = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
const monthKey = m => `${Math.floor(m / 12)}-${two(m % 12 + 1)}`;                  // "2027-01"
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monthOf = d => d.getFullYear() * 12 + d.getMonth();
const monthName = m => new Date(Math.floor(m / 12), m % 12, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

const notes = h => [
  hasTime(h) && "Closes " + deadline(h).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  h.organizer,
  "Prize: " + formatPrize(h.prize_amount, h.prize_currency),
  formatLocation(h),
  httpUrl(h.source_url),
].filter(Boolean).join("\n");

const googleLink = h => "https://calendar.google.com/calendar/render?" + new URLSearchParams({
  action: "TEMPLATE", text: `${h.title.trim()} closes`, dates: `${ymd(deadline(h))}/${ymd(addDays(deadline(h), 1))}`, details: notes(h), location: formatLocation(h),
});

function saveFile(blob, name) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* .ics rules (RFC 5545): escape , ; \ and line breaks, end lines with CRLF, wrap them at 75 bytes */
const icsText = text => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
function icsWrap(line) {
  const bytes = new TextEncoder(), out = [""];
  let used = 0;
  for (const ch of line.replace(/[\x00-\x1f\x7f]/g, "")) {   // no stray control characters from scraped text
    const size = bytes.encode(ch).length;
    if (used + size > 75) { out.push(" "); used = 1; }
    out[out.length - 1] += ch;
    used += size;
  }
  return out.join("\r\n");
}
const icsName = h => (h.title.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join("-").slice(0, 60) || "hackathon") + ".ics";
function icsFile(hackathons, remind) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const reminder = ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Closes tomorrow", "TRIGGER:-PT15H", "END:VALARM"];   // 9 am the day before
  const events = hackathons.flatMap(h => [
    "BEGIN:VEVENT", `UID:${h.source}-${h.source_id}@hackathon-finder`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(deadline(h))}`, `DTEND;VALUE=DATE:${ymd(addDays(deadline(h), 1))}`,
    `SUMMARY:${icsText(h.title.trim())} closes`, `DESCRIPTION:${icsText(notes(h))}`, `LOCATION:${icsText(formatLocation(h))}`,
    ...(httpUrl(h.source_url) ? ["URL:" + httpUrl(h.source_url)] : []),
    "TRANSP:TRANSPARENT", ...(remind ? reminder : []), "END:VEVENT",
  ]);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hackathon Finder//EN", "X-WR-CALNAME:Hackathon Finder", ...events, "END:VCALENDAR"];
  return new Blob([lines.map(icsWrap).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
}

/* ---- a web page with the same calendar in it, for keeping or sharing ---- */
/* The days an event runs, if it really has them. Unstop's two dates are when sign-ups open and close, not the event itself,
   so it never counts. Anything over a week counts as "no start date" too. */
const dayKey = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
function runOf(h) {
  const a = Date.parse(h.start_at), b = Date.parse(h.end_at);
  if (h.source === "unstop" || isNaN(a) || isNaN(b) || b < a) return {};
  const local = (t, last) => {
    if (t % DAY === 0) { const u = new Date(t); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); }   // a bare date
    const d = new Date(t);
    return last && +startOfDay(d) === t ? addDays(d, -1) : startOfDay(d);                                                 // exactly 12:00 AM ends the day before
  };
  const from = local(a, false), to = local(b, true);
  return Math.round((to - from) / DAY) > 6 ? {} : { from: dayKey(from), to: dayKey(to) };
}

const slim = h => {
  const closes = deadline(h);
  return {
    ...runOf(h),
    title: h.title.trim(), org: h.organizer || "", day: `${closes.getFullYear()}-${two(closes.getMonth() + 1)}-${two(closes.getDate())}`,
    time: hasTime(h) ? closes.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "",
    prize: h.prize_amount ? formatPrize(h.prize_amount, h.prize_currency) : "", place: formatLocation(h), tags: h.tags.join(" "), at: h.is_active === false ? 0 : +closes,
    url: httpUrl(h.source_url), source: sourceLabel(h.source), tier: h.priority_tier,
  };
};

function htmlFile(hackathons, months) {
  const theme = root.dataset.theme, names = [...new Set(CAL_CSS.match(/--(color|tier|font|shadow)-[\w-]+/g)), "--font-display"];
  const colors = name => {                  // the site's own colours, light and dark
    root.dataset.theme = name;
    const css = getComputedStyle(root);
    return names.map(n => `${n}:${css.getPropertyValue(n)}`).join(";");
  };
  const light = colors("light"), dark = colors("dark");
  root.dataset.theme = theme;
  const title = "Hackathons closing in " + ends(months).map(monthName).join(" to "), site = "https://hackathon-finder-teal.vercel.app/";
  const data = JSON.stringify([hackathons.map(slim), { months: months.map(monthKey), month: monthKey(months[0]), tier: [], q: "" }]).replace(/</g, "\\u003c");
  return new Blob([`<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<link href="https://api.fontshare.com/v2/css?f[]=ranade@400,500,600&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<style>
:root{color-scheme:light;${light}}
[data-theme="dark"]{color-scheme:dark;${dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--color-paper);color:var(--color-ink);font:15px/1.5 var(--font-display);-webkit-font-smoothing:antialiased}
.page{max-width:1080px;margin:auto;padding:20px 24px 40px}
.top{display:flex;align-items:center;flex-wrap:wrap;gap:4px 16px;margin-bottom:20px;font-size:13px;font-weight:500;color:var(--color-muted)}
.top b{font-size:17px;font-weight:600;color:var(--color-ink)}
.top a{color:inherit;text-underline-offset:3px}
.top button{margin-left:auto;height:36px;padding:0 14px;border:0;border-radius:999px;background:var(--color-sheet);color:inherit;font:inherit;font-weight:600;cursor:pointer}
@media(max-width:640px){.page{padding:16px 16px 32px}.top span{order:1}}
${CAL_CSS}</style>
<div class="page">
<div class="top"><b>Hackathon Finder</b><span>Saved ${formatDate(new Date())}. New ones are on <a href="${site}">the site</a>.</span><button type="button" onclick="const d=document.documentElement.dataset;d.theme=d.theme==='dark'?'light':'dark'">Light or dark</button></div>
<main id="calendar"></main>
</div>
<script>(${calendarView})(document.getElementById("calendar"), ...${data});</script>
</html>
`], { type: "text/html;charset=utf-8" });
}

/* ---- what the pop-up is set to. Nothing picked in a row means everything. ---- */
const MONTHS = [0, 1, 2, 3].map(n => monthOf(TODAY) + n);   // this month and the next three; later ones are nearly empty
const ROWS = {
  month: ["Month", ["", "All"], ...MONTHS.map(m => [monthKey(m), monthName(m).slice(0, 3)])],
  tier: ["Priority", ["", "All"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]],
  org: ["Organizer", ["", "All"], ["flagship", "Flagship"], ["major", "Major"], ["minor", "Minor"]],
  place: ["Where", ["", "Anywhere"], ["online", "Online"], ["offline", "In person"]],
};
const cal = { month: [], tier: [], org: [], place: [], q: "", mode: "closing" };
let calItems = [], calRequest, calReady = false, calFailed = false;

const TESTS = {
  month: (h, picked) => picked.includes(monthKey(monthOf(deadline(h)))),
  tier: (h, picked) => picked.includes(h.priority_tier),
  org: (h, picked) => picked.includes(h.organizer_tier),
  place: (h, picked) => h.mode === "hybrid" || picked.includes(h.mode),
};
const stillOpen = h => h.is_active !== false && deadline(h) > new Date();
const calFound = (change = {}, closedToo = false) => {     // the pop-up and downloads only want open ones
  const now = { ...cal, ...change }, q = now.q.trim().toLowerCase();
  return calItems.filter(h => (closedToo || stillOpen(h)) && matches(h, q) && Object.keys(TESTS).every(key => !now[key].length || TESTS[key](h, now[key])));
};
const ends = months => [...new Set([months[0], months.at(-1)])];                     // first and last, for names
const calMonths = () => (cal.month.length ? MONTHS.filter(m => cal.month.includes(monthKey(m))) : MONTHS);

/* the choices as a link, so a calendar can be shared: #priority=high-medium&place=online */
const LINK = { month: "month", priority: "tier", organizer: "org", place: "place" };
function calLink() {
  const params = new URLSearchParams();
  for (const [name, key] of Object.entries(LINK)) if (cal[key].length) params.set(name, key === "month" ? cal[key][0] : cal[key].join("-"));
  if (cal.q.trim()) params.set("q", cal.q.trim());
  if (cal.mode === "running") params.set("mode", "running");      // Closing stays out, so old links are the same
  return "/calendar.html#" + params;
}
function readCalLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [name, key] of Object.entries(LINK)) {
    const asked = params.get(name) || "", allowed = ROWS[key].slice(2).map(([value]) => value);
    cal[key] = allowed.filter(value => (key === "month" ? asked === value : asked.split("-").includes(value)));
  }
  cal.q = (params.get("q") || "").slice(0, 100);
  cal.mode = params.get("mode") === "running" ? "running" : "closing";
}

function loadCalendar() {                   // every month, once; a failed try is tried again next time
  calFailed = false;
  calRequest ??= Promise.all(MONTHS.map(m => fetchCalendar(monthKey(m) + "-01")))
    .then(months => { calItems = months.flat().filter(h => deadline(h) && MONTHS.includes(monthOf(deadline(h)))); })
    .catch(() => { calFailed = true; calRequest = null; })
    .finally(() => { calReady = !calFailed; fillCalendar(); });
  return calRequest;
}
document.body.insertAdjacentHTML("beforeend", `
<div class="overlay" id="calOverlay" role="dialog" aria-modal="true" aria-labelledby="calHeading">
  <div class="modal cal-modal">
    <div class="modal-top">
      <h2 class="modal-title" id="calHeading">Calendar</h2>
      <button class="modal-close" aria-label="Close"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
    </div>
    <div class="cal-setup">
      <div>
        ${Object.entries(ROWS).map(([key, [label, ...options]]) => `
        <div class="cal-row" role="group" aria-label="${label}">
          <div class="filters-label">${label}</div>
          <div class="filters-row" data-key="${key}">${options.map(([value, text]) => `<button class="chip-btn ${value}" data-value="${value}">${text}<span class="cal-n"></span></button>`).join("")}</div>
          ${key === "org" ? '<p class="cal-hint">Flagship: Google, Amazon, Microsoft. Major: IBM, Flipkart, ISRO. Minor: IIT fests, MLH.</p>' : ""}
        </div>`).join("")}
        <div class="cal-row">
          <label class="filters-label" for="calSearch">Only from</label>
          <input class="cal-search" id="calSearch" type="text" placeholder="A company, college or theme" autocomplete="off" maxlength="100" enterkeyhint="done">
        </div>
      </div>
      <div class="cal-result">
        <a class="cal-preview" id="calPreview" aria-hidden="true" tabindex="-1"></a>
        <p class="cal-count" id="calCount" role="status"></p>
        <a class="btn" id="calView">View calendar</a>
        <div class="cal-files">
          <button id="calHtml"><b>HTML file</b><small>Works offline</small></button>
          <button id="calIcs"><b>.ics file</b><small>For calendar apps</small></button>
        </div>
      </div>
    </div>
  </div>
</div>`);

function miniMonth(m, hackathons) {
  const box = document.createElement("div"), start = new Date(Math.floor(m / 12), m % 12, 1), name = document.createElement("b"), days = document.createElement("div");
  name.textContent = monthName(m);
  for (let day = 1; day <= new Date(Math.floor(m / 12), m % 12 + 1, 0).getDate(); day++) {
    const due = hackathons.filter(h => monthOf(deadline(h)) === m && deadline(h).getDate() === day), dot = document.createElement("i");
    dot.textContent = day;
    dot.className = ["high", "medium", "low"].find(tier => due.some(h => h.priority_tier === tier)) || "";
    days.append(dot);
  }
  days.firstChild.style.gridColumnStart = start.getDay() + 1;
  box.append(name, days);
  return box;
}

function fillCalendar() {
  document.querySelectorAll(".cal-files small[data-was]").forEach(label => { label.textContent = label.dataset.was; });   // new choices, new file
  const found = calFound(), n = found.length;
  for (const row of document.querySelectorAll("#calOverlay [data-key]")) for (const chip of row.children) {
    const { key } = row.dataset, { value } = chip.dataset, on = value ? cal[key].includes(value) : !cal[key].length;
    chip.classList.toggle("active", on);
    chip.setAttribute("aria-pressed", on);
    chip.lastChild.textContent = value && calReady ? calFound({ [key]: [value] }).length : "";
  }
  if ($("calSearch").value !== cal.q) $("calSearch").value = cal.q;
  $("calPreview").classList.toggle("many", calMonths().length > 1);
  $("calPreview").replaceChildren(...calMonths().map(m => miniMonth(m, found)));
  $("calPreview").href = $("calView").href = calLink();
  $("calCount").textContent = calFailed ? "Couldn't load the hackathons. Close this and try again." : !calReady ? "Loading…" : n ? `${n} hackathon${n === 1 ? "" : "s"}` : "No hackathons match";
  $("calHtml").disabled = $("calIcs").disabled = !n;
}

function openCalendar() {
  loadCalendar();
  fillCalendar();
  openOverlay($("calOverlay"));
}

$("calOverlay").addEventListener("click", e => {
  const chip = e.target.closest("[data-key] button");
  if (!chip) return;
  const { key } = chip.parentNode.dataset, { value } = chip.dataset, on = cal[key].includes(value);
  cal[key] = !value ? [] : key === "month" ? [value] : on ? cal[key].filter(v => v !== value) : [...cal[key], value];
  fillCalendar();
});
$("calSearch").addEventListener("input", e => { cal.q = e.target.value; fillCalendar(); });
$("calSearch").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });

function download(button, type, blob) {
  const label = button.querySelector("small"), was = label.dataset.was ??= label.textContent;
  if (label.textContent !== was) return;    // a double click saves one file
  saveFile(blob, `hackathons-${ends(calMonths()).map(monthKey).join("-to-")}.${type}`);
  label.textContent = "Saved";
  setTimeout(() => { label.textContent = was; }, 1600);
}
$("calHtml").addEventListener("click", e => download(e.currentTarget, "html", htmlFile(calFound(), calMonths())));
$("calIcs").addEventListener("click", e => download(e.currentTarget, "ics", icsFile(calFound())));
