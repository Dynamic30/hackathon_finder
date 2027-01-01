# Hackathon Finder — Scraper Priority

| Priority | Source      | Type       | Status | Method         | Notes |
|----------|-------------|-----------|--------|----------------|-------|
| 1        | Devpost     | Aggregator | ✅     | Json Response (API)       | Public JSON endpoints, easiest to pull, structured |
| 2        | Unstop      | Aggregator | ✅     | Json Response (API)    | No official API, largest India college base, scrape listing pages |
| 3        | Devfolio    | Aggregator | ✅     | Json Response (API) | Strong India + web3, check for API before scraping |
| 4        | Reddit      | Community  | ⬜     | Reddit API     | r/hackathon, r/developersIndia, r/csMajors — search/filter posts |
| 5        | Telegram    | Community  | ⬜     | Bot listener   | Join hackathon-alert channels via bot, parse messages, start with 1 |
| 6        | HackerEarth | Aggregator | ✅     | HTML scrape    | Hiring-focused hackathons + assessments, overlaps with corporate listings |
| 7        | Reskilll    | Aggregator | ⬜     | HTML scrape    | India-scale (92k+ regs), newer platform, verify site structure |
| 8        | Hack2Skill  | Aggregator | ✅     | HTML scrape    | India-focused, hosts many corporate hackathons (Google etc.) |
| 9        | GitHub lists| Curated    | ⬜     | Markdown parse | Curated repos (e.g. hackathons-tracker) — use to cross-check coverage, not a core source |
| 10       | MLH         | Aggregator | ✅     | JSON inside HTML | Global standard but mostly US/Europe, some India-relevant online events. Only India + online events are kept |
| 11       | DoraHacks   | Aggregator | ⬜     | API            | Web3/open-source niche, has API (BUIDL platform), low relevance for general use |
| 12       | Instagram   | Community  | ⬜     | Low priority   | College tech-fest pages, rate-limited/risky, skip for v1 |
| 13       | GDG (google deveoper group)| community | ⬜ | medium | google dev group hackathon, cna check in end |
| 14       |Individual plarforms (hackerRank, paypal, etc.) | independent (only 1-2 hacakthon per  month) | Aggregator | ⬜ | low 

## Status Legend
⬜ Not started · 🟨 In progress · ✅ Working · ⚠️ Broken

## v1 Scope
1. Devpost
2. Unstop
3. Devfolio
4. Reddit
5. Telegram (1 channel)

## Per-Scraper Detail
### Devpost
- **Status:** ⬜
- **Endpoint/URL:**
- **Fields extracted:**
- **Dedup key:**
- **Known issues:**

### MLH
- **Status:** ✅ (checked on 1 Jan 2027: 66 upcoming events, 9 in India, none online at that time)
- **Endpoint/URL:** `https://www.mlh.com/events` (redirects to the current season, e.g. `/seasons/2027/events`). The page has a `<script data-page="app" type="application/json">` block with `upcomingEvents`, 24 per page, next pages with `?upcoming_page=N`. About 3 requests, 1 second apart, generic User-Agent.
- **Fields extracted:** name, slug, start/end date, city/state/country, format (physical, digital, hybrid_physical), logo, focus tags. No prize, description, team size or registrations on the list page.
- **Dates:** MLH times are not reliable (local times saved as UTC), so only the date is kept, at midnight UTC, like Devpost. No registration dates.
- **Dedup key:** `source_id` = event slug, `source_url` = `https://www.mlh.com/events/<slug>`.
- **Region:** `mlh_data(india_only=True)` keeps India and online events. `india_only=False` keeps everything.
- **Rules check (1 Jan 2027):** robots.txt allows `/seasons/` and `/events/`, the sitemap lists them, and the Terms have no clause about scraping. They do say the content is copyrighted and may only be used for personal, non-commercial use, so we store facts only and link back to MLH.
- **Known issues:** 8 of the 9 India events were already in the db from Devfolio, Unstop or Devpost (no cross-source dedupe yet). `mlh.com/terms` should be re-read before the app is run commercially.

<!-- duplicate block per source -->

## Pipeline Notes
- Dedup: hash(name + date + org) — catches same hackathon posted on multiple sources
- Alert trigger: new listing / registration closes in 48h (separate, louder alert)
- DB:
- Last run:
