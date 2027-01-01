/* Dialogs, on the list page and the calendar page. */
const behind = document.querySelectorAll("header, main");
let opener;
function openOverlay(el) {                  // the page behind a dialog can't be reached with the keyboard
  opener = document.activeElement;
  behind.forEach(part => { part.inert = true; });
  el.classList.add("open");
  el.querySelector(".modal-close").focus();
}
function closeOverlay(el) {
  el.classList.remove("open");
  behind.forEach(part => { part.inert = false; });
  const back = opener?.isConnected ? opener : typeof starring !== "undefined" && starring ? document.getElementById("starsBtn") : null;   // the card may be gone if the Starred view redrew
  back?.focus({ preventScroll: true });
}
document.addEventListener("click", e => {
  const overlay = e.target.closest(".overlay");
  if (overlay && (e.target === overlay || e.target.closest(".modal-close"))) closeOverlay(overlay);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".overlay.open").forEach(closeOverlay);
});
