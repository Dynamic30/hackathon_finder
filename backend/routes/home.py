from fastapi import APIRouter, Request, Depends, Query
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, load_only, defer
from schema import CARDS, PriorityCard
from dotenv import load_dotenv
from limits_decorator import cache, rate_limit
from typing import Annotated, Literal
from database import get_db
from model import Hackathon
from organizer_tiers import get_organizer_tier
from datetime import datetime, timezone, date, timedelta
from pydantic import BaseModel, RootModel
import requests

load_dotenv()
# from backend.db import
router = APIRouter()

FX_BASE = "INR"
FX_SYMBOLS = ["USD", "EUR", "GBP", "CAD", "AUD", "MXN"]

class FXQuote(BaseModel):
    date: date
    base: str
    quote: str
    rate: float

FXRates = RootModel[list[FXQuote]]

@cache(expire=86400)
async def rate_conversion():
    CURRENCY_TO_INR = {"INR": 1, "USD": 88, "EUR": 96, "GBP": 112, "CAD": 64, "AUD": 58, "MXN": 4.8}

    try:
        response = requests.get(
            "https://api.frankfurter.dev/v2/rates",
            params={"base": FX_BASE, "quotes": ",".join(FX_SYMBOLS)},
            timeout=5,
        )
        response.raise_for_status()
        quotes = FXRates.model_validate_json(response.text).root
        rates = {q.quote: round(1 / q.rate, 4) for q in quotes}
        rates["INR"] = 1
        return rates

    except Exception:
        return CURRENCY_TO_INR


def priority(all_hackathons, rates):

    scored_hackathons = []

    for hackathon in all_hackathons:
        # urgency: how close the registration deadline is (0-55)
        deadline = hackathon.reg_end_at or hackathon.end_at
        if deadline is None:
            urgency_score = 14
        else:
            if deadline.tzinfo is None:
                deadline = deadline.replace(tzinfo=timezone.utc)
            days_left = (deadline - datetime.now(timezone.utc)).days
            date_is_reliable = hackathon.date_confidence in ("exact", "parsed")
            if days_left < 0:
                urgency_score = 0
            elif days_left <= 3:
                urgency_score = 55 if date_is_reliable else 33
            elif days_left <= 7:
                urgency_score = 44
            elif days_left <= 14:
                urgency_score = 33
            elif days_left <= 30:
                urgency_score = 19
            else:
                urgency_score = 8

        # prize: cash value, normalized to INR so currencies compare (0-35)
        # unrecognized/missing currency -> 0, not 1: don't guess a real amount is INR
        prize_in_inr = (hackathon.prize_amount or 0) * rates.get(hackathon.prize_currency, 0)
        if prize_in_inr >= 500000:
            prize_score = 35
        elif prize_in_inr >= 100000:
            prize_score = 28
        elif prize_in_inr >= 25000:
            prize_score = 19
        elif prize_in_inr >= 5000:
            prize_score = 10
        elif prize_in_inr > 0:
            prize_score = 5
        else:
            prize_score = 0

        # popularity: how many have registered, used as a tiebreaker (0-10)
        registrations = hackathon.registrations or 0
        if registrations >= 5000:
            popularity_score = 10
        elif registrations >= 1000:
            popularity_score = 7
        elif registrations >= 200:
            popularity_score = 4
        elif registrations >= 20:
            popularity_score = 2
        else:
            popularity_score = 0

        organizer_tier, boost = get_organizer_tier(hackathon)
        total_score = urgency_score + prize_score + popularity_score + boost
        tier = "high" if total_score >= 60 else "medium" if total_score >= 35 else "low"

        hackathon.priority_score = total_score
        hackathon.priority_tier = tier
        hackathon.organizer_tier = organizer_tier
        scored_hackathons.append(hackathon)

    scored_hackathons.sort(key=lambda hackathon: hackathon.priority_score, reverse=True)
    return scored_hackathons


