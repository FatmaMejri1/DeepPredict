# DeepPredict local runtime

This Compose deployment runs the Angular interface, Django API, FastAPI inference service, and the existing PostgreSQL database. The authoritative application database is `deeppredict_local_disposable`.

## First-time setup

1. Keep the existing `.env.docker` file and its credentials. If creating a new local setup, copy `.env.docker.example` to `.env.docker` and replace the placeholder Django secret and PostgreSQL password with local-only values.
2. Confirm that the existing Compose volume `deeppredict-local_postgres_data` is present. Compose declares it external so it fails instead of silently creating an empty database volume.
3. Validate and start the stack from the repository root, always using the `deeppredict-local` project name:

   ```powershell
   docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml config --quiet
   docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml build
   docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml up -d
   ```

4. Django waits for PostgreSQL and the AI service, applies pending migrations, collects static files, and then starts Gunicorn. Check `docker compose ... ps` and service logs if a health check does not pass.

Open the unified application at **http://localhost:8081**. Nginx serves Angular and proxies `/api/` requests to Django, so the browser uses one application origin.

## Local Angular development against the same database

The ignored `backend/.env` is configured locally with `DB_ENGINE=postgres`, database `deeppredict_local_disposable`, host `127.0.0.1`, and port `5433`. Compose publishes the existing PostgreSQL service only on loopback port 5433. The local Django and FastAPI development processes can use host ports 8000 and 8001; those ports are intentionally not published by Docker. Inside Compose, Django and FastAPI communicate over the private application network, and the Angular/Nginx container proxies `/api/` to Django. Django local uses the same PostgreSQL database and calls the local FastAPI process at `http://127.0.0.1:8001`.

Do not commit either `.env` file. Do not point local Django to another database name or host. Automated tests must explicitly select their isolated test database; E2E and CI bootstrap settings do this separately.

## Data safety

- Compose uses the existing external volume `deeppredict-local_postgres_data`; it does not create a second PostgreSQL data store.
- Do not use `down --volumes`, volume removal, `flush`, or database recreation for routine updates.
- Back up PostgreSQL before schema or data changes.
- Django application settings require PostgreSQL and reject `DB_ENGINE=sqlite`. SQLite is only selected by the isolated E2E/full-regression test bootstraps, which use run-specific temporary databases.
- The legacy `backend/db.sqlite3` is not mounted into a container and is retained as a read-only migration source. `python manage.py archive_sqlite_data --dry-run` verifies metric/prediction parity before `python manage.py archive_sqlite_data` preserves all other SQLite table rows in PostgreSQL's `infrastructure_legacysqlitearchive` table without overwriting operational records.
- Migration verification found all 84,528 metrics and 7,770 predictions already present in PostgreSQL. The other 4,371 SQLite rows were archived, with per-row SHA-256 verification. Keep the SQLite source file as a recovery reference unless it is separately backed up and explicitly approved for deletion.
- PostgreSQL remains the operational source of truth; the archived SQLite rows do not replace its current application records.

## Network and secrets

- Only loopback ports 5433, 8000, 8001, and 8081 are published for local development. PostgreSQL, Django, and FastAPI are not exposed on a public interface.
- Inside Compose, Django uses `POSTGRES_HOST=db` and FastAPI at `http://ai-service:8001`.
- `.env.docker` is read by Compose and is excluded from images and Git. Use unique local secrets; never reuse production credentials.
- The local HTTP stack disables HTTPS redirect because TLS is not terminated in this development deployment. Do not use this Compose configuration as a production deployment without TLS, production secrets, backups, monitoring, and resource limits.

## GitHub Actions

`.github/workflows/ci.yml` runs backend, Angular, AI, PostgreSQL concurrency, guarded E2E, and security checks. The container job builds the backend, AI service, and frontend images after the checks pass. On a successful push to `main`, it publishes those images to GHCR using the repository `GITHUB_TOKEN`; no deployment target is configured here.
