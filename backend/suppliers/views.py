from django.db.models import Q
from rest_framework import generics, status
from rest_framework.response import Response

from accounts.permissions import IsViewerReadOnlyOrManagerWrite
from audit.models import AuditLog
from audit.utils import record_audit_log

from .models import Supplier
from .serializers import SupplierSerializer


class SupplierListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsViewerReadOnlyOrManagerWrite]
    serializer_class = SupplierSerializer

    def get_queryset(self):
        qs = Supplier.objects.all().order_by("supplier_name")
        search = self.request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(supplier_name__icontains=search)
                | Q(contact_person__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )
        is_active = self.request.query_params.get("is_active")
        if is_active in {"true", "false"}:
            qs = qs.filter(is_active=(is_active == "true"))
        return qs

    def perform_create(self, serializer):
        supplier = serializer.save()
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.SUPPLIER_CREATE,
            entity_type="Supplier",
            entity_id=str(supplier.id),
            description=f"Created supplier {supplier.supplier_name}",
            request=self.request,
            module="Suppliers",
            frontend_action="CREATE",
            affected_record=supplier.supplier_name,
            previous_value="None",
            updated_value=f"Status: {'Active' if supplier.is_active else 'Inactive'}",
        )


class SupplierDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsViewerReadOnlyOrManagerWrite]
    serializer_class = SupplierSerializer
    queryset = Supplier.objects.all()

    def perform_update(self, serializer):
        existing = self.get_object()
        prev_status = "Active" if existing.is_active else "Inactive"
        supplier = serializer.save()
        new_status = "Active" if supplier.is_active else "Inactive"
        record_audit_log(
            user=self.request.user,
            action=AuditLog.Action.SUPPLIER_UPDATE,
            entity_type="Supplier",
            entity_id=str(supplier.id),
            description=f"Updated supplier {supplier.supplier_name}",
            request=self.request,
            module="Suppliers",
            frontend_action="UPDATE",
            affected_record=supplier.supplier_name,
            previous_value=f"Status: {prev_status}",
            updated_value=f"Status: {new_status}",
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        sup_id = str(instance.id)
        sup_name = instance.supplier_name
        instance.delete()
        record_audit_log(
            user=request.user,
            action=AuditLog.Action.OTHER,
            entity_type="Supplier",
            entity_id=sup_id,
            description=f"Deleted supplier {sup_name}",
            request=request,
            module="Suppliers",
            frontend_action="DELETE",
            affected_record=sup_name,
            previous_value=sup_name,
            updated_value="Deleted",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)
