const BATCH = 30;
const NO_MATCH = "No hackathons match these filters.";
const FILTERS = { tabs: "tier", statusGroup: "status", orgGroup: "organizerTier" };   // button group: what it sets
const state = { tier: "", status: "active", organizerTier: "", sort: "Urgency", q: "" };
let items = [];
let hasMore = true;
let loading = false;
let failed = false;
let notice = "";
let replaceList = false;                    // next page replaces the visible cards instead of appending
let listRequest;
let detailRequest;
let searchTimer;

const list = $("list");
const sentinel = $("sentinel");
const modal = $("modal");
const search = $("search"), clearBtn = $("clearBtn");
const heroSearch = $("heroSearch"), heroClearBtn = $("heroClearBtn");

const clone = id => $(id).content.firstElementChild.cloneNode(true);
const field = (el, name) => el.querySelector(`[data-f="${name}"]`);
const setText = (el, values) => {
  for (const [name, text] of Object.entries(values)) field(el, name).textContent = text;
};

function chip(label, className = "tag") {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = label;
  return el;
}

/* ---- cards ---- */
function basics(h) {
  return {
    initial: initial(h.title),
    title: h.title,
    org: h.organizer || "",
    src: "via " + sourceLabel(h.source),
    location: formatLocation(h),
    prize: formatPrize(h.prize_amount, h.prize_currency),
  };
}

function buildDial(h, className) {          // the ring: fuller means closing sooner
  const dial = clone("dialTpl"), days = daysLeft(h), open = days !== null && days >= 0 && h.is_active !== false;
  dial.classList.add(className, "tier-" + h.priority_tier);
  dial.classList.toggle("closed", !open);
  dial.classList.toggle("urgent", open && days <= 2);
  dial.querySelector(".arc").style.strokeDashoffset = open ? Math.min(days / 30, 0.93) : 0;
  dial.querySelector(".n").textContent = open && days > 0 ? days : "";
  dial.querySelector(".u").textContent = days === null ? "TBA" : !open ? "closed" : days === 0 ? "today" : days === 1 ? "day" : "days";
  dial.setAttribute("aria-label", days === null ? "Closing date not announced" : !open ? "Registration closed"
    : `${days} day${days === 1 ? "" : "s"} left to register, ${h.priority_tier} priority`);
  return dial;
}

function buildCard(h) {
  const card = clone("cardTpl");
  const chips = h.tags.slice(0, 2).map(tag => chip(tag));
  if (h.is_paid !== true) chips.push(chip("Free", "tag free"));

  card.dataset.mode = h.mode;
  setText(card, basics(h));
  field(card, "prize").parentNode.classList.toggle("none", !h.prize_amount);
  field(card, "tags").replaceChildren(...chips);
  field(card, "dial").replaceWith(buildDial(h, "card-dial"));
  card.addEventListener("click", () => openModal(h));
  card.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openModal(h);
    }
  });
  return typeof withStar === "function" ? withStar(card, h) : card;
}

const cards = new Map();                    // reuse card elements so results don't flash on every search
const cardFor = h => {
  const key = [h.source, h.source_id, daysLeft(h)].join(":");   // a new day makes a new card
  if (!cards.has(key)) cards.set(key, buildCard(h));
  else if (typeof Stars !== "undefined") Stars.paint(cards.get(key).querySelector(".star"));   // it may have been off the page while the star changed
  return cards.get(key);
};

/* ---- list ---- */
const query = () => search.value.trim().toLowerCase();
const serverQuery = () => (query().length > 1 ? query() : "");   // one letter matches nearly everything
const localQuery = () => (query() === state.q && !replaceList ? "" : query());   // text the loaded cards haven't been searched for
const waiting = () => serverQuery() !== state.q && (hasMore || !serverQuery().startsWith(state.q));   // typed, not searched yet, and not all loaded already
const isFiltered = () => state.tier || state.organizerTier || state.q || state.status !== "active";

const observer = new IntersectionObserver(entries => {
  if (entries[0].isIntersecting && !failed && !localQuery()) loadMore();
}, { rootMargin: "300px" });

function watch(on) {
  observer.unobserve(sentinel);
  if (on) observer.observe(sentinel);
}

function updateStatus() {
  const shown = list.children.length;
  let text = "";
  if (failed) text = notice;
  else if (loading || (waiting() && !shown)) text = shown ? "Loading more…" : serverQuery() ? "Searching…" : "Loading hackathons…";
  else if (shown) text = hasMore ? "" : "No more hackathons";
  else if (hasMore && query()) text = "Type at least 2 characters to search all hackathons.";
  else text = isFiltered() || query() ? NO_MATCH : "No hackathons found.";
  $("status").hidden = !text;
  $("statusText").textContent = text;
  $("retry").hidden = !failed;
  $("clearFiltersBtn").hidden = text !== NO_MATCH;
}

function toListTop() {
  if (scrollY > listTop()) jump(listTop());
}

function renderAll() {
  const q = localQuery();
  list.replaceChildren(...items.filter(h => matches(h, q)).map(cardFor));
  updateStatus();
  watch(hasMore && !failed && !loading);
}

