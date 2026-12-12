from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    ApproveEmployeeView,
    CurrentUserView,
    EmailLoginView,
    EmployeeActivityDetailView,
    EmployeeActivityListView,
    EmployeeDetailView,
    EmployeeListView,
    EmployeeRoleUpdateView,
    EmployeeStatusUpdateView,
    GoogleOAuthView,
    LogoutView,
    PendingEmployeesView,
    RegisterView,
    RejectEmployeeView,
    ResendVerificationView,
    UserPreferencesView,
    VerifyEmailView,
)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
    path("auth/verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("auth/resend-verification/", ResendVerificationView.as_view(), name="auth-resend-verification"),
    path("auth/jwt/create/", EmailLoginView.as_view(), name="auth-login"),
    path("auth/jwt/refresh/", TokenRefreshView.as_view(), name="auth-token-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", CurrentUserView.as_view(), name="auth-me"),
    path("auth/preferences/", UserPreferencesView.as_view(), name="auth-preferences"),
    path("auth/google/", GoogleOAuthView.as_view(), name="auth-google"),
    path("employees/", EmployeeListView.as_view(), name="employee-list"),
    path("employees/pending/", PendingEmployeesView.as_view(), name="employee-pending-list"),
    path("employees/activity/", EmployeeActivityListView.as_view(), name="employee-activity-list"),
    path("employees/<int:pk>/", EmployeeDetailView.as_view(), name="employee-detail"),
    path("employees/<int:pk>/approve/", ApproveEmployeeView.as_view(), name="employee-approve"),
    path("employees/<int:pk>/reject/", RejectEmployeeView.as_view(), name="employee-reject"),
    path("employees/<int:pk>/role/", EmployeeRoleUpdateView.as_view(), name="employee-role-update"),
    path("employees/<int:pk>/status/", EmployeeStatusUpdateView.as_view(), name="employee-status-update"),
    path("employees/<int:pk>/activity/", EmployeeActivityDetailView.as_view(), name="employee-activity-detail"),
]
