import csv
import io
from copy import deepcopy
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveAuthenticated, IsQCManagerOrAdmin
from alerts.models import Alert
from audit.models import AuditLog
from audit.utils import record_audit_log
from suppliers.models import Supplier
from transactions.models import StockTransaction

from .models import Batch, Chemical

User = get_user_model()

DEFAULT_SYSTEM_SETTINGS = {
    "company": {
        "companyName": "Sakthi Poultry",
        "facilityName": "Central Hatchery & QC Testing Complex — Unit IV",
        "facilityCode": "AP-QC-04",
        "industry": "Integrated Poultry Breeding, Hatchery & Feed Quality Control",
        "address": "Plot 42, Agro-Biotech Industrial Corridor, Pune 411057",
        "qcLeadName": "Dr. Ananya Rao",
        "qcLeadEmail": "ananya.rao@sakthipoultry.com",
        "emergencyPhone": "+91 20 6684 9112",
    },
    "expiryThresholds": {
        "advisoryDays": 90,
        "warningDays": 30,
        "criticalDays": 7,
    },
    "lowStock": {
        "enableAutoAlerts": True,
        "defaultWarningBufferPercent": 15,
        "blockStockOutOnZero": True,
    },
    "notifications": {
        "inAppExpiryAlerts": True,
        "inAppLowStockAlerts": True,
        "inAppPendingApprovals": True,
        "emailDigestEnabled": True,
        "digestFrequency": "Daily",
    },
    "employeePreferences": {
        "defaultDashboardRange": "180d",
        "tablePageSize": 10,
        "dateFormat": "DD MMM YYYY",
    },
    "measurementUnits": [
        "L",
        "mL",
        "ml",
        "kg",
        "g",
        "nos",
        "pieces",
        "bottles",
        "drums",
        "canisters",
        "tablets",
        "kits",
    ],
    "chemicalCategories": [
        "Disinfectants",
        "Cleaning agents",
        "Laboratory reagents",
        "Water treatment chemicals",
        "Sanitizers",
        "Feed and quality testing chemicals",
        "Other",
    ],
    "storageLocations": [
        "Chemical Store A – Rack 1",
        "Chemical Store A – Rack 2",
        "QC Lab – Flammables Cabinet",
        "QC Lab – Reagent Cold Room (2–8°C)",
        "QC Lab – Acid & Corrosive Bay",
        "Hatchery Sanitation Bay",
        "Water Treatment Plant Room",
        "Quarantine Hold Cage – Bay Q1",
    ],
}


def _merge_settings(base: dict, override: dict) -> dict:
    result = deepcopy(base)
    for key, val in (override or {}).items():
        if isinstance(val, dict) and isinstance(result.get(key), dict):
            result[key] = {**result[key], **val}
        else:
            result[key] = val
    return result


class DashboardSummaryView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        today = timezone.localdate()
        chemicals = Chemical.objects.filter(is_active=True)
        batches = Batch.objects.select_related("chemical").all()

        eligible_by_chem = dict(
            batches.filter(
                status=Batch.Status.AVAILABLE,
                expiry_date__gte=today,
                remaining_quantity__gt=Decimal("0.000"),
            )
            .values_list("chemical_id")
            .annotate(total=Sum("remaining_quantity"))
        )

        total_eligible = sum(eligible_by_chem.values(), Decimal("0.000"))
        low_stock_count = sum(
            1
            for c in chemicals
            if eligible_by_chem.get(c.id, Decimal("0.000")) <= c.minimum_stock
        )
        expiring_soon = batches.filter(
            status=Batch.Status.AVAILABLE,
            remaining_quantity__gt=Decimal("0.000"),
            expiry_date__gte=today,
            expiry_date__lte=today + timezone.timedelta(days=30),
        ).count()
        expired_count = batches.filter(
            remaining_quantity__gt=Decimal("0.000"),
            expiry_date__lt=today,
        ).count()
        quarantined_count = batches.filter(status=Batch.Status.QUARANTINED).count()
        active_batches = batches.filter(
            status=Batch.Status.AVAILABLE,
            remaining_quantity__gt=Decimal("0.000"),
            expiry_date__gte=today,
        ).count()

        return Response(
            {
                "totalChemicals": chemicals.count(),
                "activeBatches": active_batches,
                "eligibleStock": float(total_eligible),
                "lowStockCount": low_stock_count,
                "expiringSoonBatches": expiring_soon,
                "expiredBatches": expired_count,
                "quarantinedBatches": quarantined_count,
                "unreadAlerts": Alert.objects.filter(is_read=False).count(),
                "recentTransactionsCount": StockTransaction.objects.count(),
            },
            status=status.HTTP_200_OK,
        )


class _CsvPassthroughRenderer(BaseRenderer):
    media_type = "text/csv"
    format = "csv"
    charset = "utf-8"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


