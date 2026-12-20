from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from suppliers.models import Supplier

from .models import Batch, Chemical, InventoryDocument


class ChemicalSerializer(serializers.Serializer):
    id = serializers.UUIDField(read_only=True)
    name = serializers.CharField(max_length=200, required=False)
    code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    category = serializers.CharField(max_length=120, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    unit = serializers.CharField(max_length=30, required=False, allow_blank=True)
    packSize = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        required=False,
        min_value=Decimal("0.001"),
    )
    packPrice = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        min_value=Decimal("0.00"),
    )
    minStockLevel = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        required=False,
        min_value=Decimal("0.000"),
    )
    storageRequirements = serializers.CharField(
        max_length=150, required=False, allow_blank=True
    )
    safetyInfo = serializers.CharField(required=False, allow_blank=True, default="")
    handlingInstructions = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    sdsReference = serializers.CharField(required=False, allow_blank=True, default="")
    sdsDocumentId = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, default=""
    )
    isArchived = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if self.instance is None and not attrs.get("name", "").strip():
            raise serializers.ValidationError({"name": "Chemical name is required."})
        name = attrs.get("name")
        if name is not None:
            cleaned_name = name.strip()
            qs = Chemical.objects.filter(name__iexact=cleaned_name)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"name": f"Chemical '{cleaned_name}' already exists."}
                )
            attrs["name"] = cleaned_name
        return attrs

    def create(self, validated_data):
        return Chemical.objects.create(
            name=validated_data["name"],
            unit=validated_data.get("unit", "").strip(),
            pack_size=validated_data.get("packSize", Decimal("1.000")),
            pack_price=validated_data.get("packPrice", Decimal("0.00")),
            description=validated_data.get("description", ""),
            category=validated_data.get("category", ""),
            minimum_stock=validated_data.get("minStockLevel", Decimal("0.000")),
            storage_location=validated_data.get("storageRequirements", ""),
            is_active=not validated_data.get("isArchived", False),
        )

    def update(self, instance, validated_data):
        if "name" in validated_data:
            instance.name = validated_data["name"]
        if "unit" in validated_data:
            instance.unit = validated_data["unit"].strip()
        if "packSize" in validated_data:
            instance.pack_size = validated_data["packSize"]
        if "packPrice" in validated_data:
            instance.pack_price = validated_data["packPrice"]
        if "description" in validated_data:
            instance.description = validated_data["description"]
        if "category" in validated_data:
            instance.category = validated_data["category"]
        if "minStockLevel" in validated_data:
            instance.minimum_stock = validated_data["minStockLevel"]
        if "storageRequirements" in validated_data:
            instance.storage_location = validated_data["storageRequirements"]
        if "isArchived" in validated_data:
            instance.is_active = not validated_data["isArchived"]
        instance.save()
        return instance

    def to_representation(self, instance: Chemical):
        return {
            "id": str(instance.id),
            "name": instance.name,
            "code": f"CHM-{str(instance.id)[:6].upper()}",
            "category": instance.category or "General",
            "description": instance.description or "",
            "unit": instance.unit or "",
            "packSize": float(instance.pack_size),
            "packPrice": float(instance.pack_price),
            "minStockLevel": float(instance.minimum_stock),
            "storageRequirements": instance.storage_location or "",
            "safetyInfo": "",
            "handlingInstructions": "",
            "sdsReference": "",
            "isArchived": not instance.is_active,
            "createdAt": instance.created_at.isoformat(),
            "updatedAt": instance.updated_at.isoformat(),
        }


