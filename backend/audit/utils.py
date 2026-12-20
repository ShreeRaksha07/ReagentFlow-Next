from audit.models import AuditLog


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def record_audit_log(
    *,
    user,
    action: str,
    entity_type: str,
    entity_id: str = "",
    description: str,
    request=None,
    module: str = "Auth",
    frontend_action: str | None = None,
    affected_record: str | None = None,
    previous_value: str = "—",
    updated_value: str = "—",
    notes: str = "",
    extra_metadata: dict | None = None,
) -> AuditLog:
    metadata = {
        "module": module,
        "frontendAction": frontend_action or action,
        "affectedRecord": affected_record or description,
        "previousValue": previous_value,
        "updatedValue": updated_value,
        "notes": notes,
    }
    if extra_metadata:
        metadata.update(extra_metadata)

    return AuditLog.objects.create(
        user=user if getattr(user, "is_authenticated", False) else None,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id or ""),
        description=description,
        metadata=metadata,
        ip_address=get_client_ip(request),
    )
