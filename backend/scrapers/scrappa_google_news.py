"""
scrapers/scrappa_google_news.py
================================
Google News scraper — powered by Scrappa.co

Pricing: SCRAPPA_COST_PER_1K_REQUESTS (default $0.30/1K) + 5% margin = $0.315/1K
API key: SCRAPPA_API_KEY in .env — free tier: 500 credits/month
Sign up: https://scrappa.co/dashboard/register

Keyword matching: all meaningful words (stop-words excluded) must appear
in the article title, snippet, or related story titles.

Webhook: articles are NOT saved to DB directly — they are sent to
Power Automate for approval. DB save happens after approval via
POST /webhook/google-news/response { "approved": true }.

Cost recording is intentionally NOT done here.
It is done in _run_scraper (main.py) AFTER this function returns,
using a clean DB transaction independent of the webhook flow.
"""

from __future__ import annotations

import logging
import os
import re
import time
from datetime import datetime, timezone
from typing import List

import requests

logger = logging.getLogger("scraper.google_news")

BASE_URL         = "https://scrappa.co/api/google/news"
MAX_PAGES        = 50
MAX_CONSEC_EMPTY = 3
PAGE_SIZE        = 25
MAX_PER_KEYWORD  = 25   # hard cap for every run: only the newest 25 articles of a keyword
DEFAULT_SORT     = 1    # 1 = latest
DEFAULT_COUNTRY  = ""   # worldwide
DEFAULT_LANGUAGE = "en"

STOP_WORDS = {
    "a","an","the","and","or","but","in","on","at","to","for","of",
    "with","by","from","is","are","was","were","be","been","being",
    "have","has","had","do","does","did","will","would","could",
    "should","may","might","it","its","this","that","these","those",
    "as","up","out","about",
}


def _get_api_key() -> str:
    key = os.environ.get("SCRAPPA_API_KEY", "").strip()
    if not key:
        raise RuntimeError(
            "SCRAPPA_API_KEY not set. Get a free key at https://scrappa.co/dashboard/register "
            "and add SCRAPPA_API_KEY=your_key to your .env file."
        )
    return key


def _build_query(keyword: str) -> tuple[str, list[str]]:
    raw        = re.findall(r"[a-zA-Z0-9']+", keyword.lower())
    meaningful = [w for w in raw if w not in STOP_WORDS] or raw
    return " ".join(meaningful), meaningful


def _all_words_present(keyword: str, *fields) -> bool:
    from scrapers.keyword_utils import fuzzy_match
    return fuzzy_match(keyword, *fields)


MAX_RATE_LIMIT_RETRIES = 3


class FatalScrappaError(RuntimeError):
    """Account-level failure (bad key, no credits, no access): every keyword would fail the same way."""


def _fetch_page(api_key: str, q: str, lang: str, country: str, page: int, sort: int,
                _attempt: int = 0) -> dict:
    headers = {"x-api-key": api_key}
    params  = {"q": q, "hl": lang, "page": page, "so": sort, "num": PAGE_SIZE}
    if country:
        params["gl"] = country

    try:
        resp = requests.get(BASE_URL, headers=headers, params=params, timeout=60)
    except requests.exceptions.ConnectionError as exc:
        raise RuntimeError(
            f"Server is on maintenance, Please try again later.|||Scrappa unreachable: {exc}"
        ) from exc
    except requests.exceptions.Timeout as exc:
        raise RuntimeError(
            f"Server is on maintenance, Please try again later.|||Scrappa timed out: {exc}"
        ) from exc

    if resp.status_code == 401:
        raise FatalScrappaError("Scrappa: Invalid API key — check SCRAPPA_API_KEY in .env")
    if resp.status_code == 402:
        raise FatalScrappaError("Scrappa: Out of credits — top up at scrappa.co/dashboard")
    if resp.status_code == 403:
        raise FatalScrappaError("Scrappa: Access denied (403) — your API key may lack required permissions")
    if resp.status_code == 429:
        if _attempt >= MAX_RATE_LIMIT_RETRIES:
            raise RuntimeError(f"Scrappa: still rate limited after {MAX_RATE_LIMIT_RETRIES} retries")
        logger.warning("Scrappa rate limited — waiting 20s (retry %d/%d)", _attempt + 1, MAX_RATE_LIMIT_RETRIES)
        time.sleep(20)
        return _fetch_page(api_key, q, lang, country, page, sort, _attempt + 1)
    if resp.status_code >= 500:
        raise RuntimeError(
            f"Server is on maintenance, Please try again later.|||Scrappa server error {resp.status_code}"
        )
    if resp.status_code == 404:
        raise RuntimeError("Scrappa: Endpoint not found (404) — the API URL may have changed")

    resp.raise_for_status()
    return resp.json()


