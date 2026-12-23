"""Tests for tools/check_naming.py: each gate must pass on a clean tree and fail on a planted violation.
Run: python3 -I tools/test_naming.py"""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_naming as cn  # noqa: E402

CONTRACT = """# API contracts: sample

### `POST /orders`: placeOrder

| Field | Type | Required | Rules |
|---|---|---|---|
| `orderId` | id | yes |  |
| `placedAt` | timestamp | yes |  |

```json
{"orderId": "0193f5a2", "placedAt": "2026-12-03T10:00:00Z"}
```
"""
EVENTS = "# Event schemas\n\n| Event | Entity | Stage | `data` fields |\n|---|---|---|---|\n| order.approved | order | [0] | `orderId`: uuid; `totalMinor`: int |\n"
CATALOGUE = "codes:\n  - { code: A_B, status: 400, retryable: false, clientAction: \"Show\", stage: \"0\" }\n"


def make(tmp, **over):
    files = {
        "docs/api/contracts/sample.md": CONTRACT,
        "docs/architecture/EVENT_SCHEMAS.md": EVENTS,
        "docs/api/error-catalogue.yaml": CATALOGUE,
        "docs/architecture/DATA_SCHEMA.md": "CREATE TABLE orders (order_id uuid, placed_at timestamptz);\n",
        "docs/modules/orders/SPEC.md": "The order has an orderId.\n",
        "tools/check_x.py": "",
    }
    files.update(over)
    for rel, text in files.items():
        p = Path(tmp) / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")
    return Path(tmp)


