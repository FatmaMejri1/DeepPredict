import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DashboardService } from '../../core/services/dashboard.service';
import { DashboardActivityItem, DashboardSummary } from '../../core/models/dashboard.models';
import { DriveService } from '../../core/services/drive.service';
import { Drive, PaginatedResponse } from '../../core/models/drive.models';

@Component({
  selector: 'app-benchmark',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <main class="insights-page">
      <header class="page-heading">
        <div>
          <h1>Predictive Insights</h1>
          <p>Current fleet risks and recent drive assessments.</p>
        </div>
        <button class="btn btn-secondary btn-sm" type="button" (click)="load()" [disabled]="refreshing">
          {{ refreshing ? 'Refreshing…' : 'Refresh' }}
        </button>
      </header>

      <div *ngIf="summaryError" class="state-card error" role="alert">
        <span>{{ summaryError }}</span><button class="btn btn-secondary btn-sm" type="button" (click)="loadSummary()">Try again</button>
      </div>
      <div *ngIf="summaryLoading && !summary" class="state-card" role="status">Loading fleet insights…</div>

      <ng-container *ngIf="summary as fleet">
        <section class="summary-grid" aria-label="Current fleet overview">
          <article class="card summary-card"><span>Monitored drives</span><strong>{{ fleet.total | number }}</strong></article>
          <article class="card summary-card high-risk"><span>High-risk drives</span><strong>{{ fleet.high_risk | number }}</strong><a routerLink="/drives" [queryParams]="{ status: 'HIGH_RISK' }">View fleet</a></article>
          <article class="card summary-card unusual"><span>Unusual behavior flagged</span><strong>{{ fleet.anomalous | number }}</strong></article>
          <article class="card summary-card not-assessed"><span>Not yet assessed</span><strong>{{ fleet.not_scored | number }}</strong><small>More telemetry may be needed</small></article>
        </section>

        <section class="section" aria-labelledby="distribution-title">
          <header class="section-heading"><div><h2 id="distribution-title">Fleet health</h2><p>Current drive status from the monitored fleet.</p></div></header>
          <div class="card distribution-card">
            <div *ngFor="let item of distribution(fleet)" class="distribution-row">
              <div class="distribution-label"><span>{{ item.label }}</span><strong>{{ item.value | number }}</strong></div>
              <div class="bar-track" role="img" [attr.aria-label]="item.label + ': ' + item.value + ' drives'">
                <span [class]="'bar-fill ' + item.className" [style.width.%]="item.percent"></span>
              </div>
            </div>
          </div>
        </section>

        <section class="section" aria-labelledby="risk-drives-title">
          <header class="section-heading"><div><h2 id="risk-drives-title">Drives needing attention</h2><p>High-risk drives returned by the fleet risk filter.</p></div></header>
          <div *ngIf="riskError" class="state-card error" role="alert"><span>{{ riskError }}</span><button class="btn btn-secondary btn-sm" type="button" (click)="loadRiskDrives()">Try again</button></div>
          <div *ngIf="riskLoading" class="state-card" role="status">Loading high-risk drives…</div>
          <div *ngIf="!riskLoading && !riskError && !riskDrives.length" class="state-card">No high-risk drives are currently listed.</div>
          <div *ngIf="riskDrives.length" class="card table-scroll">
            <table>
              <thead><tr><th>Drive</th><th>Hardware model</th><th>Status</th><th>Drive failure risk</th><th>Priority index</th><th>Unusual behavior</th><th></th></tr></thead>
              <tbody><tr *ngFor="let drive of riskDrives">
                <td>{{ drive.identifier }}</td><td>{{ drive.model || 'Unknown' }}</td><td>{{ statusLabel(drive.status) }}</td>
                <td>{{ riskLabel(drive.risk_level) }}</td><td>{{ drive.risk_score === null ? '—' : (drive.risk_score | number:'1.3-3') }}</td>
                <td>{{ unusualBehaviorLabel(drive) }}</td><td><a class="btn btn-secondary btn-sm" [routerLink]="['/drives', drive.id]">Review drive</a></td>
              </tr></tbody>
            </table>
            <p class="score-note">Priority index is a relative ranking, not a probability.</p>
          </div>
        </section>

        <section class="section" aria-labelledby="unusual-title">
          <header class="section-heading"><div><h2 id="unusual-title">Unusual drive behavior</h2><p>Drives flagged by the existing telemetry assessment.</p></div></header>
          <div *ngIf="unusualError" class="state-card error" role="alert"><span>{{ unusualError }}</span><button class="btn btn-secondary btn-sm" type="button" (click)="loadUnusualDrives()">Try again</button></div>
          <div *ngIf="unusualLoading" class="state-card" role="status">Loading flagged drives…</div>
          <div *ngIf="!unusualLoading && !unusualError && !unusualDrives.length" class="state-card">No drives are currently flagged for unusual behavior.</div>
          <div *ngIf="unusualDrives.length" class="card table-scroll">
            <table>
              <thead><tr><th>Drive</th><th>Hardware model</th><th>Drive status</th><th>Failure risk</th><th>Last reading</th><th></th></tr></thead>
              <tbody><tr *ngFor="let drive of unusualDrives">
                <td>{{ drive.identifier }}</td><td>{{ drive.model || 'Unknown' }}</td><td>{{ statusLabel(drive.status) }}</td>
                <td>{{ riskLabel(drive.risk_level) }}</td><td>{{ drive.last_reading ? (drive.last_reading | date:'mediumDate') : '—' }}</td>
                <td><a class="btn btn-secondary btn-sm" [routerLink]="['/drives', drive.id]">Review drive</a></td>
              </tr></tbody>
            </table>
          </div>
        </section>

        <section class="section" aria-labelledby="recent-title">
          <header class="section-heading"><div><h2 id="recent-title">Recent assessments</h2><p>Latest recorded fleet assessments; a historical trend is not available from the current summary API.</p></div></header>
          <div *ngIf="activityError" class="state-card error" role="alert"><span>{{ activityError }}</span><button class="btn btn-secondary btn-sm" type="button" (click)="loadActivity()">Try again</button></div>
          <div *ngIf="activityLoading && !activity.length" class="state-card" role="status">Loading recent assessments…</div>
          <div *ngIf="!activityLoading && !activityError && !activity.length" class="state-card">No recent assessments are available.</div>
          <ol *ngIf="activity.length" class="card activity-list">
            <li *ngFor="let item of activity"><div><strong>{{ item.drive_identifier }}</strong><span>{{ assessmentLabel(item) }} · {{ outcomeLabel(item) }}</span></div><time [attr.datetime]="item.created_at">{{ item.created_at | date:'medium' }}</time></li>
          </ol>
        </section>
      </ng-container>
    </main>
  `,
  styles: [`
    .insights-page { display: flex; flex-direction: column; gap: 1.25rem; color: var(--text-main); }
    .page-heading, .section-heading { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    h1 { margin: 0; font-size: 1.55rem; } h2 { margin: 0; font-size: 1.08rem; }
    .page-heading p, .section-heading p { margin: .3rem 0 0; color: var(--text-muted); font-size: .84rem; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .8rem; }
    .summary-card { display: flex; flex-direction: column; gap: .35rem; padding: 1rem; }
    .summary-card span, .summary-card small { color: var(--text-muted); font-size: .78rem; }
    .summary-card strong { font-size: 1.7rem; font-variant-numeric: tabular-nums; }
    .summary-card a { width: fit-content; color: var(--primary); font-size: .78rem; }
    .high-risk strong { color: #b91c1c; } .unusual strong { color: #6d28d9; }
    .section { display: flex; flex-direction: column; gap: .65rem; }
    .distribution-card { display: grid; gap: .8rem; padding: 1rem; }
    .distribution-row { display: grid; gap: .35rem; }
    .distribution-label { display: flex; justify-content: space-between; font-size: .82rem; }
    .bar-track { height: .55rem; overflow: hidden; background: #e2e8f0; border-radius: 999px; }
    .bar-fill { display: block; height: 100%; border-radius: inherit; } .bar-healthy { background: #16a34a; }
    .bar-warning { background: #f59e0b; } .bar-risk { background: #dc2626; }
    .table-scroll { overflow-x: auto; padding: .6rem 1rem; }
    table { width: 100%; border-collapse: collapse; font-size: .82rem; }
    th, td { padding: .65rem .55rem; border-bottom: 1px solid var(--border-color); text-align: left; white-space: nowrap; }
    th { color: var(--text-muted); font-size: .68rem; text-transform: uppercase; }
    .score-note { margin: .5rem 0 0; color: var(--text-muted); font-size: .75rem; }
    .state-card { padding: 1rem; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: white; }
    .error { display: flex; justify-content: space-between; align-items: center; gap: 1rem; color: #991b1b; }
    .activity-list { margin: 0; padding: .4rem 1rem; list-style: none; }
    .activity-list li { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .7rem 0; border-bottom: 1px solid var(--border-color); }
    .activity-list li:last-child { border-bottom: 0; }
    .activity-list li div { display: flex; flex-direction: column; gap: .2rem; }
    .activity-list span, .activity-list time { color: var(--text-muted); font-size: .78rem; }
    @media (max-width: 850px) { .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .page-heading, .section-heading { align-items: flex-start; flex-direction: column; } .summary-grid { grid-template-columns: 1fr; } .activity-list li { align-items: flex-start; flex-direction: column; } .error { align-items: flex-start; flex-direction: column; } }
  `],
})
export class BenchmarkComponent implements OnInit {
  private dashboardService = inject(DashboardService);
  private driveService = inject(DriveService);
  private changeDetector = inject(ChangeDetectorRef);

  summary: DashboardSummary | null = null;
  riskDrives: Drive[] = [];
  unusualDrives: Drive[] = [];
  activity: DashboardActivityItem[] = [];
  summaryLoading = false;
  riskLoading = false;
  unusualLoading = false;
  activityLoading = false;
  refreshing = false;
  summaryError = '';
  riskError = '';
  unusualError = '';
  activityError = '';

  ngOnInit(): void { this.load(); }

  load(): void {
    this.refreshing = true;
    let pending = 4;
    const done = () => {
      this.refreshing = --pending > 0;
      this.changeDetector.markForCheck();
    };
    this.loadSummary(done);
    this.loadRiskDrives(done);
    this.loadUnusualDrives(done);
    this.loadActivity(done);
  }

  loadSummary(done: () => void = () => {}): void {
    this.summaryLoading = true; this.summaryError = '';
    this.dashboardService.getSummary().subscribe({
      next: (summary) => { this.summary = summary; this.summaryLoading = false; this.changeDetector.markForCheck(); done(); },
      error: () => { this.summaryLoading = false; this.summaryError = 'Fleet insights could not be loaded.'; this.changeDetector.markForCheck(); done(); },
    });
  }

  loadRiskDrives(done: () => void = () => {}): void {
    this.riskLoading = true; this.riskError = '';
    this.driveService.getDrives({ status: 'HIGH_RISK', ordering: '-risk_score', page: 1, page_size: 5 }).subscribe({
      next: (page: PaginatedResponse<Drive>) => { this.riskDrives = page.results; this.riskLoading = false; this.changeDetector.markForCheck(); done(); },
      error: () => { this.riskLoading = false; this.riskError = 'High-risk drives could not be loaded.'; this.changeDetector.markForCheck(); done(); },
    });
  }

  loadUnusualDrives(done: () => void = () => {}): void {
    this.unusualLoading = true; this.unusualError = '';
    this.driveService.getDrives({ is_anomalous: 'true', ordering: '-risk_score', page: 1, page_size: 5 }).subscribe({
      next: (page: PaginatedResponse<Drive>) => { this.unusualDrives = page.results; this.unusualLoading = false; this.changeDetector.markForCheck(); done(); },
      error: () => { this.unusualLoading = false; this.unusualError = 'Flagged drives could not be loaded.'; this.changeDetector.markForCheck(); done(); },
    });
  }

  loadActivity(done: () => void = () => {}): void {
    this.activityLoading = true; this.activityError = '';
    this.dashboardService.getRecentActivity().subscribe({
      next: (response) => { this.activity = response.results; this.activityLoading = false; this.changeDetector.markForCheck(); done(); },
      error: () => { this.activityLoading = false; this.activityError = 'Recent assessments could not be loaded.'; this.changeDetector.markForCheck(); done(); },
    });
  }

  distribution(summary: DashboardSummary): Array<{ label: string; value: number; percent: number; className: string }> {
    const total = summary.total || 0;
    return [
      { label: 'Healthy', value: summary.healthy, className: 'bar-healthy' },
      { label: 'Needs attention', value: summary.warning, className: 'bar-warning' },
      { label: 'High risk', value: summary.high_risk, className: 'bar-risk' },
    ].map((item) => ({ ...item, percent: total ? Math.min(100, item.value / total * 100) : 0 }));
  }

  statusLabel(status: string): string {
    return status === 'HIGH_RISK' ? 'High risk' : status === 'WARNING' ? 'Needs attention' : 'Healthy';
  }

  riskLabel(level: string | null): string {
    return level ? level.charAt(0) + level.slice(1).toLowerCase() : 'Not assessed';
  }

  unusualBehaviorLabel(drive: Drive): string {
    if (!drive.anomaly_evaluated) return 'Not assessed';
    return drive.is_anomalous ? 'Flagged' : 'Not flagged';
  }

  assessmentLabel(item: DashboardActivityItem): string {
    return item.kind === 'Failure risk' ? 'Drive failure risk' : 'Unusual behavior';
  }

  outcomeLabel(item: DashboardActivityItem): string {
    if (item.kind === 'Anomaly detection') return item.outcome === 'Anomaly detected' ? 'Flagged' : 'Not flagged';
    return this.riskLabel(item.outcome);
  }
}
