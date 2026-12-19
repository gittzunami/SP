"""api/routers/newsletter.py — Newsletter approval workflow and webhook endpoints."""

from __future__ import annotations

import logging
import json
import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi import Path as FPath
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db

logger = logging.getLogger("newsletter")
router = APIRouter(tags=["Newsletter"])


@router.post("/api/webhook/google-news/response", tags=["Webhooks"])
async def webhook_google_news_response_json(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Receives Adaptive Card submissions from Power Automate.
    Supports both:
      1. Initial article batch approval: { "action": "approve", "job_id": "...", "selected_0": "true", ... }
      2. Direct newsletter action: { "action": "newsletter_draft" | "newsletter_send", "newsletter_id": 123 }
    """
    try:
        body = await request.json()
    except Exception:
        body = {}

    from newsletter_service import handle_teams_submission

    action = body.get("action") or request.query_params.get("action", "")
    job_id = body.get("job_id") or request.query_params.get("job_id", "")
    newsletter_id = body.get("newsletter_id") or request.query_params.get("newsletter_id")

    if not job_id and not newsletter_id:
        raise HTTPException(status_code=400, detail="job_id or newsletter_id is required")

    payload = {**body}
    if action:
        payload["action"] = action
    if job_id:
        payload["job_id"] = job_id
    if newsletter_id:
        payload["newsletter_id"] = newsletter_id

    try:
        result = handle_teams_submission(db, payload)
        if result.get("status") == "error":
            raise HTTPException(status_code=400, detail=result)
        return {"status": "ok", **result}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        logger.exception("Webhook submission processing failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/api/webhook/newsletter/action", tags=["Webhooks"])
async def webhook_newsletter_action(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Dedicated endpoint for Microsoft Teams generated newsletter card actions:
    Payload: { "action": "newsletter_draft" | "newsletter_send", "newsletter_id": 123 }
    """
    try:
        body = await request.json()
    except Exception:
        body = {}

    from newsletter_service import handle_teams_submission

    action = body.get("action") or request.query_params.get("action", "")
    newsletter_id = body.get("newsletter_id") or request.query_params.get("newsletter_id")

    if not newsletter_id:
        raise HTTPException(status_code=400, detail="newsletter_id is required")

    try:
        result = handle_teams_submission(db, {**body, "action": action, "newsletter_id": newsletter_id})
        if result.get("status") == "error":
            raise HTTPException(status_code=400, detail=result)
        return {"status": "ok", **result}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        logger.exception("Newsletter webhook action failed: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))



@router.post("/webhook/google-news/response", tags=["Newsletter"])
def webhook_google_news_response_legacy(
    job_id: str = None,
    action: str = None,
    body: Dict[str, Any] = None,
    db: Session = Depends(get_db),
):
    from newsletter_service import process_webhook_response

    if action:
        if not job_id:
            raise HTTPException(400, "job_id is required")
        approved = action == "approve"
        reason   = "Approved via Teams" if approved else "Rejected via Teams"
    else:
        if body is None:
            raise HTTPException(400, "Request body is required")
        job_id   = body.get("job_id", "").strip()
        approved = bool(body.get("approved", False))
        reason   = body.get("reason", "")

    if not job_id:
        raise HTTPException(400, "job_id is required")

    try:
        return process_webhook_response(db, job_id, approved, reason)
    except ValueError as e:
        raise HTTPException(404, str(e))
    except RuntimeError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        logger.exception("Webhook response processing failed: %s", e)
        raise HTTPException(500, f"Processing failed: {e}")


@router.get("/api/newsletter/jobs")
def get_newsletter_jobs(db: Session = Depends(get_db)):
    from newsletter_service import get_all_jobs
    return {"jobs": get_all_jobs(db)}


@router.post("/api/newsletter/jobs/{job_id}/retry")
def retry_newsletter_job(job_id: str = FPath(...), db: Session = Depends(get_db)):
    """Re-runs newsletter generation for a failed job using its saved article selection."""
    from newsletter_service import process_webhook_response
    try:
        return process_webhook_response(db, job_id, approved=True, reason="Retry")
    except ValueError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        logger.exception("Retry of job %s failed: %s", job_id, e)
        raise HTTPException(500, f"Retry failed: {e}")


@router.get("/api/newsletter/pending")
def get_pending_newsletter_jobs(db: Session = Depends(get_db)):
    from newsletter_service import get_pending_jobs
    return {"jobs": get_pending_jobs(db)}


@router.get("/api/newsletters")
def get_newsletters(db: Session = Depends(get_db)):
    from newsletter_service import get_all_newsletters
    return {"newsletters": get_all_newsletters(db)}


@router.get("/api/newsletters/{newsletter_id}")
def get_newsletter(newsletter_id: int = FPath(...), db: Session = Depends(get_db)):
    from newsletter_service import get_newsletter_by_id
    nl = get_newsletter_by_id(db, newsletter_id)
    if not nl:
        raise HTTPException(404, f"Newsletter {newsletter_id} not found")
    return nl


@router.get("/api/newsletters/{newsletter_id}/preview", response_class=HTMLResponse, tags=["Newsletter"])
def preview_newsletter_html(
    newsletter_id: int = FPath(...),
    db: Session = Depends(get_db),
):
    """
    Renders and serves the complete, standalone HTML email for in-browser preview.
    Does not require frontend React bundle — opens directly as an HTML document.
    """
    import json
    from db_models import GeneratedNewsletter
    from services.mailchimp_service import (
        get_audience_preview_details,
        render_newsletter_html,
        render_preview_merge_tags,
    )

    nl = db.query(GeneratedNewsletter).filter(GeneratedNewsletter.id == newsletter_id).first()
    if not nl:
        raise HTTPException(404, f"Newsletter {newsletter_id} not found")

    try:
        content_dict = json.loads(nl.content_json or "{}")
    except Exception:
        content_dict = {}

    rendered = render_newsletter_html({
        "title": nl.title or "TrendSense Newsletter",
        "content": content_dict,
    })

    # Mailchimp resolves these tags only inside campaigns; resolve them explicitly for browser previews.
    from core.config import settings
    audience_details = get_audience_preview_details(
        audience_id=os.environ.get("MAILCHIMP_AUDIENCE_ID", ""),
        api_key=settings.MAILCHIMP_API_KEY,
        server_prefix=settings.MAILCHIMP_SERVER_PREFIX,
    )
    preview_snippet = str(content_dict.get("preview_text") or content_dict.get("hook_paragraph") or "")[:120].strip()
    rendered = render_preview_merge_tags(
        rendered,
        audience_details=audience_details,
        subject=nl.title or "Industry Watch Newsletter",
        preview_text=preview_snippet,
    )

    return HTMLResponse(content=rendered, status_code=200)


@router.delete("/api/newsletters/{newsletter_id}")
def delete_newsletter(newsletter_id: int = FPath(...), db: Session = Depends(get_db)):
    from db_models import GeneratedNewsletter
    nl = db.query(GeneratedNewsletter).filter(GeneratedNewsletter.id == newsletter_id).first()
    if not nl:
        raise HTTPException(404, f"Newsletter {newsletter_id} not found")
    db.delete(nl)
    db.commit()
    return {"deleted": newsletter_id}


@router.put("/api/newsletters/{newsletter_id}", tags=["Newsletter"])
async def update_newsletter(
    request: Request,
    newsletter_id: int = FPath(...),
    db: Session = Depends(get_db),
):
    """Updates newsletter title and content JSON in the database (locked if already sent)."""
    import json
    from db_models import GeneratedNewsletter
    from newsletter_service import _newsletter_dict

    nl = db.query(GeneratedNewsletter).filter(GeneratedNewsletter.id == newsletter_id).first()
    if not nl:
        raise HTTPException(404, f"Newsletter {newsletter_id} not found")

    if nl.mailchimp_status == "sent":
        raise HTTPException(
            status_code=409,
            detail=f"Newsletter #{newsletter_id} was already sent via Mailchimp on {nl.mailchimp_sent_at} and is locked from editing."
        )

    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "Invalid JSON body")

    if "title" in body and body["title"]:
        nl.title = str(body["title"]).strip()

    if "content" in body:
        nl.content_json = json.dumps(body["content"])
    elif "content_json" in body:
        if isinstance(body["content_json"], dict):
            nl.content_json = json.dumps(body["content_json"])
        else:
            nl.content_json = str(body["content_json"])

    try:
        db.commit()
        db.refresh(nl)
        return {"status": "ok", "newsletter": _newsletter_dict(nl)}
    except Exception as exc:
        db.rollback()
        logger.exception("Failed to update newsletter %d: %s", newsletter_id, exc)
        raise HTTPException(500, f"Database error updating newsletter: {exc}")


# ── Mailchimp Campaign & Integration Endpoints ────────────────────────────────


@router.get("/api/mailchimp/config", tags=["Mailchimp"])
def get_mailchimp_config(db: Session = Depends(get_db)):
    """Returns whether Mailchimp is configured in .env and database-configured audiences."""
    from services.mailchimp_service import get_mailchimp_credentials
    from core.config import settings
    from db_models import UserPreferences
    import json

    key, prefix = get_mailchimp_credentials()

    pref_row = db.query(UserPreferences).filter_by(key="mailchimp_custom_audiences").first()
    custom_audiences = []
    if pref_row and pref_row.value:
        try:
            custom_audiences = json.loads(pref_row.value)
        except Exception:
            pass

    return {
        "configured": bool(key),
        "server_prefix": prefix if key else None,
        "default_from_name": getattr(settings, "MAILCHIMP_FROM_NAME", "") or "TrendSense Newsletter",
        "default_from_email": getattr(settings, "MAILCHIMP_FROM_EMAIL", "") or None,
        "custom_audiences": custom_audiences,
    }


@router.post("/api/mailchimp/test", tags=["Mailchimp"])
def test_mailchimp_connection():
    """Test ping connection with Mailchimp using configured API key."""
    from services.mailchimp_service import ping_connection
    res = ping_connection()
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error", "Connection failed"))
    return res


@router.get("/api/mailchimp/audiences", tags=["Mailchimp"])
def get_mailchimp_audiences():
    """List available subscriber audiences from Mailchimp."""
    from services.mailchimp_service import get_audiences
    try:
        audiences = get_audiences()
        return {"audiences": audiences}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/api/mailchimp/audiences/{audience_id}/members", tags=["Mailchimp"])
def get_mailchimp_audience_members(
    audience_id: str,
    status: Optional[str] = None,
    count: int = 50,
    offset: int = 0,
):
    """List subscriber members/contacts belonging to an audience list."""
    from services.mailchimp_service import get_audience_members
    try:
        data = get_audience_members(
            audience_id=audience_id,
            status=status,
            count=count,
            offset=offset,
        )
        return data
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to fetch audience members for %s: %s", audience_id, exc)
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/api/newsletters/{newsletter_id}/mailchimp/send", tags=["Mailchimp"])
async def send_newsletter_via_mailchimp(
    request: Request,
    newsletter_id: int = FPath(...),
    db: Session = Depends(get_db),
):
    """Create and immediately dispatch a Mailchimp regular campaign for this newsletter."""
    from services.mailchimp_service import create_and_send_campaign
    try:
        body = await request.json()
    except Exception:
        body = {}

    try:
        result = create_and_send_campaign(
            db=db,
            newsletter_id=newsletter_id,
            audience_id=body.get("audience_id"),
            audience_ids=body.get("audience_ids"),
            subject=body.get("subject"),
            preview_text=body.get("preview_text"),
            from_name=body.get("from_name"),
            from_email=body.get("from_email"),
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to send Mailchimp campaign: %s", exc)
        raise HTTPException(status_code=500, detail=f"Mailchimp send failed: {exc}")


@router.post("/api/newsletters/{newsletter_id}/mailchimp/schedule", tags=["Mailchimp"])
async def schedule_newsletter_via_mailchimp(
    request: Request,
    newsletter_id: int = FPath(...),
    db: Session = Depends(get_db),
):
    """Create and schedule a Mailchimp campaign for a future UTC timestamp."""
    from services.mailchimp_service import create_and_send_campaign
    try:
        body = await request.json()
    except Exception:
        body = {}

    schedule_time = body.get("schedule_time")
    if not schedule_time:
        raise HTTPException(status_code=400, detail="schedule_time (ISO 8601 UTC timestamp) is required")

    try:
        result = create_and_send_campaign(
            db=db,
            newsletter_id=newsletter_id,
            audience_id=body.get("audience_id"),
            audience_ids=body.get("audience_ids"),
            subject=body.get("subject"),
            preview_text=body.get("preview_text"),
            from_name=body.get("from_name"),
            from_email=body.get("from_email"),
            schedule_time_iso=schedule_time,
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to schedule Mailchimp campaign: %s", exc)
        raise HTTPException(status_code=500, detail=f"Mailchimp schedule failed: {exc}")


@router.post("/api/newsletters/{newsletter_id}/mailchimp/draft", tags=["Mailchimp"])
async def draft_newsletter_via_mailchimp(
    request: Request,
    newsletter_id: int = FPath(...),
    db: Session = Depends(get_db),
):
    """Create and save a Mailchimp campaign draft without sending."""
    from services.mailchimp_service import create_and_send_campaign
    try:
        body = await request.json()
    except Exception:
        body = {}

    try:
        result = create_and_send_campaign(
            db=db,
            newsletter_id=newsletter_id,
            audience_id=body.get("audience_id"),
            audience_ids=body.get("audience_ids"),
            subject=body.get("subject"),
            preview_text=body.get("preview_text"),
            from_name=body.get("from_name"),
            from_email=body.get("from_email"),
            draft_only=True,
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to create Mailchimp draft: %s", exc)
        raise HTTPException(status_code=500, detail=f"Mailchimp draft creation failed: {exc}")


@router.get("/api/newsletters/{newsletter_id}/mailchimp/report", tags=["Mailchimp"])
def get_newsletter_mailchimp_report(
    newsletter_id: int = FPath(...),

    db: Session = Depends(get_db),
):
    """Get live open and click analytics for a sent Mailchimp campaign."""
    from db_models import GeneratedNewsletter
    from services.mailchimp_service import get_campaign_report

    nl = db.query(GeneratedNewsletter).filter_by(id=newsletter_id).first()
    if not nl:
        raise HTTPException(404, f"Newsletter {newsletter_id} not found")
    if not nl.mailchimp_campaign_id:
        raise HTTPException(400, f"Newsletter {newsletter_id} has not been sent via Mailchimp yet")

    try:
        report = get_campaign_report(nl.mailchimp_campaign_id)
        return report
    except Exception as exc:
        logger.exception("Failed to fetch Mailchimp report: %s", exc)
        raise HTTPException(status_code=500, detail=f"Could not load campaign report: {exc}")


# ── Auto-scrape Google News (unauthenticated, for MS Teams scheduler) ─────────


def _auto_scrape_max_results(keyword_count: int) -> int | None:
    """
    Article budget for a newsletter run. Default: None = no limit, every
    matching article Google News returns for each keyword is collected.
    An optional per-keyword cap can still be set with
    GOOGLE_NEWS_AUTO_PER_KEYWORD in .env (unset, empty or 0 = no limit).
    """
    import os
    raw = os.environ.get("GOOGLE_NEWS_AUTO_PER_KEYWORD", "").strip()
    try:
        per_kw = int(raw) if raw else 0
    except ValueError:
        logger.warning("Ignoring invalid GOOGLE_NEWS_AUTO_PER_KEYWORD=%r (no limit)", raw)
        per_kw = 0
    if per_kw <= 0:
        return None
    return per_kw * max(1, keyword_count)


def _run_auto_scrape(task_id: str, keywords: list[str], max_results: int | None = None,
                     batch_id: str | None = None) -> None:
    """Background task: scrape Google News for all keywords, then trigger webhook flow."""
    from datetime import datetime, timezone
    from db_models import TaskHistory
    import database as _db
    from scrapers.scrappa_google_news import run_google_news

    db = _db.SessionLocal() if _db.SessionLocal else None
    try:
        result = run_google_news(
            keywords=keywords,
            max_results=max_results,
            task_id=task_id,
            db=db,
            batch_id=batch_id,
        )
        logger.info(
            "Auto-scrape completed for task %s — %d articles",
            task_id[:8], result.get("total_articles", 0),
        )
        finished_at = datetime.now(tz=timezone.utc)
        try:
            from core.container import state
            state.task_registry[task_id].update({
                "status": "completed",
                "finished_at": finished_at.isoformat(),
                "result": result,
            })
        except Exception:
            pass
        try:
            if db is not None:
                row = db.query(TaskHistory).filter_by(task_id=task_id).first()
                if row:
                    row.status = "completed"
                    row.finished_at = finished_at
                    row.items_count = result.get("total_articles", 0) or 0
                    db.commit()
        except Exception as exc:
            logger.warning("Could not mark auto-scrape task completed in DB: %s", exc)
    except Exception as exc:
        logger.error("Auto-scrape failed for task %s: %s", task_id[:8], exc)
        # Mark the task failed so callers polling /api/tasks/{id} don't wait forever.
        finished_at = datetime.now(tz=timezone.utc)
        try:
            from core.container import state
            state.task_registry[task_id].update({
                "status": "failed",
                "finished_at": finished_at.isoformat(),
                "error": str(exc),
            })
        except Exception:
            pass
        try:
            if db is not None:
                db.rollback()
                row = db.query(TaskHistory).filter_by(task_id=task_id).first()
                if row:
                    row.status = "failed"
                    row.finished_at = finished_at
                    db.commit()
        except Exception as db_exc:
            logger.warning("Could not mark auto-scrape task failed in DB: %s", db_exc)
    finally:
        if db:
            db.close()


# Which keyword list each Google News trigger reads, and where the user edits it.
_TRIGGER_POOLS = {
    # Teams scheduler webhook — Scraping page → Manage Keywords → Google News
    "scheduler": ("google_news", "Scraping page → Manage Keywords → Google News"),
    # "Generate Newsletters" button — keyword popup on the Newsletters page
    "manual":    ("newsletter",  "the Generate Newsletters popup"),
}


def _pool_keywords(db: Session, pool: str) -> list[str]:
    """Keywords of one pool, oldest first, de-duplicated case-insensitively."""
    from db_models import ScraperKeyword
    rows = (
        db.query(ScraperKeyword)
        .filter(ScraperKeyword.pool == pool)
        .order_by(ScraperKeyword.created_at, ScraperKeyword.id)
        .all()
    )
    keywords: list[str] = []
    seen: set[str] = set()
    for row in rows:
        kw = (row.keyword or "").strip()
        if kw and kw.lower() not in seen:
            seen.add(kw.lower())
            keywords.append(kw)
    return keywords


# Highest per-keyword limit the popup accepts: the scraper's 50-page safety stop
# × 25 results per page.
MAX_PER_KEYWORD_LIMIT = 1250


def _start_google_news_run(background_tasks: BackgroundTasks, db: Session, trigger: str,
                           per_keyword_limit: int | None = None) -> dict:
    """
    Shared starter for both triggers: load the trigger's keyword list, register
    the task, and run scrape → Teams card → approval → newsletters in the
    background.

    Keywords come from the pool only, never from scraper_keyword_selections:
    those rows are per-card ticks for manual Scraping-page runs, are not updated
    when a keyword is added to the pool, and can point at keywords from other
    pools that the Google News UI never shows.
    """
    import uuid
    from datetime import datetime, timezone
    from db_models import TaskHistory

    pool, where = _TRIGGER_POOLS[trigger]
    keywords = _pool_keywords(db, pool)
    if not keywords:
        raise HTTPException(400, f"No keywords to run on — add them in {where}")

    if trigger == "manual":
        # The popup's "Articles per keyword" is the only control for this
        # button (empty = no limit); GOOGLE_NEWS_AUTO_PER_KEYWORD is ignored.
        max_results = per_keyword_limit * len(keywords) if per_keyword_limit else None
    else:
        max_results = _auto_scrape_max_results(len(keywords))
    logger.info("Google News run (%s, pool=%s): %d keywords, max_results=%s: %s",
                trigger, pool, len(keywords), max_results, keywords)

    # Create task. Each run is its own batch (same format as the auto-scheduler).
    task_id = uuid.uuid4().hex
    batch_id = uuid.uuid4().hex
    now = datetime.now(tz=timezone.utc)

    # Task history shows where the run came from and every keyword it used.
    kw_label = ("[Newsletter] " if trigger == "manual" else "") + ", ".join(keywords)
    if len(kw_label) > 255:  # TaskHistory.keyword is VARCHAR(255)
        kw_label = kw_label[:252] + "..."

    try:
        db.add(TaskHistory(
            task_id=task_id, scraper="google_news", status="running",
            started_at=now, keyword=kw_label, batch_id=batch_id,
        ))
        db.commit()
    except Exception as exc:
        logger.warning("Could not save auto-scrape task to DB: %s", exc)

    # Also update in-memory task registry
    try:
        from core.container import state
        state.task_registry[task_id] = {
            "task_id": task_id, "scraper": "google_news", "status": "running",
            "started_at": now.isoformat(), "finished_at": None,
            "result": None, "error": None, "batch_id": batch_id,
        }
    except Exception:
        pass

    background_tasks.add_task(_run_auto_scrape, task_id, keywords, max_results, batch_id)

    return {
        "status": "started",
        "task_id": task_id,
        "batch_id": batch_id,
        "trigger": trigger,
        "pool": pool,
        "keywords": keywords,
        "keyword_count": len(keywords),
        "max_results": max_results,
        # Effective per-keyword cap for this run; None = no limit.
        "per_keyword_limit": (max_results // len(keywords)) if max_results else None,
    }


@router.post("/api/webhook/google-news/auto-scrape", tags=["Webhooks"])
def auto_scrape_google_news(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """
    Unauthenticated endpoint for the MS Teams scheduler.
    Uses Manage Keywords → Google News.
    """
    return _start_google_news_run(background_tasks, db, "scheduler")


class _GenerateBody(BaseModel):
    # Articles per keyword for this run; None / missing = no limit.
    per_keyword_limit: Optional[int] = None


@router.post("/api/newsletter/generate")
def generate_newsletters_manual(
    background_tasks: BackgroundTasks,
    body: Optional[_GenerateBody] = None,
    db: Session = Depends(get_db),
):
    """
    "Generate Newsletters" button on the Newsletters page (login required via
    the JWT middleware). Uses the "newsletter" keyword list, which is managed
    only in the keyword popup on the Newsletters page (saved before this call),
    so manual runs and the Teams scheduler keep separate keyword lists.
    """
    # Respect the Scrappa budget like the Scraping page does; the scheduler
    # webhook is left unchanged.
    try:
        from services.spending_service import get_scraper_budget_status, SCRAPER_TOOL
        tool = SCRAPER_TOOL.get("google_news", "google_news")
        bs = get_scraper_budget_status(db).get(tool, {})
        if bs.get("is_blocked"):
            reason = (
                "no budget allocated — set one in Cost Governance"
                if bs.get("no_budget") else
                f"budget limit reached ({bs.get('pct', 0):.1f}% of ${bs.get('budget_usd', 0):.2f})"
            )
            raise HTTPException(400, f"Google News is blocked: {reason}")
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Budget check for manual newsletter run failed: %s", exc)

    limit = body.per_keyword_limit if body else None
    if limit is not None and not (1 <= limit <= MAX_PER_KEYWORD_LIMIT):
        raise HTTPException(
            400, f"Articles per keyword must be between 1 and {MAX_PER_KEYWORD_LIMIT}, or empty for no limit"
        )

    return _start_google_news_run(background_tasks, db, "manual", per_keyword_limit=limit)
