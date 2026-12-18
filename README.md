# DeepPredict — Predictive Drive Health Monitoring

DeepPredict is a full-stack predictive infrastructure monitoring platform that forecasts hard-drive failures and detects physical telemetry anomalies from S.M.A.R.T. time series using deep learning.

---

## Architecture Overview

```text
Browser ──► Angular 22 SPA (Nginx :8080 / :8081)
                 │  /api/*
                 ▼
            Django REST Framework (:8000) ──► PostgreSQL 18 (Operational DB)
                 │  HTTP POST /validate, /predict
                 ▼
            FastAPI AI Service (:8001)
              ├── RiskNet (GRU): 7-day failure risk ranking [0.0 – 1.0]
              └── LSTMAE (LSTM Autoencoder): unsupervised anomaly score (MSE)
```

### Core Components

| Layer | Directory | Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend** | `frontend/` | Angular 22, TypeScript, Chart.js, Nginx | Role-based UI (Overview, Fleet, Drive Detail & Timeline, Alerts, Data Management, Inference Engine, AI Benchmark, Users, Audit Logs) |
| **Backend API** | `backend/` | Django 6.1.4, DRF, SimpleJWT, `drf-spectacular` | JWT auth, 3-role RBAC (`SYSADMIN`, `IT_PRO`, `OPERATOR`), alert lifecycle, immutable `AuditLog`, telemetry ingestion & validation, Prometheus `/metrics` |
| **AI Microservice** | `ai-service/` | FastAPI, PyTorch (CPU), Pandas, NumPy | Stateless validation, 14-day sliding-window preprocessing, dual PyTorch inference (`risk_gru.pt`, `anomaly_lstmae.pt`), Prometheus `/metrics` |
| **Deployment & Monitoring** | `compose.yaml`, `k8s/` | Docker Compose, Kubernetes (Kustomize), Prometheus, Grafana | Unified container stack, K8s manifests, application & PostgreSQL exporters/dashboards |
| **QA & Compliance** | `evidence/`, `.github/workflows/ci.yml` | `pytest`, Playwright, Vitest, Locust, Bandit, `pip-audit`, OWASP ZAP | Multi-layer test reports, coverage, SAST/SCA/DAST security artifacts, and CI/CD pipeline |

---

## Machine Learning Pipeline

Trained and evaluated on **Backblaze Drive Stats 2026 Q1+Q2** for drive model **`ST12000NM0008`** (`18,652` drives, `1,031,533` 14-day windows, `419` positive windows, `189` evaluable failed drives in 5-fold cross-validation grouped by `serial_number`):

- **Input Window:** `14` consecutive days × `23` features (`22` raw S.M.A.R.T. attributes + `gap_filled` indicator), forward-filled up to `3` missing days, transformed via `log1p`, and z-score normalized/clamped to `[-10, 10]` inside the PyTorch models.
- **Model 1 — `RiskNet` (`ai-service/models/risk_gru.pt`):** Supervised `GRU(23 → 32) → Dropout(0.2) → Linear(32 → 1)` predicting failure risk over a **7-day horizon**.
  - Pooled 5-fold OOF **PR-AUC: `0.0520`** (`128×` over `0.0004` positive prevalence), **ROC-AUC: `0.916`**.
  - Calibrated thresholds (`ai-service/models/config.json`): `MEDIUM = 0.4108` (`74.6%` failed-drive recall at `3.0%` healthy-drive FPR), `HIGH = 0.7807` (`55.0%` recall at `1.0%` FPR), `CRITICAL = 0.8836` (`34.9%` recall at `0.5%` FPR).
- **Model 2 — `LSTMAE` (`ai-service/models/anomaly_lstmae.pt`):** Unsupervised `LSTM(23 → 32 → 8 → 32 → 23)` autoencoder trained strictly on healthy drives.
  - Threshold: `1.6137` (`99th` percentile of healthy drives). Median reconstruction error increases from `0.0813` (healthy) to `0.3276` (final 7 days before failure).

---

## Core Functional & Security Controls

- **RBAC (3 Roles):**
  - `SYSADMIN`: User management (soft-delete via `activate`/`deactivate`, password resets), immutable `AuditLog` access, system diagnostics, and full operational access.
  - `IT_PRO`: Fleet monitoring, telemetry validation/upload, AI batch/single-drive inference, alert acknowledgement & resolution.
  - `OPERATOR`: Read-only access to dashboards, drives, telemetry, alerts, and benchmark insights.
