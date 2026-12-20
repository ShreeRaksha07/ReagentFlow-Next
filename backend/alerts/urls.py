from django.urls import path

from .views import (
    AlertAcknowledgeView,
    AlertListView,
    AlertMarkAllReadView,
    AlertMarkReadView,
)

urlpatterns = [
    path("alerts/", AlertListView.as_view(), name="alert-list"),
    path("alerts/mark-all-read/", AlertMarkAllReadView.as_view(), name="alert-mark-all-read"),
    path("alerts/<uuid:pk>/read/", AlertMarkReadView.as_view(), name="alert-mark-read"),
    path(
        "alerts/<uuid:pk>/acknowledge/",
        AlertAcknowledgeView.as_view(),
        name="alert-acknowledge",
    ),
]
