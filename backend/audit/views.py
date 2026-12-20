from django.db.models import Q
from rest_framework import generics

from accounts.permissions import IsQCManagerOrAdmin

from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogListView(generics.ListAPIView):
    permission_classes = [IsQCManagerOrAdmin]
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        qs = AuditLog.objects.select_related("user").all().order_by("-timestamp")
        action = self.request.query_params.get("action")
        if action:
            qs = qs.filter(action=action)
        entity_type = self.request.query_params.get("entity_type")
        if entity_type:
            qs = qs.filter(entity_type__iexact=entity_type)
        search = self.request.query_params.get("search", "").strip()
        if search:
            qs = qs.filter(
                Q(description__icontains=search)
                | Q(entity_type__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__username__icontains=search)
            )
        return qs
