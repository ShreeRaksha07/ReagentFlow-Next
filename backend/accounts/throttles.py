from rest_framework.throttling import AnonRateThrottle


class RegisterRateThrottle(AnonRateThrottle):
    scope = "auth_register"


class VerifyEmailRateThrottle(AnonRateThrottle):
    scope = "auth_verify_email"


class ResendVerificationRateThrottle(AnonRateThrottle):
    scope = "auth_resend_verification"
