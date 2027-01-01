/* The Starred tab on the list page: shows the saved cards instead of the paged list. Sort and Filters don't apply to it, so they dim. */
const starsReady = typeof Stars !== "undefined", starsBtn = $("starsBtn"), starList = $("starList"), starStatus = $("starStatus");
const starDimmed = document.querySelectorAll(".controls :is(.sort-wrap, .filters-wrap)");
let starring = false, starFrom = 0;

const starClosed = h => daysLeft(h) < 0 || h.is_active === false;

function starOrder(a, b) {                  // still open first, soonest first; then the closed ones, latest first
  const time = h => +deadline(h) || Infinity;
  return starClosed(a) - starClosed(b) || (starClosed(a) ? time(b) - time(a) : time(a) - time(b));
}

function starCard(h) {
  const card = buildCard(h), when = deadline(h);
  if (starClosed(h)) {                      // closed, or taken off the site: kept, greyed, with its date
    card.classList.add("gone");
    card.querySelector(".card-tags").prepend(chip(daysLeft(h) < 0 ? "Closed " + formatDate(when) : "Closed", "tag when"));
  }
  return card;
}

function drawStars() {
  const all = Stars.all(), shown = all.filter(h => matches(h, query())).sort(starOrder);
  starList.replaceChildren(...shown.map(starCard));
  $("starText").textContent = shown.length ? "" : all.length ? "No starred hackathons match this search." : "Nothing starred yet. Tap the star on a hackathon to keep it here.";
  $("starLive").textContent = shown.length ? `Showing ${shown.length} starred ${shown.length === 1 ? "hackathon" : "hackathons"}` : $("starText").textContent;   // a screen reader says the result
  starStatus.hidden = !!shown.length;
}

function countStars() {
  const n = Stars.all().length;
  $("starCount").textContent = n || "";
  starsBtn.setAttribute("aria-label", n ? `Starred hackathons, ${n}` : "Starred hackathons");
}

function showStars(on, keepPlace = true) {
  if (!starsReady || on === starring) return;
  starring = on;
  closeMenus();
  if (on) starFrom = scrollY;
  $("browse").classList.toggle("starring", on);
  if (on) for (const tab of $("tabs").children) {
    tab.classList.toggle("active", tab === starsBtn);
    tab.setAttribute("aria-pressed", tab === starsBtn);
  } else pick("tabs", state.tier);
  document.querySelector(".controls").classList.toggle("is-starred", on);
  starDimmed.forEach(part => { part.inert = on; });
  starList.hidden = !on;
  starList.classList.toggle("mode-list", list.classList.contains("mode-list"));
  starStatus.hidden = true;
  $("starLive").textContent = "";
  if (on) {
    drawStars();
    toListTop();
  } else {
    starList.replaceChildren();
    if (keepPlace) jump(starFrom);
  }
}

$("tabs").addEventListener("click", e => {
  const tab = e.target.closest("button");
  if (tab === starsBtn) showStars(!starring);
  else if (tab && starring) showStars(false, false);   // another tab: its own list comes back
});
for (const id of ["search", "heroSearch"]) $(id).addEventListener("input", () => { if (starring) drawStars(); });
for (const id of ["clearBtn", "heroClearBtn"]) $(id).addEventListener("click", () => { if (starring) drawStars(); });
const showNote = () => { $("starNote").hidden = !Stars.broken; };   // on the list too: a star there would be lost on reload
document.addEventListener("starschange", e => {
  countStars();
  showNote();
  if (starring && e.detail?.external) drawStars();
});
if (starsReady) {
  countStars();
  showNote();
} else starsBtn.hidden = true;