class BatchSerializer(serializers.Serializer):
    id = serializers.UUIDField(read_only=True)
    chemicalId = serializers.UUIDField(required=False)
    supplierId = serializers.UUIDField(required=False, allow_null=True)
    batchNumber = serializers.CharField(max_length=80, required=False)
    receivedQuantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        required=False,
        min_value=Decimal("0.001"),
    )
    availableQuantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        required=False,
        min_value=Decimal("0.000"),
    )
    unit = serializers.CharField(max_length=30, required=False, allow_blank=True)
    manufacturingDate = serializers.DateField(required=False, allow_null=True)
    receivedDate = serializers.DateField(required=False)
    expiryDate = serializers.DateField(required=False)
    storageLocation = serializers.CharField(
        max_length=150, required=False, allow_blank=True
    )
    purchasePackPrice = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=Decimal("0.00"),
    )
    purchaseTotalPrice = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=Decimal("0.00"),
    )
    invoiceReference = serializers.CharField(
        max_length=100, required=False, allow_blank=True
    )
    remarks = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if self.instance is None:
            for field in (
                "chemicalId",
                "batchNumber",
                "receivedQuantity",
                "receivedDate",
                "expiryDate",
            ):
                if field not in attrs:
                    raise serializers.ValidationError({field: f"{field} is required."})

            try:
                chemical = Chemical.objects.get(pk=attrs["chemicalId"])
            except Chemical.DoesNotExist as exc:
                raise serializers.ValidationError(
                    {"chemicalId": "Selected chemical does not exist."}
                ) from exc

            supplier = None
            if attrs.get("supplierId"):
                try:
                    supplier = Supplier.objects.get(pk=attrs["supplierId"])
                except Supplier.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"supplierId": "Selected supplier does not exist."}
                    ) from exc

            batch_number = attrs["batchNumber"].strip()
            if Batch.objects.filter(
                chemical=chemical, batch_number__iexact=batch_number
            ).exists():
                raise serializers.ValidationError(
                    {
                        "batchNumber": f"Batch '{batch_number}' already exists for {chemical.name}."
                    }
                )

            unit = (attrs.get("unit") or chemical.unit or "").strip()
            received_qty = attrs["receivedQuantity"]
            pack_price = attrs.get("purchasePackPrice")
            total_price = attrs.get("purchaseTotalPrice")
            if total_price is None and pack_price is not None:
                total_price = (pack_price * received_qty).quantize(Decimal("0.01"))

            candidate = Batch(
                chemical=chemical,
                supplier=supplier,
                batch_number=batch_number,
                received_date=attrs["receivedDate"],
                expiry_date=attrs["expiryDate"],
                received_quantity=received_qty,
                remaining_quantity=received_qty,
                unit=unit,
                purchase_pack_price=pack_price,
                purchase_total_price=total_price,
                storage_location=attrs.get("storageLocation", ""),
                status=Batch.Status.AVAILABLE,
            )
            try:
                candidate.full_clean()
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.message_dict) from exc

            attrs["_chemical"] = chemical
            attrs["_supplier"] = supplier
            attrs["_unit"] = unit
            attrs["_batch_number"] = batch_number
            attrs["_purchase_total_price"] = total_price
        return attrs

    def create(self, validated_data):
        return Batch.objects.create(
            chemical=validated_data["_chemical"],
            supplier=validated_data["_supplier"],
            batch_number=validated_data["_batch_number"],
            received_date=validated_data["receivedDate"],
            expiry_date=validated_data["expiryDate"],
            received_quantity=validated_data["receivedQuantity"],
            remaining_quantity=validated_data["receivedQuantity"],
            unit=validated_data["_unit"],
            purchase_pack_price=validated_data.get("purchasePackPrice"),
            purchase_total_price=validated_data.get("_purchase_total_price"),
            storage_location=validated_data.get("storageLocation", ""),
            status=Batch.Status.AVAILABLE,
        )

    def update(self, instance: Batch, validated_data):
        if "supplierId" in validated_data:
            sup_id = validated_data["supplierId"]
            if sup_id:
                try:
                    instance.supplier = Supplier.objects.get(pk=sup_id)
                except Supplier.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"supplierId": "Selected supplier does not exist."}
                    ) from exc
            else:
                instance.supplier = None
        if "batchNumber" in validated_data:
            instance.batch_number = validated_data["batchNumber"].strip()
        if "receivedDate" in validated_data:
            instance.received_date = validated_data["receivedDate"]
        if "expiryDate" in validated_data:
            instance.expiry_date = validated_data["expiryDate"]
        if "storageLocation" in validated_data:
            instance.storage_location = validated_data["storageLocation"]
        if "purchasePackPrice" in validated_data:
            instance.purchase_pack_price = validated_data["purchasePackPrice"]
        if "purchaseTotalPrice" in validated_data:
            instance.purchase_total_price = validated_data["purchaseTotalPrice"]
        try:
            instance.full_clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict) from exc
        instance.save()
        return instance

    def to_representation(self, instance: Batch):
        return {
            "id": str(instance.id),
            "batchNumber": instance.batch_number,
            "chemicalId": str(instance.chemical_id),
            "supplierId": str(instance.supplier_id) if instance.supplier_id else "",
            "receivedQuantity": float(instance.received_quantity),
            "availableQuantity": float(instance.remaining_quantity),
            "unit": instance.unit,
            "manufacturingDate": instance.received_date.isoformat(),
            "receivedDate": instance.received_date.isoformat(),
            "expiryDate": instance.expiry_date.isoformat(),
            "storageLocation": instance.storage_location or "",
            "isQuarantined": instance.status == Batch.Status.QUARANTINED,
            "purchasePackPrice": (
                float(instance.purchase_pack_price)
                if instance.purchase_pack_price is not None
                else None
            ),
            "purchaseTotalPrice": (
                float(instance.purchase_total_price)
                if instance.purchase_total_price is not None
                else None
            ),
            "status": instance.status,
            "createdAt": instance.created_at.isoformat(),
            "updatedAt": instance.updated_at.isoformat(),
        }


class InventoryDocumentSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(read_only=True)
    chemicalId = serializers.UUIDField(required=False, allow_null=True, write_only=True)
    batchId = serializers.UUIDField(required=False, allow_null=True, write_only=True)
    supplierId = serializers.UUIDField(required=False, allow_null=True, write_only=True)
    file = serializers.FileField(required=False, allow_null=True, write_only=True)

    def validate_file(self, value):
        if value is not None:
            max_bytes = getattr(settings, "MAX_DOCUMENT_UPLOAD_SIZE", 10 * 1024 * 1024)
            if value.size > max_bytes:
                max_mb = max_bytes // (1024 * 1024)
                raise serializers.ValidationError(
                    f"File size exceeds the maximum allowed limit of {max_mb} MB."
                )
        return value

    class Meta:
        model = InventoryDocument
        fields = [
            "id",
            "name",
            "category",
            "chemicalId",
            "batchId",
            "supplierId",
            "version",
            "summary",
            "file",
        ]

    def create(self, validated_data):
        chemical_id = validated_data.pop("chemicalId", None)
        batch_id = validated_data.pop("batchId", None)
        supplier_id = validated_data.pop("supplierId", None)
        uploaded_file = validated_data.pop("file", None)

        chemical = Chemical.objects.filter(pk=chemical_id).first() if chemical_id else None
        batch = Batch.objects.filter(pk=batch_id).first() if batch_id else None
        supplier = Supplier.objects.filter(pk=supplier_id).first() if supplier_id else None

        file_type = "PDF"
        file_size_label = "—"
        if uploaded_file is not None:
            lower = uploaded_file.name.lower()
            if lower.endswith(".csv"):
                file_type = "CSV"
            elif lower.endswith((".xlsx", ".xls")):
                file_type = "XLSX"
            elif lower.endswith((".png", ".jpg", ".jpeg")):
                file_type = "PNG"
            elif lower.endswith(".txt"):
                file_type = "TXT"
            kb = max(1, round(uploaded_file.size / 1024))
            file_size_label = f"{kb / 1024:.1f} MB" if kb >= 1024 else f"{kb} KB"

        request = self.context.get("request")
        user = getattr(request, "user", None)
        return InventoryDocument.objects.create(
            name=validated_data["name"],
            category=validated_data["category"],
            chemical=chemical,
            batch=batch,
            supplier=supplier,
            uploaded_by=user if getattr(user, "is_authenticated", False) else None,
            file=uploaded_file,
            file_type=file_type,
            file_size_label=file_size_label,
            version=validated_data.get("version") or "Rev 1.0",
            summary=validated_data.get("summary", ""),
            content_preview=(
                f"DOCUMENT RECORD: {validated_data['name']}\n"
                f"Category: {validated_data['category']}\n"
                f"Version: {validated_data.get('version') or 'Rev 1.0'}\n"
                f"Summary: {validated_data.get('summary', '')}"
            ),
        )

    def to_representation(self, instance: InventoryDocument):
        uploader_name = "System"
        if instance.uploaded_by:
            full = f"{instance.uploaded_by.first_name} {instance.uploaded_by.last_name}".strip()
            uploader_name = full or instance.uploaded_by.username
        return {
            "id": str(instance.id),
            "name": instance.name,
            "category": instance.category,
            "chemicalId": str(instance.chemical_id) if instance.chemical_id else None,
            "chemicalName": instance.chemical.name if instance.chemical else None,
            "batchId": str(instance.batch_id) if instance.batch_id else None,
            "batchNumber": instance.batch.batch_number if instance.batch else None,
            "supplierId": str(instance.supplier_id) if instance.supplier_id else None,
            "supplierName": instance.supplier.supplier_name if instance.supplier else None,
            "uploadedById": str(instance.uploaded_by_id) if instance.uploaded_by_id else "",
            "uploadedByName": uploader_name,
            "uploadDate": instance.created_at.date().isoformat(),
            "fileType": instance.file_type,
            "fileSizeLabel": instance.file_size_label or "—",
            "version": instance.version,
            "summary": instance.summary,
            "contentPreview": instance.content_preview,
            "storageMode": "backend",
            "fileUrl": f"/api/v1/documents/{instance.id}/download/" if instance.file else None,
        }
