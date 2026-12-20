from rest_framework import serializers

from .models import Alert


def _compute_dedupe_key(alert: Alert) -> str:
    if alert.alert_type == Alert.AlertType.EXPIRED and alert.batch_id:
        return f"expiry-expired-{alert.batch_id}"
    if alert.alert_type == Alert.AlertType.EXPIRY_WARNING and alert.batch_id:
        if alert.severity == Alert.Severity.CRITICAL:
            return f"expiry-7d-{alert.batch_id}"
        if alert.severity == Alert.Severity.HIGH:
            return f"expiry-30d-{alert.batch_id}"
        return f"expiry-90d-{alert.batch_id}"
    if alert.alert_type == Alert.AlertType.LOW_STOCK and alert.chemical_id:
        if alert.severity == Alert.Severity.CRITICAL:
            return f"stock-out-{alert.chemical_id}"
        return f"stock-low-{alert.chemical_id}"
    return f"alert-{alert.id}"


class AlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = Alert
        fields = ["id"]

    def to_representation(self, instance: Alert):
        category = "OPERATIONAL"
        fe_type = "INVENTORY_CHANGE"
        action_href = "/alerts"

        if instance.alert_type == Alert.AlertType.EXPIRED:
            category = "EXPIRY"
            fe_type = "EXPIRY_EXPIRED"
            action_href = f"/batches/{instance.batch_id}" if instance.batch_id else "/batches"
        elif instance.alert_type == Alert.AlertType.EXPIRY_WARNING:
            category = "EXPIRY"
            if instance.severity == Alert.Severity.CRITICAL:
                fe_type = "EXPIRY_7D"
            elif instance.severity == Alert.Severity.HIGH:
                fe_type = "EXPIRY_30D"
            else:
                fe_type = "EXPIRY_90D"
            action_href = f"/batches/{instance.batch_id}" if instance.batch_id else "/batches"
        elif instance.alert_type == Alert.AlertType.LOW_STOCK:
            category = "STOCK"
            fe_type = (
                "OUT_OF_STOCK"
                if instance.severity == Alert.Severity.CRITICAL
                else "LOW_STOCK"
            )
            action_href = (
                f"/chemicals/{instance.chemical_id}" if instance.chemical_id else "/chemicals"
            )

        severity_map = {
            Alert.Severity.CRITICAL: "Critical",
            Alert.Severity.HIGH: "High",
            Alert.Severity.MEDIUM: "Medium",
            Alert.Severity.LOW: "Info",
            Alert.Severity.INFO: "Info",
        }
        ack_name = None
        if instance.resolved_by:
            full = f"{instance.resolved_by.first_name} {instance.resolved_by.last_name}".strip()
            ack_name = full or instance.resolved_by.username

        return {
            "id": str(instance.id),
            "dedupeKey": _compute_dedupe_key(instance),
            "category": category,
            "type": fe_type,
            "severity": severity_map.get(instance.severity, "Medium"),
            "title": instance.title,
            "message": instance.message,
            "chemicalId": str(instance.chemical_id) if instance.chemical_id else None,
            "chemicalName": instance.chemical.name if instance.chemical else None,
            "batchId": str(instance.batch_id) if instance.batch_id else None,
            "batchNumber": instance.batch.batch_number if instance.batch else None,
            "actionHref": action_href,
            "createdAt": instance.created_at.isoformat(),
            "isRead": instance.is_read,
            "isAcknowledged": instance.is_resolved,
            "acknowledgedByName": ack_name,
            "acknowledgedAt": (
                instance.resolved_at.isoformat() if instance.resolved_at else None
            ),
        }
