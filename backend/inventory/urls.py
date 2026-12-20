from django.urls import path

from .views import (
    BatchDetailView,
    BatchListCreateView,
    BatchQuarantineView,
    ChemicalDetailView,
    ChemicalListCreateView,
    DocumentDetailView,
    DocumentDownloadView,
    DocumentListCreateView,
)
from .views_reports import (
    DashboardSummaryView,
    ReportExportView,
    SystemSettingsView,
)

urlpatterns = [
    path("chemicals/", ChemicalListCreateView.as_view(), name="chemical-list-create"),
    path("chemicals/<uuid:pk>/", ChemicalDetailView.as_view(), name="chemical-detail"),
    path("batches/", BatchListCreateView.as_view(), name="batch-list-create"),
    path("batches/<uuid:pk>/", BatchDetailView.as_view(), name="batch-detail"),
    path(
        "batches/<uuid:pk>/quarantine/",
        BatchQuarantineView.as_view(),
        name="batch-quarantine",
    ),
    path("documents/", DocumentListCreateView.as_view(), name="document-list-create"),
    path("documents/<uuid:pk>/", DocumentDetailView.as_view(), name="document-detail"),
    path(
        "documents/<uuid:pk>/download/",
        DocumentDownloadView.as_view(),
        name="document-download",
    ),
    path("dashboard/summary/", DashboardSummaryView.as_view(), name="dashboard-summary"),
    path("reports/<str:report_id>/", ReportExportView.as_view(), name="report-export"),
    path("settings/", SystemSettingsView.as_view(), name="system-settings"),
]
