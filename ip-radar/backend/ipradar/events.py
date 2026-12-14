"""Activity log = event stream. Everything the UI animates (radar blips, agent status) is a row here,
so the SSE endpoint works even when the worker runs in a separate process."""
from __future__ import annotations

from typing import Optional

from sqlalchemy.orm import Session

from .models import ActivityLog


def emit(s: Session, event_type: str, message: str, *, agent: Optional[str] = None, level: str = "info", **data) -> ActivityLog:
    row = ActivityLog(event_type=event_type, message=message, agent_code=agent, level=level, data=data)
    s.add(row)
    s.flush()
    return row
