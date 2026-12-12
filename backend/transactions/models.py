import uuid
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


class StockTransaction(models.Model):
    class TransactionType(models.TextChoices):
        STOCK_IN = "STOCK_IN", "Stock In"
        STOCK_OUT = "STOCK_OUT", "Stock Out"
        ADJUSTMENT = "ADJUSTMENT", "Adjustment"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    batch = models.ForeignKey(
        "inventory.Batch",
        on_delete=models.PROTECT,
        related_name="transactions",
    )
    transaction_type = models.CharField(
        max_length=20,
        choices=TransactionType.choices,
    )
    quantity = models.DecimalField(max_digits=12, decimal_places=3)
    unit = models.CharField(max_length=30)
    reference_number = models.CharField(max_length=100, blank=True)
    remarks = models.TextField(blank=True)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="stock_transactions",
    )
    transaction_date = models.DateField(default=timezone.localdate)
    recorded_pack_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-transaction_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    (Q(transaction_type__in=["STOCK_IN", "STOCK_OUT"]) & Q(quantity__gt=0))
                    | (Q(transaction_type="ADJUSTMENT") & ~Q(quantity=0))
                ),
                name="stock_txn_quantity_by_type",
            ),
        ]
        indexes = [
            models.Index(
                fields=["batch", "transaction_type"],
                name="idx_txn_batch_type",
            ),
            models.Index(fields=["transaction_date"], name="idx_txn_date"),
            models.Index(fields=["performed_by"], name="idx_txn_user"),
        ]

    def clean(self):
        super().clean()
        errors = {}

        if self.quantity is not None:
            if self.transaction_type in (
                self.TransactionType.STOCK_IN,
                self.TransactionType.STOCK_OUT,
            ) and self.quantity <= Decimal("0.000"):
                errors["quantity"] = (
                    f"{self.get_transaction_type_display()} quantity must be greater than zero."
                )
            elif self.transaction_type == self.TransactionType.ADJUSTMENT and self.quantity == Decimal("0.000"):
                errors["quantity"] = "Adjustment quantity cannot be zero."

        if self.batch_id:
            if self.unit and self.unit != self.batch.unit:
                errors["unit"] = (
                    f"Transaction unit '{self.unit}' must match batch unit '{self.batch.unit}'."
                )

            if self.transaction_type == self.TransactionType.STOCK_OUT:
                if self.batch.status != self.batch.Status.AVAILABLE:
                    errors["batch"] = (
                        f"Cannot issue from batch '{self.batch.batch_number}' because its status is {self.batch.status}."
                    )
                elif self.batch.expiry_date < (self.transaction_date or timezone.localdate()):
                    errors["batch"] = (
                        f"Cannot issue from expired batch '{self.batch.batch_number}'."
                    )
                elif self.quantity is not None and self.quantity > self.batch.remaining_quantity:
                    errors["quantity"] = (
                        f"Stock-out quantity ({self.quantity}) exceeds available batch quantity ({self.batch.remaining_quantity})."
                    )

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.transaction_type} {self.quantity} {self.unit} ({self.batch.batch_number})"
