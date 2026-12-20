from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from audit.models import AuditLog
from inventory.models import Batch, Chemical
from suppliers.models import Supplier

User = get_user_model()


class StockTransactionApiTests(TestCase):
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
        self.chemical = Chemical.objects.create(
            name="Sodium Hypochlorite",
            unit="L",
            pack_size=Decimal("10.000"),
            pack_price=Decimal("300.00"),
            minimum_stock=Decimal("5.000"),
        )
        self.supplier = Supplier.objects.create(supplier_name="ChemSupply")
        today = date.today()
        self.batch = Batch.objects.create(
            chemical=self.chemical,
            supplier=self.supplier,
            batch_number="SH-101",
            received_date=today,
            expiry_date=today + timedelta(days=60),
            received_quantity=Decimal("10.000"),
            remaining_quantity=Decimal("10.000"),
            unit="L",
        )

    def test_stock_in_and_out_prevents_negative_stock(self):
        self.client.force_authenticate(user=self.staff)
        # Stock-In existing batch
        in_res = self.client.post(
            "/api/v1/stock/in/",
            {
                "chemicalId": str(self.chemical.id),
                "mode": "existing_batch",
                "batchId": str(self.batch.id),
                "quantity": 5,
                "supplierId": str(self.supplier.id),
                "receivedDate": date.today().isoformat(),
                "referenceNumber": "PO-99",
            },
            format="json",
        )
        self.assertEqual(in_res.status_code, status.HTTP_201_CREATED)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.remaining_quantity, Decimal("15.000"))

        # Prevent negative stock on Stock-Out
        over_res = self.client.post(
            "/api/v1/stock/out/",
            {
                "chemicalId": str(self.chemical.id),
                "requiredQuantity": 20,
                "allocations": [{"batchId": str(self.batch.id), "quantity": 20}],
                "usagePurpose": "Sanitation",
                "departmentOrLocation": "Hatchery",
                "issuedTo": "Unit 1",
            },
            format="json",
        )
        self.assertEqual(over_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid Stock-Out
        out_res = self.client.post(
            "/api/v1/stock/out/",
            {
                "chemicalId": str(self.chemical.id),
                "requiredQuantity": 12,
                "allocations": [{"batchId": str(self.batch.id), "quantity": 12}],
                "usagePurpose": "Sanitation",
                "departmentOrLocation": "Hatchery",
                "issuedTo": "Unit 1",
            },
            format="json",
        )
        self.assertEqual(out_res.status_code, status.HTTP_201_CREATED)
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.remaining_quantity, Decimal("3.000"))
        self.assertTrue(AuditLog.objects.filter(action=AuditLog.Action.STOCK_OUT).exists())

    def test_adjustment_pending_and_manager_review(self):
        self.client.force_authenticate(user=self.staff)
        adj_res = self.client.post(
            "/api/v1/stock/adjustments/",
            {
                "batchId": str(self.batch.id),
                "adjustedQuantity": 8,
                "reason": "Spill loss",
                "remarks": "Minor spill",
            },
            format="json",
        )
        self.assertEqual(adj_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(adj_res.data["approvalStatus"], "Pending Approval")
        tx_id = adj_res.data["id"]

        # Staff cannot review
        self.assertEqual(
            self.client.post(
                f"/api/v1/stock/adjustments/{tx_id}/review/",
                {"decision": "Approved"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Manager approves
        self.client.force_authenticate(user=self.manager)
        rev_res = self.client.post(
            f"/api/v1/stock/adjustments/{tx_id}/review/",
            {"decision": "Approved", "note": "Verified"},
            format="json",
        )
        self.assertEqual(rev_res.status_code, status.HTTP_200_OK)
        self.assertEqual(rev_res.data["approvalStatus"], "Approved")
        self.batch.refresh_from_db()
        self.assertEqual(self.batch.remaining_quantity, Decimal("8.000"))
