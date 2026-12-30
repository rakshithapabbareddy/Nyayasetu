from typing import Any, Optional
from sqlalchemy.orm import Session
from app.models import AuditLog, Notification, User


def log_audit(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    details: Optional[dict[str, Any]] = None,
    actor: Optional[User] = None,
):
    actor_role = "system"
    actor_identifier = "system"
    actor_user_id = None
    if actor:
        actor_user_id = actor.id
        actor_role = actor.role
        if actor.citizen_profile:
            actor_identifier = actor.citizen_profile.person_id
        elif actor.employee_profile:
            actor_identifier = actor.employee_profile.employee_id
        else:
            actor_identifier = actor.email

    entry = AuditLog(
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        actor_identifier=actor_identifier,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details or {},
    )
    db.add(entry)


def notify_user(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    category: str = "status",
    link: Optional[str] = None,
):
    note = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        link=link,
    )
    db.add(note)
