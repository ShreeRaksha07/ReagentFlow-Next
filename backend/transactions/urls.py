from django.urls import path

from .views import (
    StockAdjustmentCreateView,
    StockAdjustmentReviewView,
    StockInView,
    StockOutView,
    StockTransactionListView,
)

urlpatterns = [
    path(
        "stock/transactions/",
        StockTransactionListView.as_view(),
        name="stock-transaction-list",
    ),
    path("stock/in/", StockInView.as_view(), name="stock-in"),
    path("stock/out/", StockOutView.as_view(), name="stock-out"),
    path(
        "stock/adjustments/",
        StockAdjustmentCreateView.as_view(),
        name="stock-adjustment-create",
    ),
    path(
        "stock/adjustments/<uuid:pk>/review/",
        StockAdjustmentReviewView.as_view(),
        name="stock-adjustment-review",
    ),
]