async function loadMore() {
  if (loading || !hasMore) return;
  loading = true;
  failed = false;
  watch(false);
  updateStatus();
  listRequest = new AbortController();
  try {
    const rows = await fetchCards(state, replaceList ? 0 : items.length, BATCH, listRequest.signal);
    const fresh = rows.slice(0, BATCH);
    if (replaceList) {
      items = [];
      list.replaceChildren();
      replaceList = false;
    }
    if (!soon.length && !isFiltered() && state.sort === "Urgency") startBanner(fresh);
    hasMore = rows.length > BATCH;
    items.push(...fresh);
    const q = localQuery();
    list.append(...fresh.filter(h => matches(h, q)).map(cardFor));
  } catch (err) {
    if (err.name === "AbortError") return;
    failed = true;
    notice = err.message;
  }
  loading = false;
  updateStatus();
  if (!failed) returnToPlace();
  watch(hasMore && !failed);
}

function reset(soft = false) {              // soft: keep the cards on screen until the new results arrive
  listRequest?.abort();
  state.q = serverQuery();
  hasMore = true;
  loading = false;
  replaceList = soft;
  returnTo = 0;
  if (!soft) {
    items = [];
    list.replaceChildren();
    toListTop();
  }
  loadMore();
}

/* ---- closing soon: a few hackathons from the first page, sliding by ---- */
const viewport = $("carouselViewport"), dots = $("flipDots");
let soon = [], slide = 0, slideTimer;

function startBanner(hackathons) {
  const open = hackathons.filter(h => deadline(h) > new Date()).sort((a, b) => deadline(a) - deadline(b));
  const urgent = open.filter(h => daysLeft(h) <= 1).sort((a, b) => (b.priority_tier === "high") - (a.priority_tier === "high"));
  soon = urgent.length ? urgent.slice(0, 5) : open.slice(0, 1);
  if (!soon.length) return;
  dots.hidden = soon.length < 2;
  dots.replaceChildren(...soon.map((h, i) => {
    const dot = Object.assign(document.createElement("button"), { type: "button", className: "flip-dot" });
    dot.setAttribute("aria-label", "Show " + h.title);
    dot.addEventListener("click", () => { if (i !== slide) showSlide(i); });
    return dot;
  }));
  showSlide(0);
  setInterval(countDown, 1000);
  $("flipBanner").hidden = false;
}

function showSlide(i) {
  const h = soon[i], next = clone("slideTpl"), old = viewport.lastElementChild;
  slide = i;
  setText(next, { title: h.title });
  field(next, "dial").replaceWith(buildDial(h, "spotlight-dial"));
  next.addEventListener("click", () => openModal(h));
  viewport.append(next);
  countDown();
  [...dots.children].forEach((dot, at) => dot.classList.toggle("active", at === i));

  if (old) {
    const motion = { duration: REDUCED_MOTION ? 0 : 500, easing: "cubic-bezier(0.65, 0, 0.35, 1)" };
    old.inert = true;
    old.animate({ transform: "translateX(-100%)" }, motion).onfinish = () => old.remove();
    next.animate({ transform: ["translateX(100%)", "none"] }, motion);
  }
  clearInterval(slideTimer);
  if (soon.length > 1 && !REDUCED_MOTION) slideTimer = setInterval(() => {
    if (view === "hero" && !document.hidden) showSlide((slide + 1) % soon.length);
  }, 4200);
}

function countDown() {
  const closes = deadline(soon[slide]), days = daysLeft(soon[slide]), line = field(viewport.lastElementChild, "when");
  if (days === 0) line.replaceChildren("Closing today · ", chip(new Date(closes - Date.now()).toISOString().slice(11, 19), "num"), " left");
  else line.textContent = days < 0 ? "Registration closed" : `Closing ${days === 1 ? "tomorrow" : "soonest"} · ${formatDate(closes)}`;
}

/* ---- details ---- */
function fillModal(h) {
  const closes = deadline(h), days = daysLeft(h), link = httpUrl(h.source_url);
  const about = h.description ? shorten(plainText(h.description, h.description_format), 400) : "";

  setText(modal, {
    ...basics(h),
    closes: closes ? `${days < 0 ? "Closed" : "Closes"} ${formatDate(closes)}` : "Closing date to be announced",
    registered: h.registrations ? h.registrations.toLocaleString("en-IN") + " registered" : "",
    team: `${formatTeam(h.team_min, h.team_max)}, ${h.is_paid === true ? "paid" : "free"}`,
    description: about,
    sourceName: sourceLabel(h.source),
    sourceUrl: shorten(link.replace(/^https?:\/\/|\/$/g, ""), 44),
  });
  field(modal, "dial").replaceChildren(buildDial(h, "modal-dial"));
  field(modal, "tags").replaceChildren(...h.tags.map(tag => chip(tag)));
  field(modal, "themes").hidden = !h.tags.length;
  field(modal, "about").hidden = !about;
  field(modal, "source").hidden = !link;
  field(modal, "link").href = link;
  field(modal, "calAdd").hidden = !(closes > new Date());
  if (closes) {
    field(modal, "google").href = googleLink(h);
    $("calOne").onclick = () => saveFile(icsFile([h], true), icsName(h));
  }
}

