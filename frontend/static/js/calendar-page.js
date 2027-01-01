/* The calendar page. Its filters live in the address, so a link opens the same calendar. */
document.head.append(Object.assign(document.createElement("style"), { textContent: CAL_CSS }));
readCalLink();
const shown = { months: MONTHS.map(monthKey), month: cal.month[0] || monthKey(MONTHS[0]), tier: cal.tier, q: cal.q, mode: cal.mode };
const full = new Map();                     // for the star buttons: each calendar item, as the whole hackathon
const starred = typeof Stars !== "undefined";
const forView = () => calFound({ month: [], tier: [], q: "" }, true).map(h => {   // the calendar filters priority and search itself
  const item = slim(h);
  if (starred) full.set(item.id = starId(h), h);
  return item;
});
let view;

function remember() {                       // chips and search on the page also count for the pop-up and the address
  Object.assign(cal, { tier: shown.tier, q: shown.q, mode: shown.mode });
  if (cal.month.length) cal.month = [shown.month];
  history.replaceState(null, "", calLink().replace("/calendar.html", ""));
  $("calDot").hidden = !cal.org.length && !cal.place.length;
}

function showCalendar() {
  if (!calReady) {
    const again = Object.assign(document.createElement("button"), { className: "btn", textContent: "Try again" }), text = document.createElement("p");
    text.textContent = "Couldn't load the calendar.";
    again.addEventListener("click", start);
    $("calendar").replaceChildren(text, again);
    return;
  }
  if (view) return view.update(forView());
  if (!cal.month.length) shown.month = shown.months.find(m => calFound({ month: [m] }).length) || shown.month;   // the first month with something in it
  view = calendarView($("calendar"), forView(), shown, remember, starred && { button: item => Stars.button(full.get(item.id)) });
}
const start = () => loadCalendar().then(showCalendar);

$("calBtn").addEventListener("click", openCalendar);
for (const id of ["calView", "calPreview"]) $(id).addEventListener("click", e => {   // already on the page: apply and close
  e.preventDefault();
  Object.assign(shown, { month: cal.month[0] || shown.month, tier: cal.tier, q: cal.q, mode: cal.mode });
  closeOverlay($("calOverlay"));
  showCalendar();
});
addEventListener("hashchange", () => {
  readCalLink();
  Object.assign(shown, { month: cal.month[0] || shown.month, tier: cal.tier, q: cal.q, mode: cal.mode });
  showCalendar();
});
start();
