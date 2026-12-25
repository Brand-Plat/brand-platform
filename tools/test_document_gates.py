"""Tests for tools/check_contracts.py, check_events.py and check_roles.py (G-022, G-023, G-024): each passes on a copy
of the repository's own documents and fails, naming the mistake, when one is planted in that copy.
Run: python3 -I tools/test_document_gates.py"""
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTRACT = "docs/api/contracts/core-customer.md"
SCHEMAS = "docs/architecture/EVENT_SCHEMAS.md"
MATRIX = "docs/architecture/ROLE_PERMISSION_MATRIX.md"
FIRST_ROUTE = r"^### `([A-Z]+) (/[^`]*)`: (\w+)$"
FIRST_PERMISSION = r"^\| `admin\.config` \| \[0\] \|.*\n"


class DocumentGate(unittest.TestCase):
    tool = ""

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        for folder in ("docs/api", "docs/architecture", "docs/modules"):
            shutil.copytree(ROOT / folder, self.root / folder)
        (self.root / "tools").mkdir()
        shutil.copy(ROOT / "tools" / self.tool, self.root / "tools")

    def plant(self, rel, pattern, replacement):
        path = self.root / rel
        text, count = re.subn(pattern, replacement, path.read_text(encoding="utf-8"), count=1, flags=re.M)
        self.assertEqual(count, 1, f"nothing in {rel} matches {pattern}")
        path.write_text(text, encoding="utf-8")

    def check(self):
        result = subprocess.run([sys.executable, "-I", "-X", "utf8", str(self.root / "tools" / self.tool)],
                                capture_output=True, encoding="utf-8")
        return result.returncode, result.stdout + result.stderr

    def assert_passes(self):
        code, output = self.check()
        self.assertEqual(code, 0, output)

    def assert_fails(self, message):
        code, output = self.check()
        self.assertEqual(code, 1, output)
        self.assertIn(message, output)


class Contracts(DocumentGate):
    tool = "check_contracts.py"

    def test_the_repository_passes(self):
        self.assert_passes()

    def test_a_snake_case_field_fails(self):
        self.plant(CONTRACT, r"^\| `[a-z]+[A-Z]\w*` \|", "| `bad_field` |")
        self.assert_fails("field bad_field is not camelCase")

    def test_an_error_code_outside_the_catalogue_fails(self):
        self.plant(CONTRACT, r"^\*\*Errors:\*\* ", "**Errors:** `NOT_A_CODE`, ")
        self.assert_fails("error code NOT_A_CODE not in catalogue")

    def test_a_route_missing_from_the_api_surface_fails(self):
        self.plant(CONTRACT, FIRST_ROUTE, r"### `\1 \2-extra`: \3")
        self.assert_fails("is not listed in API_SURFACE.md")

    def test_a_route_heading_the_checker_cannot_read_fails(self):
        for heading in ("### `GET /ghosts` listGhosts", "### GET /ghosts: listGhosts", "## `GET /ghosts`: listGhosts",
                        "### `get /ghosts`: listGhosts", "## `HEAD /ghosts`: headGhosts", "## `GET ghosts`: listGhosts",
                        " ### `GET /ghosts`: listGhosts", "## Route `GET /ghosts`: listGhosts", "## `get /ghosts`: listGhosts",
                        "**`GET /ghosts`: listGhosts**", "## `GET /ghosts: listGhosts"):
            with self.subTest(heading):
                path = self.root / CONTRACT
                original = path.read_text(encoding="utf-8")
                path.write_text(f"{original}\n{heading}\n", encoding="utf-8")
                self.assert_fails(f"malformed route heading: {heading}")
                path.write_text(original, encoding="utf-8")

    def test_a_heading_that_only_mentions_a_method_passes(self):
        path = self.root / CONTRACT
        original = path.read_text(encoding="utf-8")
        path.write_text(f"{original}\n## DELETE rules\n\n## How GET /orders pages\n\n"
                        "**Errors:** as for `POST /orders`\n\n**Note:** call `GET /orders/{orderId}` afterwards.\n", encoding="utf-8")
        self.assert_passes()


