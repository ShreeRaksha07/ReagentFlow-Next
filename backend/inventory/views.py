import mimetypes
from decimal import Decimal

from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
from django.db.models import ProtectedError, Q
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import (
    IsActiveAuthenticated,
    IsQCManagerOrAdmin,
    IsViewerReadOnlyOrStaffWrite,
)
from audit.models import AuditLog
from audit.utils import record_audit_log

from .models import Batch, Chemical, InventoryDocument
from .serializers import (
    BatchSerializer,
    ChemicalSerializer,
    InventoryDocumentSerializer,
)
from .storage import SupabaseStorageError


class ChemicalListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = ChemicalSerializer

    def get_queryset(self):
        qs = Chemical.objects.all().order_by("name")
        search = self.request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(category__icontains=search)
                | Q(description__icontains=search)
                | Q(storage_location__icontains=search)
            )
        category = self.request.query_params.get("category", "").strip()
        if category and category != "ALL":
            qs = qs.filter(category__iexact=category)
        is_active = self.request.query_params.get("is_active")
        if is_active in {"true", "false"}:
            qs = qs.filter(is_active=(is_active == "true"))
        return qs

    def perform_create(self, serializer):
        chemical = serializer.save()
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.CHEMICAL_CREATE,
            entity_type="Chemical",
            entity_id=str(chemical.id),
            description=f"Created chemical {chemical.name}",
            request=self.request,
            module="Chemicals",
            frontend_action="CREATE",
            affected_record=chemical.name,
            previous_value="None",
            updated_value=f"Category: {chemical.category or 'General'}, Min: {chemical.minimum_stock} {chemical.unit}",
        )


class ChemicalDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = ChemicalSerializer
    queryset = Chemical.objects.all()

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [IsQCManagerOrAdmin()]
        return super().get_permissions()

    def perform_update(self, serializer):
        existing = self.get_object()
        prev_active = existing.is_active
        prev_summary = (
            f"Min: {existing.minimum_stock} {existing.unit}, "
            f"Category: {existing.category}, Active: {prev_active}"
        )
        chemical = serializer.save()
        is_archive_toggle = prev_active != chemical.is_active
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.CHEMICAL_UPDATE,
            entity_type="Chemical",
            entity_id=str(chemical.id),
            description=f"Updated chemical {chemical.name}",
            request=self.request,
            module="Chemicals",
            frontend_action=(
                ("ARCHIVE" if not chemical.is_active else "RESTORE")
                if is_archive_toggle
                else "UPDATE"
            ),
            affected_record=chemical.name,
            previous_value=prev_summary,
            updated_value=(
                f"Min: {chemical.minimum_stock} {chemical.unit}, "
                f"Category: {chemical.category}, Active: {chemical.is_active}"
            ),
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        name = instance.name
        chem_id = str(instance.id)
        try:
            instance.delete()
        except ProtectedError:
            return Response(
                {
                    "detail": (
                        f"Cannot delete '{name}' because it has associated batches. "
                        "Archive it instead."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        record_audit_log(
            user=request.user,
            action=AuditLog.Action.OTHER,
            entity_type="Chemical",
            entity_id=chem_id,
            description=f"Deleted chemical {name}",
            request=request,
            module="Chemicals",
            frontend_action="DELETE",
            affected_record=name,
            previous_value=name,
            updated_value="Deleted",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BatchListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = BatchSerializer

    def get_queryset(self):
        qs = (
            Batch.objects.select_related("chemical", "supplier")
            .all()
            .order_by("expiry_date", "received_date")
        )
        chemical_id = self.request.query_params.get("chemical")
        if chemical_id:
            qs = qs.filter(chemical_id=chemical_id)
        supplier_id = self.request.query_params.get("supplier")
        if supplier_id:
            qs = qs.filter(supplier_id=supplier_id)
        batch_status = self.request.query_params.get("status")
        if batch_status:
            qs = qs.filter(status=batch_status)
        search = self.request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(batch_number__icontains=search)
                | Q(chemical__name__icontains=search)
                | Q(supplier__supplier_name__icontains=search)
                | Q(storage_location__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        batch = serializer.save()
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.BATCH_CREATE,
            entity_type="Batch",
            entity_id=str(batch.id),
            description=f"Registered batch {batch.batch_number} for {batch.chemical.name}",
            request=self.request,
            module="Batches",
            frontend_action="CREATE",
            affected_record=f"{batch.batch_number} ({batch.chemical.name})",
            previous_value="None",
            updated_value=f"Qty: {batch.received_quantity} {batch.unit}, Exp: {batch.expiry_date}",
        )


class BatchDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = BatchSerializer
    queryset = Batch.objects.select_related("chemical", "supplier").all()

    def perform_update(self, serializer):
        batch = serializer.save()
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.BATCH_UPDATE,
            entity_type="Batch",
            entity_id=str(batch.id),
            description=f"Updated batch {batch.batch_number}",
            request=self.request,
            module="Batches",
            frontend_action="UPDATE",
            affected_record=f"{batch.batch_number} ({batch.chemical.name})",
            previous_value="Batch record",
            updated_value=f"Status: {batch.status}, Exp: {batch.expiry_date}",
        )


class BatchQuarantineView(APIView):
    permission_classes = [IsQCManagerOrAdmin]

    @transaction.atomic
    def post(self, request, pk):
        batch = get_object_or_404(
            Batch.objects.select_for_update().select_related("chemical", "supplier"),
            pk=pk,
        )
        is_quarantined = request.data.get("isQuarantined")
        if is_quarantined is None:
            is_quarantined = batch.status != Batch.Status.QUARANTINED
        reason = str(request.data.get("quarantineReason", "") or "").strip()

        prev_status = batch.status
        if bool(is_quarantined):
            batch.status = Batch.Status.QUARANTINED
        else:
            today = timezone.localdate()
            if batch.remaining_quantity <= Decimal("0.000"):
                batch.status = Batch.Status.DEPLETED
            elif batch.expiry_date < today:
                batch.status = Batch.Status.EXPIRED
            else:
                batch.status = Batch.Status.AVAILABLE

        batch.save(update_fields=["status", "updated_at"])

        record_audit_log(
            user=request.user,
            action=AuditLog.Action.BATCH_UPDATE,
            entity_type="Batch",
            entity_id=str(batch.id),
            description=(
                f"{'Quarantined' if is_quarantined else 'Released'} batch {batch.batch_number}"
            ),
            request=request,
            module="Batches",
            frontend_action="QUARANTINE" if is_quarantined else "RELEASE_QUARANTINE",
            affected_record=f"{batch.batch_number} ({batch.chemical.name})",
            previous_value=f"Status: {prev_status}",
            updated_value=f"Status: {batch.status}",
            notes=reason,
        )
        return Response(BatchSerializer(batch).data, status=status.HTTP_200_OK)


class DocumentListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsViewerReadOnlyOrStaffWrite]
    serializer_class = InventoryDocumentSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        return (
            InventoryDocument.objects.select_related(
                "chemical", "batch", "supplier", "uploaded_by"
            )
            .all()
            .order_by("-created_at")
        )

    def create(self, request, *args, **kwargs):
        try:
            with transaction.atomic():
                return super().create(request, *args, **kwargs)
        except ImproperlyConfigured as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except SupabaseStorageError:
            return Response(
                {"detail": "Unable to upload document to storage service."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

    def perform_create(self, serializer):
        doc = serializer.save()
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.OTHER,
            entity_type="InventoryDocument",
            entity_id=str(doc.id),
            description=f"Uploaded document {doc.name}",
            request=self.request,
            module="Documents",
            frontend_action="UPLOAD",
            affected_record=doc.name,
            previous_value="None",
            updated_value=f"Category: {doc.category}",
        )


class DocumentDetailView(generics.RetrieveDestroyAPIView):
    permission_classes = [IsActiveAuthenticated]
    serializer_class = InventoryDocumentSerializer
    queryset = InventoryDocument.objects.select_related(
        "chemical", "batch", "supplier", "uploaded_by"
    ).all()

    def get_permissions(self):
        if self.request.method == "DELETE":
            return [IsQCManagerOrAdmin()]
        return super().get_permissions()

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        doc_id = str(instance.id)
        doc_name = instance.name
        doc_cat = instance.category

        if instance.file and instance.file.name:
            try:
                instance.file.storage.delete(instance.file.name)
            except ImproperlyConfigured as exc:
                return Response(
                    {"detail": str(exc)},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            except SupabaseStorageError:
                return Response(
                    {"detail": "Unable to delete document file from storage service."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        instance.delete()
        record_audit_log(
            user=request.user,
            action=AuditLog.Action.OTHER,
            entity_type="InventoryDocument",
            entity_id=doc_id,
            description=f"Deleted document {doc_name}",
            request=request,
            module="Documents",
            frontend_action="DELETE",
            affected_record=doc_name,
            previous_value=f"Category: {doc_cat}",
            updated_value="Removed from document repository",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class DocumentDownloadView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        doc = get_object_or_404(InventoryDocument, pk=pk)
        if doc.file and doc.file.name:
            try:
                if doc.file.storage.exists(doc.file.name):
                    mime_type, _ = mimetypes.guess_type(doc.name)
                    return FileResponse(
                        doc.file.open("rb"),
                        as_attachment=True,
                        filename=doc.name,
                        content_type=mime_type or "application/octet-stream",
                    )
            except ImproperlyConfigured as exc:
                return Response(
                    {"detail": str(exc)},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            except SupabaseStorageError:
                return Response(
                    {"detail": "Unable to download document from storage service."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        content = doc.content_preview or f"{doc.name}\nCategory: {doc.category}\n{doc.summary}"
        response = HttpResponse(content, content_type="text/plain; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{doc.name}"'
        return response
