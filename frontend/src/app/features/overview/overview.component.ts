import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { DashboardService } from '../../core/services/dashboard.service';
import { DashboardActivityItem, DashboardSummary } from '../../core/models/dashboard.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="overview-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Fleet Health Overview</h1>
          <p class="page-subtitle">
            Fleet health, emerging risks, and recent drive assessments.
            <span *ngIf="summary?.data_until" class="telemetry-timestamp">
              Telemetry recorded up to: <strong>{{ summary?.data_until | date:'mediumDate' }}</strong>
            </span>
          </p>
        </div>
        <div class="page-actions">
          <div class="refresh-control">
            <span class="last-updated" aria-live="polite">
              {{ lastUpdatedAt ? ('Last updated ' + (lastUpdatedAt | date:'medium')) : 'Waiting for dashboard data' }}
            </span>
            <button type="button" class="btn btn-secondary btn-sm" (click)="refreshDashboard()" [disabled]="refreshing" aria-label="Refresh dashboard">
              {{ refreshing ? 'Refreshing…' : 'Refresh' }}
            </button>
          </div>
          <div class="header-actions" *ngIf="isITProOrSysAdmin()">
            <a routerLink="/data-management" class="btn btn-secondary btn-sm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>
              </svg>
              Upload Telemetry
            </a>
            <a routerLink="/predictions" class="btn btn-primary btn-sm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
              Analyze Drive Health
            </a>
          </div>
        </div>
      </div>

      <section class="card dashboard-filters" aria-label="Dashboard filters">
        <div class="filter-control">
          <label for="dashboard-status-filter">Drive status</label>
          <select id="dashboard-status-filter" class="form-select" [(ngModel)]="filters.status" (ngModelChange)="onFiltersChanged()">
            <option value="">All statuses</option>
            <option value="HEALTHY">Healthy</option>
            <option value="WARNING">Warning</option>
            <option value="HIGH_RISK">High risk</option>
          </select>
        </div>
        <div class="filter-control">
          <label for="dashboard-risk-filter">Drive failure risk</label>
          <select id="dashboard-risk-filter" class="form-select" [(ngModel)]="filters.risk_level" (ngModelChange)="onFiltersChanged()">
            <option value="">All risk levels</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="NOT_SCORED">Not assessed</option>
          </select>
        </div>
        <div class="filter-control">
          <label for="dashboard-anomaly-filter">Unusual behavior</label>
          <select id="dashboard-anomaly-filter" class="form-select" [(ngModel)]="filters.is_anomalous" (ngModelChange)="onFiltersChanged()">
            <option value="">All assessments</option>
            <option value="true">Flagged as unusual</option>
            <option value="false">Not flagged</option>
          </select>
        </div>
        <button *ngIf="hasActiveFilters" type="button" class="btn btn-secondary btn-sm clear-filters" (click)="clearFilters()">
          Clear filters
        </button>
      </section>

      <div *ngIf="summaryError" class="dashboard-state error-state" role="alert">
        <span>{{ summaryError }}</span>
        <button type="button" class="btn btn-secondary btn-sm" (click)="refreshDashboard()">Try again</button>
      </div>

      <div *ngIf="loading && !summary" class="dashboard-state loading-state" role="status">
        Loading fleet statistics…
      </div>

      <!-- KPI Grid -->
      <div class="kpi-grid" *ngIf="summary">
        <div class="kpi-card total">
          <div class="kpi-label">TOTAL MONITORED DRIVES</div>
          <div class="kpi-value">{{ summary.total }}</div>
          <div class="kpi-subtext">Registered drives</div>
        </div>

        <div class="kpi-card healthy">
          <div class="kpi-label">HEALTHY</div>
          <div class="kpi-value">{{ summary.healthy }}</div>
          <div class="kpi-subtext">{{ percent(summary.healthy) }}% of total fleet</div>
        </div>

        <div class="kpi-card warning">
          <div class="kpi-label">WARNING</div>
          <div class="kpi-value">{{ summary.warning }}</div>
          <div class="kpi-subtext">Requires attention</div>
        </div>

        <div class="kpi-card high-risk">
          <div class="kpi-label">HIGH RISK / CRITICAL</div>
          <div class="kpi-value">{{ summary.high_risk }}</div>
          <div class="kpi-subtext">High or critical risk</div>
        </div>

        <div class="kpi-card anomalous">
          <div class="kpi-label">UNUSUAL BEHAVIOR</div>
          <div class="kpi-value">{{ summary.anomalous }}</div>
          <div class="kpi-subtext">Drives flagged for review</div>
        </div>

        <div class="kpi-card not-scored">
          <div class="kpi-label">NOT ASSESSED</div>
          <div class="kpi-value">{{ summary.not_scored }}</div>
          <div class="kpi-subtext">More telemetry may be needed</div>
        </div>
      </div>

      <div *ngIf="summary?.total === 0 && !hasActiveFilters" class="dashboard-state empty-state">
        <strong>No drives are registered yet.</strong>
        <span>Import SMART telemetry to start monitoring your fleet.</span>
      </div>
      <div *ngIf="summary?.total === 0 && hasActiveFilters" class="dashboard-state empty-state" role="status">
        <strong>No drives match the selected filters.</strong>
        <span>Clear one or more filters to see other drives.</span>
      </div>

      <section class="card activity-card" aria-labelledby="activity-title">
        <div class="card-header activity-header">
          <div>
            <h3 id="activity-title">Recent drive assessments</h3>
            <p class="section-desc">Latest recorded risk and behavior results.</p>
          </div>
          <span class="activity-count" *ngIf="activity.length">{{ activity.length }} latest</span>
        </div>

        <div *ngIf="activityLoading && !activity.length" class="activity-state" role="status">Loading recent activity…</div>
        <div *ngIf="activityError" class="activity-state error-text" role="alert">
          {{ activityError }}
          <button type="button" class="text-button" (click)="refreshDashboard()">Retry</button>
        </div>
        <div *ngIf="!activityLoading && !activityError && !activity.length" class="activity-state empty-activity">
          {{ hasActiveFilters ? 'No assessments match the selected filters.' : 'No drive assessments have been recorded yet.' }}
        </div>

        <ol *ngIf="activity.length" class="activity-list">
          <li *ngFor="let item of activity">
            <span class="activity-marker" [class.anomaly-marker]="item.kind === 'Anomaly detection'" [class.risk-marker]="item.kind === 'Failure risk'"></span>
            <div class="activity-drive">
              <strong>{{ item.drive_identifier }}</strong>
              <span>{{ item.drive_name }}</span>
            </div>
            <div class="activity-result">
          <span class="activity-kind">{{ assessmentKind(item) }}</span>
              <span class="badge" [class.badge-healthy]="item.outcome === 'LOW' || item.outcome === 'Normal'" [class.badge-warning]="item.outcome === 'MEDIUM'" [class.badge-high_risk]="item.outcome === 'HIGH' || item.outcome === 'CRITICAL'" [class.badge-anomaly]="item.outcome === 'Anomaly detected'">
                {{ assessmentOutcome(item) }}
              </span>
            </div>
            <time [attr.datetime]="item.created_at">{{ item.created_at | date:'medium' }}</time>
          </li>
        </ol>
      </section>

      <!-- Critical Drives Table -->
      <div class="card table-card">
        <div class="card-header">
          <div>
          <h3>Drives needing attention</h3>
            <p class="section-desc">Priority index is a relative ranking, not a probability.</p>
          </div>
          <a routerLink="/drives" class="btn btn-secondary btn-sm">View All {{ summary?.total }} Drives →</a>
        </div>

        <div class="table-container">
          <table class="table">
            <thead>
              <tr>
                <th>Drive Serial / ID</th>
                <th>Drive model</th>
                <th>Datacenter</th>
                <th>Status</th>
                <th>Drive failure risk</th>
                <th>Priority index</th>
                <th>Unusual behavior</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let drive of summary?.top_critical">
                <td>
                  <a [routerLink]="['/drives', drive.id]" class="drive-link font-mono">
                    {{ drive.identifier }}
                  </a>
                </td>
                <td>{{ drive.model || 'Unknown' }}</td>
                <td><span class="dc-chip">{{ drive.datacenter || 'N/A' }}</span></td>
                <td>
                  <span class="badge" [class.badge-healthy]="drive.status === 'HEALTHY'" [class.badge-warning]="drive.status === 'WARNING'" [class.badge-high_risk]="drive.status === 'HIGH_RISK'">
                    {{ statusLabel(drive.status) }}
                  </span>
                </td>
                <td>
                  <span class="badge"
                    [class.badge-low]="drive.risk_level === 'LOW'"
                    [class.badge-medium]="drive.risk_level === 'MEDIUM'"
                    [class.badge-high]="drive.risk_level === 'HIGH'"
                    [class.badge-critical]="drive.risk_level === 'CRITICAL'"
                    [class.badge-neutral]="!drive.risk_level">
                    {{ riskLabel(drive.risk_level) }}
                  </span>
                </td>
                <td>
                  <span class="risk-score-display" *ngIf="drive.risk_score !== null">
                    {{ drive.risk_score | number:'1.3-3' }}
                  </span>
                  <span class="text-muted" *ngIf="drive.risk_score === null">—</span>
                </td>
                <td>
                  <span *ngIf="drive.anomaly_evaluated && drive.is_anomalous" class="badge badge-anomaly">
                    Flagged
                  </span>
                  <span *ngIf="drive.anomaly_evaluated && !drive.is_anomalous" class="badge badge-neutral">
                    Not flagged
                  </span>
                  <span *ngIf="!drive.anomaly_evaluated" class="badge badge-neutral">
                    Not assessed
                  </span>
                </td>
                <td>
                  <a [routerLink]="['/drives', drive.id]" class="btn btn-secondary btn-sm">
                    Inspect
                  </a>
                </td>
              </tr>
              <tr *ngIf="summary?.total === 0">
                <td colspan="8" class="text-center py-4 text-muted">
                  {{ hasActiveFilters ? 'No drives match the selected filters.' : 'No drives are available yet. Add drives or import telemetry to populate this overview.' }}
                </td>
              </tr>
              <tr *ngIf="summary && summary.total > 0 && !summary.top_critical.length">
                <td colspan="8" class="text-center py-4 text-muted">
                  No drives have a stored failure-risk result yet.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .overview-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;

      .page-title {
        font-size: 1.5rem;
        font-weight: 700;
        color: #0f172a;
      }

      .page-subtitle {
        font-size: 0.875rem;
        color: var(--text-muted);
        margin-top: 0.25rem;

        .telemetry-timestamp {
          display: inline-block;
          margin-left: 0.5rem;
          padding: 0.15rem 0.5rem;
          background: #f1f5f9;
          border-radius: var(--radius-sm);
          font-size: 0.8rem;
          color: var(--text-main);
        }
      }

    }

    .page-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .dashboard-filters {
      display: flex;
      align-items: end;
      gap: 0.85rem;
      flex-wrap: wrap;
      padding: 0.85rem 1rem;

      .filter-control {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        min-width: 150px;
      }

      label {
        color: var(--text-muted);
        font-size: 0.75rem;
        font-weight: 600;
      }

      select {
        min-width: 150px;
        padding: 0.45rem 0.65rem;
        font-size: 0.8rem;
      }

      .clear-filters { margin-left: auto; }
    }

    .refresh-control {
      display: flex;
      align-items: center;
      gap: 0.65rem;

      .last-updated {
        color: var(--text-muted);
        font-size: 0.75rem;
        white-space: nowrap;
      }
    }

    .page-header .header-actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
    }

    .dashboard-state {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem 1.25rem;
      background: #ffffff;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      color: var(--text-main);
      font-size: 0.875rem;

      &.error-state {
        background: #fff7f7;
        border-color: #fecaca;
        color: #991b1b;
      }

      &.empty-state {
        align-items: flex-start;
        flex-direction: column;
        gap: 0.25rem;
      }
    }

    .kpi-grid .kpi-card {
      min-height: 126px;
      justify-content: center;
      gap: 0.15rem;
    }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 1rem;

      .kpi-card {
        background: #ffffff;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 1.15rem;
        display: flex;
        flex-direction: column;
        border-top: 4px solid #cbd5e1;
        box-shadow: var(--shadow-sm);

        &.total { border-top-color: #2563eb; }
        &.healthy { border-top-color: #10b981; }
        &.warning { border-top-color: #f59e0b; }
        &.high-risk { border-top-color: #ef4444; }
        &.anomalous { border-top-color: #6366f1; }
        &.not-scored { border-top-color: #94a3b8; }

        .kpi-label {
          font-size: 0.7rem;
          font-weight: 700;
          color: var(--text-muted);
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }

        .kpi-value {
          font-size: 2rem;
          font-weight: 700;
          color: #0f172a;
          margin: 0.25rem 0;
          line-height: 1;
        }

        .kpi-subtext {
          font-size: 0.75rem;
          color: var(--text-muted);
        }
      }
    }

    .table-card {
      .section-desc {
        font-size: 0.8rem;
        color: var(--text-muted);
        margin-top: 0.25rem;
      }

      .font-mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-weight: 600;
      }

      .drive-link {
        color: var(--primary);
        &:hover { text-decoration: underline; }
      }

      .dc-chip {
        font-size: 0.75rem;
        padding: 0.15rem 0.4rem;
        background: #f1f5f9;
        border-radius: 4px;
        color: #475569;
      }

      .risk-score-display {
        font-weight: 700;
        font-family: ui-monospace, SFMono-Regular, monospace;
      }
    }

    .activity-card {
      .activity-header {
        margin-bottom: 0.5rem;
      }

      .section-desc {
        margin-top: 0.25rem;
        color: var(--text-muted);
        font-size: 0.8rem;
      }

      .activity-count {
        color: var(--text-muted);
        font-size: 0.75rem;
      }

      .activity-state {
        padding: 1rem 0.25rem;
        color: var(--text-muted);
        font-size: 0.85rem;
      }

      .error-text { color: #b91c1c; }

      .text-button {
        margin-left: 0.5rem;
        color: var(--primary);
        text-decoration: underline;
      }

      .activity-list {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;

        li {
          display: grid;
          grid-template-columns: 12px minmax(130px, 1.1fr) minmax(160px, 1fr) minmax(150px, auto);
          align-items: center;
          gap: 0.85rem;
          min-height: 60px;
          border-top: 1px solid #eef2f7;
        }

        time {
          justify-self: end;
          color: var(--text-muted);
          font-size: 0.75rem;
        }
      }

      .activity-marker {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #f59e0b;
        &.anomaly-marker { background: #6366f1; }
        &.risk-marker { background: #ef4444; }
      }

      .activity-drive, .activity-result {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.45rem;
      }

      .activity-drive {
        flex-direction: column;
        align-items: flex-start;
        gap: 0.1rem;
        min-width: 0;
        strong { color: #0f172a; font-size: 0.85rem; }
        span { color: var(--text-muted); font-size: 0.75rem; }
      }

      .activity-kind { color: var(--text-muted); font-size: 0.75rem; }
    }

    @media (max-width: 900px) {
      .page-header { flex-direction: column; }
      .page-actions { width: 100%; justify-content: space-between; }
      .kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }

    @media (max-width: 620px) {
      .page-actions { align-items: flex-start; flex-direction: column; }
      .refresh-control { width: 100%; justify-content: space-between; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .activity-card .activity-list li {
        grid-template-columns: 12px minmax(0, 1fr) auto;
        padding: 0.65rem 0;
      }
      .activity-card .activity-result { grid-column: 2; }
      .activity-card .activity-list time { grid-column: 3; grid-row: 1 / span 2; }
    }
  `],
})
export class OverviewComponent implements OnInit {
  private dashboardService = inject(DashboardService);
  private authService = inject(AuthService);
  private changeDetector = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);

  readonly isITProOrSysAdmin = this.authService.isITProOrSysAdmin;

  summary: DashboardSummary | null = null;
  loading = true;
  refreshing = false;
  summaryError = '';
  activity: DashboardActivityItem[] = [];
  activityLoading = true;
  activityError = '';
  lastUpdatedAt: Date | null = null;
  filters = { status: '', risk_level: '', is_anomalous: '' };
  private requestSequence = 0;

  get hasActiveFilters(): boolean {
    return Boolean(this.filters.status || this.filters.risk_level || this.filters.is_anomalous);
  }

  ngOnInit(): void {
    this.refreshDashboard();
    interval(60_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshDashboard());
  }

  refreshDashboard(force = false): void {
    if (this.refreshing && !force) return;

    const requestSequence = ++this.requestSequence;
    this.refreshing = true;
    this.loading = !this.summary;
    this.activityLoading = !this.activity.length;
    this.summaryError = '';
    this.activityError = '';
    let requestsRemaining = 2;
    const finishRequest = () => {
      requestsRemaining -= 1;
      if (requestsRemaining === 0) {
        this.refreshing = false;
        this.changeDetector.markForCheck();
      }
    };

    const filters = { ...this.filters };
    this.dashboardService.getSummary(filters).subscribe({
      next: (data) => {
        if (requestSequence !== this.requestSequence) return;
        this.summary = data;
        this.loading = false;
        this.lastUpdatedAt = new Date();
        finishRequest();
        this.changeDetector.markForCheck();
      },
      error: () => {
        if (requestSequence !== this.requestSequence) return;
        this.loading = false;
        this.summaryError = 'Dashboard statistics could not be loaded.';
        finishRequest();
        this.changeDetector.markForCheck();
      },
    });

    this.dashboardService.getRecentActivity(filters).subscribe({
      next: (data) => {
        if (requestSequence !== this.requestSequence) return;
        this.activity = data.results;
        this.activityLoading = false;
        finishRequest();
        this.changeDetector.markForCheck();
      },
      error: () => {
        if (requestSequence !== this.requestSequence) return;
        this.activityLoading = false;
        this.activityError = 'Recent activity could not be loaded.';
        finishRequest();
        this.changeDetector.markForCheck();
      },
    });
  }

  onFiltersChanged(): void {
    this.summary = null;
    this.activity = [];
    this.lastUpdatedAt = null;
    this.refreshDashboard(true);
  }

  clearFilters(): void {
    this.filters = { status: '', risk_level: '', is_anomalous: '' };
    this.onFiltersChanged();
  }

  percent(val: number): string {
    if (!this.summary || this.summary.total === 0) return '0';
    return ((val / this.summary.total) * 100).toFixed(1);
  }

  statusLabel(status: string): string {
    return status === 'HIGH_RISK' ? 'High risk' : status === 'WARNING' ? 'Needs attention' : 'Healthy';
  }

  riskLabel(level: string | null): string {
    return level ? level.charAt(0) + level.slice(1).toLowerCase() : 'Not assessed';
  }

  assessmentKind(item: DashboardActivityItem): string {
    return item.kind === 'Failure risk' ? 'Drive failure risk' : 'Unusual behavior';
  }

  assessmentOutcome(item: DashboardActivityItem): string {
    if (item.kind === 'Anomaly detection') return item.outcome === 'Anomaly detected' ? 'Flagged' : 'Not flagged';
    return this.riskLabel(item.outcome);
  }
}
