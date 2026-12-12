import uuid

from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    class Action(models.TextChoices):
        LOGIN = "LOGIN", "Login"
        LOGOUT = "LOGOUT", "Logout"
        CHEMICAL_CREATE = "CHEMICAL_CREATE", "Chemical Created"
        CHEMICAL_UPDATE = "CHEMICAL_UPDATE", "Chemical Updated"
        SUPPLIER_CREATE = "SUPPLIER_CREATE", "Supplier Created"
        SUPPLIER_UPDATE = "SUPPLIER_UPDATE", "Supplier Updated"
        BATCH_CREATE = "BATCH_CREATE", "Batch Created"
        BATCH_UPDATE = "BATCH_UPDATE", "Batch Updated"
        STOCK_IN = "STOCK_IN", "Stock In"
        STOCK_OUT = "STOCK_OUT", "Stock Out"
        STOCK_ADJUSTMENT = "STOCK_ADJUSTMENT", "Stock Adjustment"
        ROLE_CHANGE = "ROLE_CHANGE", "Employee Role Changed"
        ACCOUNT_STATUS_CHANGE = "ACCOUNT_STATUS_CHANGE", "Account Status Changed"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(
        max_length=40,
        choices=Action.choices,
    )
    entity_type = models.CharField(max_length=60)
    entity_id = models.CharField(max_length=64, blank=True)
    description = models.TextField()
    metadata = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ["-timestamp"]
        indexes = [
            models.Index(
                fields=["entity_type", "entity_id"],
                name="idx_audit_entity",
            ),
            models.Index(
                fields=["action", "timestamp"],
                name="idx_audit_action_time",
            ),
            models.Index(fields=["user"], name="idx_audit_user"),
        ]

    def __str__(self):
        actor = self.user.username if self.user else "system"
        return f"{self.action} on {self.entity_type} by {actor}"
