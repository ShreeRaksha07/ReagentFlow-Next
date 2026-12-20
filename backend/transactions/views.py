from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsQCManagerOrAdmin, IsViewerReadOnlyOrStaffWrite
from alerts.models import Alert
from audit.models import AuditLog
from audit.utils import record_audit_log
from inventory.models import Batch, Chemical
from inventory.serializers import BatchSerializer
from suppliers.models import Supplier

from .models import StockTransaction
from .serializers import (
    StockAdjustmentRequestSerializer,
    StockAdjustmentReviewSerializer,
    StockInRequestSerializer,
    StockOutRequestSerializer,
    StockTransactionSerializer,
)


def _maybe_create_low_stock_alert(chemical: Chemical):
    today = timezone.localdate()
    eligible_total = (
        Batch.objects.filter(
            chemical=chemical,
            status=Batch.Status.AVAILABLE,
            expiry_date__gte=today,
        ).aggregate(total=Sum("remaining_quantity"))["total"]
        or Decimal("0.000")
    )
    if eligible_total <= chemical.minimum_stock:
        has_open = Alert.objects.filter(
            chemical=chemical,
            alert_type=Alert.AlertType.LOW_STOCK,
            is_resolved=False,
        ).exists()
        if not has_open:
            severity = (
                Alert.Severity.CRITICAL
                if eligible_total <= Decimal("0.000")
                else Alert.Severity.HIGH
            )
            Alert.objects.create(
                chemical=chemical,
                alert_type=Alert.AlertType.LOW_STOCK,
                title=f"Low Stock: {chemical.name}",
                message=(
                    f"Eligible stock is {eligible_total} {chemical.unit} "
                    f"(minimum threshold: {chemical.minimum_stock} {chemical.unit})."
                ),
                severity=severity,
            )