@router.get("/all_cards", response_model=list[CARDS])
@rate_limit()
@cache()
async def all_cards(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    sort_by: Literal["Prize", "Urgency", "Recent", "Priority"] = "Priority",
    tier: Literal["high", "medium", "low"] | None = None,
    organizer_tier: Literal["flagship", "major", "minor"] | None = None,
    status: Literal["active", "inactive", "all"] = "active",
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    q: str | None = Query(None, max_length=100),
):

    query = select(Hackathon).options(
        load_only(
            Hackathon.id, Hackathon.title, Hackathon.source, Hackathon.source_id, Hackathon.source_url,
            Hackathon.organizer, Hackathon.mode, Hackathon.tags, Hackathon.is_paid,
            Hackathon.team_min, Hackathon.team_max,
            Hackathon.city, Hackathon.state, Hackathon.country, Hackathon.location_raw,
            Hackathon.prize_amount, Hackathon.prize_currency,
            Hackathon.start_at, Hackathon.reg_end_at, Hackathon.end_at,
            Hackathon.date_confidence, Hackathon.registrations,
            Hackathon.is_active, Hackathon.scraped_at,
        )
    ).order_by(Hackathon.id)

    if status == "active":
        query = query.where(Hackathon.is_active)
    elif status == "inactive":
        query = query.where(~Hackathon.is_active)
    # "all" → no filter

    q = (q or "").replace("\x00", "").strip()
    fields = [Hackathon.title, Hackathon.organizer, Hackathon.city, Hackathon.state,
              Hackathon.country, Hackathon.location_raw, func.array_to_string(Hackathon.tags, " ")]
    for word in q.split()[:5]:                       # every word must appear in some field
        like = "%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(*(f.ilike(like, escape="\\") for f in fields)))

    all_hackathons = db.execute(query).scalars().all()
    rates = await rate_conversion()
    ranked = priority(all_hackathons, rates)

    if tier is not None:
        ranked = [hackathon for hackathon in ranked if hackathon.priority_tier == tier]

    if organizer_tier is not None:
        ranked = [hackathon for hackathon in ranked if hackathon.organizer_tier == organizer_tier]

    if sort_by == "Prize":
        ranked.sort(key=lambda hackathon: hackathon.prize_amount or 0, reverse=True)
    elif sort_by == "Urgency":
        ranked.sort(key=lambda hackathon: hackathon.reg_end_at or hackathon.end_at or datetime.max.replace(tzinfo=timezone.utc))
    elif sort_by == "Recent":
        ranked.sort(key=lambda hackathon: hackathon.scraped_at, reverse=True)

    page = ranked[skip : skip + limit]
    return [CARDS.model_validate(hackathon, from_attributes=True).model_dump(mode="json") for hackathon in page]

@router.get("/last_updated")
@rate_limit()
@cache()
async def last_updated(request: Request,db: Annotated[Session,Depends(get_db)]):
    ts = db.execute(select(func.max(Hackathon.scraped_at))).scalar()
    return {"scraped_at": ts.isoformat() if ts else None}

IST = timezone(timedelta(hours=5, minutes=30))


@router.get("/calendar", response_model=list[CARDS])
@rate_limit()
@cache(expire=3600)
async def get_calendar(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    month: date | None = Query(None, ge=date(2000, 1, 1), le=date(2100, 12, 31)),      # any day in that month, e.g. 2027-01-01
):
    day = month or datetime.now(IST)
    start = datetime(day.year, day.month, 1, tzinfo=IST)
    end = (start + timedelta(days=32)).replace(day=1)      # 1st of the next month
    closes = func.coalesce(Hackathon.reg_end_at, Hackathon.end_at)

    query = (
        select(Hackathon)
        .options(defer(Hackathon.description))
        .where(
            or_(Hackathon.is_active, closes <= datetime.now(timezone.utc)),   # open ones, plus those already over
            closes >= start, closes < end,
        )
    )
    hackathons = db.execute(query).scalars().all()
    ranked = priority(hackathons, await rate_conversion())
    return [CARDS.model_validate(h, from_attributes=True).model_dump(mode="json") for h in ranked]
