# Create your models here.

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):

    ROLE_CHOICES = [
        ("ADMIN", "Admin"),
        ("QC_MANAGER", "QC Manager"),
        ("STAFF", "Staff"),
        ("VIEWER", "Viewer"),
    ]

    role = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default="STAFF"
    )

    department = models.CharField(
        max_length=100,
        blank=True
    )

    employee_id = models.CharField(
        max_length=30,
        unique=True,
        null=True,
        blank=True
    )

    def __str__(self):
        return self.username