class StockTransactionListView(generics.ListAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = StockTransactionSerializer

    def get_queryset(self):
        qs = (
            StockTransaction.objects.select_related(
                "batch", "batch__chemical", "batch__supplier", "performed_by"
            )
            .all()
            .order_by("-transaction_date", "-created_at")
        )
        tx_type = self.request.query_params.get("type")
        if tx_type:
            qs = qs.filter(transaction_type=tx_type)
        chemical_id = self.request.query_params.get("chemical")
        if chemical_id:
            qs = qs.filter(batch__chemical_id=chemical_id)
        batch_id = self.request.query_params.get("batch")
        if batch_id:
            qs = qs.filter(batch_id=batch_id)
        return qs


class StockInView(APIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]

    @transaction.atomic
    def post(self, request):
        serializer = StockInRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        chemical = get_object_or_404(Chemical, pk=data["chemicalId"])
        if not chemical.unit.strip():
            return Response(
                {
                    "detail": (
                        f"Chemical '{chemical.name}' has no measurement unit configured."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        supplier = None
        if data.get("supplierId"):
            supplier = get_object_or_404(Supplier, pk=data["supplierId"])

        qty = data["quantity"]
        received_date = data["receivedDate"]
        ref_num = data.get("referenceNumber", "")
        remarks = data.get("remarks", "")

        if data["mode"] == "existing_batch":
            if not data.get("batchId"):
                return Response(
                    {"batchId": ["batchId is required for existing_batch mode."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            batch = get_object_or_404(
                Batch.objects.select_for_update().select_related("chemical", "supplier"),
                pk=data["batchId"],
            )
            if batch.chemical_id != chemical.id:
                return Response(
                    {"batchId": ["Selected batch does not belong to this chemical."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            prev_qty = batch.remaining_quantity
            batch.received_quantity += qty
            batch.remaining_quantity += qty
            if (
                batch.status == Batch.Status.DEPLETED
                and batch.expiry_date >= timezone.localdate()
            ):
                batch.status = Batch.Status.AVAILABLE
            if supplier is not None and batch.supplier is None:
                batch.supplier = supplier
            batch.save()
        else:
            nb = data.get("newBatch") or {}
            batch_number = str(nb.get("batchNumber", "")).strip()
            expiry_raw = nb.get("expiryDate")
            storage_loc = str(nb.get("storageLocation", "") or chemical.storage_location)
            if not batch_number or not expiry_raw:
                return Response(
                    {
                        "newBatch": [
                            "batchNumber and expiryDate are required for new_batch mode."
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                expiry_date = date.fromisoformat(str(expiry_raw))
            except ValueError:
                return Response(
                    {"newBatch": ["Invalid expiryDate format (expected YYYY-MM-DD)."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if Batch.objects.filter(
                chemical=chemical, batch_number__iexact=batch_number
            ).exists():
                return Response(
                    {
                        "newBatch": [
                            f"Batch '{batch_number}' already exists for {chemical.name}."
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            prev_qty = Decimal("0.000")
            batch = Batch(
                chemical=chemical,
                supplier=supplier,
                batch_number=batch_number,
                received_date=received_date,
                expiry_date=expiry_date,
                received_quantity=qty,
                remaining_quantity=qty,
                unit=chemical.unit,
                storage_location=storage_loc,
                status=Batch.Status.AVAILABLE,
            )
            try:
                batch.full_clean()
            except DjangoValidationError as exc:
                return Response(exc.message_dict, status=status.HTTP_400_BAD_REQUEST)
            batch.save()

        txn = StockTransaction.objects.create(
            batch=batch,
            transaction_type=StockTransaction.TransactionType.STOCK_IN,
            quantity=qty,
            unit=batch.unit,
            reference_number=ref_num,
            remarks=remarks,
            performed_by=request.user,
            transaction_date=received_date,
            recorded_pack_price=batch.purchase_pack_price or chemical.pack_price,
        )

        record_audit_log(
            user=request.user,
            action=AuditLog.Action.STOCK_IN,
            entity_type="StockTransaction",
            entity_id=str(txn.id),
            description=f"Stock-In +{qty} {batch.unit} into {batch.batch_number}",
            request=request,
            module="Stock",
            frontend_action="STOCK_IN",
            affected_record=f"{chemical.name} — {batch.batch_number}",
            previous_value=f"{prev_qty} {batch.unit}",
            updated_value=f"{batch.remaining_quantity} {batch.unit}",
            notes=remarks,
        )

        return Response(
            {
                "batch": BatchSerializer(batch).data,
                "transaction": StockTransactionSerializer(txn).data,
            },
            status=status.HTTP_201_CREATED,
        )


class StockOutView(APIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]

    @transaction.atomic
    def post(self, request):
        serializer = StockOutRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        today = timezone.localdate()
        allocations = data["allocations"]
        chemical_id = data.get("chemicalId")
        required_qty = data.get("requiredQuantity")

        total_allocated = sum(a["quantity"] for a in allocations)
        if required_qty is not None and total_allocated != required_qty:
            return Response(
                {
                    "allocations": [
                        f"Allocated total ({total_allocated}) must match requiredQuantity ({required_qty})."
                    ]
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        batch_ids = [a["batchId"] for a in allocations]
        batches_by_id = {
            b.id: b
            for b in Batch.objects.select_for_update()
            .select_related("chemical", "supplier")
            .filter(id__in=batch_ids)
        }

        created_txns = []
        affected_chemicals = set()
        purpose = data.get("usagePurpose", "")
        dept = data.get("departmentOrLocation", "")
        issued_to = data.get("issuedTo", "")
        extra_remarks = data.get("remarks", "")
        combined_remarks = " | ".join(
            part for part in [purpose, dept, f"Issued to: {issued_to}" if issued_to else "", extra_remarks] if part
        )

        for alloc in allocations:
            batch = batches_by_id.get(alloc["batchId"])
            if not batch:
                return Response(
                    {"allocations": [f"Batch {alloc['batchId']} not found."]},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if chemical_id and batch.chemical_id != chemical_id:
                return Response(
                    {
                        "allocations": [
                            f"Batch '{batch.batch_number}' does not belong to the selected chemical."
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qty = alloc["quantity"]

            if batch.status != Batch.Status.AVAILABLE:
                return Response(
                    {
                        "detail": (
                            f"Cannot issue from batch '{batch.batch_number}' "
                            f"because its status is {batch.status}."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if batch.expiry_date < today:
                return Response(
                    {"detail": f"Cannot issue from expired batch '{batch.batch_number}'."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if qty > batch.remaining_quantity:
                return Response(
                    {
                        "detail": (
                            f"Stock-out quantity ({qty}) exceeds available quantity "
                            f"({batch.remaining_quantity}) for batch '{batch.batch_number}'."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev_qty = batch.remaining_quantity
            batch.remaining_quantity -= qty
            if batch.remaining_quantity <= Decimal("0.000"):
                batch.remaining_quantity = Decimal("0.000")
                batch.status = Batch.Status.DEPLETED
            batch.save(update_fields=["remaining_quantity", "status", "updated_at"])

            txn = StockTransaction.objects.create(
                batch=batch,
                transaction_type=StockTransaction.TransactionType.STOCK_OUT,
                quantity=qty,
                unit=batch.unit,
                reference_number=f"{dept} / {issued_to}".strip(" /"),
                remarks=combined_remarks,
                performed_by=request.user,
                transaction_date=today,
                recorded_pack_price=batch.purchase_pack_price or batch.chemical.pack_price,
            )
            created_txns.append(txn)
            affected_chemicals.add(batch.chemical)

            record_audit_log(
                user=request.user,
                action=AuditLog.Action.STOCK_OUT,
                entity_type="StockTransaction",
                entity_id=str(txn.id),
                description=f"Stock-Out -{qty} {batch.unit} from {batch.batch_number}",
                request=request,
                module="Stock",
                frontend_action="STOCK_OUT",
                affected_record=f"{batch.chemical.name} — {batch.batch_number}",
                previous_value=f"{prev_qty} {batch.unit}",
                updated_value=f"{batch.remaining_quantity} {batch.unit}",
                notes=combined_remarks,
            )

        for chem in affected_chemicals:
            _maybe_create_low_stock_alert(chem)

        return Response(
            StockTransactionSerializer(created_txns, many=True).data,
            status=status.HTTP_201_CREATED,
        )


class StockAdjustmentCreateView(APIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]

    @transaction.atomic
    def post(self, request):
        serializer = StockAdjustmentRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        batch = get_object_or_404(
            Batch.objects.select_for_update().select_related("chemical"),
            pk=data["batchId"],
        )
        target_qty = data["adjustedQuantity"]
        if target_qty < Decimal("0.000"):
            return Response(
                {"adjustedQuantity": ["Negative stock is strictly prohibited."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        delta = target_qty - batch.remaining_quantity
        if delta == Decimal("0.000"):
            return Response(
                {"adjustedQuantity": ["Adjusted quantity must differ from current available quantity."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        is_manager = getattr(request.user, "role", None) in {"ADMIN", "QC_MANAGER"}
        prev_qty = batch.remaining_quantity
        approver_full = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username

        if is_manager:
            batch.remaining_quantity = target_qty
            if target_qty > batch.received_quantity:
                batch.received_quantity = target_qty
            if target_qty == Decimal("0.000"):
                batch.status = Batch.Status.DEPLETED
            elif batch.status == Batch.Status.DEPLETED and batch.expiry_date >= timezone.localdate():
                batch.status = Batch.Status.AVAILABLE
            batch.save()
            ref_str = f"APPROVED|{request.user.id}|{approver_full}|{data['reason']}"
        else:
            ref_str = f"PENDING_APPROVAL|||{data['reason']}"

        txn = StockTransaction.objects.create(
            batch=batch,
            transaction_type=StockTransaction.TransactionType.ADJUSTMENT,
            quantity=delta,
            unit=batch.unit,
            reference_number=ref_str[:100],
            remarks=data.get("remarks", ""),
            performed_by=request.user,
            transaction_date=timezone.localdate(),
        )

        record_audit_log(
            user=request.user,
            action=AuditLog.Action.STOCK_ADJUSTMENT,
            entity_type="StockTransaction",
            entity_id=str(txn.id),
            description=f"Stock adjustment ({delta:+}) on {batch.batch_number}",
            request=request,
            module="Stock",
            frontend_action="ADJUSTMENT_APPROVE" if is_manager else "ADJUSTMENT_REQUEST",
            affected_record=f"{batch.chemical.name} — {batch.batch_number}",
            previous_value=f"{prev_qty} {batch.unit}",
            updated_value=(
                f"{target_qty} {batch.unit}"
                if is_manager
                else f"Pending ({prev_qty} -> {target_qty} {batch.unit})"
            ),
            notes=data["reason"],
        )

        if is_manager:
            _maybe_create_low_stock_alert(batch.chemical)

        return Response(
            StockTransactionSerializer(txn).data,
            status=status.HTTP_201_CREATED,
        )


class StockAdjustmentReviewView(APIView):
    permission_classes = [IsQCManagerOrAdmin]

    @transaction.atomic
    def post(self, request, pk):
        serializer = StockAdjustmentReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        decision = serializer.validated_data["decision"]
        note = serializer.validated_data.get("note", "").strip()

        txn = get_object_or_404(
            StockTransaction.objects.select_for_update().select_related(
                "batch", "batch__chemical"
            ),
            pk=pk,
            transaction_type=StockTransaction.TransactionType.ADJUSTMENT,
        )
        if not (txn.reference_number or "").startswith("PENDING_APPROVAL"):
            return Response(
                {"detail": "This adjustment has already been reviewed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        batch = Batch.objects.select_for_update().get(pk=txn.batch_id)
        prev_qty = batch.remaining_quantity
        reason = (
            txn.reference_number.split("|", 3)[3]
            if txn.reference_number.count("|") >= 3
            else ""
        )
        approver_full = f"{request.user.first_name} {request.user.last_name}".strip() or request.user.username

        if decision == "Approved":
            target_qty = batch.remaining_quantity + txn.quantity
            if target_qty < Decimal("0.000"):
                return Response(
                    {"detail": "Cannot approve adjustment because it would result in negative stock."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            batch.remaining_quantity = target_qty
            if target_qty > batch.received_quantity:
                batch.received_quantity = target_qty
            if target_qty == Decimal("0.000"):
                batch.status = Batch.Status.DEPLETED
            elif batch.status == Batch.Status.DEPLETED and batch.expiry_date >= timezone.localdate():
                batch.status = Batch.Status.AVAILABLE
            batch.save()
            txn.reference_number = f"APPROVED|{request.user.id}|{approver_full}|{reason}"[:100]
        else:
            txn.reference_number = f"REJECTED|{request.user.id}|{approver_full}|{reason}"[:100]

        if note:
            txn.remarks = f"{txn.remarks} | Review: {note}".strip(" |")
        txn.save(update_fields=["reference_number", "remarks"])

        record_audit_log(
            user=request.user,
            action=AuditLog.Action.STOCK_ADJUSTMENT,
            entity_type="StockTransaction",
            entity_id=str(txn.id),
            description=f"{decision} stock adjustment on {batch.batch_number}",
            request=request,
            module="Stock",
            frontend_action=(
                "ADJUSTMENT_APPROVE" if decision == "Approved" else "ADJUSTMENT_REJECT"
            ),
            affected_record=f"{batch.chemical.name} — {batch.batch_number}",
            previous_value=f"{prev_qty} {batch.unit}",
            updated_value=f"{batch.remaining_quantity} {batch.unit}",
            notes=note or reason,
        )

        if decision == "Approved":
            _maybe_create_low_stock_alert(batch.chemical)

        return Response(StockTransactionSerializer(txn).data, status=status.HTTP_200_OK)
