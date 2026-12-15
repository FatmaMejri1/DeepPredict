from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("infrastructure", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="LegacySQLiteArchive",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("source_table", models.CharField(max_length=128)),
                ("source_pk", models.TextField()),
                ("row_sha256", models.CharField(max_length=64)),
                ("payload", models.JSONField()),
                ("archived_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(
                        fields=("source_table", "source_pk", "row_sha256"),
                        name="unique_legacy_sqlite_archive_row",
                    )
                ],
            },
        ),
    ]
