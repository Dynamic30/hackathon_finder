/* The month grid and the day's list. The calendar page and the downloaded HTML file both use this,
   so the function has to stand on its own: it can't call anything from outside.
   items: { title, org, day: "2027-01-16", from, to (the days it runs, if it has a start date and runs up to 7 days: "2027-01-16"), time, at (the exact moment it closes, 0 if it already has), prize, place, tags, url, source, tier }   state: { months, month, tier, q, mode: "closing" or "running" }   stars: optional, { button(item) } gives each item its star button; a saved file has none */
function calendarView(box, items, state, changed = () => {}, stars) {
  const TIERS = { high: "High", medium: "Medium", low: "Low" };
  const el = (tag, className, ...kids) => {
    const node = Object.assign(document.createElement(tag), { className });
    node.append(...kids);
    return node;
  };
  const button = (className, label, action, ...kids) => {
    const node = el("button", className, ...kids);
    node.type = "button";
    if (label) node.setAttribute("aria-label", label);
    node.addEventListener("click", action);
    return node;
  };
  const dateOf = key => new Date(key.length < 8 ? key + "-01T00:00" : key + "T00:00");
  const say = (key, options) => dateOf(key).toLocaleDateString("en-US", options);
  const monthName = key => say(key, { month: "long", year: "numeric" });
  const dayName = key => say(key, { weekday: "long", month: "long", day: "numeric" });
  const plus = (key, days) => {
    const d = dateOf(key);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  };
  const keyOf = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  const over = h => h.at < Date.now();
  let today = keyOf(new Date());
  const thisMonth = today.slice(0, 7);
  if (state.month < thisMonth && state.months.includes(thisMonth)) state.month = thisMonth;   // a saved file opened later
  let day = "", drawnOver = 0;

  /* two ways to read the same hackathons: the day each one closes, or the days each one runs (only those with a known start) */
  state.mode ||= "closing";
  const running = () => state.mode === "running";
  const onDay = (h, key) => running() ? h.from <= key && h.to >= key : h.day === key;
  const inMonth = (h, month) => running() ? h.from <= month + "-31" && h.to >= month + "-01" : h.day.startsWith(month);
  const done = h => running() ? h.to < today : over(h);
  const short = key => say(key, { month: "short", day: "numeric" });
  const span = h => h.from === h.to ? short(h.from) : `${short(h.from)} to ${short(h.to)}`;

  const title = el("h1", "cv-title"), total = el("p", "cv-total");
  const step = (by, label, path) => {
    const node = button("cv-step", label, () => { state.month = state.months[state.months.indexOf(state.month) + by]; day = ""; draw(); });
    node.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
    return node;
  };
  const back = step(-1, "Earlier month", "m15 18-6-6 6-6"), next = step(1, "Later month", "m9 18 6-6-6-6");
  const chips = el("div", "cv-chips"), grid = el("div", "cv-grid"), panel = el("section", "cv-panel");
  const modes = el("div", "cv-chips cv-modes"), note = el("p", "cv-note");
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "What the calendar shows");
  const search = Object.assign(el("input", "cv-search"), { type: "search", placeholder: "Company, name or theme", maxLength: 100 });
  search.setAttribute("aria-label", "Search this calendar");
  search.addEventListener("input", () => { state.q = search.value; draw(); });
  panel.setAttribute("aria-live", "polite");
  box.classList.add("cv");
  box.replaceChildren(
    el("div", "cv-bar", el("div", "cv-month", back, title, next), total, el("div", "cv-tools", modes, chips, search)),
    el("div", "cv-body", el("div", "cv-left", el("div", "cv-week", ...["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => el("span", "", d))), grid, note), panel));

  const found = () => {
    const words = state.q.trim().toLowerCase().split(/\s+/);
    return items.filter(h => (!running() || h.from) && (!state.tier.length || state.tier.includes(h.tier))
      && words.every(word => `${h.title} ${h.org} ${h.place} ${h.tags}`.toLowerCase().includes(word)));
  };

  function drawModes() {
    modes.replaceChildren(...[["closing", "Closing"], ["running", "Running"]].map(([mode, label]) => {
      const chip = button("cv-chip", "", () => { state.mode = mode; day = ""; draw(); modes.querySelectorAll("button")[mode === "running" ? 1 : 0].focus(); }, label);
      chip.setAttribute("aria-pressed", state.mode === mode);
      return chip;
    }));
  }

  function drawChips() {
    const tiers = Object.keys(TIERS).filter(tier => items.some(h => h.tier === tier));
    chips.hidden = tiers.length < 2;
    chips.replaceChildren(...["", ...tiers].map(tier => {
      const on = tier ? state.tier.includes(tier) : !state.tier.length;
      const chip = button("cv-chip " + tier, "", () => {
        state.tier = !tier ? [] : on ? state.tier.filter(t => t !== tier) : [...state.tier, tier];
        draw();
        chips.querySelectorAll("button")[["", ...tiers].indexOf(tier)].focus();
      }, TIERS[tier] || "All");
      chip.setAttribute("aria-pressed", on);
      return chip;
    }));
  }

  /* the running view: each event is a bar with its title, one piece per week, in the same row all week */
  const evKey = h => h.title + h.from + h.to;
  const keyboard = node => { try { return node.matches(":focus-visible"); } catch { return true; } };   // old Safari has no :focus-visible
  const light = h => {                                    // pointing at an event, in the grid or in the list, lights it in both, and rings the days it runs
    const id = h ? evKey(h) : "";
    grid.classList.toggle("pick", !!id);
    grid.querySelectorAll(".cv-day").forEach(c => {
      c.classList.remove("span", "high", "medium", "low");
      if (h && c.dataset.day >= h.from && c.dataset.day <= h.to) c.classList.add("span", h.tier);
    });
    grid.querySelectorAll(".cv-runs i").forEach(i => i.classList.toggle("hot", !!id && i.dataset.ev === id));
    panel.querySelectorAll(".cv-item").forEach(li => li.classList.toggle("hot", !!id && li.dataset.ev === id));
  };
  const stripes = (key, due, lanes, col, first, last) => el("span", "cv-runs", ...[0, 1, 2].map(lane => {
    const h = due.find(x => lanes.get(x) === lane);
    if (!h || !(key === h.from || key === first || col === 0)) return el("i", "gap");           // a piece is drawn once, on the day it starts
    const stop = [h.to, last, keyOf(plus(key, 6 - col))].sort()[0];                              // it ends with the event, the month or the week
    const bar = el("i", `${h.tier} seg` + (key === h.from ? " s" : "") + (stop === h.to ? " e" : ""), h.title);
    bar.style.setProperty("--n", Math.round((dateOf(stop) - dateOf(key)) / 864e5) + 1);
    bar.title = `${h.title}, ${span(h)}`;
    bar.dataset.ev = evKey(h);
    bar.addEventListener("pointerenter", () => light(h));
    bar.addEventListener("pointerleave", () => light());
    bar.addEventListener("click", e => {                   // a bar sits over several days: the click picks the day under the pointer
      e.stopPropagation();
      const hit = [...grid.children].filter(c => { const r = c.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; });
      hit.sort((a, b) => Math.abs(e.clientX - (a.getBoundingClientRect().left + a.offsetWidth / 2)) - Math.abs(e.clientX - (b.getBoundingClientRect().left + b.offsetWidth / 2)))[0]?.click();
    });
    return bar;
  }));

  function drawDay(key, due, lanes, col, first, last) {
    if (running()) {
      const past = key < today, n = due.length;
      const hidden = n - [0, 1, 2].filter(lane => due.some(x => lanes.get(x) === lane)).length;   // running that day but with no row left
      const cell = button("cv-day run", `${dayName(key)}, ${n || "no"} hackathon${n === 1 ? "" : "s"} ${past ? "ran" : n === 1 ? "runs" : "run"}`, () => { day = key; draw(); show(); },
        el("span", "cv-num", String(+key.slice(8))), el("span", "cv-count", n ? String(n) : ""), hidden > 0 ? Object.assign(el("span", "cv-more", "+" + hidden), { title: hidden + " more running" }) : "", stripes(key, due, lanes, col, first, last));
      cell.dataset.day = key;
      cell.disabled = !n;
      cell.setAttribute("aria-pressed", key === day);
      cell.classList.toggle("over", past && n > 0);
      cell.classList.toggle("today", key === today);
      return cell;
    }
    const open = due.filter(h => !over(h)), closed = due.length && !open.length;     // a day that is over keeps its number, in grey
    const count = tier => open.filter(h => h.tier === tier).length, shown = open.length || due.length;
    const bar = el("span", "cv-split", ...Object.keys(TIERS).filter(count).map(tier => {
      const part = el("i", tier);
      part.style.flexGrow = count(tier);
      return part;
    }));
    const cell = button("cv-day", `${dayName(key)}, ${shown || "no"} hackathon${shown === 1 ? "" : "s"} ${closed ? "closed" : shown === 1 ? "closes" : "close"}`, () => { day = key; draw(); show(); },
      el("span", "cv-num", String(+key.slice(8))), el("span", "cv-count", shown ? String(shown) : ""), bar);
    cell.dataset.day = key;
    cell.disabled = !due.length;
    cell.setAttribute("aria-pressed", key === day);
    cell.classList.toggle("over", closed);
    cell.classList.toggle("today", key === today);
    return cell;
  }

  function drawItem(h) {
    const name = h.url ? Object.assign(el("a", "cv-name", h.title), { href: h.url, target: "_blank", rel: "noopener noreferrer" }) : el("span", "cv-name", h.title);
    const gone = done(h), run = running();
    const length = h.from && Math.round((dateOf(h.to) - dateOf(h.from)) / 864e5) + 1, nth = h.from && Math.round((dateOf(day) - dateOf(h.from)) / 864e5) + 1;
    const when = !h.from ? "" : `Runs ${span(h)}` + (run && length > 1 && nth >= 1 && nth <= length ? `, day ${nth} of ${length}` : "");
    const closes = h.time && (over(h) ? "Closed " : "Closes ") + h.time;
    const facts = (run ? [h.place, when, `${h.source === "Devpost" ? "Submissions" : "Sign-ups"} ${over(h) ? "closed" : "close"} ${short(h.day)}`, h.source] : [h.place, closes, when, h.source]).filter(Boolean).map(text => el("span", "", text));
    const [first, last] = run ? [h.from, h.to] : [h.day, h.day];
    const add = Object.assign(el("a", "cv-add"), {
      target: "_blank", rel: "noopener noreferrer", title: "Add to Google Calendar",
      href: "https://calendar.google.com/calendar/render?" + new URLSearchParams({
        action: "TEMPLATE", text: run ? h.title : h.title + " closes", dates: `${first}/${keyOf(plus(last, 1))}`.replaceAll("-", ""),
        details: [h.time && "Closes " + h.time, h.org, h.url].filter(Boolean).join("\n"), location: h.place,
      }),
    });
    add.setAttribute("aria-label", `Add ${h.title} to Google Calendar`);
    add.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
    const item = el("li", "cv-item" + (gone ? " over" : ""), el("i", "cv-dot " + h.tier), el("div", "cv-info", name, el("div", "cv-org", h.org), el("div", "cv-facts", ...facts)),
      el("div", "cv-side", h.prize ? el("span", "cv-prize", h.prize) : "", gone ? "" : add), stars ? stars.button(h) : "");
    if (run && h.from) {
      item.dataset.ev = evKey(h);
      item.addEventListener("pointerenter", () => light(h));
      item.addEventListener("pointerleave", () => light());
      item.addEventListener("focusin", e => { if (keyboard(e.target)) light(h); });   // not after a mouse click on a link
      item.addEventListener("focusout", () => light());
    }
    return item;
  }

  function drawPanel(here, all) {
    const due = here.filter(h => onDay(h, day)), others = state.months.filter(m => m !== state.month && all.some(h => inMonth(h, m)));
    if (due.length) {
      const order = Object.keys(TIERS);
      due.sort((a, b) => done(a) - done(b) || order.indexOf(a.tier) - order.indexOf(b.tier));
      const closed = due.filter(done).length, open = due.length - closed;
      const summary = running() ? `${due.length} on this day, highest priority first`
        : !open ? `${closed} closed` : closed ? `${open} still open, ${closed} closed` : `${open} close${open === 1 ? "s" : ""}, highest priority first`;
      return panel.replaceChildren(el("h2", "cv-day-name", dayName(day)), el("p", "cv-total", summary), el("ul", "cv-list", ...due.map(drawItem)));
    }
    panel.replaceChildren(el("h2", "cv-day-name", "Nothing here"), el("p", "cv-total", `No hackathons ${running() ? "running" : "match"} in ${monthName(state.month)}.`),
      ...others.map(m => button("cv-jump", "", () => { state.month = m; day = ""; draw(); }, `See ${all.filter(h => inMonth(h, m)).length} in ${say(m, { month: "long" })}`)));
  }

  function draw() {
    today = keyOf(new Date());
    light();
    const all = found(), here = all.filter(h => inMonth(h, state.month)), at = state.months.indexOf(state.month);
    const first = dateOf(state.month), length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const startKey = state.month + "-01", endKey = `${state.month}-${String(length).padStart(2, "0")}`;
    if (!day.startsWith(state.month) || !here.some(h => onDay(h, day))) {
      if (running()) {            // the first day from today on that has something running, else the last one
        const keys = Array.from({ length }, (_, i) => `${state.month}-${String(i + 1).padStart(2, "0")}`).filter(key => here.some(h => onDay(h, key)));
        day = keys.find(key => key >= today) || keys.at(-1) || "";
      } else {
        const days = list => list.map(h => h.day).sort();
        day = days(here.filter(h => !over(h)))[0] || days(here).at(-1) || "";
      }
    }
    title.textContent = monthName(state.month);
    drawnOver = items.filter(over).length;
    const closed = here.filter(over).length;
    total.textContent = running() ? (here.length ? `${here.length} running` : "No hackathons") : !here.length ? "No hackathons" : `${here.length - closed} open` + (closed ? `, ${closed} closed` : "");
    note.hidden = !running();
    const live = items.filter(h => !over(h)), known = live.filter(h => h.from).length;
    note.textContent = `Only hackathons with a known start date and a run of up to 7 days show here: ${known} of ${live.length} open ones. For the rest, see Closing.`;
    back.hidden = next.hidden = state.months.length < 2;
    back.disabled = !at;
    next.disabled = at === state.months.length - 1;
    if (search.value !== state.q) search.value = state.q;
    drawModes();
    drawChips();
    const weekOf = i => Math.floor((first.getDay() + i) / 7), keyAt = i => `${state.month}-${String(i + 1).padStart(2, "0")}`;
    const lanes = [];                               // for each week: which bar row every event uses. Packed week by week, so a quiet week never loses a bar to a busy one
    if (running()) for (let w = 0; w <= weekOf(length - 1); w++) {
      const days = Array.from({ length }, (_, i) => i).filter(i => weekOf(i) === w), order = Object.keys(TIERS);
      const inWeek = here.map(h => ({ h, hit: days.filter(i => onDay(h, keyAt(i))) })).filter(x => x.hit.length);
      const tidy = (a, b) => order.indexOf(a.h.tier) - order.indexOf(b.h.tier);
      const pack = sort => {                         // first row that is free on all of an event's days
        const taken = [], rows = new Map();
        [...inWeek].sort(sort).forEach(({ h, hit }) => {
          let lane = 0;
          while (hit.some(i => taken[lane]?.has(i))) lane++;
          taken[lane] ||= new Set();
          hit.forEach(i => taken[lane].add(i));
          rows.set(h, lane);
        });
        const lost = days.reduce((sum, i) => sum + Math.max(0, inWeek.filter(x => x.hit.includes(i)).length - [0, 1, 2].filter(l => inWeek.some(x => x.hit.includes(i) && rows.get(x.h) === l)).length), 0);
        return { rows, lost };
      };
      const tries = [pack((a, b) => tidy(a, b) || b.hit.length - a.hit.length), pack((a, b) => b.hit.length - a.hit.length || tidy(a, b)), pack((a, b) => a.hit[0] - b.hit[0] || b.hit.length - a.hit.length || tidy(a, b))];
      lanes[w] = tries.reduce((best, now) => now.lost < best.lost ? now : best).rows;     // whichever way of packing hides fewer; on a tie, high priority goes on top
    }
    grid.replaceChildren(...Array.from({ length }, (_, i) => {
      const key = keyAt(i);
      return drawDay(key, here.filter(h => onDay(h, key)), lanes[weekOf(i)], (first.getDay() + i) % 7, startKey, endKey);
    }));
    grid.firstChild.style.gridColumnStart = first.getDay() + 1;
    const cells = [...grid.children];
    cells.forEach((cell, i) => cell.classList.toggle("gone", cells.every((c, j) => weekOf(j) !== weekOf(i) || (c.disabled && c.dataset.day < today))));
    drawPanel(here, all);
    panel.scrollTop = 0;
    changed();
  }

  /* on a phone the list sits under the grid, so bring it into view */
  function show() {
    grid.querySelector(`[data-day="${day}"]`).focus({ preventScroll: true });
    if (panel.getBoundingClientRect().top > innerHeight - 160) panel.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  grid.addEventListener("keydown", e => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const cells = [...grid.children];
    let i = cells.indexOf(e.target) + by;
    while (cells[i]?.disabled) i += by;
    cells[i]?.focus();
  });

  draw();
  setInterval(() => { if (items.filter(over).length !== drawnOver || keyOf(new Date()) !== today) draw(); }, 60000);   // left open past a deadline
  return { draw, update(list) { items = list; draw(); } };
}

/* its look, kept here because the downloaded file needs it too */
const CAL_CSS = `
.cv { color: var(--color-ink); }
.cv svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.cv button { font: inherit; cursor: pointer; }
.cv-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 16px; margin-bottom: 16px; }
.cv-month { display: flex; align-items: center; gap: 8px; }
.cv-title { margin: 0; min-width: 7.6em; font-size: 24px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2; text-align: center; }
.cv-step { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border: none; border-radius: 50%; background: var(--color-sheet); color: var(--color-ink); box-shadow: var(--shadow-sm); }
.cv-step:disabled { opacity: 0.4; cursor: default; }
.cv-step:not(:disabled):hover, .cv-add:hover { background: var(--color-paper-3); }
.cv-total { margin: 0; font-size: 13.5px; font-weight: 500; color: var(--color-muted); }
.cv-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.cv-chips { display: flex; gap: 8px; }
.cv .cv-chip { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border: none; border-radius: 999px; background: var(--color-sheet); color: var(--color-muted); font-size: 13px; font-weight: 600; box-shadow: var(--shadow-sm); }
.cv-chip:is(.high, .medium, .low)::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--dot); }
.cv .cv-chip:hover { color: var(--color-ink); }
.cv .cv-chip[aria-pressed="true"] { background: var(--color-ink); color: var(--color-paper); }
.cv .high { --dot: var(--tier-high); } .cv .medium { --dot: var(--tier-med); } .cv .low { --dot: var(--tier-low); }
.cv-search { width: 220px; height: 38px; padding: 0 14px; border: 1px solid var(--color-rule); border-radius: 999px; background: var(--color-sheet); color: inherit; font: inherit; font-size: 13px; }
.cv-search::placeholder { color: var(--color-muted); opacity: 1; }
.cv-body { display: grid; grid-template-columns: minmax(0, 1fr) 372px; gap: 16px; }
.cv-week, .cv-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.cv-week { margin-bottom: 8px; font-size: 12px; font-weight: 600; color: var(--color-muted); text-align: center; }
.cv-day { position: relative; display: flex; flex-direction: column; justify-content: space-between; height: clamp(62px, calc((100dvh - 300px) / 6), 104px); padding: 8px 10px 10px; border: none; border-radius: 18px; background: var(--color-sheet); color: inherit; text-align: left; box-shadow: var(--shadow-sm); transition: background 220ms; }
.cv-day:not(:disabled):hover { background: var(--color-paper-3); }
.cv-day:disabled { background: none; box-shadow: none; color: var(--color-faint); cursor: default; }
.cv-day.over { background: var(--color-paper-2); color: var(--color-muted); box-shadow: none; }
.cv-day.over .cv-split::before { content: ""; flex: 1; border-radius: 999px; background: currentColor; opacity: 0.35; }
.cv-item.over { color: var(--color-muted); }
.cv-item.over .cv-dot { background: var(--color-faint); }
.cv-num { font-size: 13px; font-weight: 600; }
.cv-day.today .cv-num { align-self: flex-start; min-width: 24px; margin: -3px 0 0 -5px; padding: 0 5px; border-radius: 999px; background: var(--color-ink); color: var(--color-paper); line-height: 24px; text-align: center; }
.cv-count { position: absolute; top: 50%; left: 0; right: 0; translate: 0 -52%; font-size: 21px; font-weight: 600; text-align: center; pointer-events: none; }
.cv-split { display: flex; gap: 2px; height: 5px; }
.cv-split i { min-width: 5px; border-radius: 999px; background: var(--dot); }
.cv .cv-day[aria-pressed="true"] { background: var(--color-ink); color: var(--color-paper); }
.cv .cv-day[aria-pressed="true"] .cv-num { background: none; color: inherit; }
.cv-panel { height: 0; min-height: 100%; overflow-y: auto; overscroll-behavior: contain; padding: 18px 18px 8px; border-radius: 20px; background: var(--color-sheet); box-shadow: var(--shadow-sm); scrollbar-width: thin; }
.cv-day-name { margin: 0 0 2px; font-size: 18px; font-weight: 600; letter-spacing: -0.02em; }
.cv-list { margin: 10px 0 0; padding: 0; list-style: none; }
.cv-item { display: flex; gap: 10px; padding: 12px 0; border-top: 1px solid var(--color-rule); }
.cv-dot { flex: none; width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: var(--dot); }
.cv-info { flex: 1; min-width: 0; }
.cv-name { font-size: 14px; font-weight: 600; line-height: 1.35; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
a.cv-name:hover { text-decoration: underline; text-underline-offset: 3px; }
.cv-org, .cv-facts { margin-top: 2px; font-size: 12px; font-weight: 500; line-height: 1.45; color: var(--color-muted); overflow-wrap: anywhere; }
.cv-org:empty { display: none; }
.cv-facts { display: flex; flex-wrap: wrap; column-gap: 12px; }
.cv-side { display: flex; flex-direction: column; align-items: flex-end; justify-content: space-between; gap: 6px; }
.cv-prize { font-family: var(--font-fig); font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.cv-add { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; margin-left: auto; border-radius: 50%; background: var(--color-paper-2); color: var(--color-muted); }
[data-theme="dark"] .cv-add { background: var(--color-paper); }
.cv-add svg { width: 15px; height: 15px; }
.cv .cv-jump { height: 38px; margin-top: 14px; padding: 0 16px; border: none; border-radius: 999px; background: var(--color-ink); color: var(--color-paper); font-size: 13px; font-weight: 600; }
.cv-grid { --cg: 8px; --inset: 10px; }
.cv-modes { gap: 0; padding: 3px; border-radius: 999px; background: var(--color-paper-2); }
.cv .cv-modes .cv-chip { height: 32px; background: none; box-shadow: none; }
.cv .cv-modes .cv-chip[aria-pressed="true"] { background: var(--color-ink); color: var(--color-paper); }
.cv-note { margin: 12px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--color-muted); }
.cv .cv-day.run { overflow: visible; }
.cv-runs { position: absolute; left: 0; right: 0; bottom: 8px; display: grid; grid-template-columns: 100%; grid-auto-rows: 17px; gap: 3px; pointer-events: none; }
.cv-runs i { display: block; position: relative; z-index: 1; justify-self: start; overflow: hidden; background: var(--dot); color: var(--color-paper); font-size: 11px; font-style: normal; font-weight: 600; line-height: 17px; white-space: nowrap; text-overflow: ellipsis; }
.cv-runs i.gap { visibility: hidden; }
.cv-runs i.seg { --l: 0px; --r: 0px; width: calc(var(--n) * 100% + (var(--n) - 1) * var(--cg) - var(--l) - var(--r)); margin-left: var(--l); padding: 0 9px; pointer-events: auto; cursor: pointer; transition: opacity 150ms; }
.cv-runs i.s { --l: var(--inset); border-radius: 9px 0 0 9px; }
.cv-runs i.e { --r: var(--inset); border-radius: 0 9px 9px 0; }
.cv-runs i.s.e { border-radius: 9px; }
.cv-more { position: absolute; top: 9px; right: 10px; font-size: 11px; font-weight: 600; color: var(--color-muted); }
.cv .cv-day[aria-pressed="true"] .cv-more { color: inherit; opacity: 0.7; }
.cv-grid.pick .cv-runs i:not(.hot) { opacity: 0.55; }
.cv-runs i.hot { z-index: 2; box-shadow: 0 0 0 2px var(--color-paper), 0 0 0 4px var(--color-ink); }
.cv-grid.pick .cv-day.span { box-shadow: inset 0 0 0 2px var(--dot); }
.cv-item.hot { background: var(--color-paper-3); box-shadow: 0 0 0 8px var(--color-paper-3); border-radius: 2px; }
@media (min-width: 641px) {
  .cv-day.run { height: 104px; }
  .cv-day.run .cv-count { display: none; }
}
.cv [hidden] { display: none; }
.cv :focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
@media (max-width: 900px) {
  .cv-body { grid-template-columns: minmax(0, 1fr); }
  .cv-panel { height: auto; min-height: 0; }
  .cv-tools { margin-left: 0; }
}
@media (max-width: 640px) {
  .cv-bar { gap: 10px; }
  .cv-month { width: 100%; justify-content: space-between; }
  .cv-title { font-size: 21px; }
  .cv-bar > .cv-total { width: 100%; margin-top: -8px; text-align: center; }
  .cv-tools, .cv-search { width: 100%; }
  .cv-chips { flex: 1; }
  .cv .cv-chip { flex: 1; justify-content: center; padding: 0 8px; }
  .cv-search { font-size: 16px; }
  .cv-week, .cv-grid { gap: 5px; --cg: 5px; }
  .cv-modes { flex: 1 1 100%; }
  .cv-grid { --inset: 7px; }
  .cv-runs { bottom: 7px; grid-auto-rows: 4px; gap: 2px; }
  .cv-runs i { font-size: 0; line-height: 0; }
  .cv-runs i.seg { padding: 0; }
  .cv-runs i.s { border-radius: 4px 0 0 4px; } .cv-runs i.e { border-radius: 0 4px 4px 0; } .cv-runs i.s.e { border-radius: 4px; }
  .cv-more { display: none; }   /* the big number already counts them all, and "+13" would sit on the day number */
  .cv-day.run .cv-count { translate: 0 -62%; }
  .cv-day.gone { display: none; }   /* weeks that are over */
  .cv-day { height: 54px; padding: 5px 7px 7px; border-radius: 14px; }
  .cv-num { font-size: 11px; }
  .cv-day.today .cv-num { min-width: 18px; margin: -1px 0 0 -3px; padding: 0 4px; line-height: 18px; }
  .cv-count { font-size: 16px; translate: 0 -42%; }
  .cv-split { height: 4px; }
  .cv-split i { min-width: 4px; }
}
`;
