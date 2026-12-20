from rest_framework import serializers

from .models import Supplier


class SupplierSerializer(serializers.Serializer):
    id = serializers.UUIDField(read_only=True)
    name = serializers.CharField(max_length=200, required=False)
    code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    contactPerson = serializers.CharField(
        max_length=150, required=False, allow_blank=True
    )
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(
        choices=["Active", "On Hold", "Inactive"],
        required=False,
        default="Active",
    )
    notes = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if self.instance is None and not attrs.get("name", "").strip():
            raise serializers.ValidationError({"name": "Supplier name is required."})
        if "name" in attrs:
            attrs["name"] = attrs["name"].strip()
        return attrs

    def create(self, validated_data):
        status_val = validated_data.get("status", "Active")
        return Supplier.objects.create(
            supplier_name=validated_data["name"],
            contact_person=validated_data.get("contactPerson", ""),
            phone=validated_data.get("phone", ""),
            email=validated_data.get("email", ""),
            address=validated_data.get("address", ""),
            description=validated_data.get("notes", ""),
            is_active=(status_val == "Active"),
        )

    def update(self, instance: Supplier, validated_data):
        if "name" in validated_data:
            instance.supplier_name = validated_data["name"]
        if "contactPerson" in validated_data:
            instance.contact_person = validated_data["contactPerson"]
        if "phone" in validated_data:
            instance.phone = validated_data["phone"]
        if "email" in validated_data:
            instance.email = validated_data["email"]
        if "address" in validated_data:
            instance.address = validated_data["address"]
        if "notes" in validated_data:
            instance.description = validated_data["notes"]
        if "status" in validated_data:
            instance.is_active = validated_data["status"] == "Active"
        instance.save()
        return instance

    def to_representation(self, instance: Supplier):
        return {
            "id": str(instance.id),
            "name": instance.supplier_name,
            "code": f"SUP-{str(instance.id)[:6].upper()}",
            "contactPerson": instance.contact_person or "",
            "phone": instance.phone or "",
            "email": instance.email or "",
            "address": instance.address or "",
            "status": "Active" if instance.is_active else "Inactive",
            "notes": instance.description or "",
            "createdAt": instance.created_at.isoformat(),
            "updatedAt": instance.updated_at.isoformat(),
        }
