/* The month grid and the day's list. The calendar page and the downloaded HTML file both use this,
   so the function has to stand on its own: it can't call anything from outside.
   items: { title, org, day: "2027-01-16", time, at (the exact moment it closes, 0 if it already has), prize, place, tags, url, source, tier }   state: { months, month, tier, q } */
function calendarView(box, items, state, changed = () => {}) {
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

  const title = el("h1", "cv-title"), total = el("p", "cv-total");
  const step = (by, label, path) => {
    const node = button("cv-step", label, () => { state.month = state.months[state.months.indexOf(state.month) + by]; day = ""; draw(); });
    node.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
    return node;
  };
  const back = step(-1, "Earlier month", "m15 18-6-6 6-6"), next = step(1, "Later month", "m9 18 6-6-6-6");
  const chips = el("div", "cv-chips"), grid = el("div", "cv-grid"), panel = el("section", "cv-panel");
  const search = Object.assign(el("input", "cv-search"), { type: "search", placeholder: "Company, name or theme", maxLength: 100 });
  search.setAttribute("aria-label", "Search this calendar");
  search.addEventListener("input", () => { state.q = search.value; draw(); });
  panel.setAttribute("aria-live", "polite");
  box.classList.add("cv");
  box.replaceChildren(
    el("div", "cv-bar", el("div", "cv-month", back, title, next), total, el("div", "cv-tools", chips, search)),
    el("div", "cv-body", el("div", "cv-left", el("div", "cv-week", ...["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => el("span", "", d))), grid), panel));

  const found = () => {
    const words = state.q.trim().toLowerCase().split(/\s+/);
    return items.filter(h => (!state.tier.length || state.tier.includes(h.tier))
      && words.every(word => `${h.title} ${h.org} ${h.place} ${h.tags}`.toLowerCase().includes(word)));
  };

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

  function drawDay(key, due) {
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
    const facts = [h.place, h.time && (over(h) ? "Closed " : "Closes ") + h.time, h.source].filter(Boolean).map(text => el("span", "", text));
    const add = Object.assign(el("a", "cv-add"), {
      target: "_blank", rel: "noopener noreferrer", title: "Add to Google Calendar",
      href: "https://calendar.google.com/calendar/render?" + new URLSearchParams({
        action: "TEMPLATE", text: h.title + " closes", dates: `${h.day}/${keyOf(plus(h.day, 1))}`.replaceAll("-", ""),
        details: [h.time && "Closes " + h.time, h.org, h.url].filter(Boolean).join("\n"), location: h.place,
      }),
    });
    add.setAttribute("aria-label", `Add ${h.title} to Google Calendar`);
    add.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
    return el("li", "cv-item" + (over(h) ? " over" : ""), el("i", "cv-dot " + h.tier), el("div", "cv-info", name, el("div", "cv-org", h.org), el("div", "cv-facts", ...facts)),
      el("div", "cv-side", h.prize ? el("span", "cv-prize", h.prize) : "", over(h) ? "" : add));
  }

  function drawPanel(here, all) {
    const due = here.filter(h => h.day === day), others = state.months.filter(m => m !== state.month && all.some(h => h.day.startsWith(m)));
    if (due.length) {
      const order = Object.keys(TIERS);
      due.sort((a, b) => over(a) - over(b) || order.indexOf(a.tier) - order.indexOf(b.tier));
      const closed = due.filter(over).length, open = due.length - closed;
      const summary = !open ? `${closed} closed` : closed ? `${open} still open, ${closed} closed` : `${open} close${open === 1 ? "s" : ""}, highest priority first`;
      return panel.replaceChildren(el("h2", "cv-day-name", dayName(day)), el("p", "cv-total", summary), el("ul", "cv-list", ...due.map(drawItem)));
    }
    panel.replaceChildren(el("h2", "cv-day-name", "Nothing here"), el("p", "cv-total", `No hackathons match in ${monthName(state.month)}.`),
      ...others.map(m => button("cv-jump", "", () => { state.month = m; day = ""; draw(); }, `See ${all.filter(h => h.day.startsWith(m)).length} in ${say(m, { month: "long" })}`)));
  }

  function draw() {
    today = keyOf(new Date());
    const all = found(), here = all.filter(h => h.day.startsWith(state.month)), at = state.months.indexOf(state.month);
    const first = dateOf(state.month), length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    if (!here.some(h => h.day === day)) {
      const days = list => list.map(h => h.day).sort();
      day = days(here.filter(h => !over(h)))[0] || days(here).at(-1) || "";
    }
    title.textContent = monthName(state.month);
    drawnOver = items.filter(over).length;
    const closed = here.filter(over).length;
    total.textContent = !here.length ? "No hackathons" : `${here.length - closed} open` + (closed ? `, ${closed} closed` : "");
    back.hidden = next.hidden = state.months.length < 2;
    back.disabled = !at;
    next.disabled = at === state.months.length - 1;
    if (search.value !== state.q) search.value = state.q;
    drawChips();
    grid.replaceChildren(...Array.from({ length }, (_, i) => {
      const key = `${state.month}-${String(i + 1).padStart(2, "0")}`;
      return drawDay(key, here.filter(h => h.day === key));
    }));
    grid.firstChild.style.gridColumnStart = first.getDay() + 1;
    const cells = [...grid.children], weekOf = i => Math.floor((first.getDay() + i) / 7);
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
  .cv-week, .cv-grid { gap: 5px; }
  .cv-day.gone { display: none; }   /* weeks that are over */
  .cv-day { height: 54px; padding: 5px 7px 7px; border-radius: 14px; }
  .cv-num { font-size: 11px; }
  .cv-day.today .cv-num { min-width: 18px; margin: -1px 0 0 -3px; padding: 0 4px; line-height: 18px; }
  .cv-count { font-size: 16px; translate: 0 -42%; }
  .cv-split { height: 4px; }
  .cv-split i { min-width: 4px; }
}
`;
