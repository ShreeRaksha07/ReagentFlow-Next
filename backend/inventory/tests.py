from datetime import date, timedelta
from decimal import Decimal
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from inventory.models import Batch, Chemical, InventoryDocument

User = get_user_model()


class InventoryApiTests(TestCase):
    def setUp(self):
        if hasattr(default_storage, "_client"):
            default_storage._client = None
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
        self.viewer = User.objects.create_user(
            username="viewer1",
            email="viewer@sakthi.local",
            password="Password123!",
            role="VIEWER",
            is_email_verified=True,
            approval_status="APPROVED",
        )
        self.chemical = Chemical.objects.create(
            name="Formaldehyde 37%",
            unit="L",
            pack_size=Decimal("5.000"),
            pack_price=Decimal("450.00"),
            category="Disinfectants",
            minimum_stock=Decimal("10.000"),
            storage_location="Store A",
        )

    def test_chemical_crud_and_permissions(self):
        self.client.force_authenticate(user=self.viewer)
        res = self.client.get("/api/v1/chemicals/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)

        res_create_denied = self.client.post(
            "/api/v1/chemicals/",
            {"name": "Glutaraldehyde", "unit": "L"},
            format="json",
        )
        self.assertEqual(res_create_denied.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.staff)
        res_create = self.client.post(
            "/api/v1/chemicals/",
            {
                "name": "Glutaraldehyde",
                "unit": "L",
                "category": "Disinfectants",
                "minStockLevel": 5,
            },
            format="json",
        )
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        chem_id = res_create.data["id"]

        res_archive = self.client.patch(
            f"/api/v1/chemicals/{chem_id}/",
            {"isArchived": True},
            format="json",
        )
        self.assertEqual(res_archive.status_code, status.HTTP_200_OK)
        self.assertTrue(res_archive.data["isArchived"])

        # Staff cannot delete chemical; QC Manager can
        self.assertEqual(
            self.client.delete(f"/api/v1/chemicals/{chem_id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.client.force_authenticate(user=self.manager)
        self.assertEqual(
            self.client.delete(f"/api/v1/chemicals/{chem_id}/").status_code,
            status.HTTP_204_NO_CONTENT,
        )

    def test_batch_create_and_quarantine_permissions(self):
        self.client.force_authenticate(user=self.staff)
        today = date.today()
        res = self.client.post(
            "/api/v1/batches/",
            {
                "chemicalId": str(self.chemical.id),
                "batchNumber": "LOT-001",
                "receivedQuantity": 20,
                "receivedDate": today.isoformat(),
                "expiryDate": (today + timedelta(days=90)).isoformat(),
                "storageLocation": "Rack 1",
                "purchasePackPrice": "450.00",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        batch_id = res.data["id"]
        self.assertEqual(res.data["availableQuantity"], 20.0)

        # Staff cannot quarantine
        res_q_denied = self.client.post(
            f"/api/v1/batches/{batch_id}/quarantine/",
            {"isQuarantined": True, "quarantineReason": "Leakage"},
            format="json",
        )
        self.assertEqual(res_q_denied.status_code, status.HTTP_403_FORBIDDEN)

        # QC Manager can quarantine and release
        self.client.force_authenticate(user=self.manager)
        res_q = self.client.post(
            f"/api/v1/batches/{batch_id}/quarantine/",
            {"isQuarantined": True, "quarantineReason": "Leakage"},
            format="json",
        )
        self.assertEqual(res_q.status_code, status.HTTP_200_OK)
        self.assertTrue(res_q.data["isQuarantined"])

    @override_settings(
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="test-service-role-key",
        SUPABASE_BUCKET_NAME="reagentflow-documents",
    )
    @patch("inventory.storage.create_client")
    def test_document_upload_download_delete(self, mock_create_client):
        stored_objects = {}
        mock_bucket = MagicMock()
        mock_bucket.upload.side_effect = lambda path, data, file_options=None: stored_objects.__setitem__(path, data)
        mock_bucket.exists.side_effect = lambda path: path in stored_objects
        mock_bucket.download.side_effect = lambda path: stored_objects[path]
        mock_bucket.remove.side_effect = lambda paths: [stored_objects.pop(p, None) for p in paths]
        mock_create_client.return_value.storage.from_.return_value = mock_bucket

        # Viewer cannot upload
        self.client.force_authenticate(user=self.viewer)
        uploaded_viewer = SimpleUploadedFile("sds.txt", b"Safety data", content_type="text/plain")
        self.assertEqual(
            self.client.post(
                "/api/v1/documents/",
                {"name": "sds.txt", "category": "Safety Data Sheets (SDS)", "file": uploaded_viewer},
                format="multipart",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Staff can upload
        self.client.force_authenticate(user=self.staff)
        uploaded = SimpleUploadedFile("sds.txt", b"Safety data", content_type="text/plain")
        res = self.client.post(
            "/api/v1/documents/",
            {
                "name": "sds.txt",
                "category": "Safety Data Sheets (SDS)",
                "chemicalId": str(self.chemical.id),
                "summary": "SDS file",
                "file": uploaded,
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        doc_id = res.data["id"]
        self.assertEqual(res.data["storageMode"], "backend")
        self.assertEqual(res.data["fileType"], "TXT")
        self.assertEqual(res.data["fileUrl"], f"/api/v1/documents/{doc_id}/download/")
        self.assertEqual(len(stored_objects), 1)
        stored_path = next(iter(stored_objects.keys()))
        self.assertTrue(stored_path.startswith("documents/"))
        self.assertTrue(stored_path.endswith("_sds.txt"))

        # Unauthenticated download is rejected
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.client.get(f"/api/v1/documents/{doc_id}/download/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Authenticated download succeeds
        self.client.force_authenticate(user=self.viewer)
        dl = self.client.get(f"/api/v1/documents/{doc_id}/download/")
        self.assertEqual(dl.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(dl.streaming_content), b"Safety data")
        dl.close()

        # Staff cannot delete; Manager can
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(
            self.client.delete(f"/api/v1/documents/{doc_id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.client.force_authenticate(user=self.manager)
        self.assertEqual(
            self.client.delete(f"/api/v1/documents/{doc_id}/").status_code,
            status.HTTP_204_NO_CONTENT,
        )
        self.assertEqual(len(stored_objects), 0)
        self.assertFalse(InventoryDocument.objects.filter(pk=doc_id).exists())

    @override_settings(
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="super-secret-service-key",
        SUPABASE_BUCKET_NAME="reagentflow-documents",
    )
    @patch("inventory.storage.create_client")
    def test_supabase_upload_download_delete_failures_and_missing_config(self, mock_create_client):
        mock_bucket = MagicMock()
        mock_create_client.return_value.storage.from_.return_value = mock_bucket

        # 1. Upload failure leaves no DB record
        mock_bucket.upload.side_effect = RuntimeError("Supabase 500")
        self.client.force_authenticate(user=self.staff)
        res_up_fail = self.client.post(
            "/api/v1/documents/",
            {
                "name": "fail.pdf",
                "category": "Safety Data Sheets (SDS)",
                "file": SimpleUploadedFile("fail.pdf", b"%PDF-1.4", content_type="application/pdf"),
            },
            format="multipart",
        )
        self.assertEqual(res_up_fail.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn("super-secret-service-key", str(res_up_fail.data))
        self.assertEqual(InventoryDocument.objects.count(), 0)

        # 2. Successful upload followed by download failure & delete failure
        mock_bucket.upload.side_effect = None
        res_ok = self.client.post(
            "/api/v1/documents/",
            {
                "name": "coa.pdf",
                "category": "Chemical Certificates",
                "file": SimpleUploadedFile("coa.pdf", b"%PDF-1.4", content_type="application/pdf"),
            },
            format="multipart",
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        doc_id = res_ok.data["id"]

        mock_bucket.exists.return_value = True
        mock_bucket.download.side_effect = RuntimeError("Network error")
        res_dl_fail = self.client.get(f"/api/v1/documents/{doc_id}/download/")
        self.assertEqual(res_dl_fail.status_code, status.HTTP_502_BAD_GATEWAY)

        mock_bucket.remove.side_effect = RuntimeError("Delete failed")
        self.client.force_authenticate(user=self.manager)
        res_del_fail = self.client.delete(f"/api/v1/documents/{doc_id}/")
        self.assertEqual(res_del_fail.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertTrue(InventoryDocument.objects.filter(pk=doc_id).exists())

        # 3. Missing Supabase environment configuration
        with override_settings(SUPABASE_URL="", SUPABASE_SERVICE_ROLE_KEY=""):
            res_missing = self.client.post(
                "/api/v1/documents/",
                {
                    "name": "noconf.pdf",
                    "category": "Safety Data Sheets (SDS)",
                    "file": SimpleUploadedFile("noconf.pdf", b"data", content_type="application/pdf"),
                },
                format="multipart",
            )
            self.assertEqual(res_missing.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
            self.assertIn("SUPABASE_URL", res_missing.data["detail"])

    def test_legacy_local_file_fallback_download(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            local_dir = Path(tmpdir) / "documents"
            local_dir.mkdir(parents=True, exist_ok=True)
            legacy_file = local_dir / "legacy_sds.txt"
            legacy_file.write_bytes(b"Legacy local content")

            with override_settings(
                MEDIA_ROOT=Path(tmpdir),
                SUPABASE_URL="",
                SUPABASE_SERVICE_ROLE_KEY="",
            ):
                doc = InventoryDocument.objects.create(
                    name="legacy_sds.txt",
                    category="Safety Data Sheets (SDS)",
                    uploaded_by=self.staff,
                    file_type="TXT",
                    file_size_label="1 KB",
                )
                InventoryDocument.objects.filter(pk=doc.pk).update(file="documents/legacy_sds.txt")

                self.client.force_authenticate(user=self.viewer)
                dl = self.client.get(f"/api/v1/documents/{doc.id}/download/")
                self.assertEqual(dl.status_code, status.HTTP_200_OK)
                self.assertEqual(b"".join(dl.streaming_content), b"Legacy local content")
                dl.close()

    def test_dashboard_reports_and_settings(self):
        self.client.force_authenticate(user=self.manager)
        summary = self.client.get("/api/v1/dashboard/summary/")
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(summary.data["totalChemicals"], 1)

        csv_res = self.client.get("/api/v1/reports/current-stock/?format=csv")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])

        settings_res = self.client.get("/api/v1/settings/")
        self.assertEqual(settings_res.status_code, status.HTTP_200_OK)
        bad_put = self.client.put(
            "/api/v1/settings/",
            {"expiryThresholds": {"criticalDays": 40, "warningDays": 30, "advisoryDays": 90}},
            format="json",
        )
        self.assertEqual(bad_put.status_code, status.HTTP_400_BAD_REQUEST)
        good_put = self.client.put(
            "/api/v1/settings/",
            {"expiryThresholds": {"criticalDays": 5, "warningDays": 25, "advisoryDays": 60}},
            format="json",
        )
        self.assertEqual(good_put.status_code, status.HTTP_200_OK)
        self.assertEqual(good_put.data["expiryThresholds"]["criticalDays"], 5)
