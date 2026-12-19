import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import OperationalError, ProgrammingError, transaction

from inventory.models import Chemical

WORKSHEET_NAME = "Chemicals list"
HEADER_ROW = 5
DATA_START_ROW = 6
UNIT_SUFFIX_PATTERN = re.compile(r"(?:[,\s-]+)(gm|ml|litt|lit|kg|nos)\s*$", re.IGNORECASE)


def extract_unit_suffix(chemical_name: str) -> str:
    match = UNIT_SUFFIX_PATTERN.search(chemical_name)
    if not match:
        return ""
    return match.group(1).lower()


def parse_decimal(raw_value, field_label: str, row_num: int) -> Decimal:
    if raw_value is None or str(raw_value).strip() == "":
        raise ValueError(f"Row {row_num}: Missing value for '{field_label}'.")
    try:
        return Decimal(str(raw_value).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(
            f"Row {row_num}: Invalid numeric value '{raw_value}' for '{field_label}'."
        ) from exc


class Command(BaseCommand):
    help = "Safely import the chemical catalogue from Lab.xlsx (dry-run by default)."

    def add_arguments(self, parser):
        parser.add_argument(
            "excel_path",
            type=str,
            help='Path to the Excel workbook (e.g. "D:\\SakthiPoultry-imports\\Lab.xlsx").',
        )
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Insert validated Chemical records into the database. Without this flag, runs as dry-run only.",
        )

    def handle(self, *args, **options):
        excel_path = Path(options["excel_path"])
        apply_changes = bool(options["apply"])

        try:
            import openpyxl
        except ImportError as exc:
            raise CommandError(
                "Missing required package 'openpyxl' in the backend virtual environment. "
                "Install it with: backend\\.venv\\Scripts\\pip.exe install openpyxl"
            ) from exc

        if not excel_path.exists():
            raise CommandError(f"Excel file not found: {excel_path}")

        workbook = openpyxl.load_workbook(excel_path, data_only=True, read_only=True)
        try:
            if WORKSHEET_NAME not in workbook.sheetnames:
                raise CommandError(
                    f"Worksheet '{WORKSHEET_NAME}' not found in {excel_path}. "
                    f"Available sheets: {', '.join(workbook.sheetnames)}"
                )

            sheet = workbook[WORKSHEET_NAME]
            rows_iter = sheet.iter_rows(min_row=HEADER_ROW, values_only=True)
            header_row = next(rows_iter, None)
            if not header_row:
                raise CommandError(
                    f"Header row {HEADER_ROW} is empty in worksheet '{WORKSHEET_NAME}'."
                )

            header_map = {}
            for idx, col_name in enumerate(header_row):
                if col_name is not None:
                    header_map[str(col_name).strip()] = idx

            required_headers = ["S.No", "Chemicals Name", "UoM(lit/gm)", "price"]
            missing_headers = [h for h in required_headers if h not in header_map]
            if missing_headers:
                raise CommandError(
                    f"Missing expected header(s) on row {HEADER_ROW}: {', '.join(missing_headers)}"
                )

            sno_idx = header_map["S.No"]
            name_idx = header_map["Chemicals Name"]
            pack_size_idx = header_map["UoM(lit/gm)"]
            price_idx = header_map["price"]

            parsed_records = []
            validation_errors = []
            seen_names = {}
            excel_duplicates = []

            for row_num, row in enumerate(rows_iter, start=DATA_START_ROW):
                raw_name = row[name_idx] if name_idx < len(row) else None
                if raw_name is None or str(raw_name).strip() == "":
                    # Ignore rows without a chemical name (including trailing serial-number-only rows)
                    continue

                chemical_name = str(raw_name)
                normalized_name = chemical_name.strip().lower()
                raw_sno = row[sno_idx] if sno_idx < len(row) else ""
                raw_pack_size = row[pack_size_idx] if pack_size_idx < len(row) else None
                raw_price = row[price_idx] if price_idx < len(row) else None

                if normalized_name in seen_names:
                    first_row = seen_names[normalized_name]
                    excel_duplicates.append(
                        f"Row {row_num}: Duplicate chemical name '{chemical_name}' "
                        f"(case-insensitive match with row {first_row})."
                    )
                else:
                    seen_names[normalized_name] = row_num

                row_valid = True
                pack_size = None
                pack_price = None

                try:
                    pack_size = parse_decimal(raw_pack_size, "UoM(lit/gm)", row_num)
                    if pack_size <= Decimal("0"):
                        validation_errors.append(
                            f"Row {row_num} ({chemical_name}): Pack size must be greater than zero (got {pack_size})."
                        )
                        row_valid = False
                except ValueError as err:
                    validation_errors.append(str(err))
                    row_valid = False

                try:
                    pack_price = parse_decimal(raw_price, "price", row_num)
                    if pack_price < Decimal("0"):
                        validation_errors.append(
                            f"Row {row_num} ({chemical_name}): Pack price cannot be negative (got {pack_price})."
                        )
                        row_valid = False
                except ValueError as err:
                    validation_errors.append(str(err))
                    row_valid = False

                if row_valid:
                    unit = extract_unit_suffix(chemical_name)
                    parsed_records.append(
                        {
                            "row": row_num,
                            "sno": raw_sno,
                            "name": chemical_name,
                            "unit": unit,
                            "pack_size": pack_size,
                            "pack_price": pack_price,
                        }
                    )
        finally:
            workbook.close()

        db_duplicates = []
        db_check_warning = None
        try:
            existing_names = {
                existing.strip().lower(): existing
                for existing in Chemical.objects.values_list("name", flat=True)
            }
            for rec in parsed_records:
                norm = rec["name"].strip().lower()
                if norm in existing_names:
                    db_duplicates.append(
                        f"Row {rec['row']}: '{rec['name']}' already exists in database as '{existing_names[norm]}'."
                    )
        except (ProgrammingError, OperationalError) as exc:
            if apply_changes:
                raise CommandError(
                    f"Database check failed before apply: {exc}"
                ) from exc
            db_check_warning = (
                "Database duplicate check skipped during dry-run "
                f"(table not yet migrated or database unreachable: {exc})."
            )

        all_duplicates = excel_duplicates + db_duplicates
        with_unit_count = sum(1 for r in parsed_records if r["unit"] != "")
        blank_unit_count = sum(1 for r in parsed_records if r["unit"] == "")

        self.stdout.write("=== SAKTHI POULTRY Chemical Import Report ===")
        self.stdout.write(f"Excel file: {excel_path}")
        self.stdout.write(f"Worksheet: {WORKSHEET_NAME}")
        self.stdout.write(f"Mode: {'APPLY' if apply_changes else 'DRY-RUN'}")
        self.stdout.write(f"Total valid records: {len(parsed_records)}")
        self.stdout.write(f"Records with identified units: {with_unit_count}")
        self.stdout.write(f"Records with blank units: {blank_unit_count}")
        self.stdout.write(f"Duplicate count: {len(all_duplicates)}")
        self.stdout.write(f"Validation error count: {len(validation_errors)}")

        if db_check_warning:
            self.stdout.write(self.style.WARNING(db_check_warning))

        if all_duplicates:
            self.stdout.write(self.style.ERROR("\nDuplicates detected:"))
            for dup in all_duplicates:
                self.stdout.write(self.style.ERROR(f"  - {dup}"))

        if validation_errors:
            self.stdout.write(self.style.ERROR("\nValidation errors:"))
            for err in validation_errors:
                self.stdout.write(self.style.ERROR(f"  - {err}"))

        self.stdout.write("\nPreview of parsed records:")
        self.stdout.write(f"{'S.No':<6} | {'Chemical Name':<45} | {'Unit':<6} | {'Pack Size':>10} | {'Pack Price':>12}")
        self.stdout.write("-" * 90)
        for rec in parsed_records:
            unit_display = rec["unit"] if rec["unit"] else '""'
            self.stdout.write(
                f"{str(rec['sno']):<6} | {rec['name']:<45} | {unit_display:<6} | "
                f"{str(rec['pack_size']):>10} | {str(rec['pack_price']):>12}"
            )

        if validation_errors or all_duplicates:
            raise CommandError(
                "Import aborted due to validation errors or duplicate records. "
                "No database records were changed."
            )

        if not apply_changes:
            self.stdout.write(
                self.style.SUCCESS(
                    "\nDry-run complete. Confirmed: no database records were changed."
                )
            )
            return

        with transaction.atomic():
            chemicals_to_create = [
                Chemical(
                    name=rec["name"],
                    unit=rec["unit"],
                    pack_size=rec["pack_size"],
                    pack_price=rec["pack_price"],
                )
                for rec in parsed_records
            ]
            Chemical.objects.bulk_create(chemicals_to_create)

        self.stdout.write(
            self.style.SUCCESS(
                f"\nSuccessfully inserted {len(parsed_records)} Chemical record(s) into the database."
            )
        )
