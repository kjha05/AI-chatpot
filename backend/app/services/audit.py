"""Audit trail helpers.

Audit entries record security-relevant actions only. They never contain chat
messages, document text or other health content.
"""
from __future__ import annotations

import json
from typing import Any

from sqlalchemy.orm import Session

from app.models.user import AuditLog


def record_audit(
    db: Session,
    *,
    action: str,
    actor_id: str | None = None,
    actor_email: str | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    meta: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            actor_email=actor_email,
            action=action[:80],
            target_type=target_type,
            target_id=target_id,
            meta=json.dumps(meta, default=str) if meta else None,
            ip_address=ip_address,
        )
    )
