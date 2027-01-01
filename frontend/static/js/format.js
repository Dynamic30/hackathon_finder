const DAY = 86400000;
const SOURCES = { unstop: "Unstop", hackerearth: "HackerEarth", devfolio: "Devfolio", devpost: "Devpost", hack2skill: "Hack2Skill", mlh: "MLH" };
const CURRENCIES = { INR: "₹", USD: "$" };

const own = (table, key) => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);   // "constructor" is not a source

function sourceLabel(source) {
  return own(SOURCES, source) || source;
}

function httpUrl(url) {                     // "" for anything that isn't a web link
  try {
    const link = new URL(url);
    return /^https?:$/.test(link.protocol) && !link.username && !link.password ? link.href : "";
  } catch (e) {
    return "";
  }
}

function initial(title) {
  return title.normalize("NFKC").match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? "?";   // skips quotes and dots, turns 𝐔 into U
}

function formatPrize(amount, currency) {
  if (!amount) return "Not listed";
  const symbol = own(CURRENCIES, currency) ?? (currency ? currency + " " : "₹");
  const indian = !currency || currency === "INR";
  return symbol + amount.toLocaleString(indian ? "en-IN" : "en-US");
}

function formatLocation(h) {
  if (h.mode === "online") return "Online";
  const place = [...new Set([h.city, h.state])].filter(Boolean).join(", ") || h.country || shorten(h.location_raw || "", 40);
  if (h.mode === "hybrid") return place ? place + " + Online" : "Hybrid";
  return place || (h.mode === "offline" ? "In-person" : "Location not listed");
}

function formatTeam(min, max) {
  if (!min && !max) return "Any team size";
  if (min === 1 && (!max || max === 1)) return "Solo";
  if (min && max) return min === max ? `${max} members` : `${min} to ${max} members`;
  return max ? `Up to ${max} members` : `${min} or more members`;
}

/* When registration closes. Midnight UTC means the source only gave a date, so that whole day counts.
   Exactly 12:00 AM loses 1 ms, so it belongs to the day before. */
const closesAt = h => Date.parse(h.reg_end_at || h.end_at);
const hasTime = h => closesAt(h) % DAY !== 0;
function deadline(h) {
  const time = closesAt(h);
  if (isNaN(time)) return null;
  if (hasTime(h)) return new Date(+startOfDay(new Date(time)) === time ? time - 1 : time);
  const day = new Date(time);
  return new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1, 0, 0, 0, -1);
}

const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
function daysLeft(h) {                      // calendar days: 0 today, 1 tomorrow, -1 closed, null unknown
  const closes = deadline(h), now = new Date();
  if (!closes) return null;
  return closes < now ? -1 : Math.round((startOfDay(closes) - startOfDay(now)) / DAY);
}

function formatDate(date) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function shorten(text, max) {
  const chars = [...text];                  // by character, so an emoji is never cut in half
  return chars.length > max ? chars.slice(0, max - 1).join("").trimEnd() + "…" : text;
}

function plainText(text, format) {
  text = text.slice(0, 20000);
  const stripped = format === "html"
    ? new DOMParser().parseFromString(text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]*>/g, " "), "text/html").body.textContent
    : text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^#+\s*/gm, "").replace(/[*`]/g, "");
  return stripped.replace(/\s+/g, " ").trim();
}

const matches = (h, q) => {                 // same fields as the server's search
  const texts = [h.title, h.organizer, h.city, h.state, h.country, h.location_raw, ...h.tags].map(text => text?.toLowerCase());
  return q.split(/\s+/).every(word => !word || texts.some(text => text?.includes(word)));   // every word must appear somewhere
};