class Events(DocumentGate):
    tool = "check_events.py"

    def plant_field(self, name):
        self.plant(SCHEMAS, r"`approvalId`: uuid", f"`{name}`: text")

    def test_the_repository_passes(self):
        self.assert_passes()

    def test_a_field_that_is_not_camel_case_fails(self):
        for name in ("approval_id", "ApprovalId"):
            with self.subTest(name):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant_field(name)
                self.assert_fails(f"field {name} is not camelCase")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_a_field_named_for_personal_data_fails(self):
        for name in ("phone", "customerPhone", "contactEmail", "deliveryAddress", "firstName", "recipientName",
                     "customerFullName", "contactName", "userName", "customerName", "lastName", "receiverName",
                     "creatorName", "riderName", "staffName", "driverName", "holderName", "ownerName", "middleName",
                     "givenName", "familyName", "displayName", "customerDisplayName", "surname", "name", "msisdn", "loginOtp", "otpCode",
                     "totpSecret", "otpcode", "pushToken"):
            with self.subTest(name):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant_field(name)
                self.assert_fails(f"field {name} looks like personal data")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_a_field_that_only_resembles_personal_data_passes(self):
        for name in ("lotPrice", "campaignName", "tokenCount", "productDisplayName", "ownerNamespace", "userNameplate"):
            with self.subTest(name):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant_field(name)
                self.assert_passes()
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_a_field_entry_the_checker_cannot_read_fails(self):
        for entry in ("phone: text", "`customerPhone` : text", "customerPhone", "`approvalId`: uuid, customerPhone: text",
                      "`approvalId`: uuid, `customerPhone` text", "`approvalId`: varchar"):
            with self.subTest(entry):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant(SCHEMAS, r"`approvalId`: uuid", entry)
                self.assert_fails(f"malformed field entry: {entry}")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_every_documented_field_notation_passes(self):
        for cell in ("(none)", "`approvalId`: uuid;", "`approvalId`: uuid (optional; see README)", "`approvalIds`: uuid[]?",
                     "`approvalId`: uuid (absent when `dryRun` is true)", "`approvalId`: uuid (note: late)",
                     "`channel`: enum(SMS, EMAIL)",
                     "`status`: enum(OPEN,CLOSED)?; `amount`: money (optional)"):
            with self.subTest(cell):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant(SCHEMAS, r"^(\| approval\.decided \| approval \| \[0\] \|).*$", rf"\1 {cell} |")
                self.assert_passes()
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_personal_data_named_in_a_note_fails(self):
        for note in ("(optional; customerPhone text)", "(`customerPhone`: text)"):
            with self.subTest(note):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant(SCHEMAS, r"`approvalId`: uuid", f"`approvalId`: uuid {note}")
                self.assert_fails("field customerPhone looks like personal data")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")
        self.plant(SCHEMAS, r"`\{offerId: uuid, quantity: int\}`", "`{offerId: uuid}` (`customerPhone` text)")
        self.assert_fails("field customerPhone looks like personal data")

    def test_a_schema_or_shape_row_with_an_extra_cell_fails(self):
        self.plant(SCHEMAS, r"^(\| approval\.decided \| approval \| \[0\] \|).*$", r"\1 `reason` text | (none) |")
        self.plant(SCHEMAS, r"`\{offerId: uuid, quantity: int\}`", "`reason` text | `{offerId: uuid}`")
        self.assert_fails("malformed schema row: | approval.decided |")
        self.assert_fails("malformed line shape row: | reservation.created |")

    def test_a_line_shape_the_checker_cannot_read_fails(self):
        for shape in ("{offerId: uuid, buyer: {customerPhone: text}}", "{offerId: uuid, customerPhone text}",
                      "{offerId: uuid; customerPhone: text}", "offerId: uuid"):
            with self.subTest(shape):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant(SCHEMAS, r"`\{offerId: uuid, quantity: int\}`", f"`{shape}`")
                self.assert_fails("malformed line shape: ")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")

    def test_a_field_name_with_other_characters_fails(self):
        for name in ("customerPhone?", "customer-phone"):
            with self.subTest(name):
                original = (self.root / SCHEMAS).read_text(encoding="utf-8")
                self.plant_field(name)
                self.assert_fails(f"field {name} is not camelCase")
                (self.root / SCHEMAS).write_text(original, encoding="utf-8")
        self.plant(SCHEMAS, r"`\{offerId: uuid, quantity: int\}`", "`{offerId: uuid, customerPhone?: text}`")
        self.assert_fails("field customerPhone? is not camelCase")

    def test_personal_data_inside_a_line_shape_fails(self):
        self.plant(SCHEMAS, r"`\{offerId: uuid, quantity: int\}`", "`{offerId: uuid, recipientPhone: text}`")
        self.assert_fails("field recipientPhone looks like personal data")

    def test_a_published_event_without_a_schema_fails(self):
        self.plant(SCHEMAS, r"^\| approval\.decided \|.*\n", "")
        self.assert_fails("publishes approval.decided, which has no schema")


class Roles(DocumentGate):
    tool = "check_roles.py"

    def test_the_repository_passes(self):
        self.assert_passes()

    def test_a_grant_the_seed_sql_does_not_have_fails(self):
        self.plant(MATRIX, r"^(\| `admin\.config` \| \[0\] \| ● \| ● \|)  \|", r"\1 ● |")
        self.assert_fails("matrix and SQL links differ")

    def test_a_deleted_permission_fails(self):
        self.plant(MATRIX, FIRST_PERMISSION, "")
        self.assert_fails("permission admin.config is used in a spec or contract but missing from the matrix")
        self.assert_fails("matrix and SQL permissions differ: ['admin.config']")

    def test_a_permission_row_outside_the_matrix_table_fails(self):
        row = "| `ghost.permission` | [0] | ● |" + "  |" * 10
        path = self.root / MATRIX
        path.write_text(f"{path.read_text(encoding='utf-8')}\n{row}\n", encoding="utf-8")
        self.assert_fails(f"matrix row outside the matrix table: {row}")

    def test_a_repeated_permission_row_fails(self):
        self.plant(MATRIX, f"({FIRST_PERMISSION})", r"\1\1")
        self.assert_fails("permission admin.config has two matrix rows")

    def test_a_matrix_row_the_checker_cannot_read_fails(self):
        for row in ("| `ghost.permission` | [0] | ● |", "| ghost.permission | [0] | ● |"):
            with self.subTest(row):
                original = (self.root / MATRIX).read_text(encoding="utf-8")
                self.plant(MATRIX, f"({FIRST_PERMISSION})", rf"{row}\n\1")
                self.assert_fails(f"malformed matrix row: {row}")
                (self.root / MATRIX).write_text(original, encoding="utf-8")


if __name__ == "__main__":
    unittest.main()