function setNote(text) {
  const note = field(modal, "note");
  note.textContent = text;
  note.hidden = !text;
}

async function openModal(h) {
  detailRequest?.abort();
  detailRequest = new AbortController();
  modal.replaceChildren($("modalTpl").content.cloneNode(true));
  modal.scrollTop = 0;
  fillModal(h);
  setNote("Loading details…");
  openOverlay($("overlay"));
  try {
    const detail = await fetchCard(h.source, h.source_id, detailRequest.signal);
    fillModal({ ...detail, priority_tier: h.priority_tier });
    setNote("");
  } catch (err) {
    if (err.name === "AbortError") return;
    setNote("Couldn't load full details. " + err.message);
  }
}

/* ---- filters, sort and layout ---- */
const valueOf = e => e.target.closest("button")?.dataset.value;
function pick(id, value) {
  for (const button of $(id).querySelectorAll("button")) {
    button.classList.toggle("active", button.dataset.value === value);
    button.setAttribute("aria-pressed", button.dataset.value === value);
  }
}
function updateDot() {
  $("filtersDot").hidden = state.status === "active" && !state.organizerTier && !list.classList.contains("mode-list");
}

function setFilters(values) {
  Object.assign(state, values);
  for (const [id, key] of Object.entries(FILTERS)) pick(id, state[key]);
  updateDot();
  reset();
}
for (const [id, key] of Object.entries(FILTERS)) $(id).addEventListener("click", e => {
  const value = valueOf(e);
  if (value !== undefined && value !== state[key]) setFilters({ [key]: value });
});
$("clearFiltersBtn").addEventListener("click", () => {
  setSearch("");
  setFilters({ tier: "", status: "active", organizerTier: "" });
});

$("sortMenu").addEventListener("click", e => {
  const value = valueOf(e);
  if (!value) return;
  closeMenus();
  if (value === state.sort) return;
  state.sort = value;
  $("sortLabel").textContent = value;
  pick("sortMenu", value);
  reset();
});

function setLayout(layout) {
  list.classList.toggle("mode-list", layout === "list");
  pick("layoutGroup", layout);
  updateDot();
  save("view", layout);
}
$("layoutGroup").addEventListener("click", e => { if (valueOf(e)) setLayout(valueOf(e)); });

/* ---- menus and dialogs ---- */
const MENUS = { sortBtn: "sortMenu", filtersBtn: "filtersMenu" };
for (const [button, menu] of Object.entries(MENUS)) $(button).addEventListener("click", e => {
  e.stopPropagation();
  const open = !$(menu).classList.contains("open");
  closeMenus();
  toggleMenu($(menu), open);
});
$("settingsToggle").addEventListener("click", () => openOverlay($("settingsOverlay")));

let calSeed = "";                           // the calendar starts from the list's filters, then keeps its own
$("calBtn").addEventListener("click", () => {
  const seed = [state.tier, state.organizerTier, query()].join("|");
  if (seed !== calSeed) Object.assign(cal, { tier: state.tier ? [state.tier] : [], org: state.organizerTier ? [state.organizerTier] : [], q: query() });
  calSeed = seed;
  closeMenus();
  openCalendar();
});

document.addEventListener("click", e => { if (!e.target.closest(".panel")) closeMenus(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenus(); });

/* ---- one search, two boxes: the hero's, and the header's once that has scrolled away ---- */
function setSearch(text) {
  for (const box of [search, heroSearch]) if (box.value !== text) box.value = text;
  clearBtn.hidden = heroClearBtn.hidden = !text;
}
function applySearch() {
  if (waiting()) reset(true);
}
for (const box of [search, heroSearch]) {
  box.addEventListener("input", () => {
    setSearch(box.value);
    renderAll();
    toListTop();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applySearch, 300);
  });
  box.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    box.blur();                             // puts a phone's keyboard away
    toList();
  });
}
for (const [button, box] of [[clearBtn, search], [heroClearBtn, heroSearch]]) button.addEventListener("click", () => {
  setSearch("");
  renderAll();
  toListTop();
  applySearch();
  box.focus();
});

const phone = matchMedia("(max-width: 640px)");
function fitPlaceholders() {
  search.placeholder = heroSearch.placeholder = phone.matches ? "Search hackathons" : "Search by name, organizer, location or theme";
}
phone.addEventListener("change", fitPlaceholders);

/* ---- start ---- */
$("retry").addEventListener("click", loadMore);
fitPlaceholders();
for (const [id, key] of Object.entries(FILTERS)) pick(id, state[key]);
pick("sortMenu", state.sort);
setLayout(saved("view") === "list" ? "list" : "card");
restoreView();
loadMore();
fetchLastUpdated().then(({ scraped_at }) => {
  if (!scraped_at) return;
  const at = new Date(scraped_at);
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), date = at.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  $("updatedAt").textContent = "Updated " + (+startOfDay(at) === +TODAY ? time : date);
  $("updated").title = `Updated ${date}, ${time}`;
  $("updated").hidden = false;
}).catch(() => {});
