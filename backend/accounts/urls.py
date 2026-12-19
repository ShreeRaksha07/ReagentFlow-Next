from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    CurrentUserView,
    EmailLoginView,
    EmployeeApprovalUpdateView,
    EmployeeActivityDetailView,
    EmployeeActivityListView,
    EmployeeDetailView,
    EmployeeListView,
    EmployeeRoleUpdateView,
    EmployeeStatusUpdateView,
    GoogleOAuthView,
    LogoutView,
    RegisterView,
    ResendVerificationView,
    PasswordResetRequestView,
    PasswordResetConfirmView,
    UserPreferencesView,
    VerifyEmailView,

)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
        path(
        "auth/password-reset/",
        PasswordResetRequestView.as_view(),
        name="auth-password-reset",
    ),
    path(
        "auth/password-reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    path("auth/verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("auth/resend-verification/", ResendVerificationView.as_view(), name="auth-resend-verification"),
    path("auth/jwt/create/", EmailLoginView.as_view(), name="auth-login"),
    path("auth/jwt/refresh/", TokenRefreshView.as_view(), name="auth-token-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", CurrentUserView.as_view(), name="auth-me"),
    path("auth/preferences/", UserPreferencesView.as_view(), name="auth-preferences"),
    path("auth/google/", GoogleOAuthView.as_view(), name="auth-google"),
    path("employees/", EmployeeListView.as_view(), name="employee-list"),
    path("employees/activity/", EmployeeActivityListView.as_view(), name="employee-activity-list"),
    path("employees/<int:pk>/", EmployeeDetailView.as_view(), name="employee-detail"),
    path("employees/<int:pk>/role/", EmployeeRoleUpdateView.as_view(), name="employee-role-update"),
    path("employees/<int:pk>/approval/", EmployeeApprovalUpdateView.as_view(), name="employee-approval-update"),
    path("employees/<int:pk>/status/", EmployeeStatusUpdateView.as_view(), name="employee-status-update"),
    path("employees/<int:pk>/activity/", EmployeeActivityDetailView.as_view(), name="employee-activity-detail"),
]
