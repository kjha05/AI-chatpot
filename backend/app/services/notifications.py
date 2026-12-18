"""In-app notification helpers."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.system import Notification


def notify(
    db: Session,
    user_id: str,
    *,
    kind: str,
    title: str,
    body: str,
    link: str | None = None,
) -> Notification:
    notification = Notification(
        user_id=user_id,
        kind=kind[:40],
        title=title[:160],
        body=body[:2000],
        link=link,
    )
    db.add(notification)
    db.flush()
    return notification
