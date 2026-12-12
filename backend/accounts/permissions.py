from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsActiveAuthenticated(BasePermission):
    """Requires an authenticated, active, email-verified, and admin-approved user."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and getattr(request.user, "is_email_verified", False)
            and getattr(request.user, "approval_status", None) == "APPROVED"
        )


class IsAdminRole(IsActiveAuthenticated):
    """Full access for ADMIN users only."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == "ADMIN"


class IsQCManagerOrAdmin(IsActiveAuthenticated):
    """Access for ADMIN and QC_MANAGER users."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role in {
            "ADMIN",
            "QC_MANAGER",
        }


class IsStaffOrAbove(IsActiveAuthenticated):
    """Access for ADMIN, QC_MANAGER, and STAFF users."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role in {
            "ADMIN",
            "QC_MANAGER",
            "STAFF",
        }


class IsViewerReadOnlyOrStaffWrite(IsActiveAuthenticated):
    """
    VIEWER has read-only access (GET, HEAD, OPTIONS).
    STAFF, QC_MANAGER, and ADMIN have read/write access.
    """

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.method in SAFE_METHODS:
            return request.user.role in {"ADMIN", "QC_MANAGER", "STAFF", "VIEWER"}
        return request.user.role in {"ADMIN", "QC_MANAGER", "STAFF"}


class IsViewerReadOnlyOrManagerWrite(IsActiveAuthenticated):
    """
    VIEWER and STAFF have read-only access.
    QC_MANAGER and ADMIN have read/write access.
    """

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.method in SAFE_METHODS:
            return request.user.role in {"ADMIN", "QC_MANAGER", "STAFF", "VIEWER"}
        return request.user.role in {"ADMIN", "QC_MANAGER"}