def _normalise(raw: dict, global_pos: int, keyword: str, scraped_at: str) -> dict:
    source = raw.get("source") or {}
    if isinstance(source, str):
        source_name = source_title = source
    else:
        source_name  = source.get("name",  "")
        source_title = source.get("title", "")

    stories = []
    for s in (raw.get("stories") or []):
        s_src = s.get("source") or {}
        stories.append({
            "title":  s.get("title", ""),
            "url":    s.get("link", "") or s.get("url", ""),
            "source": s_src.get("name", "") if isinstance(s_src, dict) else str(s_src),
            "date":   s.get("iso_date", "") or s.get("date", ""),
        })

    url       = raw.get("link", "") or raw.get("url", "")
    snippet   = raw.get("snippet", "")
    thumbnail = raw.get("thumbnail", "")
    iso_date  = raw.get("iso_date", "") or raw.get("date", "")

    return {
        "position":        global_pos,
        "type":            raw.get("type", "article"),
        "title":           raw.get("title", ""),
        "url":             url,
        "google_news_url": url,       # db_writer reads this first
        "snippet":         snippet,
        "description":     snippet,   # db_writer alias
        "source_name":     source_name,
        "source_title":    source_title,
        "date":            raw.get("date", ""),
        "iso_date":        iso_date,
        "published_at":    iso_date,  # db_writer alias
        "thumbnail":       thumbnail,
        "thumbnail_small": raw.get("thumbnail_small", ""),
        "image_url":       thumbnail, # db_writer alias
        "related_stories": stories,
        "related_count":   len(stories),
        "search_query":    keyword,   # db_writer field
        "keyword":         keyword,   # explicit keyword for Adaptive Card grouping
        "scraped_at":      scraped_at,
    }


def _scrape_keyword(
    api_key:    str,
    keyword:    str,
    max_r:      int | None,
    lang:       str,
    country:    str,
    sort:       int,
    scraped_at: str,
    cutoff:     datetime | None = None,
    skip_urls:  set | None = None,
) -> tuple[list, int]:
    """
    skip_urls: links to ignore (already sent to Teams, or already collected for
    another keyword). Skipped here rather than afterwards so they don't use up
    the keyword's max_r places.

    cutoff: only articles published at/after this time are kept (the keyword's
    last scrape, see services/google_news_state). Results come newest first,
    so paging stops at the first page whose dated articles are all older.
    """
    from services.google_news_state import parse_article_date

    api_q, _ = _build_query(keyword)
    logger.info("Scrappa query: %r | fuzzy keyword: %s | since: %s",
                api_q, keyword, cutoff.isoformat() if cutoff else "-")

    # max_r None = no limit: keep paging until Google News runs out of results
    # (empty pages, or pages with nothing new). MAX_PAGES is only a safety stop.
    def _full() -> bool:
        return max_r is not None and len(collected) >= max_r

    collected        = []
    page             = 1
    n_requests       = 0
    global_pos       = 0
    consecutive_zero = 0
    seen_raw: set[str] = set()   # links already returned for this keyword
    taken: set[str]    = set(skip_urls or ())   # links that must not be collected (again)
    skipped          = 0

    while not _full() and page <= MAX_PAGES:
        logger.info("  Fetching page %d …", page)
        data        = _fetch_page(api_key, api_q, lang, country, page, sort)
        n_requests += 1

        articles = data.get("news_results") or []
        if not articles:
            consecutive_zero += 1
            if consecutive_zero >= MAX_CONSEC_EMPTY:
                logger.info("  %d consecutive empty pages — stopping.", MAX_CONSEC_EMPTY)
                break
            page += 1
            time.sleep(0.5)
            continue
        else:
            consecutive_zero = 0

        # Past the last real page Google News can repeat earlier results; a page
        # with no unseen link means there is nothing more to collect.
        page_links = {(a.get("link") or a.get("url") or a.get("title") or "") for a in articles}
        unseen = page_links - seen_raw
        seen_raw |= page_links
        if not unseen:
            logger.info("  Page %d only repeats earlier results — stopping.", page)
            break

        new_count = 0
        dated = older = 0
        for raw in articles:
            global_pos  += 1
            if cutoff is not None:
                published = (parse_article_date(raw.get("iso_date"))
                             or parse_article_date(raw.get("published_at"))
                             or parse_article_date(raw.get("date")))
                if published is not None:
                    dated += 1
                    if published < cutoff:
                        older += 1
                        continue   # published before the last scrape
            stories_text = " ".join(s.get("title", "") for s in (raw.get("stories") or []))
            if _all_words_present(keyword, raw.get("title", ""), raw.get("snippet", ""), stories_text):
                url = raw.get("link") or raw.get("url") or ""
                if url:
                    if url in taken:
                        skipped += 1
                        continue
                    taken.add(url)
                collected.append(_normalise(raw, global_pos, keyword, scraped_at))
                new_count += 1
                if _full():
                    break

        logger.info(
            "  Page %d: %d raw → +%d matched | total %d / %s",
            page, len(articles), new_count, len(collected),
            max_r if max_r is not None else "no limit",
        )

        if _full():
            break

        if cutoff is not None and dated and older == dated:
            logger.info("  Page %d: every article is older than the last scrape (%s) — stopping.",
                        page, cutoff.isoformat())
            break

        page += 1
        time.sleep(0.5)

    if skipped:
        logger.info("  %r: skipped %d article(s) already sent to Teams or already collected",
                    keyword, skipped)
    return collected, n_requests


