from datetime import timedelta
from decimal import Decimal

from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveAuthenticated, IsQCManagerOrAdmin
from audit.models import AuditLog
from audit.utils import record_audit_log
from inventory.models import Batch, Chemical

from .models import Alert
from .serializers import AlertSerializer


def _sync_inventory_alerts():
    """Ensure active expiry and low-stock conditions have corresponding Alert records."""
    today = timezone.localdate()
    advisory_cutoff = today + timedelta(days=90)

    batches = (
        Batch.objects.select_related("chemical")
        .filter(
            chemical__is_active=True,
            remaining_quantity__gt=Decimal("0.000"),
            expiry_date__lte=advisory_cutoff,
        )
        .exclude(status=Batch.Status.QUARANTINED)
    )
    for batch in batches:
        days_left = (batch.expiry_date - today).days
        if days_left < 0:
            alert_type = Alert.AlertType.EXPIRED
            severity = Alert.Severity.CRITICAL
            title = f"Expired Batch: {batch.batch_number}"
            message = f"{batch.chemical.name} expired on {batch.expiry_date.isoformat()}."
        elif days_left <= 7:
            alert_type = Alert.AlertType.EXPIRY_WARNING
            severity = Alert.Severity.CRITICAL
            title = f"Expiring in {days_left}d: {batch.batch_number}"
            message = f"{batch.chemical.name} expires on {batch.expiry_date.isoformat()}."
        elif days_left <= 30:
            alert_type = Alert.AlertType.EXPIRY_WARNING
            severity = Alert.Severity.HIGH
            title = f"Expiring in {days_left}d: {batch.batch_number}"
            message = f"{batch.chemical.name} expires on {batch.expiry_date.isoformat()}."
        else:
            alert_type = Alert.AlertType.EXPIRY_WARNING
            severity = Alert.Severity.MEDIUM
            title = f"Expiring in {days_left}d: {batch.batch_number}"
            message = f"{batch.chemical.name} expires on {batch.expiry_date.isoformat()}."

        Alert.objects.get_or_create(
            batch=batch,
            alert_type=alert_type,
            is_resolved=False,
            defaults={
                "chemical": batch.chemical,
                "title": title,
                "message": message,
                "severity": severity,
            },
        )

    eligible_by_chem = dict(
        Batch.objects.filter(
            status=Batch.Status.AVAILABLE,
            expiry_date__gte=today,
            remaining_quantity__gt=Decimal("0.000"),
        )
        .values_list("chemical_id")
        .annotate(total=Sum("remaining_quantity"))
    )
    for chem in Chemical.objects.filter(is_active=True):
        eligible = eligible_by_chem.get(chem.id, Decimal("0.000"))
        if eligible <= chem.minimum_stock:
            severity = (
                Alert.Severity.CRITICAL
                if eligible <= Decimal("0.000")
                else Alert.Severity.HIGH
            )
            Alert.objects.get_or_create(
                chemical=chem,
                alert_type=Alert.AlertType.LOW_STOCK,
                is_resolved=False,
                defaults={
                    "title": (
                        f"Out of Stock: {chem.name}"
                        if eligible <= Decimal("0.000")
                        else f"Low Stock: {chem.name}"
                    ),
                    "message": (
                        f"Eligible stock is {eligible} {chem.unit} "
                        f"(minimum threshold: {chem.minimum_stock} {chem.unit})."
                    ),
                    "severity": severity,
                },
            )


class AlertListView(generics.ListAPIView):
    permission_classes = [IsActiveAuthenticated]
    serializer_class = AlertSerializer

    def get_queryset(self):
        _sync_inventory_alerts()
        qs = Alert.objects.select_related("chemical", "batch", "resolved_by").all()
        alert_type = self.request.query_params.get("type")
        if alert_type:
            qs = qs.filter(alert_type=alert_type)
        is_resolved = self.request.query_params.get("is_resolved")
        if is_resolved in {"true", "false"}:
            qs = qs.filter(is_resolved=(is_resolved == "true"))
        return qs.order_by("-created_at")


class AlertMarkReadView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def post(self, request, pk):
        alert = get_object_or_404(
            Alert.objects.select_related("chemical", "batch", "resolved_by"),
            pk=pk,
        )
        if not alert.is_read:
            alert.is_read = True
            alert.save(update_fields=["is_read"])
        return Response(AlertSerializer(alert).data, status=status.HTTP_200_OK)


class AlertMarkAllReadView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def post(self, request):
        Alert.objects.filter(is_read=False).update(is_read=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AlertAcknowledgeView(APIView):
    permission_classes = [IsQCManagerOrAdmin]

    def post(self, request, pk):
        alert = get_object_or_404(
            Alert.objects.select_related("chemical", "batch", "resolved_by"),
            pk=pk,
        )
        alert.is_read = True
        alert.is_resolved = True
        alert.resolved_at = timezone.now()
        alert.resolved_by = request.user
        alert.save(
            update_fields=["is_read", "is_resolved", "resolved_at", "resolved_by"]
        )
        record_audit_log(
            user=request.user,
            action=AuditLog.Action.OTHER,
            entity_type="Alert",
            entity_id=str(alert.id),
            description=f"Acknowledged alert: {alert.title}",
            request=request,
            module="Alerts",
            frontend_action="ACKNOWLEDGE",
            affected_record=alert.title,
            previous_value="Unacknowledged",
            updated_value=f"Acknowledged by {request.user.username}",
        )
        return Response(AlertSerializer(alert).data, status=status.HTTP_200_OK)
