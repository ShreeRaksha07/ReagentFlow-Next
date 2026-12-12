import hashlib
import re
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import EmailVerificationToken, EmployeeSession
from audit.models import AuditLog

User = get_user_model()


class AuthAndEmployeeManagementTests(APITestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.admin = User.objects.create_user(
            username="admin_user",
            email="admin@reagentflow.local",
            password="StrongPassword123!",
            first_name="System",
            last_name="Admin",
            role="ADMIN",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.qc_manager = User.objects.create_user(
            username="qc_manager",
            email="qc@reagentflow.local",
            password="StrongPassword123!",
            first_name="QC",
            last_name="Manager",
            role="QC_MANAGER",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.staff = User.objects.create_user(
            username="staff_user",
            email="staff@reagentflow.local",
            password="StrongPassword123!",
            first_name="Lab",
            last_name="Staff",
            role="STAFF",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.viewer = User.objects.create_user(
            username="viewer_user",
            email="viewer@reagentflow.local",
            password="StrongPassword123!",
            first_name="Lab",
            last_name="Viewer",
            role="VIEWER",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )

    @staticmethod
    def _extract_token_from_outbox(index: int = -1) -> str:
        body = mail.outbox[index].body
        match = re.search(r"token=([A-Za-z0-9_-]+)", body)
        assert match is not None, f"Verification token link not found in email body: {body}"
        return match.group(1)

    def test_registration_email_verification_and_admin_approval_workflow(self):
        # 1. Register -> STAFF, unverified, PENDING_EMAIL, inactive, no JWT tokens
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(
                reverse("auth-register"),
                {
                    "name": "Priya Sharma",
                    "email": "priya@sakthipoultry.local",
                    "department": "Quality Control",
                    "password": "ValidPassword!2026",
                },
                format="json",
            )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertNotIn("access", res.data)
        self.assertNotIn("refresh", res.data)
        self.assertEqual(res.data["user"]["role"], "STAFF")
        self.assertFalse(res.data["user"]["isEmailVerified"])
        self.assertEqual(res.data["user"]["approvalStatus"], "PENDING_EMAIL")

        created = User.objects.get(email="priya@sakthipoultry.local")
        self.assertTrue(created.check_password("ValidPassword!2026"))
        self.assertFalse(created.is_active)
        self.assertFalse(created.is_email_verified)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Sakthi Poultry - Verify", mail.outbox[0].subject)
        first_token = self._extract_token_from_outbox(0)

        # Stored hash must not equal raw token
        token_row = EmailVerificationToken.objects.get(user=created)
        self.assertNotEqual(token_row.token_hash, first_token)

        # Unverified user cannot log in
        login_unverified = self.client.post(
            reverse("auth-login"),
            {"email": "priya@sakthipoultry.local", "password": "ValidPassword!2026"},
            format="json",
        )
        self.assertEqual(login_unverified.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. Resend verification invalidates first token and sends second token
        with self.captureOnCommitCallbacks(execute=True):
            resend_res = self.client.post(
                reverse("auth-resend-verification"),
                {"email": "priya@sakthipoultry.local"},
                format="json",
            )
        self.assertEqual(resend_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)
        second_token = self._extract_token_from_outbox(1)

        # Old token must be rejected
        old_verify = self.client.post(
            reverse("auth-verify-email"),
            {"token": first_token},
            format="json",
        )
        self.assertEqual(old_verify.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Verify with second token -> is_email_verified=True, PENDING_APPROVAL, still inactive
        verify_res = self.client.post(
            reverse("auth-verify-email"),
            {"token": second_token},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        created.refresh_from_db()
        self.assertTrue(created.is_email_verified)
        self.assertEqual(created.approval_status, User.ApprovalStatus.PENDING_APPROVAL)
        self.assertFalse(created.is_active)

        # Reusing the same token must fail
        reuse_res = self.client.post(
            reverse("auth-verify-email"),
            {"token": second_token},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Pending approval user cannot log in
        login_pending = self.client.post(
            reverse("auth-login"),
            {"email": "priya@sakthipoultry.local", "password": "ValidPassword!2026"},
            format="json",
        )
        self.assertEqual(login_pending.status_code, status.HTTP_401_UNAUTHORIZED)

        # Non-admin cannot view pending list or approve
        self.client.force_authenticate(user=self.qc_manager)
        self.assertEqual(
            self.client.get(reverse("employee-pending-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(reverse("employee-approve", args=[created.pk])).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # 4. ADMIN sees pending employee and approves
        self.client.force_authenticate(user=self.admin)
        pending_list = self.client.get(reverse("employee-pending-list"))
        self.assertEqual(pending_list.status_code, status.HTTP_200_OK)
        self.assertTrue(any(u["email"] == "priya@sakthipoultry.local" for u in pending_list.data))

        approve_res = self.client.post(reverse("employee-approve", args=[created.pk]))
        self.assertEqual(approve_res.status_code, status.HTTP_200_OK)
        created.refresh_from_db()
        self.assertEqual(created.approval_status, User.ApprovalStatus.APPROVED)
        self.assertTrue(created.is_active)
        self.assertEqual(created.approved_by, self.admin)
        self.assertIsNotNone(created.approved_at)

        # 5. Approved employee can now log in
        self.client.force_authenticate(user=None)
        login_ok = self.client.post(
            reverse("auth-login"),
            {"email": "priya@sakthipoultry.local", "password": "ValidPassword!2026"},
            format="json",
        )
        self.assertEqual(login_ok.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_ok.data)
        self.assertIn("refresh", login_ok.data)

    def test_reject_employee_blocks_login_and_admin_cannot_self_approve(self):
        pending_user = User.objects.create_user(
            username="pending_user",
            email="pending@sakthipoultry.local",
            password="ValidPassword!2026",
            role="STAFF",
            is_email_verified=True,
            approval_status=User.ApprovalStatus.PENDING_APPROVAL,
            is_active=False,
        )

        self.client.force_authenticate(user=self.admin)
        # Self-approve blocked
        self_approve = self.client.post(reverse("employee-approve", args=[self.admin.pk]))
        self.assertEqual(self_approve.status_code, status.HTTP_403_FORBIDDEN)

        # Reject pending user
        reject_res = self.client.post(
            reverse("employee-reject", args=[pending_user.pk]),
            {"reason": "Unrecognized department code."},
            format="json",
        )
        self.assertEqual(reject_res.status_code, status.HTTP_200_OK)
        pending_user.refresh_from_db()
        self.assertEqual(pending_user.approval_status, User.ApprovalStatus.REJECTED)
        self.assertFalse(pending_user.is_active)

        # Rejected user cannot log in
        self.client.force_authenticate(user=None)
        login_res = self.client.post(
            reverse("auth-login"),
            {"email": "pending@sakthipoultry.local", "password": "ValidPassword!2026"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_public_registration_rejects_privileged_role_and_duplicate_email(self):
        res_role = self.client.post(
            reverse("auth-register"),
            {
                "name": "Attacker",
                "email": "attacker@reagentflow.local",
                "password": "ValidPassword!2026",
                "role": "ADMIN",
            },
            format="json",
        )
        self.assertEqual(res_role.status_code, status.HTTP_400_BAD_REQUEST)

        res_dup = self.client.post(
            reverse("auth-register"),
            {
                "name": "Dup Staff",
                "email": "STAFF@reagentflow.local",
                "password": "ValidPassword!2026",
            },
            format="json",
        )
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_logout_session_tracking_and_activity_apis(self):
        # Bad credentials give generic error
        bad_pw = self.client.post(
            reverse("auth-login"),
            {"email": "staff@reagentflow.local", "password": "WrongPassword!"},
            format="json",
        )
        bad_email = self.client.post(
            reverse("auth-login"),
            {"email": "unknown@reagentflow.local", "password": "WrongPassword!"},
            format="json",
        )
        self.assertEqual(bad_pw.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(bad_email.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(bad_pw.data["detail"], bad_email.data["detail"])

        # Successful login creates ACTIVE EmployeeSession
        ok = self.client.post(
            reverse("auth-login"),
            {"email": "staff@reagentflow.local", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        access = ok.data["access"]
        refresh = ok.data["refresh"]

        session = EmployeeSession.objects.filter(user=self.staff).first()
        self.assertIsNotNone(session)
        self.assertEqual(session.status, EmployeeSession.Status.ACTIVE)
        self.assertIsNone(session.logout_at)
        self.assertNotEqual(session.token_jti, refresh)
        self.assertNotEqual(session.token_jti, access)
        decoded_refresh = RefreshToken(refresh)
        self.assertEqual(session.token_jti, str(decoded_refresh["jti"]))

        # AuditLog must never contain secrets
        login_log = AuditLog.objects.filter(action=AuditLog.Action.LOGIN, user=self.staff).first()
        self.assertIsNotNone(login_log)
        self.assertNotIn("StrongPassword123!", login_log.description)
        self.assertNotIn(access, str(login_log.metadata))
        self.assertNotIn(refresh, str(login_log.metadata))

        # Logout updates EmployeeSession to LOGGED_OUT
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        out = self.client.post(reverse("auth-logout"), {"refresh": refresh}, format="json")
        self.assertEqual(out.status_code, status.HTTP_200_OK)
        session.refresh_from_db()
        self.assertEqual(session.status, EmployeeSession.Status.LOGGED_OUT)
        self.assertIsNotNone(session.logout_at)

        # Create a stale ACTIVE session that should auto-mark EXPIRED on activity query
        EmployeeSession.objects.create(
            user=self.viewer,
            token_jti="stale-jti",
            expires_at=timezone.now() - timedelta(hours=1),
            status=EmployeeSession.Status.ACTIVE,
        )

        # Non-admin cannot access activity APIs
        self.assertEqual(
            self.client.get(reverse("employee-activity-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin can list, filter, and paginate activity
        self.client.force_authenticate(user=self.admin)
        act_list = self.client.get(reverse("employee-activity-list"))
        self.assertEqual(act_list.status_code, status.HTTP_200_OK)
        self.assertIn("results", act_list.data)
        self.assertEqual(len(act_list.data["results"]), 2)

        staff_act = self.client.get(
            reverse("employee-activity-detail", args=[self.staff.pk])
        )
        self.assertEqual(staff_act.status_code, status.HTTP_200_OK)
        self.assertEqual(staff_act.data["results"][0]["status"], "LOGGED_OUT")

        viewer_act = self.client.get(
            reverse("employee-activity-detail", args=[self.viewer.pk])
        )
        self.assertEqual(viewer_act.status_code, status.HTTP_200_OK)
        self.assertEqual(viewer_act.data["results"][0]["status"], "EXPIRED")

    def test_user_preferences_api(self):
        self.client.force_authenticate(user=self.staff)
        res = self.client.patch(
            reverse("auth-preferences"),
            {
                "preferredLanguage": "ta",
                "preferences": {"dateFormat": "YYYY-MM-DD", "inAppExpiryAlerts": True},
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["preferredLanguage"], "ta")
        self.staff.refresh_from_db()
        self.assertEqual(self.staff.preferred_language, "ta")
        self.assertEqual(self.staff.preferences["dateFormat"], "YYYY-MM-DD")

        # Unknown key rejected
        bad_key = self.client.patch(
            reverse("auth-preferences"),
            {"preferences": {"unknownSetting": True}},
            format="json",
        )
        self.assertEqual(bad_key.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid value types rejected
        bad_bool = self.client.patch(
            reverse("auth-preferences"),
            {"preferences": {"inAppExpiryAlerts": "yes"}},
            format="json",
        )
        self.assertEqual(bad_bool.status_code, status.HTTP_400_BAD_REQUEST)

        bad_int = self.client.patch(
            reverse("auth-preferences"),
            {"preferences": {"tablePageSize": 999}},
            format="json",
        )
        self.assertEqual(bad_int.status_code, status.HTTP_400_BAD_REQUEST)

    def test_logout_rejects_missing_malformed_expired_and_other_users_tokens(self):
        self.client.force_authenticate(user=self.staff)
        logs_before = AuditLog.objects.filter(action=AuditLog.Action.LOGOUT).count()

        self.assertEqual(
            self.client.post(reverse("auth-logout"), {}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(
                reverse("auth-logout"), {"refresh": "not.a.valid.jwt"}, format="json"
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        expired_token = RefreshToken.for_user(self.staff)
        expired_token.set_exp(lifetime=-timedelta(minutes=5))
        self.assertEqual(
            self.client.post(
                reverse("auth-logout"), {"refresh": str(expired_token)}, format="json"
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        other_refresh = str(RefreshToken.for_user(self.qc_manager))
        self.assertEqual(
            self.client.post(
                reverse("auth-logout"), {"refresh": other_refresh}, format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            AuditLog.objects.filter(action=AuditLog.Action.LOGOUT).count(),
            logs_before,
        )

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="", GOOGLE_OAUTH_CLIENT_SECRET="")
    def test_google_oauth_not_simulated_when_unconfigured(self):
        res = self.client.post(reverse("auth-google"), {"id_token": "fake"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    def test_role_restrictions_and_admin_employee_management(self):
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(
            self.client.get(reverse("employee-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.viewer)
        self.assertEqual(
            self.client.get(reverse("employee-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.qc_manager)
        self.assertEqual(
            self.client.get(reverse("employee-list")).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.patch(
                reverse("employee-role-update", args=[self.staff.pk]),
                {"role": "ADMIN"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        self.client.force_authenticate(user=self.admin)
        self.assertEqual(
            self.client.patch(
                reverse("employee-role-update", args=[self.admin.pk]),
                {"role": "STAFF"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(
                reverse("employee-status-update", args=[self.admin.pk]),
                {"is_active": False},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_expired_email_verification_token_rejected(self):
        unverified = User.objects.create_user(
            username="expired_user",
            email="expired@sakthipoultry.local",
            password="ValidPassword!2026",
            role="STAFF",
            is_email_verified=False,
            approval_status=User.ApprovalStatus.PENDING_EMAIL,
            is_active=False,
        )
        raw_token = "expired-raw-token-value-123456"
        EmailVerificationToken.objects.create(
            user=unverified,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=timezone.now() - timedelta(minutes=1),
        )

        res = self.client.post(
            reverse("auth-verify-email"),
            {"token": raw_token},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        unverified.refresh_from_db()
        self.assertFalse(unverified.is_email_verified)
        self.assertEqual(unverified.approval_status, User.ApprovalStatus.PENDING_EMAIL)

    def test_resend_verification_does_not_enumerate_emails(self):
        unverified = User.objects.create_user(
            username="pending_email_user",
            email="unverified@sakthipoultry.local",
            password="ValidPassword!2026",
            role="STAFF",
            is_email_verified=False,
            approval_status=User.ApprovalStatus.PENDING_EMAIL,
            is_active=False,
        )
        self.assertFalse(unverified.is_email_verified)

        with self.captureOnCommitCallbacks(execute=True):
            res_unknown = self.client.post(
                reverse("auth-resend-verification"),
                {"email": "nonexistent@sakthipoultry.local"},
                format="json",
            )
            res_verified = self.client.post(
                reverse("auth-resend-verification"),
                {"email": self.staff.email},
                format="json",
            )
            res_unverified = self.client.post(
                reverse("auth-resend-verification"),
                {"email": unverified.email},
                format="json",
            )

        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(res_verified.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unverified.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unknown.data, res_verified.data)
        self.assertEqual(res_verified.data, res_unverified.data)
        # Only 1 email sent (for the unverified account)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [unverified.email])

    def test_refresh_token_rotation_and_invalidation_on_reuse_and_logout(self):
        login_res = self.client.post(
            reverse("auth-login"),
            {"email": "staff@reagentflow.local", "password": "StrongPassword123!"},
            format="json",
        )
        first_refresh = login_res.data["refresh"]

        # Refresh once -> rotates refresh token and blacklists first_refresh
        rotate_res = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": first_refresh},
            format="json",
        )
        self.assertEqual(rotate_res.status_code, status.HTTP_200_OK)
        second_refresh = rotate_res.data["refresh"]
        self.assertNotEqual(first_refresh, second_refresh)

        # Reusing first_refresh must fail with 401
        reuse_old = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": first_refresh},
            format="json",
        )
        self.assertEqual(reuse_old.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout with second_refresh blacklists it too
        logout_res = self.client.post(
            reverse("auth-logout"),
            {"refresh": second_refresh},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        reuse_after_logout = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": second_refresh},
            format="json",
        )
        self.assertEqual(reuse_after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_username_collision_retry_on_concurrent_registration(self):
        # Force _generate_unique_username to collide with self.staff.username ("staff_user")
        with patch("accounts.serializers._generate_unique_username", return_value="staff_user"):
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(
                    reverse("auth-register"),
                    {
                        "name": "Concurrent User",
                        "email": "concurrent@sakthipoultry.local",
                        "password": "ValidPassword!2026",
                    },
                    format="json",
                )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        created = User.objects.get(email="concurrent@sakthipoultry.local")
        self.assertTrue(created.username.startswith("staff_user_"))
        self.assertNotEqual(created.username, "staff_user")

    def test_email_delivery_failure_does_not_block_registration_or_resend(self):
        with patch("accounts.views.send_mail", side_effect=RuntimeError("SMTP unavailable")):
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(
                    reverse("auth-register"),
                    {
                        "name": "Ravi Kumar",
                        "email": "ravi@sakthipoultry.local",
                        "password": "ValidPassword!2026",
                    },
                    format="json",
                )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(email="ravi@sakthipoultry.local").exists())
        self.assertEqual(len(mail.outbox), 0)

        # Once SMTP recovers, employee can resend verification and verify
        with self.captureOnCommitCallbacks(execute=True):
            resend = self.client.post(
                reverse("auth-resend-verification"),
                {"email": "ravi@sakthipoultry.local"},
                format="json",
            )
        self.assertEqual(resend.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        token = self._extract_token_from_outbox(0)
        verify = self.client.post(
            reverse("auth-verify-email"),
            {"token": token},
            format="json",
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)

    def test_suspended_employee_can_revoke_own_refresh_token_only(self):
        login_res = self.client.post(
            reverse("auth-login"),
            {"email": "staff@reagentflow.local", "password": "StrongPassword123!"},
            format="json",
        )
        access = login_res.data["access"]
        refresh = login_res.data["refresh"]
        session = EmployeeSession.objects.get(user=self.staff)

        # Admin suspends staff
        self.client.force_authenticate(user=self.admin)
        suspend_res = self.client.patch(
            reverse("employee-status-update", args=[self.staff.pk]),
            {"is_active": False},
            format="json",
        )
        self.assertEqual(suspend_res.status_code, status.HTTP_200_OK)

        # Suspended staff is blocked from protected business APIs
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(
            self.client.get(reverse("auth-me")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Suspended staff cannot revoke another user's refresh token
        other_refresh = str(RefreshToken.for_user(self.qc_manager))
        cross_logout = self.client.post(
            reverse("auth-logout"),
            {"refresh": other_refresh},
            format="json",
        )
        self.assertEqual(cross_logout.status_code, status.HTTP_403_FORBIDDEN)

        # Suspended staff CAN revoke their own refresh token and close EmployeeSession
        own_logout = self.client.post(
            reverse("auth-logout"),
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(own_logout.status_code, status.HTTP_200_OK)
        session.refresh_from_db()
        self.assertEqual(session.status, EmployeeSession.Status.LOGGED_OUT)
        self.assertIsNotNone(session.logout_at)

    def test_last_active_admin_protection_with_multiple_admins(self):
        second_admin = User.objects.create_user(
            username="admin_two",
            email="admin2@sakthipoultry.local",
            password="StrongPassword123!",
            role="ADMIN",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )

        # Demoting second_admin succeeds while self.admin remains active
        self.client.force_authenticate(user=self.admin)
        demote_ok = self.client.patch(
            reverse("employee-role-update", args=[second_admin.pk]),
            {"role": "QC_MANAGER"},
            format="json",
        )
        self.assertEqual(demote_ok.status_code, status.HTTP_200_OK)

        # Now self.admin is the only active ADMIN; second_admin cannot demote self.admin
        self.client.force_authenticate(user=second_admin)
        # Re-promote second_admin as ADMIN first via DB, then deactivate self.admin fails when only 1 active
        second_admin.role = "ADMIN"
        second_admin.is_active = False
        second_admin.save(update_fields=["role", "is_active"])
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(
            self.client.patch(
                reverse("employee-status-update", args=[self.admin.pk]),
                {"is_active": False},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_expired_email_verification_token_rejected(self):
        unverified = User.objects.create_user(
            username="expired_user",
            email="expired@sakthipoultry.local",
            password="ValidPassword!2026",
            role="STAFF",
            is_email_verified=False,
            approval_status=User.ApprovalStatus.PENDING_EMAIL,
            is_active=False,
        )
        raw_token = "expired-raw-token-value-123456"
        EmailVerificationToken.objects.create(
            user=unverified,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=timezone.now() - timedelta(minutes=1),
        )

        res = self.client.post(
            reverse("auth-verify-email"),
            {"token": raw_token},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        unverified.refresh_from_db()
        self.assertFalse(unverified.is_email_verified)
        self.assertEqual(unverified.approval_status, User.ApprovalStatus.PENDING_EMAIL)

    def test_resend_verification_does_not_enumerate_emails(self):
        unverified = User.objects.create_user(
            username="pending_email_user",
            email="unverified@sakthipoultry.local",
            password="ValidPassword!2026",
            role="STAFF",
            is_email_verified=False,
            approval_status=User.ApprovalStatus.PENDING_EMAIL,
            is_active=False,
        )
        self.assertFalse(unverified.is_email_verified)

        with self.captureOnCommitCallbacks(execute=True):
            res_unknown = self.client.post(
                reverse("auth-resend-verification"),
                {"email": "nonexistent@sakthipoultry.local"},
                format="json",
            )
            res_verified = self.client.post(
                reverse("auth-resend-verification"),
                {"email": self.staff.email},
                format="json",
            )
            res_unverified = self.client.post(
                reverse("auth-resend-verification"),
                {"email": unverified.email},
                format="json",
            )

        self.assertEqual(res_unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(res_verified.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unverified.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unknown.data, res_verified.data)
        self.assertEqual(res_verified.data, res_unverified.data)
        # Only 1 email sent (for the unverified account)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [unverified.email])

    def test_refresh_token_rotation_and_invalidation_on_reuse_and_logout(self):
        login_res = self.client.post(
            reverse("auth-login"),
            {"email": "staff@reagentflow.local", "password": "StrongPassword123!"},
            format="json",
        )
        first_refresh = login_res.data["refresh"]

        # Refresh once -> rotates refresh token and blacklists first_refresh
        rotate_res = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": first_refresh},
            format="json",
        )
        self.assertEqual(rotate_res.status_code, status.HTTP_200_OK)
        second_refresh = rotate_res.data["refresh"]
        self.assertNotEqual(first_refresh, second_refresh)

        # Reusing first_refresh must fail with 401
        reuse_old = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": first_refresh},
            format="json",
        )
        self.assertEqual(reuse_old.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout with second_refresh blacklists it too
        logout_res = self.client.post(
            reverse("auth-logout"),
            {"refresh": second_refresh},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        reuse_after_logout = self.client.post(
            reverse("auth-token-refresh"),
            {"refresh": second_refresh},
            format="json",
        )
        self.assertEqual(reuse_after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_username_collision_retry_on_concurrent_registration(self):
        # Force _generate_unique_username to collide with self.staff.username ("staff_user")
        with patch("accounts.serializers._generate_unique_username", return_value="staff_user"):
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(
                    reverse("auth-register"),
                    {
                        "name": "Concurrent User",
                        "email": "concurrent@sakthipoultry.local",
                        "password": "ValidPassword!2026",
                    },
                    format="json",
                )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        created = User.objects.get(email="concurrent@sakthipoultry.local")
        self.assertTrue(created.username.startswith("staff_user_"))
        self.assertNotEqual(created.username, "staff_user")
