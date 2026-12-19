from django.core.management.base import BaseCommand

from accounts.models import User


class Command(BaseCommand):
    help = "Approve active legacy PENDING_EMAIL/PENDING_APPROVAL accounts."

    def handle(self, *args, **options):
        updated = User.objects.filter(
            is_active=True,
            approval_status__in=[
                User.ApprovalStatus.PENDING_EMAIL,
                User.ApprovalStatus.PENDING_APPROVAL,
            ],
        ).update(approval_status=User.ApprovalStatus.APPROVED)
        self.stdout.write(
            self.style.SUCCESS(
                f"Transitioned {updated} eligible PENDING account(s) to APPROVED."
            )
        )