- **Alert Lifecycle (`backend/alerts/`):** `OPEN` → `ACKNOWLEDGED` → `RESOLVED` with database-level uniqueness and lifecycle `CheckConstraint`s, `select_for_update()` concurrency locking, and automatic resolution after `2` consecutive clear predictions.
- **Immutable Audit Trail (`backend/audit/`):** `AuditLog` blocks `update()` and `delete()` at the model layer and records authentication events, user administration, telemetry uploads, prediction runs, and alert state changes.
- **Operational Data Isolation (`backend/infrastructure/operational.py`):** Prevents Backblaze training/demo telemetry from mixing with live operational monitoring and inference.

---

## Quick Start (Docker Compose — Recommended)

See [DOCKER.md](DOCKER.md) for full details and data-safety rules.

```powershell
# 1. Prepare local Docker environment variables
Copy-Item .env.docker.example .env.docker

# 2. Validate, build, and start PostgreSQL, AI Service, Backend, and Frontend
docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml config --quiet
docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml build
docker --context desktop-linux compose --project-name deeppredict-local --env-file .env.docker -f compose.yaml up -d
```

- **Application UI:** `http://localhost:8081`
- **API Docs (Swagger/OpenAPI):** `http://localhost:8081/api/docs/`

---

## Local Development Setup (Without Full Docker Stack)

### 1. AI Service (`ai-service/`, Python 3.12)
```powershell
cd ai-service
py -3.12 -m venv .venv312
.\.venv312\Scripts\Activate.ps1
pip install --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple -r requirements-test.txt
uvicorn service.app:app --host 127.0.0.1 --port 8001
```

### 2. Backend (`backend/`, Python 3.12 / 3.14)
```powershell
cd backend
python -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # Configure DJANGO_SECRET_KEY and DB settings
python manage.py migrate
python manage.py shell < setup_demo_users.py
python manage.py runserver 127.0.0.1:8000
```

### 3. Frontend (`frontend/`, Node 22 + Angular CLI)
```powershell
cd frontend
npm ci
npm start   # Served on http://localhost:4200 with proxy to backend
```

---

## Testing & Verification

### AI Service Tests (`58` tests)
```powershell
cd ai-service
.\.venv312\Scripts\pytest.exe -v tests
```

### Backend Unit, Integration & API Tests
```powershell
cd backend
..\.venv\Scripts\python.exe manage.py test accounts alerts audit ml_models predictions dashboard.test_api dashboard.test_service_urls --verbosity 1 --noinput
```

### Guarded E2E & Full Regression (Isolated SQLite DB + Playwright)
```powershell
cd backend
..\.venv\Scripts\python.exe e2e_manage.py test dashboard.test_e2e
# Or full guarded regression:
..\.venv\Scripts\python.exe full_regression_manage.py test --verbosity 1 --noinput
```

### Frontend Unit Tests & Production Build
```powershell
cd frontend
npm test -- --watch=false
npm run build
```

### Performance Load Testing (Locust)
```powershell
cd backend
..\.venv\Scripts\locust.exe -f locustfile.py --host http://127.0.0.1:8000 --headless -u 20 -r 5 --run-time 60s
```

---

## CI/CD & Quality Evidence

- **GitHub Actions (`.github/workflows/ci.yml`):** 5-stage pipeline covering Backend CI, Frontend CI, AI Service CI, Integration CI (PostgreSQL 16 concurrency + guarded Playwright E2E), and Security CI (Bandit SAST, `pip-audit`, `npm audit`).
- **Evidence Artifacts (`evidence/`):**
  - `evidence/coverage/` & `ai-service/evidence/testing/` — HTML & Cobertura XML coverage reports
  - `evidence/e2e/` — Playwright E2E JSON reports and role-based screenshots
  - `evidence/performance/` — Locust load-test stats & HTML report
  - `evidence/security/` — Bandit SAST, `pip-audit` SCA, Django deploy checks, and OWASP ZAP DAST reports
  - `evidence/code_quality/` — SonarQube configuration (`sonar-project.properties`) and ISO/IEC 25010 quality reports
