from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from suppliers.models import Supplier

User = get_user_model()


class SupplierApiTests(TestCase):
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
        self.supplier = Supplier.objects.create(
            supplier_name="AgroChem India",
            contact_person="Ravi",
            email="ravi@agrochem.in",
            phone="9876543210",
        )

    def test_supplier_permissions_and_crud(self):
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(
            self.client.get("/api/v1/suppliers/").status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/suppliers/", {"name": "New Vendor"}, format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.manager)
        create_res = self.client.post(
            "/api/v1/suppliers/",
            {"name": "BioLab Supplies", "status": "Active"},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        sup_id = create_res.data["id"]

        patch_res = self.client.patch(
            f"/api/v1/suppliers/{sup_id}/",
            {"status": "Inactive"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["status"], "Inactive")
