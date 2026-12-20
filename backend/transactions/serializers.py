from decimal import Decimal

from rest_framework import serializers

from .models import StockTransaction


def _parse_adjustment_status(tx: StockTransaction) -> tuple[str, str | None, str | None]:
    ref = tx.reference_number or ""
    if tx.transaction_type != StockTransaction.TransactionType.ADJUSTMENT:
        return "Approved", None, None
    if ref.startswith("PENDING_APPROVAL"):
        return "Pending Approval", None, None
    if ref.startswith("REJECTED|"):
        parts = ref.split("|", 2)
        return "Rejected", parts[1] if len(parts) > 1 else None, parts[2] if len(parts) > 2 else None
    if ref.startswith("APPROVED|"):
        parts = ref.split("|", 2)
        return "Approved", parts[1] if len(parts) > 1 else None, parts[2] if len(parts) > 2 else None
    return "Approved", None, None


class StockTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockTransaction
        fields = ["id"]

    def to_representation(self, instance: StockTransaction):
        batch = instance.batch
        chemical = batch.chemical
        performer_name = "System"
        if instance.performed_by:
            full = f"{instance.performed_by.first_name} {instance.performed_by.last_name}".strip()
            performer_name = full or instance.performed_by.username

        approval_status, approved_by_id, approved_by_name = _parse_adjustment_status(instance)

        if instance.transaction_type == StockTransaction.TransactionType.STOCK_IN:
            delta = float(instance.quantity)
        elif instance.transaction_type == StockTransaction.TransactionType.STOCK_OUT:
            delta = -float(instance.quantity)
        else:
            delta = float(instance.quantity)

        # Best-effort before/after based on current remaining or stored remarks
        qty_after = float(batch.remaining_quantity)
        qty_before = max(0.0, round(qty_after - delta, 3))

        ym = instance.transaction_date.strftime("%y%m")
        tx_code = f"TXN-{ym}-{str(instance.id)[:6].upper()}"

        return {
            "id": str(instance.id),
            "transactionCode": tx_code,
            "type": instance.transaction_type,
            "chemicalId": str(chemical.id),
            "batchId": str(batch.id),
            "quantityDelta": delta,
            "quantityBefore": qty_before,
            "quantityAfter": qty_after,
            "unit": instance.unit,
            "supplierId": str(batch.supplier_id) if batch.supplier_id else None,
            "referenceNumber": instance.reference_number or "",
            "adjustmentReason": (
                instance.reference_number.split("|", 3)[3]
                if instance.transaction_type == StockTransaction.TransactionType.ADJUSTMENT
                and instance.reference_number.count("|") >= 3
                else ""
            ),
            "approvalStatus": approval_status,
            "approvedById": approved_by_id,
            "approvedByName": approved_by_name,
            "performedById": str(instance.performed_by_id),
            "performedByName": performer_name,
            "remarks": instance.remarks or "",
            "transactionDate": instance.transaction_date.isoformat(),
            "createdAt": instance.created_at.isoformat(),
        }


class StockInRequestSerializer(serializers.Serializer):
    chemicalId = serializers.UUIDField()
    mode = serializers.ChoiceField(choices=["existing_batch", "new_batch"])
    batchId = serializers.UUIDField(required=False, allow_null=True)
    newBatch = serializers.DictField(required=False)
    quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
    )
    supplierId = serializers.UUIDField(required=False, allow_null=True)
    receivedDate = serializers.DateField()
    referenceNumber = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class StockOutAllocationSerializer(serializers.Serializer):
    batchId = serializers.UUIDField()
    quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
    )


class StockOutRequestSerializer(serializers.Serializer):
    chemicalId = serializers.UUIDField(required=False, allow_null=True)
    requiredQuantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        required=False,
        min_value=Decimal("0.001"),
    )
    allocations = StockOutAllocationSerializer(many=True, min_length=1)
    usagePurpose = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    departmentOrLocation = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    issuedTo = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class StockAdjustmentRequestSerializer(serializers.Serializer):
    batchId = serializers.UUIDField()
    adjustedQuantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.000"),
    )
    reason = serializers.CharField(max_length=150)
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class StockAdjustmentReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["Approved", "Rejected"])
    note = serializers.CharField(required=False, allow_blank=True, default="")
