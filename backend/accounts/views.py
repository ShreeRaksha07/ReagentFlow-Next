import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from django.core.mail import send_mail
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from audit.models import AuditLog


from .models import (
    EmailVerificationToken,
    EmployeeSession,
    PasswordResetToken,
    RecognizedDevice,
)
from .permissions import IsActiveAuthenticated, IsAdminRole, IsQCManagerOrAdmin
from .serializers import (
    EmployeeApprovalUpdateSerializer,
    EmailLoginSerializer,
    EmployeeRoleUpdateSerializer,
    EmployeeSessionSerializer,
    EmployeeStatusUpdateSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    UserPreferencesSerializer,
    UserProfileSerializer,
    VerifyEmailSerializer,
)
from .throttles import (
    PasswordResetConfirmRateThrottle,
    PasswordResetRequestRateThrottle,
    RegisterRateThrottle,
    ResendVerificationRateThrottle,
    VerifyEmailRateThrottle,

)

User = get_user_model()
logger = logging.getLogger(__name__)


def _get_client_ip(request) -> str | None:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _record_audit(
    user,
    action: str,
    entity_type: str,
    entity_id: str,
    description: str,
    request,
    metadata: dict | None = None,
) -> None:
    AuditLog.objects.create(
        user=user,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        description=description,
        metadata=metadata or {},
        ip_address=_get_client_ip(request),
    )


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _device_identifier_hash(raw_identifier: str) -> str:
    salt = getattr(settings, "DEVICE_FINGERPRINT_SALT", "")
    return hmac.new(
        salt.encode("utf-8"),
        raw_identifier.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def _send_verification_email(
    recipient_email: str,
    full_name: str,
    raw_token: str,
    user_id: int,
) -> bool:
    verify_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/verify-email#token={raw_token}"
    subject = "Sakthi Poultry - Verify your employee email address"
    message = (
        f"Hello {full_name},\n\n"
        "Thank you for registering with Sakthi Poultry Chemical Inventory Management System.\n"
        f"Please verify your email address using the link below (valid for {settings.EMAIL_VERIFICATION_EXPIRY_HOURS} hours):\n\n"
        f"{verify_url}\n\n"
        "After email verification, your account must be approved by an administrator before you can sign in.\n"
    )
    try:
        sent_count = send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
    except Exception:
        logger.exception(
            "Verification email delivery failed for user_id=%s",
            user_id,
        )
        return False

    if sent_count != 1:
        logger.warning("Verification email was not accepted for delivery for user_id=%s", user_id)
        return False
    logger.info("Verification email accepted for delivery for user_id=%s", user_id)
    return True


def _issue_verification_token(user) -> str:
    now = timezone.now()
    EmailVerificationToken.objects.filter(
        user=user,
        used_at__isnull=True,
    ).update(used_at=now)

    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    expires_at = now + timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRY_HOURS)

    EmailVerificationToken.objects.create(
        user=user,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    return raw_token


def _expire_stale_sessions() -> None:
    EmployeeSession.objects.filter(
        status=EmployeeSession.Status.ACTIVE,
        expires_at__lte=timezone.now(),
    ).update(status=EmployeeSession.Status.EXPIRED)


class ActivityPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegisterRateThrottle]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user = serializer.save()
            _record_audit(
                user=user,
                action=AuditLog.Action.OTHER,
                entity_type="Employee",
                entity_id=str(user.pk),
                description=f"Employee registered account ({user.email}) successfully with role {user.role}.",
                request=request,
                metadata={"role": user.role},
            )
        return Response(
            {
                "detail": "Account created successfully.",
                "emailDelivery": "not_applicable",
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [VerifyEmailRateThrottle]

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_hash = _hash_token(serializer.validated_data["token"].strip())

        with transaction.atomic():
            token_obj = (
                EmailVerificationToken.objects.select_for_update()
                .select_related("user")
                .filter(token_hash=token_hash)
                .first()
            )
            if token_obj is None or not token_obj.is_valid:
                return Response(
                    {"detail": "Invalid, expired, or already used verification token."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            now = timezone.now()
            token_obj.used_at = now
            token_obj.save(update_fields=["used_at"])

            user = token_obj.user
            if user.is_email_verified:
                return Response(
                    {"detail": "This email address is already verified."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user.is_email_verified = True
            update_fields = ["is_email_verified"]
            if user.registration_activation_pending:
                user.approval_status = User.ApprovalStatus.PENDING_APPROVAL
                update_fields.append("approval_status")
            user.save(update_fields=update_fields)

            _record_audit(
                user=user,
                action=AuditLog.Action.OTHER,
                entity_type="Employee",
                entity_id=str(user.pk),
                description=f"Email verified for {user.email}.",
                request=request,
                metadata={"is_active": user.is_active},
            )

        return Response(
            {
                "detail": (
                    "Email verified successfully. Your account is awaiting administrator approval."
                    if user.registration_activation_pending
                    else "Email verified successfully. Your account is not active."
                ),
                "isEmailVerified": True,
                "accountActive": user.is_active,
            },
            status=status.HTTP_200_OK,
        )


class ResendVerificationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ResendVerificationRateThrottle]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()

        delivery = None
        email_delivery = "unknown"
        with transaction.atomic():
            user = (
                User.objects.select_for_update()
                .filter(email__iexact=email)
                .first()
            )
            if user is not None and not user.is_email_verified:
                raw_token = _issue_verification_token(user)
                full_name = f"{user.first_name} {user.last_name}".strip() or user.username
                delivery = (user.pk, user.email, full_name, raw_token)

        if delivery is not None:
            user_id, recipient_email, full_name, raw_token = delivery
            email_sent = _send_verification_email(
                recipient_email,
                full_name,
                raw_token,
                user_id,
            )
            email_delivery = "sent" if email_sent else "failed"

        return Response(
            {
                "detail": (
                    "Verification email sent successfully."
                    if email_delivery == "sent"
                    else (
                        "The verification email could not be delivered. Please try again later."
                        if email_delivery == "failed"
                        else "Request processed. If an eligible unverified account exists, check your inbox."
                    )
                ),
                "emailDelivery": email_delivery,
            },
            status=status.HTTP_200_OK,
        )


class EmailLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = EmailLoginSerializer(data=request.data)
        if not serializer.is_valid():
            errors = serializer.errors
            detail = "Invalid email or password."
            if isinstance(errors.get("detail"), list) and errors["detail"]:
                detail = str(errors["detail"][0])
            return Response({"detail": detail}, status=status.HTTP_401_UNAUTHORIZED)

        user = serializer.validated_data["user"]
        raw_device_identifier = (
            request.headers.get("X-Device-ID")
            or request.data.get("deviceId")
            or ""
        ).strip()
        device_hash = (
            _device_identifier_hash(raw_device_identifier)
            if raw_device_identifier
            else ""
        )
        new_device = False
        refresh = RefreshToken.for_user(user)
        refresh_lifetime = settings.SIMPLE_JWT.get(
            "REFRESH_TOKEN_LIFETIME", timedelta(days=7)
        )
        expires_at = timezone.now() + refresh_lifetime

        with transaction.atomic():
            update_last_login(None, user)
            EmployeeSession.objects.create(
                user=user,
                token_jti=str(refresh.get("jti", "")),
                expires_at=expires_at,
                status=EmployeeSession.Status.ACTIVE,
                ip_address=_get_client_ip(request),
                user_agent=(request.META.get("HTTP_USER_AGENT", "") or "")[:255],
                device_identifier_hash=device_hash,
            )
            if device_hash:
                recognized, created = RecognizedDevice.objects.get_or_create(
                    user=user,
                    identifier_hash=device_hash,
                    defaults={
                        "label": (request.META.get("HTTP_USER_AGENT", "") or "")[:100],
                    },
                )
                if not created:
                    recognized.save(update_fields=["last_seen_at"])
                new_device = created
            _record_audit(
                user=user,
                action=AuditLog.Action.LOGIN,
                entity_type="Auth",
                entity_id=str(user.pk),
                description=f"User {user.email} signed in.",
                request=request,
                metadata={"role": user.role},
            )

        if new_device:
            try:
                send_mail(
                    subject="Sakthi Poultry - New Device Sign-in",
                    message=(
                        "Hello,\n\n"
                        "A successful sign-in to your Sakthi Poultry account was detected "
                        "from a previously unrecognized device.\n"
                        "If this was not you, contact your administrator immediately.\n"
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=False,
                )
            except Exception:
                logger.exception(
                    "New-device notification delivery failed for user_id=%s",
                    user.pk,
                )

        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """
    Revoke the employee's refresh token and close their EmployeeSession.
    Allows suspended/deactivated employees to revoke their own refresh token
    while validating token ownership against any provided access token.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def _get_caller_user_id(self, request) -> str | None:
        forced_user = getattr(request._request, "_force_auth_user", None)
        if forced_user is not None and getattr(forced_user, "pk", None) is not None:
            return str(forced_user.pk)

        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if auth_header.startswith("Bearer "):
            raw_access = auth_header[7:].strip()
            if raw_access:
                try:
                    access_token = AccessToken(raw_access)
                    uid = access_token.payload.get("user_id")
                    if uid is not None:
                        return str(uid)
                except TokenError:
                    return None
        return None

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not isinstance(refresh_token, str) or not refresh_token.strip():
            return Response(
                {"detail": "Refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(refresh_token.strip())
        except TokenError:
            return Response(
                {"detail": "Invalid, expired, or already blacklisted refresh token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        token_user_id = token.payload.get("user_id")
        if token_user_id is None:
            return Response(
                {"detail": "Invalid refresh token payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        caller_user_id = self._get_caller_user_id(request)
        if caller_user_id is not None and str(token_user_id) != caller_user_id:
            return Response(
                {"detail": "Refresh token does not belong to the authenticated user."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user = User.objects.filter(pk=token_user_id).first()
        if user is None:
            return Response(
                {"detail": "Invalid refresh token user."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        token_jti = str(token.payload.get("jti", ""))

        with transaction.atomic():
            try:
                token.blacklist()
            except TokenError:
                return Response(
                    {"detail": "Refresh token could not be revoked."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if token_jti:
                EmployeeSession.objects.filter(
                    user=user,
                    token_jti=token_jti,
                    status=EmployeeSession.Status.ACTIVE,
                ).update(
                    status=EmployeeSession.Status.LOGGED_OUT,
                    logout_at=timezone.now(),
                )

            _record_audit(
                user=user,
                action=AuditLog.Action.LOGOUT,
                entity_type="Auth",
                entity_id=str(user.pk),
                description=f"User {user.email} signed out.",
                request=request,
            )

        return Response({"detail": "Signed out successfully."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data, status=status.HTTP_200_OK)


class UserPreferencesView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        return Response(
            {
                "preferredLanguage": request.user.preferred_language,
                "preferences": request.user.preferences or {},
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        serializer = UserPreferencesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = request.user
        update_fields = []
        changed_keys = []

        if "preferredLanguage" in serializer.validated_data:
            next_lang = serializer.validated_data["preferredLanguage"]
            if user.preferred_language != next_lang:
                user.preferred_language = next_lang
                update_fields.append("preferred_language")
                changed_keys.append("preferredLanguage")

        if "preferences" in serializer.validated_data:
            merged = dict(user.preferences or {})
            merged.update(serializer.validated_data["preferences"])
            user.preferences = merged
            update_fields.append("preferences")
            changed_keys.append("preferences")

        if update_fields:
            with transaction.atomic():
                user.save(update_fields=update_fields)
                _record_audit(
                    user=user,
                    action=AuditLog.Action.OTHER,
                    entity_type="EmployeePreferences",
                    entity_id=str(user.pk),
                    description=f"Updated preferences for {user.email}.",
                    request=request,
                    metadata={"updated_fields": changed_keys},
                )

        return Response(
            {
                "preferredLanguage": user.preferred_language,
                "preferences": user.preferences or {},
            },
            status=status.HTTP_200_OK,
        )


class GoogleOAuthView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not settings.GOOGLE_OAUTH_CLIENT_ID or not settings.GOOGLE_OAUTH_CLIENT_SECRET:
            return Response(
                {
                    "detail": (
                        "Google OAuth is not configured on the server. "
                        "Set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, "
                        "and GOOGLE_OAUTH_REDIRECT_URI in the backend environment."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {
                "detail": (
                    "Google OAuth token verification requires Google ID token validation "
                    "with an authorized Google Cloud OAuth consent screen."
                )
            },
            status=status.HTTP_501_NOT_IMPLEMENTED,
        )


class EmployeeListView(generics.ListAPIView):
    permission_classes = [IsQCManagerOrAdmin]
    serializer_class = UserProfileSerializer

    def get_queryset(self):
        qs = User.objects.all().order_by("-date_joined")
        approval_status = self.request.query_params.get("approval_status")
        if approval_status:
            qs = qs.filter(approval_status=approval_status)
        return qs


class EmployeeDetailView(generics.RetrieveAPIView):
    permission_classes = [IsQCManagerOrAdmin]
    serializer_class = UserProfileSerializer
    queryset = User.objects.all()


class EmployeeRoleUpdateView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk: int):
        serializer = EmployeeRoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_role = serializer.validated_data["role"]

        with transaction.atomic():
            active_admins = list(
                User.objects.select_for_update()
                .filter(role="ADMIN", is_active=True)
                .order_by("pk")
            )
            target = get_object_or_404(User.objects.select_for_update(), pk=pk)

            if target.pk == request.user.pk:
                return Response(
                    {"detail": "You cannot modify your own role or escalate your own privileges."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if target.role == "ADMIN" and new_role != "ADMIN":
                other_active_admins = [a for a in active_admins if a.pk != target.pk]
                if len(other_active_admins) == 0:
                    return Response(
                        {"detail": "Cannot demote the last active ADMIN account."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            previous_role = target.role
            if previous_role != new_role:
                target.role = new_role
                target.save(update_fields=["role"])
                _record_audit(
                    user=request.user,
                    action=AuditLog.Action.ROLE_CHANGE,
                    entity_type="Employee",
                    entity_id=str(target.pk),
                    description=(
                        f"Changed role for {target.email} from {previous_role} to {new_role}."
                    ),
                    request=request,
                    metadata={
                        "target_user_id": str(target.pk),
                        "previous_role": previous_role,
                        "new_role": new_role,
                    },
                )

        return Response(UserProfileSerializer(target).data, status=status.HTTP_200_OK)


class EmployeeStatusUpdateView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk: int):
        serializer = EmployeeStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_active = serializer.validated_data["is_active"]

        with transaction.atomic():
            active_admins = list(
                User.objects.select_for_update()
                .filter(role="ADMIN", is_active=True)
                .order_by("pk")
            )
            target = get_object_or_404(User.objects.select_for_update(), pk=pk)

            if target.pk == request.user.pk and not next_active:
                return Response(
                    {"detail": "You cannot deactivate your own account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if next_active and (
                not target.is_email_verified
                or target.approval_status != User.ApprovalStatus.APPROVED
            ):
                return Response(
                    {
                        "detail": (
                            "An employee must verify their email and receive administrator "
                            "approval before activation."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if target.role == "ADMIN" and target.is_active and not next_active:
                other_active_admins = [a for a in active_admins if a.pk != target.pk]
                if len(other_active_admins) == 0:
                    return Response(
                        {"detail": "Cannot deactivate the last active ADMIN account."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            previous_active = target.is_active
            was_registration_pending = target.registration_activation_pending
            target.is_active = next_active
            target.registration_activation_pending = False
            update_fields = []
            if previous_active != target.is_active:
                update_fields.append("is_active")
            if was_registration_pending:
                update_fields.append("registration_activation_pending")

            if update_fields:
                target.save(update_fields=update_fields)
                _record_audit(
                    user=request.user,
                    action=AuditLog.Action.ACCOUNT_STATUS_CHANGE,
                    entity_type="Employee",
                    entity_id=str(target.pk),
                    description=(
                        f"{'Activated' if next_active else 'Deactivated'} account {target.email}."
                    ),
                    request=request,
                    metadata={
                        "target_user_id": str(target.pk),
                        "is_active": target.is_active,
                    },
                )

        return Response(UserProfileSerializer(target).data, status=status.HTTP_200_OK)


class EmployeeApprovalUpdateView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk: int):
        serializer = EmployeeApprovalUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        approval_status = serializer.validated_data["approvalStatus"]
        rejection_reason = serializer.validated_data.get("rejectionReason", "").strip()

        with transaction.atomic():
            target = get_object_or_404(User.objects.select_for_update(), pk=pk)

            if not target.is_email_verified:
                return Response(
                    {"detail": "The employee must verify their email before approval."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if target.approval_status != User.ApprovalStatus.PENDING_APPROVAL:
                return Response(
                    {"detail": "This account is not awaiting administrator approval."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if approval_status == User.ApprovalStatus.REJECTED and not rejection_reason:
                return Response(
                    {"detail": "A rejection reason is required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            target.approval_status = approval_status
            target.is_active = approval_status == User.ApprovalStatus.APPROVED
            target.approved_by = (
                request.user if approval_status == User.ApprovalStatus.APPROVED else None
            )
            target.approved_at = (
                timezone.now() if approval_status == User.ApprovalStatus.APPROVED else None
            )
            target.rejection_reason = rejection_reason
            target.registration_activation_pending = False
            target.save(
                update_fields=[
                    "approval_status",
                    "is_active",
                    "approved_by",
                    "approved_at",
                    "rejection_reason",
                    "registration_activation_pending",
                ]
            )
            _record_audit(
                user=request.user,
                action=AuditLog.Action.OTHER,
                entity_type="Employee",
                entity_id=str(target.pk),
                description=(
                    f"{'Approved' if approval_status == User.ApprovalStatus.APPROVED else 'Rejected'} "
                    f"employee account {target.email}."
                ),
                request=request,
                metadata={
                    "approval_status": approval_status,
                    "is_active": target.is_active,
                },
            )

        return Response(UserProfileSerializer(target).data, status=status.HTTP_200_OK)


class EmployeeActivityListView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = EmployeeSessionSerializer
    pagination_class = ActivityPagination

    def get_queryset(self):
        _expire_stale_sessions()
        qs = EmployeeSession.objects.select_related("user").order_by("-login_at")

        employee_id = self.request.query_params.get("employee")
        status_param = self.request.query_params.get("status")
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")

        if employee_id:
            qs = qs.filter(user_id=employee_id)
        if status_param:
            qs = qs.filter(status=status_param)
        if date_from:
            qs = qs.filter(login_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(login_at__date__lte=date_to)

        return qs


class EmployeeActivityDetailView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = EmployeeSessionSerializer
    pagination_class = ActivityPagination

    def get_queryset(self):
        _expire_stale_sessions()
        employee = get_object_or_404(User, pk=self.kwargs["pk"])
        qs = (
            EmployeeSession.objects.select_related("user")
            .filter(user=employee)
            .order_by("-login_at")
        )

        status_param = self.request.query_params.get("status")
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")

        if status_param:
            qs = qs.filter(status=status_param)
        if date_from:
            qs = qs.filter(login_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(login_at__date__lte=date_to)

        return qs

class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PasswordResetRequestRateThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        if not serializer.is_valid():
            if "email" in serializer.errors:
                _record_audit(
                    user=None,
                    action=AuditLog.Action.OTHER,
                    entity_type="PasswordReset",
                    entity_id="unknown",
                    description="Password reset attempt failed: registered email not found or invalid.",
                    request=request,
                    metadata={"operation": "direct_password_reset", "outcome": "failed"},
                )
            else:
                _record_audit(
                    user=None,
                    action=AuditLog.Action.OTHER,
                    entity_type="PasswordReset",
                    entity_id="unknown",
                    description="Password reset attempt rejected.",
                    request=request,
                    metadata={"operation": "direct_password_reset", "outcome": "validation_failed"},
                )
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        target = serializer.validated_data["user"]
        new_password = serializer.validated_data["new_password"]

        with transaction.atomic():
            target = User.objects.select_for_update().get(pk=target.pk)
            target.set_password(new_password)
            target.save(update_fields=["password"])
            PasswordResetToken.objects.filter(
                user=target,
                used_at__isnull=True,
            ).update(used_at=timezone.now())
            _record_audit(
                user=target,
                action=AuditLog.Action.OTHER,
                entity_type="Employee",
                entity_id=str(target.pk),
                description="Password reset changed employee account password.",
                request=request,
                metadata={"operation": "direct_password_reset", "outcome": "success"},
            )

        try:
            send_mail(
                subject="Sakthi Poultry - Password Changed",
                message=(
                    "Hello,\n\n"
                    "The password for your Sakthi Poultry account was changed.\n"
                    "If you did not make this change, contact your administrator immediately.\n"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[target.email],
                fail_silently=False,
            )
        except Exception:
            logger.exception(
                "Password-change security notification failed for user_id=%s",
                target.pk,
            )

        return Response(
            {"message": "Password updated successfully."},
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        return Response(
            {
                "detail": (
                    "Password reset links are no longer supported. "
                    "Use the authorized administrator password-reset workflow."
                )
            },
            status=status.HTTP_410_GONE,
        )
