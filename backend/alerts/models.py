import uuid

from django.conf import settings
from django.db import models


class Alert(models.Model):
    class AlertType(models.TextChoices):
        LOW_STOCK = "LOW_STOCK", "Low Stock"
        EXPIRY_WARNING = "EXPIRY_WARNING", "Expiry Warning"
        EXPIRED = "EXPIRED", "Expired"
        STOCK_UPDATE = "STOCK_UPDATE", "Stock Update"
        SYSTEM = "SYSTEM", "System"

    class Severity(models.TextChoices):
        INFO = "INFO", "Info"
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    chemical = models.ForeignKey(
        "inventory.Chemical",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="alerts",
    )
    batch = models.ForeignKey(
        "inventory.Batch",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="alerts",
    )
    alert_type = models.CharField(
        max_length=25,
        choices=AlertType.choices,
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    severity = models.CharField(
        max_length=15,
        choices=Severity.choices,
        default=Severity.MEDIUM,
    )
    is_read = models.BooleanField(default=False)
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_alerts",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["alert_type", "is_resolved"],
                name="idx_alert_type_resolved",
            ),
            models.Index(
                fields=["is_read", "is_resolved"],
                name="idx_alert_read_resolved",
            ),
            models.Index(fields=["created_at"], name="idx_alert_created_at"),
        ]

    def __str__(self):
        return f"[{self.severity}] {self.title}"
