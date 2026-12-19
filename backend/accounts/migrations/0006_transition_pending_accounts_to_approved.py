from django.db import migrations


def approve_eligible_pending_accounts(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    eligible = User.objects.filter(
        is_active=True,
        approval_status__in=["PENDING_EMAIL", "PENDING_APPROVAL"],
    )
    updated = eligible.update(approval_status="APPROVED")
    print(f"Transitioned {updated} eligible PENDING account(s) to APPROVED.")


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0005_passwordresettoken"),
    ]

    operations = [
        migrations.RunPython(approve_eligible_pending_accounts, migrations.RunPython.noop),
    ]
