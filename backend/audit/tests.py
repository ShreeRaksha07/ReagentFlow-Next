from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from audit.models import AuditLog

User = get_user_model()


class AuditLogApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.manager = User.objects.create_user(
            username="qc_mgr",
            email="qc@sakthi.local",
            password="Password123!",
            role="QC_MANAGER",
            is_email_verified=True,
            approval_status="APPROVED",
        )
        self.staff = User.objects.create_user(
            username="staff1",
            email="staff@sakthi.local",
            password="Password123!",
            role="STAFF",
            is_email_verified=True,
            approval_status="APPROVED",
        )
        AuditLog.objects.create(
            user=self.manager,
            action=AuditLog.Action.OTHER,
            entity_type="System",
            description="Test audit entry",
        )

    def test_audit_log_permissions(self):
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(
            self.client.get("/api/v1/audit-logs/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.manager)
        res = self.client.get("/api/v1/audit-logs/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
