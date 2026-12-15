"""
services/google_news_state.py
=============================
"Last scraped" time per Google News keyword, shared by every Google News run:
the manual Scraping-page run, the Teams scheduler and the Newsletter page's
"Generate Newsletters" button.

A run only collects articles published after the keyword's last successful
scrape, and never more than LOOKBACK_DAYS back (also the window for a keyword
that has never been scraped).

Stored as one user_preferences row per keyword ("gnews_last_scraped:<keyword>"),
so parallel runs for different keywords never overwrite each other.
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

logger = logging.getLogger("google_news_state")

LOOKBACK_DAYS = 5
_KEY_PREFIX = "gnews_last_scraped:"
_KEY_MAX = 100  # user_preferences.key is VARCHAR(100)


def _pref_key(keyword: str) -> str:
    kw = keyword.strip().lower()
    key = _KEY_PREFIX + kw
    if len(key) > _KEY_MAX:
        key = _KEY_PREFIX + "sha1:" + hashlib.sha1(kw.encode("utf-8")).hexdigest()
    return key


def parse_article_date(value) -> Optional[datetime]:
    """Parse the date formats Scrappa returns; None if missing or relative ("2 hours ago")."""
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    s = str(value).strip()
    for parse in (
        lambda t: datetime.fromisoformat(t.replace("Z", "+00:00")),
        lambda t: datetime.strptime(t, "%Y-%m-%d %H:%M:%S UTC"),
        lambda t: datetime.strptime(t, "%Y-%m-%d %H:%M:%S"),
    ):
        try:
            dt = parse(s)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except (ValueError, TypeError):
            continue
    return None


def get_cutoffs(db, keywords: Iterable[str], now: Optional[datetime] = None) -> dict[str, datetime]:
    """
    {keyword: oldest publish time to accept} — the keyword's last successful
    scrape, but never older than LOOKBACK_DAYS before now.
    """
    from db_models import UserPreferences

    now = now or datetime.now(tz=timezone.utc)
    floor = now - timedelta(days=LOOKBACK_DAYS)
    keywords = list(keywords)
    rows = {}
    try:
        keys = [_pref_key(k) for k in keywords]
        rows = {r.key: r.value for r in db.query(UserPreferences).filter(UserPreferences.key.in_(keys)).all()}
    except Exception as exc:
        logger.warning("Could not read Google News last-scraped times (using %d-day window): %s",
                       LOOKBACK_DAYS, exc)
        try:
            db.rollback()
        except Exception:
            pass

    cutoffs: dict[str, datetime] = {}
    for kw in keywords:
        last = parse_article_date(rows.get(_pref_key(kw)))
        cutoffs[kw] = max(last, floor) if last else floor
    return cutoffs


def mark_scraped(db, keywords: Iterable[str], when: datetime) -> None:
    """Record `when` (the run's start time) as the keywords' last successful scrape."""
    from db_models import UserPreferences

    value = when.astimezone(timezone.utc).isoformat()
    for kw in keywords:
        key = _pref_key(kw)
        try:
            row = db.query(UserPreferences).filter_by(key=key).first()
            if row:
                # Never move backwards (an older, slower run finishing late).
                prev = parse_article_date(row.value)
                if prev and prev >= when:
                    continue
                row.value = value
                row.updated_at = datetime.now(tz=timezone.utc)
            else:
                db.add(UserPreferences(key=key, value=value, updated_at=datetime.now(tz=timezone.utc)))
            db.commit()
        except Exception as exc:
            db.rollback()
            logger.warning("Could not save Google News last-scraped time for %r: %s", kw, exc)


def delivered_urls(db, now: Optional[datetime] = None) -> set[str]:
    """
    Links that were in a Teams card that actually reached Teams during the
    look-back window. Cards that failed to send (pending_approval with an error
    such as "Teams card was not delivered") are ignored, so their articles can
    be collected again by the next run. Older links need no check: the date
    cutoff already drops anything older than LOOKBACK_DAYS.
    """
    import json
    from db_models import NewsletterJob

    now = now or datetime.now(tz=timezone.utc)
    since = now - timedelta(days=LOOKBACK_DAYS + 1)
    found: set[str] = set()
    try:
        rows = (
            db.query(NewsletterJob.status, NewsletterJob.error, NewsletterJob.raw_articles_json)
            .filter(NewsletterJob.created_at >= since)
            .all()
        )
    except Exception as exc:
        logger.warning("Could not read earlier Teams cards for duplicate check: %s", exc)
        try:
            db.rollback()
        except Exception:
            pass
        return found

    for status, error, raw in rows:
        if status == "pending_approval" and error:
            continue   # never reached Teams
        try:
            for a in json.loads(raw or "[]"):
                url = a.get("google_news_url") or a.get("url") or ""
                if url:
                    found.add(url)
        except (ValueError, TypeError, AttributeError):
            continue
    return found
