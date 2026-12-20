#!/usr/bin/env python3
"""Tests for tools/check_applied_migrations.py in a real git repository. Run: python3 -I tools/test_check_applied_migrations.py"""
import importlib.util
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("cam", Path(__file__).resolve().parent / "check_applied_migrations.py")
cam = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cam)
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")} | {
    "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.test", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.test"}
FIRST = "packages/db/migrations/20261201000000_create_stock.sql"


class AppliedMigrations(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.git("init", "-q", "-b", "main")
        self.git("config", "commit.gpgsign", "false")
        self.write(FIRST, "-- migrate:up\ncreate table stock (id bigint);\n-- migrate:down\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "base")
        self.git("switch", "-q", "-c", "work")

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, env=ENV, check=True, capture_output=True)

    def write(self, rel, text):
        (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        (self.root / rel).write_text(text, encoding="utf-8")

    def found(self):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "change")
        return cam.problems(cam.changed("main", cwd=str(self.root)))

    def test_a_new_migration_passes(self):
        self.write("packages/db/migrations/20261202000000_add_sku.sql", "-- migrate:up\nalter table stock add sku text;\n")
        self.assertEqual(self.found(), [])

    def test_editing_an_applied_migration_fails(self):
        self.write(FIRST, "-- migrate:up\ncreate table stock (id bigint, sku text);\n-- migrate:down\n")
        self.assertEqual(len(self.found()), 1)

    def test_deleting_or_renaming_an_applied_migration_fails(self):
        self.git("mv", FIRST, "packages/db/migrations/20261203000000_create_stock.sql")
        self.assertIn("renames", self.found()[0])

    def test_other_files_beside_migrations_are_free(self):
        self.write("packages/db/src/client.ts", "export const x = 1;\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "x")
        self.write("packages/db/src/client.ts", "export const x = 2;\n")
        self.assertEqual(self.found(), [])


if __name__ == "__main__":
    unittest.main()