class NamingGates(unittest.TestCase):
    def test_clean_tree_passes(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(cn.run(make(d)), [])

    def test_snake_json_key_in_example_fails(self):
        bad = CONTRACT.replace('"placedAt"', '"placed_at"')
        with tempfile.TemporaryDirectory() as d:
            errs = cn.check_json_examples(make(d, **{"docs/api/contracts/sample.md": bad}))
            self.assertTrue(any("placed_at" in e for e in errs))

    def test_acronym_key_fails(self):
        bad = CONTRACT.replace('"orderId"', '"orderID"')
        with tempfile.TemporaryDirectory() as d:
            errs = cn.check_json_examples(make(d, **{"docs/api/contracts/sample.md": bad}))
            self.assertTrue(any("orderID" in e for e in errs))

    def test_retired_spelling_in_prose_fails_but_storage_doc_passes(self):
        with tempfile.TemporaryDirectory() as d:
            root = make(d, **{"docs/modules/orders/SPEC.md": "Return placed_at in the response.\n"})
            errs = cn.check_retired_spellings(root)
            self.assertEqual(len(errs), 1)
            self.assertIn("placedAt", errs[0])

    def test_sql_fence_and_tables_line_are_exempt(self):
        text = "Tables: orders(placed_at)\n```sql\nSELECT placed_at FROM orders;\n```\n"
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(cn.check_retired_spellings(make(d, **{"docs/modules/orders/SPEC.md": text})), [])

    def test_catalogue_key_must_be_camel(self):
        bad = CATALOGUE.replace("clientAction", "client_action")
        with tempfile.TemporaryDirectory() as d:
            errs = cn.check_catalogue_keys(make(d, **{"docs/api/error-catalogue.yaml": bad}))
            self.assertTrue(any("client_action" in e for e in errs))

    def test_file_names(self):
        with tempfile.TemporaryDirectory() as d:
            root = make(d, **{"tools/CheckThing.py": "", "docs/product/camelCaseDoc.md": "", "tests/sql/Bad-Name.sql": ""})
            errs = cn.check_file_names(root)
            self.assertEqual(len(errs), 3, errs)

    def test_catalogue_entries_are_named_by_their_id(self):
        # FD-010 item 1: docs/testing/gates/G-NNN.yaml and docs/process/rules/R-AREA-NNN.yaml
        with tempfile.TemporaryDirectory() as d:
            good = {"docs/testing/gates/G-061.yaml": "", "docs/process/rules/R-API-001.yaml": "", "docs/testing/gates/README.md": ""}
            self.assertEqual(cn.check_file_names(make(d, **good)), [])
        with tempfile.TemporaryDirectory() as d:
            errs = cn.check_file_names(make(d, **{"docs/testing/gates/g-061.yaml": "", "docs/process/rules/R-API-1.yaml": "", "docs/product/G-061.yaml": ""}))
            self.assertEqual(len(errs), 3, errs)

    def test_env_example(self):
        with tempfile.TemporaryDirectory() as d:
            root = make(d, **{".env.example": "OPENBAO_ADDR=x\ndatabaseUrl=y\n"})
            errs = cn.check_file_names(root)
            self.assertEqual(len(errs), 1)
            self.assertIn("databaseUrl", errs[0])

    def test_repository_is_clean(self):
        repo = Path(__file__).resolve().parent.parent
        self.assertEqual(cn.run(repo), [])


class LintRuleSets(unittest.TestCase):
    """The rule sets cannot be executed here (no package installs); these tests check the parts that can be checked."""

    root = Path(__file__).resolve().parent.parent

    def test_biome_config_is_valid_json_with_known_selector_kinds(self):
        import json
        cfg = json.loads((self.root / "tools/lint/biome.naming.json").read_text(encoding="utf-8"))
        conv = cfg["linter"]["rules"]["style"]["useNamingConvention"]["options"]["conventions"]
        known = {"any", "typeLike", "class", "enum", "enumMember", "interface", "typeAlias", "function", "namespaceLike",
                 "namespace", "importNamespace", "exportNamespace", "importAlias", "exportAlias", "variable", "const", "let",
                 "var", "using", "functionParameter", "catchParameter", "indexParameter", "typeParameter", "classMember",
                 "classProperty", "classMethod", "classGetter", "classSetter", "objectLiteralMember", "objectLiteralProperty",
                 "objectLiteralMethod", "objectLiteralGetter", "objectLiteralSetter", "typeMember", "typeProperty",
                 "typeMethod", "typeGetter", "typeSetter"}
        formats = {"PascalCase", "CONSTANT_CASE", "camelCase", "snake_case"}
        for c in conv:
            self.assertIn(c["selector"]["kind"], known)
            self.assertTrue(set(c["formats"]) <= formats)
        self.assertEqual(conv[-1]["selector"]["kind"], "any", "the catch-all must come last")
        style = cfg["linter"]["rules"]["style"]
        self.assertEqual(style["useFilenamingConvention"]["options"]["filenameCases"], ["kebab-case"])

    def test_spectral_patterns_accept_every_contract_path_and_field(self):
        import re
        import yaml
        rules = yaml.safe_load((self.root / "tools/lint/spectral.naming.yaml").read_text(encoding="utf-8"))["rules"]
        path_re = re.compile(rules["naming-path-kebab-case"]["then"]["functionOptions"]["match"])
        prop_re = re.compile(rules["naming-property-camel-case"]["then"]["functionOptions"]["match"])
        enum_re = re.compile(rules["naming-enum-upper-snake"]["then"]["functionOptions"]["match"])
        paths = set()
        for f in (self.root / "docs/api/contracts").glob("*.md"):
            paths |= set(re.findall(r"^### `[A-Z]+ (/\S+)`", f.read_text(encoding="utf-8"), re.M))
        self.assertGreater(len(paths), 200)
        for p in paths:
            self.assertTrue(path_re.match(p), p)
        for p in ("/orderItems", "/order_items", "/Orders", "/orders/{order_id}"):
            self.assertFalse(path_re.match(p), p)
        for n in cn.field_names(self.root):
            self.assertTrue(prop_re.match(n), n)
        for n in ("order_id", "OrderId", "orderID"):
            self.assertFalse(prop_re.match(n), n)
        self.assertTrue(enum_re.match("PENDING_APPROVAL"))
        self.assertFalse(enum_re.match("pendingApproval"))

    def test_eslint_strict_config_covers_the_money_rules(self):
        text = (self.root / "tools/lint/eslint.strict.mjs").read_text(encoding="utf-8")
        for needle in ("strictTypeChecked", "no-floating-promises", "no-misused-promises", "await-thenable", "switch-exhaustiveness-check", "packages/domain-et"):
            self.assertIn(needle, text)
        self.assertNotIn("naming-convention", text)


if __name__ == "__main__":
    unittest.main(verbosity=1)
