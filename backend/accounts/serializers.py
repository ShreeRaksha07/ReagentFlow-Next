import re
import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import EmployeeSession

User = get_user_model()


def _split_full_name(full_name: str) -> tuple[str, str]:
    parts = [p for p in full_name.strip().split() if p]
    if not parts:
        return "", ""
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])


def _generate_unique_username(email: str) -> str:
    base = re.sub(r"[^a-zA-Z0-9._-]", "", email.split("@")[0].lower()) or "employee"
    base = base[:120]
    candidate = base
    counter = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{base}_{counter}"
        counter += 1
    return candidate


class UserProfileSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    employeeId = serializers.SerializerMethodField()
    fullName = serializers.SerializerMethodField()
    designation = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()
    joinedDate = serializers.SerializerMethodField()
    lastLoginAt = serializers.DateTimeField(source="last_login", read_only=True)
    isEmailVerified = serializers.BooleanField(source="is_email_verified", read_only=True)
    approvalStatus = serializers.CharField(source="approval_status", read_only=True)
    approvedAt = serializers.DateTimeField(source="approved_at", read_only=True)
    rejectionReason = serializers.CharField(source="rejection_reason", read_only=True)
    preferredLanguage = serializers.CharField(source="preferred_language", read_only=True)
    preferences = serializers.JSONField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "employeeId",
            "fullName",
            "email",
            "username",
            "department",
            "designation",
            "role",
            "status",
            "isEmailVerified",
            "approvalStatus",
            "approvedAt",
            "rejectionReason",
            "preferredLanguage",
            "preferences",
            "joinedDate",
            "lastLoginAt",
        ]

    def get_id(self, obj) -> str:
        return str(obj.pk)

    def get_employeeId(self, obj) -> str:
        return obj.employee_id or f"EMP-{obj.pk}"

    def get_fullName(self, obj) -> str:
        full = f"{obj.first_name} {obj.last_name}".strip()
        return full or obj.username

    def get_designation(self, obj) -> str:
        return obj.get_role_display()

    def get_status(self, obj) -> str:
        return "Active" if obj.is_active else "Inactive"

    def get_joinedDate(self, obj) -> str:
        return obj.date_joined.date().isoformat() if obj.date_joined else ""


class RegisterSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if "role" in self.initial_data:
            raise serializers.ValidationError(
                {"role": "Role cannot be specified during public registration."}
            )
        return attrs

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Name must be at least 2 characters.")
        return cleaned

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def create(self, validated_data):
        first_name, last_name = _split_full_name(validated_data["name"])
        email = validated_data["email"]
        department = validated_data.get("department", "").strip()
        base_username = _generate_unique_username(email)

        for attempt in range(5):
            candidate = (
                base_username
                if attempt == 0
                else f"{base_username[:110]}_{secrets.token_hex(3)}"
            )
            try:
                with transaction.atomic():
                    return User.objects.create_user(
                        username=candidate,
                        email=email,
                        password=validated_data["password"],
                        first_name=first_name,
                        last_name=last_name,
                        department=department,
                        role="STAFF",
                        is_email_verified=False,
                        registration_activation_pending=False,
                        approval_status=User.ApprovalStatus.APPROVED,
                        is_active=True,
                    )
            except IntegrityError:
                if User.objects.filter(email__iexact=email).exists():
                    raise serializers.ValidationError(
                        {"email": "An account with this email already exists."}
                    )
                if attempt == 4:
                    raise
        raise serializers.ValidationError(
            {"detail": "Unable to allocate a unique username. Please try again."}
        )


class EmailLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False, allow_blank=False)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        raw_identifier = (attrs.get("email") or attrs.get("identifier") or "").strip()
        password = attrs.get("password") or ""
        if not raw_identifier or not password:
            raise serializers.ValidationError(
                {"detail": "Email and password are required."}
            )

        user = User.objects.filter(email__iexact=raw_identifier).first()
        if user is None:
            user = User.objects.filter(username__iexact=raw_identifier).first()

        if user is None or not user.check_password(password):
            raise serializers.ValidationError(
                {"detail": "Invalid email or password."}
            )

        if user.role == "ADMIN":
            raise serializers.ValidationError(
                {"detail": "Administrator sign-in is temporarily unavailable."}
            )

        if user.approval_status == User.ApprovalStatus.REJECTED:
            raise serializers.ValidationError(
                {"detail": "This account was rejected and cannot sign in."}
            )

        if not user.is_active:
            raise serializers.ValidationError(
                {"detail": "This account is deactivated. Contact your administrator."}
            )

        attrs["user"] = user
        return attrs


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField(min_length=16, max_length=256)


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class EmployeeRoleUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(
        choices=[
            ("QC_MANAGER", "QC Manager"),
            ("STAFF", "Staff"),
            ("VIEWER", "Viewer"),
        ]
    )


