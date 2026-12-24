const header = document.querySelector("header"), hero = document.querySelector(".hero-wrap");
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;
function toggleMenu(menu, open) {
  menu.classList.toggle("open", open);
  menu.previousElementSibling.setAttribute("aria-expanded", open);
}
const closeMenus = () => document.querySelectorAll(".panel.open").forEach(menu => toggleMenu(menu, false));

/* Dock the header when the hero's search box goes under it. Watching that box,
   not the whole hero, means one search bar is on screen at every scroll position. */
let dockWatcher;
function watchDock() {
  dockWatcher?.disconnect();
  const h = header.offsetHeight;
  dockWatcher = new IntersectionObserver(([e]) => {
    header.classList.toggle("is-docked", !e.isIntersecting && e.boundingClientRect.top < h);
  }, { rootMargin: `-${h}px 0px 0px 0px` });
  dockWatcher.observe(document.querySelector(".hero-search"));
}
watchDock();
matchMedia("(max-width: 960px)").addEventListener("change", watchDock);

/* Two stops, hero and list. The page glides between them and never rests in between.
   In the list the hero is taken out of the page, so scrolling up ends at the first
   hackathon and a fresh scroll from there brings the hero back. CSS scroll-snap can't
   do this: Chrome springs back after one wheel notch and Firefox runs past the list. */
let view = "hero", gliding = false, tall = false, lastWheel = 0, lastDelta = 0, topSince = 0;
const now = () => performance.now();
const jump = y => scrollTo({ top: y, behavior: "instant" });
const heroHeight = () => hero.getBoundingClientRect().height;
const listTop = () => (view === "list" ? 0 : heroHeight());
const busy = () => gliding || tall || !!document.querySelector(".overlay.open");

function setView(next) {
  view = next;
  closeMenus();
  hero.hidden = next === "list";
  tall = next === "hero" && heroHeight() > innerHeight - header.offsetHeight + 2;   // hero doesn't fit the screen: scroll normally
  root.classList.toggle("is-locked", next === "hero" && !tall);
}
function openList() {
  setView("list");
  jump(0);
  topSince = now();
}

function glide(to, done) {
  const from = scrollY, start = now(), ms = REDUCED_MOTION ? 1 : 520;
  gliding = true;
  closeMenus();
  requestAnimationFrame(function step() {
    const p = Math.min(1, (now() - start) / ms);
    jump(from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step); else done();
  });
}
function toList() {
  if (gliding || view === "list") return;
  glide(heroHeight(), () => {
    const landed = now();
    (function settle() {                    // let the rest of the same swipe run out, so it doesn't carry on into the list
      const limit = Math.abs(lastDelta) > 30 ? 400 : 1500;   // a fading touchpad swipe gets longer than a wheel that is still being turned
      if (now() - lastWheel < 120 && now() - landed < limit) return setTimeout(settle, 30);
      gliding = false;
      setView("hero");                      // the screen may have changed size on the way
      if (!tall) openList();
    })();
  });
}
function toHero() {
  if (gliding) return;
  if (view === "list") {
    const y = scrollY;
    setView("hero");
    jump(heroHeight() + y);
  }
  glide(0, () => {
    gliding = false;
    setView("hero");
  });
}

/* only a scroll that starts after a short rest at the top counts as "scroll once more" */
const restingAtTop = () => scrollY < 1 && topSince && now() - topSince > 350;
addEventListener("scroll", () => {
  topSince = scrollY >= 1 ? 0 : topSince || now();
  if (scrollY > listTop() + 200) closeMenus();
}, { passive: true });
addEventListener("wheel", e => {
  const fresh = now() - lastWheel > 150;
  lastWheel = now();
  lastDelta = e.deltaY;
  if (busy() || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (view === "hero" && e.deltaY > 0) toList();
  if (view === "list" && e.deltaY < 0 && fresh && restingAtTop()) toHero();
}, { passive: true });

let touchY = null, touchFromTop = false;
addEventListener("touchstart", e => {
  touchY = e.touches.length > 1 || visualViewport.scale > 1.01 ? null : e.touches[0].clientY;   // not while pinching or zoomed in
  touchFromTop = restingAtTop();
}, { passive: true });
addEventListener("touchmove", e => {
  if (touchY === null || busy()) return;
  const up = touchY - e.touches[0].clientY;
  if (view === "hero" && up > 24) { touchY = null; toList(); }
  else if (view === "list" && touchFromTop && scrollY < 1 && up < -48) { touchY = null; toHero(); }
}, { passive: true });

addEventListener("keydown", e => {
  if (busy() || e.target.matches("input")) return;
  const space = e.key === " " && e.target === document.body;
  if (view === "hero" && (["ArrowDown", "PageDown", "End"].includes(e.key) || (space && !e.shiftKey))) { e.preventDefault(); toList(); }
  else if (view === "list" && scrollY < 1 && !e.repeat && (["ArrowUp", "PageUp", "Home"].includes(e.key) || (space && e.shiftKey))) { e.preventDefault(); toHero(); }
});

$("viewMoreBtn").addEventListener("click", toList);
$("browse").addEventListener("focusin", () => { if (!tall) toList(); });
document.querySelector(".brand").addEventListener("click", e => { e.preventDefault(); toHero(); });
function fitScreen() {                      // the screen changed size: stay on the hero, or at the same place in the list
  if (gliding) return;
  const past = header.offsetHeight - $("browse").getBoundingClientRect().top;   // how far into the list
  setView(view);
  if (view !== "hero" || tall || !scrollY) return;
  if (past < -heroHeight() / 2) return jump(0);
  openList();
  jump(Math.max(0, past));
}
addEventListener("resize", fitScreen);
visualViewport.addEventListener("resize", () => {   // pinched in: let a finger move around the hero
  const zoomed = visualViewport.scale > 1.01;
  if (zoomed === root.classList.contains("is-zoomed")) return;
  root.classList.toggle("is-zoomed", zoomed);
  if (!zoomed) fitScreen();
});

/* open on the list for "#browse", and after a reload or Back if that's where you were */
history.scrollRestoration = "manual";
addEventListener("pagehide", () => { try { sessionStorage.setItem("list-y", view === "list" || (tall && scrollY >= listTop()) ? scrollY - listTop() : ""); } catch (e) {} });
let returnTo = 0;
function restoreView() {
  let y = location.hash === "#browse" ? "0" : "";
  try { if (performance.getEntriesByType("navigation")[0].type !== "navigate") y = sessionStorage.getItem("list-y") ?? y; } catch (e) {}
  if (y === "") return setView("hero");
  openList();
  returnTo = +y;
}
function returnToPlace() {                  // once hackathons are in, if they reach that far and nobody has scrolled since
  if (returnTo && view === "list" && scrollY < 1 && returnTo <= root.scrollHeight - innerHeight) jump(returnTo);
  returnTo = 0;
}
