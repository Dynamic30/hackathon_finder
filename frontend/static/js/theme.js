/* On every page: light or dark, remembered. */
const root = document.documentElement;
const $ = id => document.getElementById(id);
const saved = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };

function setDark(on) {
  root.dataset.theme = on ? "dark" : "light";
  $("darkSwitch")?.classList.toggle("on", on);
  $("darkSwitch")?.setAttribute("aria-checked", on);
  save("theme", on ? "dark" : "light");
}
const toggleDark = () => setDark(root.dataset.theme !== "dark");

$("themeToggle").addEventListener("click", toggleDark);
$("darkSwitch")?.addEventListener("click", toggleDark);
addEventListener("pageshow", e => { if (e.persisted) setDark(saved("theme") === "dark"); });   // Back can show a page from before the switch
setDark(root.dataset.theme === "dark");
