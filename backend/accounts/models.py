import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):

    ROLE_CHOICES = [
        ("ADMIN", "Admin"),
        ("QC_MANAGER", "QC Manager"),
        ("STAFF", "Staff"),
        ("VIEWER", "Viewer"),
    ]

    class ApprovalStatus(models.TextChoices):
        PENDING_EMAIL = "PENDING_EMAIL", "Pending Email Verification"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Admin Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    class Language(models.TextChoices):
        EN = "en", "English"
        TA = "ta", "தமிழ்"

    email = models.EmailField(unique=True)

    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default="STAFF",
    )

    department = models.CharField(
        max_length=100,
        blank=True,
    )

    employee_id = models.CharField(
        max_length=30,
        unique=True,
        null=True,
        blank=True,
    )

    is_email_verified = models.BooleanField(default=False)

    registration_activation_pending = models.BooleanField(default=False)

    approval_status = models.CharField(
        max_length=25,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.APPROVED,
    )

    approved_by = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_employees",
    )

    approved_at = models.DateTimeField(null=True, blank=True)

    rejection_reason = models.TextField(blank=True)

    preferred_language = models.CharField(
        max_length=10,
        choices=Language.choices,
        default=Language.EN,
    )

    preferences = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return self.username


class EmailVerificationToken(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="verification_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "used_at"], name="idx_verify_user_used"),
            models.Index(fields=["expires_at"], name="idx_verify_expires"),
        ]

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and self.expires_at > timezone.now()

    def __str__(self):
        return f"VerificationToken({self.user.email})"


class EmployeeSession(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        LOGGED_OUT = "LOGGED_OUT", "Logged Out"
        EXPIRED = "EXPIRED", "Expired"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="sessions",
    )
    token_jti = models.CharField(max_length=255, blank=True, db_index=True)
    login_at = models.DateTimeField(auto_now_add=True)
    logout_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)
    device_identifier_hash = models.CharField(max_length=64, blank=True, db_index=True)

    class Meta:
        ordering = ["-login_at"]
        indexes = [
            models.Index(fields=["user", "login_at"], name="idx_session_user_login"),
            models.Index(fields=["status", "expires_at"], name="idx_session_status_exp"),
        ]

    def __str__(self):
        return f"Session({self.user.email}, {self.status})"


class RecognizedDevice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="recognized_devices",
    )
    identifier_hash = models.CharField(max_length=64)
    label = models.CharField(max_length=100, blank=True)
    first_seen_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "identifier_hash"],
                name="uq_recognized_device_user_hash",
            )
        ]

    def __str__(self):
        return f"RecognizedDevice({self.user_id})"

class PasswordResetToken(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="password_reset_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["user", "used_at"],
                name="idx_pwdreset_user_used",
            ),
            models.Index(
                fields=["expires_at"],
                name="idx_pwdreset_expires",
            ),
        ]

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and self.expires_at > timezone.now()

    def __str__(self):
        return f"PasswordResetToken(user_id={self.user_id})"