def run_google_news(keywords: List[str], max_results: int | None = 50,
                    task_id: str = "", db=None, batch_id: str | None = None) -> dict:
    """
    Entry point called by _run_scraper in main.py.
    Same interface as the old apify_google_news.run_google_news,
    extended with max_results: article budget for the whole run, shared equally
    between the keywords. No keyword ever gets more than MAX_PER_KEYWORD
    (None = MAX_PER_KEYWORD for each).
    """
    api_key    = _get_api_key()
    run_started = datetime.now(tz=timezone.utc)
    scraped_at = run_started.isoformat()

    lang    = DEFAULT_LANGUAGE
    country = DEFAULT_COUNTRY
    sort    = DEFAULT_SORT

    # De-duplicate keywords case-insensitively, keeping the first spelling.
    unique_kws: list[str] = []
    seen_kw: set[str] = set()
    for kw in keywords:
        k = (kw or "").strip()
        if k and k.lower() not in seen_kw:
            seen_kw.add(k.lower())
            unique_kws.append(k)
    keywords = unique_kws
    if not keywords:
        raise RuntimeError("Google News: no keywords to search")

    # Ceil (not floor) so every keyword gets a fair share of max_results.
    per_kw = MAX_PER_KEYWORD
    if max_results is not None:
        per_kw = min(per_kw, max(1, -(-max_results // len(keywords))))

    # "Last scraped" date per keyword, shared by the manual run, the Teams
    # scheduler and the Generate Newsletters button. Needs the DB; without it
    # nothing is filtered.
    cutoffs: dict = {}
    if db is not None:
        from services.google_news_state import get_cutoffs
        cutoffs = get_cutoffs(db, keywords, now=run_started)
        for k, c in cutoffs.items():
            logger.info("Google News: %r — only articles published since %s", k, c.isoformat())

    # Links already delivered to Teams by an earlier run (failed cards excluded).
    delivered: set = set()
    if db is not None:
        from services.google_news_state import delivered_urls
        delivered = delivered_urls(db, now=run_started)

    all_articles:  list = []
    total_requests: int = 0
    seen_urls:      set = set()
    # Per-keyword outcome, so a keyword that silently returned nothing is visible
    # in logs, the task result and the Teams card instead of just disappearing.
    keyword_stats:  dict[str, int] = {}
    keyword_errors: dict[str, str] = {}

    for i, kw in enumerate(keywords):
        logger.info("Google News [Scrappa]: keyword %d/%d=%r max=%d", i + 1, len(keywords), kw, per_kw)
        try:
            articles, reqs = _scrape_keyword(
                api_key, kw, per_kw, lang, country, sort, scraped_at,
                cutoff=cutoffs.get(kw),
                # Links an earlier run delivered to Teams (e.g. a story Google
                # re-dates), and links another keyword of this run already has.
                skip_urls=delivered | seen_urls,
            )
        except FatalScrappaError as exc:
            # Every remaining keyword would fail identically — stop, but keep
            # what was already collected instead of throwing it all away.
            logger.error("Google News: fatal Scrappa error on %r — stopping: %s", kw, exc)
            for rest in keywords[i:]:
                keyword_errors[rest] = str(exc)
                keyword_stats[rest] = 0
            break
        except Exception as exc:
            # One keyword failing must not cancel the other keywords.
            logger.error("Google News: keyword %r failed, continuing: %s", kw, exc)
            keyword_errors[kw] = str(exc).split("|||")[0]
            keyword_stats[kw] = 0
            continue

        total_requests += reqs

        all_articles.extend(articles)
        seen_urls.update(a["url"] for a in articles if a.get("url"))
        keyword_stats[kw] = len(articles)

    empty_kws = [k for k, n in keyword_stats.items() if n == 0 and k not in keyword_errors]
    logger.info(
        "Google News [Scrappa]: %d articles from %d API requests | %d/%d keywords with results"
        " | no results: %s | errors: %s",
        len(all_articles), total_requests,
        sum(1 for n in keyword_stats.values() if n > 0), len(keywords),
        empty_kws or "-", list(keyword_errors) or "-",
    )

    # Nothing collected and at least one keyword errored → surface the error
    # instead of reporting a misleading "0 articles found".
    if not all_articles and keyword_errors:
        raise RuntimeError(next(iter(keyword_errors.values())))

    payload = {
        "keywords":         keywords,
        "scraped_at":       scraped_at,
        "total_articles":   len(all_articles),
        "articles":         all_articles,
        "keyword_stats":    keyword_stats,
        "keyword_errors":   keyword_errors,
        "keyword_since":    {k: c.isoformat() for k, c in cutoffs.items()},
        "batch_id":         batch_id,
        "_scrappa_run_stats": {
            "requests_made":  total_requests,
            "articles_found": len(all_articles),
        },
    }

    # ── Send to webhook for approval ──────────────────────────────────────────
    # Articles are NOT saved to DB here — saved after approval via webhook.
    if db is not None and all_articles:
        try:
            from newsletter_service import send_to_webhook
            keyword_str = ", ".join(keywords)
            job = send_to_webhook(db, task_id, keyword_str, all_articles,
                                  keyword_stats=keyword_stats, keyword_errors=keyword_errors,
                                  batch_id=batch_id)
            payload["newsletter_job_id"]  = job.get("job_id")
            payload["webhook_status"]     = job.get("status")
            payload["newsletters_created"] = job.get("newsletters_created", 0)
            payload["teams_sent"]         = job.get("teams_sent", False)
            payload["newsletter_job_ids"] = job.get("job_ids", [])
            payload["card_parts"]         = job.get("card_parts", 1)
            payload["card_parts_sent"]    = job.get("card_parts_sent", 0)
            if payload["card_parts_sent"] < payload["card_parts"]:
                payload["webhook_error"] = (
                    f"Only {payload['card_parts_sent']} of {payload['card_parts']} Teams cards were "
                    "delivered — check WEBHOOK_URL / Power Automate run history."
                )
            logger.info(
                "Google News: webhook triggered — job_id=%s status=%s newsletters=%d",
                job.get("job_id"), job.get("status"), payload["newsletters_created"],
            )
        except Exception as exc:
            logger.error("Google News: webhook trigger failed: %s", exc)
            payload["webhook_error"] = str(exc)
    elif not all_articles:
        logger.warning("Google News: no articles returned — skipping webhook")
    else:
        logger.warning("Google News: no DB session — skipping webhook")

    # Move each keyword's "last scraped" time to this run's start — only when
    # nothing was lost: no new articles, or every Teams card was delivered.
    # Keywords that errored keep their old time, so the next run retries them.
    if db is not None and (not all_articles or payload.get("teams_sent")):
        from services.google_news_state import mark_scraped
        done = [k for k in keywords if k not in keyword_errors]
        mark_scraped(db, done, run_started)
        logger.info("Google News: last-scraped time set to %s for %d keyword(s)",
                    scraped_at, len(done))
    elif db is not None:
        logger.warning("Google News: Teams delivery incomplete — last-scraped times NOT moved, "
                       "the next run will look at the same period again")

    return payload