class ReportExportView(APIView):
    permission_classes = [IsActiveAuthenticated]
    renderer_classes = [JSONRenderer, _CsvPassthroughRenderer]

    def get(self, request, report_id: str):
        today = timezone.localdate()
        chem_filter = request.query_params.get("chemical", "ALL")
        category_filter = request.query_params.get("category", "ALL")
        supplier_filter = request.query_params.get("supplier", "ALL")
        date_from = request.query_params.get("date_from", "")
        date_to = request.query_params.get("date_to", "")
        export_format = request.query_params.get("format", "json").lower()

        chemicals = Chemical.objects.all().order_by("name")
        if chem_filter and chem_filter != "ALL":
            chemicals = chemicals.filter(pk=chem_filter)
        if category_filter and category_filter != "ALL":
            chemicals = chemicals.filter(category__iexact=category_filter)
        chem_ids = list(chemicals.values_list("id", flat=True))

        batches = Batch.objects.select_related("chemical", "supplier").filter(
            chemical_id__in=chem_ids
        )
        if supplier_filter and supplier_filter != "ALL":
            batches = batches.filter(supplier_id=supplier_filter)

        txns = StockTransaction.objects.select_related(
            "batch", "batch__chemical", "batch__supplier", "performed_by"
        ).filter(batch__chemical_id__in=chem_ids)
        if supplier_filter and supplier_filter != "ALL":
            txns = txns.filter(batch__supplier_id=supplier_filter)
        if date_from:
            txns = txns.filter(transaction_date__gte=date_from)
        if date_to:
            txns = txns.filter(transaction_date__lte=date_to)

        headers, rows = self._build_report(
            report_id, today, chemicals, batches, txns
        )
        if headers is None:
            return Response(
                {"detail": f"Unknown report '{report_id}'."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if export_format == "csv":
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow(headers)
            writer.writerows(rows)
            resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
            resp["Content-Disposition"] = f'attachment; filename="reagentflow-{report_id}.csv"'
            return resp

        return Response({"headers": headers, "rows": rows}, status=status.HTTP_200_OK)

    def _build_report(self, report_id, today, chemicals, batches, txns):
        if report_id == "current-stock":
            headers = [
                "Chemical Name",
                "Category",
                "Unit",
                "Eligible Stock",
                "Min Level",
                "Quarantined",
                "Expired",
                "Status",
            ]
            rows = []
            for chem in chemicals.filter(is_active=True):
                chem_batches = [b for b in batches if b.chemical_id == chem.id]
                eligible = sum(
                    (
                        b.remaining_quantity
                        for b in chem_batches
                        if b.status == Batch.Status.AVAILABLE and b.expiry_date >= today
                    ),
                    Decimal("0.000"),
                )
                quarantined = sum(
                    (
                        b.remaining_quantity
                        for b in chem_batches
                        if b.status == Batch.Status.QUARANTINED
                    ),
                    Decimal("0.000"),
                )
                expired = sum(
                    (
                        b.remaining_quantity
                        for b in chem_batches
                        if b.expiry_date < today and b.status != Batch.Status.QUARANTINED
                    ),
                    Decimal("0.000"),
                )
                st = (
                    "Out of Stock"
                    if eligible <= Decimal("0.000")
                    else ("Low Stock" if eligible <= chem.minimum_stock else "Healthy")
                )
                rows.append([
                    chem.name,
                    chem.category or "General",
                    chem.unit,
                    float(eligible),
                    float(chem.minimum_stock),
                    float(quarantined),
                    float(expired),
                    st,
                ])
            return headers, rows

        if report_id == "batch-wise-inventory":
            headers = [
                "Batch No.",
                "Chemical",
                "Supplier",
                "Received",
                "Available",
                "Unit",
                "Expiry Date",
                "Location",
                "Status",
            ]
            rows = [
                [
                    b.batch_number,
                    b.chemical.name,
                    b.supplier.supplier_name if b.supplier else "—",
                    float(b.received_quantity),
                    float(b.remaining_quantity),
                    b.unit,
                    b.expiry_date.isoformat(),
                    b.storage_location,
                    b.status,
                ]
                for b in batches.order_by("expiry_date")
            ]
            return headers, rows

        if report_id in {"expiry-report", "expired-chemicals"}:
            headers = [
                "Batch No.",
                "Chemical",
                "Available Qty",
                "Unit",
                "Expiry Date",
                "Days Remaining",
                "Location",
                "Status",
            ]
            filtered = batches.filter(remaining_quantity__gt=Decimal("0.000")).order_by("expiry_date")
            if report_id == "expired-chemicals":
                filtered = filtered.filter(expiry_date__lt=today)
            else:
                filtered = filtered.filter(expiry_date__lte=today + timezone.timedelta(days=90))
            rows = [
                [
                    b.batch_number,
                    b.chemical.name,
                    float(b.remaining_quantity),
                    b.unit,
                    b.expiry_date.isoformat(),
                    (b.expiry_date - today).days,
                    b.storage_location,
                    b.status,
                ]
                for b in filtered
            ]
            return headers, rows

        if report_id == "low-stock":
            headers = ["Chemical Name", "Category", "Eligible Stock", "Min Level", "Unit", "Status"]
            rows = []
            for chem in chemicals.filter(is_active=True):
                eligible = sum(
                    (
                        b.remaining_quantity
                        for b in batches
                        if b.chemical_id == chem.id
                        and b.status == Batch.Status.AVAILABLE
                        and b.expiry_date >= today
                    ),
                    Decimal("0.000"),
                )
                if eligible <= chem.minimum_stock:
                    rows.append([
                        chem.name,
                        chem.category or "General",
                        float(eligible),
                        float(chem.minimum_stock),
                        chem.unit,
                        "Out of Stock" if eligible <= Decimal("0.000") else "Low Stock",
                    ])
            return headers, rows

        if report_id in {"stock-in-out", "monthly-consumption", "chemical-usage-history", "stock-adjustment"}:
            headers = [
                "Date",
                "Type",
                "Chemical",
                "Batch No.",
                "Quantity",
                "Unit",
                "Performed By",
                "Reference",
                "Remarks",
            ]
            qs = txns
            if report_id == "stock-adjustment":
                qs = qs.filter(transaction_type=StockTransaction.TransactionType.ADJUSTMENT)
            elif report_id in {"monthly-consumption", "chemical-usage-history"}:
                qs = qs.filter(transaction_type=StockTransaction.TransactionType.STOCK_OUT)
            rows = [
                [
                    t.transaction_date.isoformat(),
                    t.transaction_type,
                    t.batch.chemical.name,
                    t.batch.batch_number,
                    float(t.quantity),
                    t.unit,
                    t.performed_by.username if t.performed_by else "System",
                    t.reference_number,
                    t.remarks,
                ]
                for t in qs
            ]
            return headers, rows

        if report_id == "supplier-report":
            headers = ["Supplier", "Contact Person", "Email", "Phone", "Status", "Total Batches"]
            rows = [
                [
                    s.supplier_name,
                    s.contact_person,
                    s.email,
                    s.phone,
                    "Active" if s.is_active else "Inactive",
                    batches.filter(supplier=s).count(),
                ]
                for s in Supplier.objects.all().order_by("supplier_name")
            ]
            return headers, rows

        return None, None


class SystemSettingsView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        manager = (
            User.objects.filter(role="QC_MANAGER", is_active=True)
            .order_by("-last_login")
            .first()
        )
        stored = {}
        if manager and isinstance(manager.preferences, dict):
            stored = manager.preferences.get("systemSettings", {})
        user_prefs = (request.user.preferences or {}).get("systemSettings", {})
        merged = _merge_settings(DEFAULT_SYSTEM_SETTINGS, stored)
        if user_prefs.get("employeePreferences"):
            merged["employeePreferences"] = {
                **merged["employeePreferences"],
                **user_prefs["employeePreferences"],
            }
        return Response(merged, status=status.HTTP_200_OK)

    def put(self, request):
        if getattr(request.user, "role", None) not in {"ADMIN", "QC_MANAGER"}:
            return Response(
                {"detail": "Only QC Managers or Admins can update system settings."},
                status=status.HTTP_403_FORBIDDEN,
            )

        payload = request.data if isinstance(request.data, dict) else {}
        thresholds = payload.get("expiryThresholds", {})
        try:
            crit = int(thresholds.get("criticalDays", 7))
            warn = int(thresholds.get("warningDays", 30))
            adv = int(thresholds.get("advisoryDays", 90))
        except (TypeError, ValueError):
            return Response(
                {"expiryThresholds": ["Threshold values must be integers."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not (1 <= crit < warn < adv):
            return Response(
                {
                    "expiryThresholds": [
                        "Expiry thresholds must satisfy: 1 <= criticalDays < warningDays < advisoryDays."
                    ]
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        merged = _merge_settings(DEFAULT_SYSTEM_SETTINGS, payload)
        prefs = dict(request.user.preferences or {})
        prefs["systemSettings"] = merged
        request.user.preferences = prefs
        request.user.save(update_fields=["preferences"])

        record_audit_log(
            user=request.user,
            action=AuditLog.Action.OTHER,
            entity_type="SystemSettings",
            entity_id=str(request.user.pk),
            description="Updated system settings",
            request=request,
            module="Settings",
            frontend_action="UPDATE",
            affected_record="System Configuration",
            previous_value="Previous configuration",
            updated_value=f"Thresholds: {adv}/{warn}/{crit}d",
        )
        return Response(merged, status=status.HTTP_200_OK)
