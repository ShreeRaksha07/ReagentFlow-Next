from rest_framework import serializers

from .models import AuditLog

_ACTION_MAP = {
    AuditLog.Action.LOGIN: ("LOGIN", "Auth"),
    AuditLog.Action.LOGOUT: ("LOGIN", "Auth"),
    AuditLog.Action.CHEMICAL_CREATE: ("CREATE", "Chemicals"),
    AuditLog.Action.CHEMICAL_UPDATE: ("UPDATE", "Chemicals"),
    AuditLog.Action.SUPPLIER_CREATE: ("CREATE", "Suppliers"),
    AuditLog.Action.SUPPLIER_UPDATE: ("UPDATE", "Suppliers"),
    AuditLog.Action.BATCH_CREATE: ("CREATE", "Batches"),
    AuditLog.Action.BATCH_UPDATE: ("UPDATE", "Batches"),
    AuditLog.Action.STOCK_IN: ("STOCK_IN", "Stock"),
    AuditLog.Action.STOCK_OUT: ("STOCK_OUT", "Stock"),
    AuditLog.Action.STOCK_ADJUSTMENT: ("ADJUSTMENT_REQUEST", "Stock"),
    AuditLog.Action.ROLE_CHANGE: ("ROLE_CHANGE", "Employees"),
    AuditLog.Action.ACCOUNT_STATUS_CHANGE: ("STATUS_CHANGE", "Employees"),
    AuditLog.Action.OTHER: ("UPDATE", "Settings"),
}


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = ["id"]

    def to_representation(self, instance: AuditLog):
        meta = instance.metadata or {}
        default_fe_action, default_module = _ACTION_MAP.get(
            instance.action, ("UPDATE", "Auth")
        )
        actor = instance.user
        emp_name = "System"
        emp_id = "system"
        emp_role = "SYSTEM"
        if actor:
            full = f"{actor.first_name} {actor.last_name}".strip()
            emp_name = full or actor.username
            emp_id = actor.employee_id or f"EMP-{actor.pk}"
            emp_role = actor.role

        ym = instance.timestamp.strftime("%y%m")
        return {
            "id": str(instance.id),
            "activityId": f"ACT-{ym}-{str(instance.id)[:6].upper()}",
            "employeeId": emp_id,
            "employeeName": emp_name,
            "employeeRole": emp_role,
            "action": meta.get("frontendAction", default_fe_action),
            "module": meta.get("module", default_module),
            "affectedRecord": meta.get("affectedRecord", instance.description),
            "affectedRecordId": instance.entity_id or None,
            "previousValue": meta.get("previousValue", "—"),
            "updatedValue": meta.get("updatedValue", instance.description),
            "timestamp": instance.timestamp.isoformat(),
            "ipAddress": instance.ip_address or None,
            "notes": meta.get("notes", ""),
        }
