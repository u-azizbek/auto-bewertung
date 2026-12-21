from celery import Celery

from app.core.config import get_settings
from app.core.logging import configure_logging

settings = get_settings()
configure_logging(settings.log_level, json=settings.env != "dev")

celery_app = Celery("bewertung", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_acks_late=True,  # redeliver if a worker dies mid-task
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_default_queue="default",
    task_routes={"app.workers.tasks.process_review_task": {"queue": "llm"}},
    beat_schedule={
        "poll-google-reviews": {
            "task": "app.workers.tasks.poll_all_locations",
            "schedule": settings.review_poll_interval_seconds,
        },
        "scan-alerts": {
            "task": "app.workers.tasks.scan_alerts",
            "schedule": 6 * 3600,
        },
    },
)
celery_app.autodiscover_tasks(["app.workers"])
