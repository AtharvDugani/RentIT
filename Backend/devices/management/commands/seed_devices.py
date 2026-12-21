from django.core.management.base import BaseCommand
from devices.defaults import seed_default_catalog


class Command(BaseCommand):
    help = 'Seed initial categories, owners, demo/admin users, devices, and site config into SQL.'

    def handle(self, *args, **options):
        created_count = seed_default_catalog()
        self.stdout.write(
            self.style.SUCCESS(f'Seed complete ({created_count} devices created).')
        )
