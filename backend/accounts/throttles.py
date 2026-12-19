
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class RegisterRateThrottle(AnonRateThrottle):
    scope = "auth_register"


class VerifyEmailRateThrottle(AnonRateThrottle):
    scope = "auth_verify_email"


class ResendVerificationRateThrottle(AnonRateThrottle):
    scope = "auth_resend_verification"


class PasswordResetRequestRateThrottle(AnonRateThrottle):
    scope = "auth_password_reset"


class PasswordResetConfirmRateThrottle(AnonRateThrottle):
    scope = "auth_password_reset_confirm"