class EmployeeApprovalUpdateSerializer(serializers.Serializer):
    approvalStatus = serializers.ChoiceField(
        choices=[
            User.ApprovalStatus.APPROVED,
            User.ApprovalStatus.REJECTED,
        ]
    )
    rejectionReason = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=500,
    )


class EmployeeStatusUpdateSerializer(serializers.Serializer):
    is_active = serializers.BooleanField(required=False)
    status = serializers.ChoiceField(choices=["Active", "Inactive"], required=False)

    def validate(self, attrs):
        if "is_active" not in attrs and "status" not in attrs:
            raise serializers.ValidationError(
                {"detail": "Provide 'is_active' or 'status'."}
            )
        if "is_active" not in attrs:
            attrs["is_active"] = attrs["status"] == "Active"
        return attrs


class PreferenceItemsSerializer(serializers.Serializer):
    defaultDashboardRange = serializers.ChoiceField(
        choices=["30d", "90d", "180d", "ytd", "all"],
        required=False,
    )
    tablePageSize = serializers.ChoiceField(
        choices=[5, 10, 15, 25],
        required=False,
    )
    dateFormat = serializers.ChoiceField(
        choices=["DD MMM YYYY", "YYYY-MM-DD", "MM/DD/YYYY"],
        required=False,
    )
    inAppExpiryAlerts = serializers.BooleanField(required=False)
    inAppLowStockAlerts = serializers.BooleanField(required=False)
    inAppPendingApprovals = serializers.BooleanField(required=False)
    emailDigestEnabled = serializers.BooleanField(required=False)
    digestFrequency = serializers.ChoiceField(
        choices=["Immediate", "Daily", "Weekly"],
        required=False,
    )


class UserPreferencesSerializer(serializers.Serializer):
    preferredLanguage = serializers.ChoiceField(choices=User.Language.choices, required=False)
    preferences = serializers.DictField(required=False)

    def validate_preferences(self, value):
        allowed_keys = set(PreferenceItemsSerializer().fields.keys())
        unknown_keys = sorted(set(value.keys()) - allowed_keys)
        if unknown_keys:
            raise serializers.ValidationError(
                f"Unsupported preference key(s): {', '.join(unknown_keys)}."
            )

        for bool_key in (
            "inAppExpiryAlerts",
            "inAppLowStockAlerts",
            "inAppPendingApprovals",
            "emailDigestEnabled",
        ):
            if bool_key in value and not isinstance(value[bool_key], bool):
                raise serializers.ValidationError(
                    {bool_key: "Must be a boolean (true or false)."}
                )

        if "tablePageSize" in value and (
            isinstance(value["tablePageSize"], bool)
            or not isinstance(value["tablePageSize"], int)
        ):
            raise serializers.ValidationError(
                {"tablePageSize": "Must be an integer (5, 10, 15, or 25)."}
            )

        item_serializer = PreferenceItemsSerializer(data=value)
        item_serializer.is_valid(raise_exception=True)
        return item_serializer.validated_data


class EmployeeSessionSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    userId = serializers.SerializerMethodField()
    fullName = serializers.SerializerMethodField()
    email = serializers.EmailField(source="user.email", read_only=True)
    department = serializers.CharField(source="user.department", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)
    loginAt = serializers.DateTimeField(source="login_at", read_only=True)
    logoutAt = serializers.DateTimeField(source="logout_at", read_only=True)
    expiresAt = serializers.DateTimeField(source="expires_at", read_only=True)
    ipAddress = serializers.IPAddressField(source="ip_address", read_only=True)

    class Meta:
        model = EmployeeSession
        fields = [
            "id",
            "userId",
            "fullName",
            "email",
            "department",
            "role",
            "status",
            "loginAt",
            "logoutAt",
            "expiresAt",
            "ipAddress",
        ]

    def get_id(self, obj) -> str:
        return str(obj.pk)

    def get_userId(self, obj) -> str:
        return str(obj.user_id)

    def get_fullName(self, obj) -> str:
        full = f"{obj.user.first_name} {obj.user.last_name}".strip()
        return full or obj.user.username

class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    confirm_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        email = attrs["email"]
        new_password = attrs["new_password"]
        confirm_password = attrs["confirm_password"]

        if new_password != confirm_password:
            raise serializers.ValidationError(
                {"confirm_password": "New passwords do not match."}
            )

        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            raise serializers.ValidationError(
                {"email": "No employee account matches this corporate email address."}
            )

        from django.contrib.auth.password_validation import validate_password

        validate_password(new_password, user=user)
        attrs["user"] = user
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    token = serializers.CharField(trim_whitespace=True)
    new_password = serializers.CharField(
        write_only=True,
        min_length=8,
        max_length=128,
    )

    def validate_new_password(self, value):
        from django.contrib.auth.password_validation import validate_password

        validate_password(value)
        return value
