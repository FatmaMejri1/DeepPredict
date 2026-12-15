import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BenchmarkResponse, PredictiveBenchmarkModel } from '../../core/models/benchmark.models';
import { BenchmarkService } from '../../core/services/benchmark.service';

@Component({
  selector: 'app-system-diagnostics',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="diagnostics-page">
      <header class="page-heading">
        <div>
          <h1>System Diagnostics</h1>
          <p>Recorded model evaluation and system-load measurements for platform review.</p>
        </div>
        <button class="btn btn-secondary btn-sm" type="button" (click)="load()" [disabled]="loading">
          {{ loading ? 'Refreshing…' : 'Refresh results' }}
        </button>
      </header>

      <div *ngIf="error" class="state-card error" role="alert">
        <span>{{ error }}</span><button class="btn btn-secondary btn-sm" type="button" (click)="load()">Try again</button>
      </div>
      <div *ngIf="loading && !benchmark" class="state-card" role="status">Loading recorded evaluation…</div>

      <ng-container *ngIf="benchmark as result">
        <section class="section" aria-labelledby="predictive-title">
          <header class="section-heading">
            <div><h2 id="predictive-title">Predictive evaluation</h2><p>Recorded cross-validation results for drive-risk and unusual-behavior assessments.</p></div>
          </header>
          <div class="context-grid">
            <article class="card context-item"><span>Evaluation method</span><strong>{{ result.predictive.protocol }}</strong></article>
            <article class="card context-item"><span>Drives in dataset</span><strong>{{ result.predictive.dataset_drives | number }}</strong></article>
            <article class="card context-item"><span>Failed drives evaluated</span><strong>{{ result.predictive.evaluated_failed_drives | number }} of {{ result.predictive.failed_drives | number }}</strong></article>
            <article class="card context-item"><span>Evaluation windows</span><strong>{{ result.predictive.window_count | number }}</strong><small>{{ result.predictive.positive_windows | number }} positive windows</small></article>
          </div>

          <div class="model-grid">
            <article class="card model-card" *ngFor="let model of result.predictive.models">
              <header><h3>{{ assessmentTitle(model) }}</h3><span class="badge badge-neutral">Recorded evaluation</span></header>
              <div class="quality-metric">
                <span>PR-AUC</span><strong>{{ model.pr_auc | number:'1.3-4' }}</strong>
                <small>Precision-recall summary across {{ model.pr_auc_unit }}</small>
              </div>
              <p class="metric-explainer">Operating points show the recorded detection rate and false-alarm rate at each score cutoff.</p>
              <div class="table-scroll">
                <table>
                  <thead><tr><th>Alert level</th><th>Score cutoff</th><th>Detection rate</th><th>False-alarm rate</th></tr></thead>
                  <tbody><tr *ngFor="let point of model.operating_points">
                    <td>{{ point.label | titlecase }}</td><td>{{ point.threshold | number:'1.3-4' }}</td>
                    <td>{{ point.recall | percent:'1.1-2' }}</td><td>{{ point.false_positive_rate | percent:'1.1-2' }}</td>
                  </tr></tbody>
                </table>
              </div>
            </article>
          </div>
          <details class="source-note"><summary>Evaluation provenance</summary><p>{{ result.predictive.pr_auc_source }}</p></details>
        </section>

        <section class="section" aria-labelledby="load-title">
          <header class="section-heading"><div><h2 id="load-title">Historical API load test</h2><p>Recorded API read-load results; these are not drive-analysis latency measurements.</p></div></header>
          <article class="card performance-card">
            <div class="performance-grid">
              <div><span>Test duration</span><strong>{{ value(result.system_performance.duration_seconds) }}<small *ngIf="result.system_performance.duration_seconds !== null"> sec</small></strong></div>
              <div><span>Peak users</span><strong>{{ value(result.system_performance.peak_users) }}</strong></div>
              <div><span>Requests</span><strong>{{ result.system_performance.request_count === null ? 'Not recorded' : (result.system_performance.request_count | number) }}</strong></div>
              <div><span>Failed requests</span><strong>{{ result.system_performance.failure_count === null ? 'Not recorded' : (result.system_performance.failure_count | number) }}</strong></div>
              <div><span>Average response</span><strong>{{ result.system_performance.average_response_ms === null ? 'Not recorded' : (result.system_performance.average_response_ms | number:'1.1-1') }}<small *ngIf="result.system_performance.average_response_ms !== null"> ms</small></strong></div>
              <div><span>95th percentile response</span><strong>{{ value(result.system_performance.p95_response_ms) }}<small *ngIf="result.system_performance.p95_response_ms !== null"> ms</small></strong></div>
              <div><span>Request throughput</span><strong>{{ value(result.system_performance.requests_per_second) }}<small *ngIf="result.system_performance.requests_per_second !== null"> req/s</small></strong></div>
              <div><span>Test environment</span><strong>{{ result.system_performance.target_environment || 'Not recorded' }}</strong></div>
            </div>
            <p class="measurement-limit">{{ result.system_performance.caveat }}</p>
            <ul class="measurement-limit-list">
              <li *ngIf="!result.system_performance.inference_latency_measured">Drive-analysis latency was not measured.</li>
              <li *ngIf="!result.system_performance.cpu_ram_measured">CPU and memory usage were not measured.</li>
            </ul>
            <p class="source-note">Test period: {{ result.system_performance.start_utc ? (result.system_performance.start_utc | date:'medium') : 'Not recorded' }} – {{ result.system_performance.finish_utc ? (result.system_performance.finish_utc | date:'medium') : 'Not recorded' }}</p>
            <details class="source-note"><summary>Measurement provenance</summary><p>{{ result.system_performance.source }}</p></details>
          </article>
        </section>
      </ng-container>
    </main>
  `,
  styles: [`
    .diagnostics-page { display: flex; flex-direction: column; gap: 1.25rem; color: var(--text-main); }
    .page-heading, .section-heading { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
    h1 { margin: 0; font-size: 1.55rem; } h2 { margin: 0; font-size: 1.08rem; } h3 { margin: 0; font-size: .98rem; }
    .page-heading p, .section-heading p { margin: .3rem 0 0; color: var(--text-muted); font-size: .84rem; }
    .section { display: flex; flex-direction: column; gap: .75rem; }
    .context-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .75rem; }
    .context-item { display: flex; flex-direction: column; gap: .35rem; padding: .9rem; }
    .context-item span, .context-item small { color: var(--text-muted); font-size: .75rem; }
    .context-item strong { font-size: .9rem; }
    .model-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .85rem; }
    .model-card { padding: 1rem; }
    .model-card > header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
    .quality-metric { display: grid; grid-template-columns: auto auto; align-items: baseline; justify-content: start; gap: .35rem .7rem; margin: 1rem 0 .5rem; }
    .quality-metric span { color: var(--text-muted); font-size: .8rem; }
    .quality-metric strong { font-size: 1.4rem; font-variant-numeric: tabular-nums; }
    .quality-metric small { grid-column: 1 / -1; color: var(--text-muted); font-size: .75rem; }
    .metric-explainer, .source-note { color: var(--text-muted); font-size: .75rem; }
    .source-note summary { cursor: pointer; }
    .source-note p { margin: .35rem 0 0; overflow-wrap: anywhere; }
    .table-scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: .78rem; }
    th, td { padding: .55rem .45rem; border-bottom: 1px solid var(--border-color); text-align: left; white-space: nowrap; }
    th { color: var(--text-muted); font-size: .65rem; text-transform: uppercase; }
    .performance-card { padding: 1rem; }
    .performance-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .8rem; }
    .performance-grid > div { display: flex; flex-direction: column; gap: .25rem; }
    .performance-grid span { color: var(--text-muted); font-size: .72rem; }
    .performance-grid strong { font-size: 1rem; font-variant-numeric: tabular-nums; }
    .performance-grid small { margin-left: .2rem; color: var(--text-muted); font-size: .72rem; font-weight: 400; }
    .measurement-limit { margin: 1rem 0 .3rem; padding: .7rem .8rem; border-left: 3px solid var(--warning); background: #fffbeb; color: #78350f; font-size: .8rem; }
    .measurement-limit-list { margin: .4rem 0; padding-left: 1.2rem; color: var(--text-muted); font-size: .78rem; }
    .state-card { padding: 1rem; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: white; }
    .error { display: flex; justify-content: space-between; align-items: center; gap: 1rem; color: #991b1b; }
    @media (max-width: 900px) { .context-grid, .performance-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .model-grid { grid-template-columns: 1fr; } }
    @media (max-width: 560px) { .page-heading, .section-heading { align-items: flex-start; flex-direction: column; } .context-grid, .performance-grid { grid-template-columns: 1fr; } .model-card > header { align-items: flex-start; flex-direction: column; } .error { align-items: flex-start; flex-direction: column; } }
  `],
})
export class SystemDiagnosticsComponent implements OnInit {
  private benchmarkService = inject(BenchmarkService);
  private changeDetector = inject(ChangeDetectorRef);

  benchmark: BenchmarkResponse | null = null;
  loading = false;
  error = '';

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.error = '';
    this.benchmarkService.getBenchmark().subscribe({
      next: (benchmark) => { this.benchmark = benchmark; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.loading = false; this.error = 'Recorded evaluation data could not be loaded.'; this.changeDetector.markForCheck(); },
    });
  }

  assessmentTitle(model: PredictiveBenchmarkModel): string {
    return model.model_type === 'FAILURE_PREDICTION' ? 'Drive failure-risk detection' : 'Unusual-behavior detection';
  }

  value(value: number | null): number | string { return value ?? 'Not recorded'; }
}
