import getpass

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create an initial Sakthi Poultry administrator interactively."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--username", required=False)

    def handle(self, *args, **options):
        User = get_user_model()
        email = options["email"].strip().lower()
        username = (options["username"] or email.split("@")[0]).strip()

        if User.objects.filter(email__iexact=email).exists():
            raise CommandError("An account with this email already exists.")
        if User.objects.filter(username__iexact=username).exists():
            raise CommandError("An account with this username already exists.")

        password = getpass.getpass("Administrator password: ")
        password_confirm = getpass.getpass("Confirm administrator password: ")
        if password != password_confirm:
            raise CommandError("Passwords do not match.")

        temporary_user = User(
            username=username,
            email=email,
            role="ADMIN",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        validate_password(password, temporary_user)

        User.objects.create_superuser(
            username=username,
            email=email,
            password=password,
            role="ADMIN",
            is_active=True,
            is_email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
        )
        self.stdout.write(self.style.SUCCESS(f"Administrator account created for {email}."))
