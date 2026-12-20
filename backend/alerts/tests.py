from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from inventory.models import Chemical

User = get_user_model()


class AlertApiTests(TestCase):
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
        Chemical.objects.create(
            name="Chlorine Dioxide",
            unit="L",
            pack_size=Decimal("5.000"),
            pack_price=Decimal("200.00"),
            minimum_stock=Decimal("10.000"),
        )

    def test_alerts_sync_read_and_acknowledge(self):
        self.client.force_authenticate(user=self.staff)
        res = self.client.get("/api/v1/alerts/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(res.data), 1)
        alert_id = res.data[0]["id"]

        read_res = self.client.post(f"/api/v1/alerts/{alert_id}/read/")
        self.assertEqual(read_res.status_code, status.HTTP_200_OK)
        self.assertTrue(read_res.data["isRead"])

        # Staff cannot acknowledge
        self.assertEqual(
            self.client.post(f"/api/v1/alerts/{alert_id}/acknowledge/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # QC Manager can acknowledge
        self.client.force_authenticate(user=self.manager)
        ack_res = self.client.post(f"/api/v1/alerts/{alert_id}/acknowledge/")
        self.assertEqual(ack_res.status_code, status.HTTP_200_OK)
        self.assertTrue(ack_res.data["isAcknowledged"])
