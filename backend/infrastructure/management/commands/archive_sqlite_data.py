import base64
import hashlib
import json
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from infrastructure.models import LegacySQLiteArchive


CORE_TABLES = {"monitoring_metric", "predictions_prediction"}
ARCHIVE_REASON = "Preserved SQLite source snapshot; PostgreSQL remains authoritative."


def _json_value(value):
    if isinstance(value, bytes):
        return {"__binary_base64__": base64.b64encode(value).decode("ascii")}
    return value


def _json_key(value):
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (TypeError, ValueError):
            pass
    return json.dumps(value, sort_keys=True, separators=(",", ":"), default=str)


def _datetime_key(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat(timespec="microseconds")


def _verify_core_data(source, cursor):
    source_resources = {
        str(row["id"]): row["identifier"]
        for row in source.execute("SELECT id, identifier FROM infrastructure_resource")
    }
    cursor.execute("SELECT id, identifier FROM infrastructure_resource")
    target_resources = {str(row[0]): row[1] for row in cursor.fetchall()}

    source_metrics = Counter()
    for row in source.execute(
        'SELECT resource_id, timestamp, "values", source FROM monitoring_metric'
    ):
        source_metrics[
            (
                source_resources.get(str(row["resource_id"])),
                _datetime_key(row["timestamp"]),
                _json_key(row["values"]),
                row["source"],
            )
        ] += 1

    cursor.execute(
        'SELECT resource_id, timestamp, "values", source FROM monitoring_metric'
    )
    target_metrics = Counter(
        (
            target_resources.get(str(row[0])),
            _datetime_key(row[1]),
            _json_key(row[2]),
            row[3],
        )
        for row in cursor.fetchall()
    )

    source_models = {
        str(row["id"]): (row["name"], row["version"])
        for row in source.execute("SELECT id, name, version FROM ml_models_mlmodelversion")
    }
    cursor.execute("SELECT id, name, version FROM ml_models_mlmodelversion")
    target_models = {str(row[0]): (row[1], row[2]) for row in cursor.fetchall()}

    source_predictions = Counter()
    for row in source.execute(
        """
        SELECT resource_id, model_version_id, score, is_anomalous, horizon_days,
               risk_level, window_start, window_end, created_at
        FROM predictions_prediction
        """
    ):
        source_predictions[
            (
                source_resources.get(str(row["resource_id"])),
                source_models.get(str(row["model_version_id"])),
                row["score"],
                row["is_anomalous"],
                row["horizon_days"],
                row["risk_level"],
                _datetime_key(row["window_start"]),
                _datetime_key(row["window_end"]),
                _datetime_key(row["created_at"]),
            )
        ] += 1

    cursor.execute(
        """
        SELECT resource_id, model_version_id, score, is_anomalous, horizon_days,
               risk_level, window_start, window_end, created_at
        FROM predictions_prediction
        """
    )
    target_predictions = Counter(
        (
            target_resources.get(str(row[0])),
            target_models.get(str(row[1])),
            row[2],
            row[3],
            row[4],
            row[5],
            _datetime_key(row[6]),
            _datetime_key(row[7]),
            _datetime_key(row[8]),
        )
        for row in cursor.fetchall()
    )

    missing_metrics = sum(
        max(0, count - target_metrics[key]) for key, count in source_metrics.items()
    )
    missing_predictions = sum(
        max(0, count - target_predictions[key])
        for key, count in source_predictions.items()
    )
    if missing_metrics or missing_predictions:
        raise CommandError(
            "SQLite metric/prediction rows are not all present in PostgreSQL "
            f"(metrics missing/different: {missing_metrics}; "
            f"predictions missing/different: {missing_predictions}). "
            "No archive rows were written."
        )

    return sum(source_metrics.values()), sum(source_predictions.values())


class Command(BaseCommand):
    help = (
        "Preserve SQLite rows in PostgreSQL without overwriting PostgreSQL data. "
        "Metric and prediction rows must already match by their business keys."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--source",
            default=str(settings.BASE_DIR / "db.sqlite3"),
            help="Path to the legacy SQLite database (default: backend/db.sqlite3).",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Verify critical data and report archive counts without writing.",
        )

    def handle(self, *args, **options):
        source_path = Path(options["source"]).expanduser().resolve(strict=True)
        if not source_path.is_file():
            raise CommandError(f"SQLite source is not a file: {source_path}")

        try:
            source = sqlite3.connect(
                f"file:{source_path.as_posix()}?mode=ro",
                uri=True,
            )
        except sqlite3.Error as exc:
            raise CommandError(f"Could not open SQLite source read-only: {exc}") from exc

        try:
            source.row_factory = sqlite3.Row
            tables = [
                row["name"]
                for row in source.execute(
                    "SELECT name FROM sqlite_master "
                    "WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
                )
            ]
            missing_tables = CORE_TABLES - set(tables)
            if missing_tables:
                raise CommandError(
                    "SQLite source is missing required tables: "
                    + ", ".join(sorted(missing_tables))
                )

            with connection.cursor() as cursor:
                metric_count, prediction_count = _verify_core_data(source, cursor)

            snapshots = []
            table_counts = {}
            for table in tables:
                if table in CORE_TABLES:
                    continue
                quoted_table = '"' + table.replace('"', '""') + '"'
                columns = list(source.execute(f"PRAGMA table_info({quoted_table})"))
                primary_keys = sorted(
                    (column for column in columns if column["pk"]),
                    key=lambda column: column["pk"],
                )
                if not primary_keys:
                    raise CommandError(
                        f"Cannot preserve table without a primary key: {table}"
                    )

                table_count = 0
                for row in source.execute(f"SELECT * FROM {quoted_table}"):
                    payload = {
                        column: _json_value(row[column])
                        for column in row.keys()
                    }
                    canonical_payload = json.dumps(
                        payload,
                        sort_keys=True,
                        separators=(",", ":"),
                        ensure_ascii=True,
                    )
                    source_pk = json.dumps(
                        {
                            column["name"]: _json_value(row[column["name"]])
                            for column in primary_keys
                        },
                        sort_keys=True,
                        separators=(",", ":"),
                        ensure_ascii=True,
                    )
                    snapshots.append(
                        LegacySQLiteArchive(
                            source_table=table,
                            source_pk=source_pk,
                            row_sha256=hashlib.sha256(
                                canonical_payload.encode("utf-8")
                            ).hexdigest(),
                            payload={
                                "reason": ARCHIVE_REASON,
                                "row": payload,
                            },
                        )
                    )
                    table_count += 1
                table_counts[table] = table_count

            if options["dry_run"]:
                self.stdout.write(
                    f"Verified {metric_count} metrics and {prediction_count} predictions "
                    "already exist in PostgreSQL."
                )
                for table, count in table_counts.items():
                    self.stdout.write(f"Would archive {count} rows from {table}.")
                self.stdout.write(
                    f"Dry run complete; {len(snapshots)} SQLite rows would be archived."
                )
                return

            before_count = LegacySQLiteArchive.objects.count()
            with transaction.atomic():
                LegacySQLiteArchive.objects.bulk_create(
                    snapshots,
                    batch_size=500,
                    ignore_conflicts=True,
                )
            after_count = LegacySQLiteArchive.objects.count()
            self.stdout.write(
                self.style.SUCCESS(
                    f"Verified {metric_count} metrics and {prediction_count} predictions; "
                    f"archived {after_count - before_count} new source rows "
                    f"({len(snapshots)} source rows considered)."
                )
            )
            for table, count in table_counts.items():
                self.stdout.write(f"Preserved {count} rows from {table}.")
        except sqlite3.Error as exc:
            raise CommandError(f"Could not read SQLite source: {exc}") from exc
        finally:
            source.close()
