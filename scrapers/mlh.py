import requests
import json
import re
import time
from urllib.parse import urljoin, urlparse
from datetime import datetime, timezone
now = datetime.now(timezone.utc)


# reads the season events page of mlh.com, the data sits in a json block inside the html.
# /events redirects to the current season, so the year never needs changing.
URL = "https://www.mlh.com/events"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; hackathon-listing-bot)"}
PAGE_JSON = re.compile(r'<script data-page="app" type="application/json">(.*?)</script>', re.S)

MODES = {"physical": "offline", "digital": "online", "hybrid_physical": "hybrid"}
COUNTRIES = {"IN": "India", "US": "United States", "CA": "Canada", "GB": "United Kingdom",
             "ES": "Spain", "FI": "Finland", "MX": "Mexico", "RO": "Romania"}


def parse_day(s):
    # mlh times are not reliable (local times saved as UTC), but the date is what its own page shows.
    # keep only the date, at midnight UTC, the same way devpost dates are stored.
    try:
        return datetime.strptime((s or "")[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def clean(s):
    # " Brooklyn", "Ottawa ", "Surat, Gujarat, India - 395007", "maharashtra" -> first part, tidy
    s = re.sub(r"\s+", " ", (s or "").split(",")[0]).strip()
    return (s.title() if s.islower() else s) or None


def per_card_strucure(r : dict) -> dict:
    v = r.get("venueAddress") or {}
    cf = r.get("customFields") or {}
    mode = MODES.get(r.get("formatType"), "unknown")
    online = mode == "online"
    start, end = parse_day(r.get("startsAt")), parse_day(r.get("endsAt"))
    slug = r["slug"]

    return {
    "source": "mlh",
    "source_id": slug,
    "source_url": f"https://www.mlh.com/events/{slug}",
    "scraped_at": now,

    "title": r["name"].strip(),
    "organizer": (r.get("organizationName") or "").strip() or None,
    "description": None,
    "description_format": None,

    "start_at": start,
    "end_at": end,
    "reg_start_at": None,               # mlh lists the event itself, no sign-up window
    "reg_end_at": None,
    "date_confidence": "parsed" if start else "none",

    "mode": mode,
    "city": None if online else clean(v.get("city")),
    "state": None if online else clean(v.get("state")),
    "country": None if online else COUNTRIES.get(v.get("country"), v.get("country")),
    "location_raw": "Online" if online else (r.get("location") or "").strip() or None,

    "prize_amount": None,               # prizes are on separate pages per event
    "prize_currency": None,
    "prize_is_total": None,

    "team_min": None,
    "team_max": None,
    "registrations": None,
    "is_paid": None,

    "tags": [str(t) for t in (cf.get("hackathon_focus") or []) + (cf.get("underserved_types") or [])],
    "image_url": r.get("logoUrl") or r.get("backgroundUrl"),

    "raw": r
    }


def mlh_page(url, params=None):
    for _ in range(4):                  # redirects are followed by hand, and only inside www.mlh.com
        link = urlparse(url)
        if link.scheme != "https" or link.hostname != "www.mlh.com":
            raise ValueError("not an mlh.com address: " + url)
        response = requests.get(url, params=params, headers=HEADERS, timeout=30, allow_redirects=False)
        if response.is_redirect:
            url, params = urljoin(url, response.headers["Location"]), None
            continue
        response.raise_for_status()
        return json.loads(PAGE_JSON.search(response.text).group(1))
    raise ValueError("too many redirects")


def mlh_data(india_only=True):
    # india_only: keep events in india and online ones, drop in-person events elsewhere
    page = mlh_page(URL)
    base = page["props"]["canonicalUrl"]
    rows = page["props"]["upcomingEvents"]

    for _ in range(9):                  # 24 events a page, about 3 pages today
        nxt = page["scrollProps"]["upcomingEvents"]["nextPage"]
        if not isinstance(nxt, int) or isinstance(nxt, bool):
            break                       # no next page (None), or a value we did not expect
        time.sleep(1)                   # be polite, one request a second
        page = mlh_page(base, {"upcoming_page": nxt})
        rows += page["props"]["upcomingEvents"]

    data = []
    for r in rows:
        try:
            item = per_card_strucure(r)
        except (KeyError, AttributeError, TypeError):
            continue                    # one broken event should not lose the rest
        if india_only and item["mode"] != "online" and item["country"] != "India":
            continue
        data.append(item)
    return data


if __name__ == "__main__":
    data = mlh_data()
    print(len(data))
    with open("tests/mlh_test_data.json",'w',encoding="utf-8") as file:
        json.dump(data,file,indent=2,default=str,ensure_ascii=False)
