import uuid
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Chemical(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200, unique=True)
    unit = models.CharField(max_length=30, blank=True, default="")
    pack_size = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        validators=[MinValueValidator(Decimal("0.001"))],
    )
    pack_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    description = models.TextField(blank=True)
    category = models.CharField(max_length=120, blank=True)
    minimum_stock = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=Decimal("0.000"),
        validators=[MinValueValidator(Decimal("0.000"))],
    )
    storage_location = models.CharField(max_length=150, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["name"], name="idx_chemical_name"),
            models.Index(fields=["category"], name="idx_chemical_category"),
            models.Index(fields=["is_active"], name="idx_chemical_active"),
        ]

    def __str__(self):
        return f"{self.name} ({self.pack_size} {self.unit})"


class Batch(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = "AVAILABLE", "Available"
        QUARANTINED = "QUARANTINED", "Quarantined"
        EXPIRED = "EXPIRED", "Expired"
        DEPLETED = "DEPLETED", "Depleted"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    chemical = models.ForeignKey(
        Chemical,
        on_delete=models.PROTECT,
        related_name="batches",
    )
    supplier = models.ForeignKey(
        "suppliers.Supplier",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="batches",
    )
    batch_number = models.CharField(max_length=80)
    received_date = models.DateField()
    expiry_date = models.DateField()
    received_quantity = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        validators=[MinValueValidator(Decimal("0.001"))],
    )
    remaining_quantity = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        validators=[MinValueValidator(Decimal("0.000"))],
    )
    unit = models.CharField(max_length=30)
    purchase_pack_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    purchase_total_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )
    storage_location = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["expiry_date", "received_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["chemical", "batch_number"],
                name="unique_batch_number_per_chemical",
            ),
            models.CheckConstraint(
                condition=Q(received_quantity__gt=0),
                name="batch_received_qty_positive",
            ),
            models.CheckConstraint(
                condition=Q(remaining_quantity__gte=0),
                name="batch_remaining_qty_non_negative",
            ),
            models.CheckConstraint(
                condition=Q(remaining_quantity__lte=models.F("received_quantity")),
                name="batch_remaining_lte_received",
            ),
        ]
        indexes = [
            models.Index(
                fields=["chemical", "status", "expiry_date"],
                name="idx_batch_fefo_lookup",
            ),
            models.Index(fields=["batch_number"], name="idx_batch_number"),
            models.Index(fields=["expiry_date"], name="idx_batch_expiry"),
        ]

    @property
    def is_issuable(self):
        return (
            self.status == self.Status.AVAILABLE
            and self.remaining_quantity > Decimal("0.000")
            and self.expiry_date >= timezone.localdate()
        )

    def clean(self):
        super().clean()
        errors = {}

        if self.remaining_quantity is not None and self.remaining_quantity < Decimal("0.000"):
            errors["remaining_quantity"] = "Remaining quantity cannot be negative."

        if self.received_quantity is not None and self.received_quantity <= Decimal("0.000"):
            errors["received_quantity"] = "Received quantity must be greater than zero."

        if (
            self.remaining_quantity is not None
            and self.received_quantity is not None
            and self.remaining_quantity > self.received_quantity
        ):
            errors["remaining_quantity"] = "Remaining quantity cannot exceed received quantity."

        if (
            self.expiry_date
            and self.received_date
            and self.status == self.Status.AVAILABLE
            and self.expiry_date <= self.received_date
        ):
            errors["expiry_date"] = "Expiry date must be later than the received date."

        if self.chemical_id:
            if not self.chemical.unit.strip():
                errors["chemical"] = (
                    f"Chemical '{self.chemical.name}' has no measurement unit configured. "
                    "Please update the chemical's unit before creating a batch."
                )
            elif self.unit and self.unit != self.chemical.unit:
                errors["unit"] = (
                    f"Batch unit '{self.unit}' must match chemical unit '{self.chemical.unit}'."
                )

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.batch_number} - {self.chemical.name}"


class InventoryDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    category = models.CharField(max_length=100)
    chemical = models.ForeignKey(
        Chemical,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents",
    )
    batch = models.ForeignKey(
        Batch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents",
    )
    supplier = models.ForeignKey(
        "suppliers.Supplier",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents",
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_documents",
    )
    file = models.FileField(upload_to="documents/", null=True, blank=True)
    file_type = models.CharField(max_length=20, default="PDF")
    file_size_label = models.CharField(max_length=30, blank=True, default="")
    version = models.CharField(max_length=40, blank=True, default="Rev 1.0")
    summary = models.TextField(blank=True)
    content_preview = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["category"], name="idx_doc_category"),
            models.Index(fields=["created_at"], name="idx_doc_created"),
        ]

    def __str__(self):
        return f"{self.name} ({self.category})"
