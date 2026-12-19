from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0003_user_approval_status_user_approved_at_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="registration_activation_pending",
            field=models.BooleanField(default=False),
        ),
    ]
