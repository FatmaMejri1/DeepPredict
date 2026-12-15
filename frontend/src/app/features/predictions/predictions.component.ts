import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PredictionService } from '../../core/services/prediction.service';
import { PredictionRunResponse } from '../../core/models/prediction.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-predictions',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="predictions-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Analyze Drive Health</h1>
          <p class="page-subtitle">Review current risk and unusual behavior using each drive’s stored telemetry.</p>
        </div>
        <div class="header-action" *ngIf="isITProOrSysAdmin()">
          <button class="btn btn-primary" (click)="onRunAllInference()" [disabled]="running">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
            <span>{{ running ? 'Analyzing fleet…' : 'Analyze Eligible Fleet Drives' }}</span>
          </button>
        </div>
      </div>

      <div *ngIf="!running && !lastResponse && !runErrorMessage" class="execution-outcome initial-state" role="status">
        No fleet analysis has been run from this page yet. Start an analysis to assess eligible drives with stored telemetry.
      </div>

      <!-- Execution Status / Summary -->
      <div *ngIf="runErrorMessage" class="execution-outcome outcome-failure" role="alert">
        {{ runErrorMessage }}
      </div>
      <div *ngIf="lastResponse" class="execution-outcome" role="status"
        [class.outcome-success]="lastResponse.outcome === 'full_success'"
        [class.outcome-partial]="lastResponse.outcome === 'partial_success'"
        [class.outcome-failure]="lastResponse.outcome === 'complete_failure'">
        {{ outcomeMessage(lastResponse) }}
      </div>
      <div class="card execution-summary-card" *ngIf="lastResponse">
        <div class="card-header">
          <h3>Analysis Summary</h3>
            <span class="badge" [class.badge-passed]="lastResponse.outcome === 'full_success'"
            [class.badge-warning]="lastResponse.outcome !== 'full_success'">
            {{ lastResponse.scored_count }} drives analyzed
          </span>
        </div>
        <div class="summary-body">
          <div class="summary-stat">
            <span class="stat-label">SUCCESSFULLY ANALYZED</span>
            <span class="stat-val font-mono">{{ lastResponse.scored_count }}</span>
          </div>
          <div class="summary-stat">
            <span class="stat-label">NOT ANALYZED</span>
            <span class="stat-val font-mono" [class.text-warning]="lastResponse.errors.length > 0">{{ lastResponse.errors.length }}</span>
          </div>
        </div>
      </div>

      <!-- Results Table -->
      <div class="card results-card" *ngIf="lastResponse && lastResponse.results.length > 0">
        <div class="card-header">
          <h3>Drive Health Results</h3>
            <small>Priority index is a relative ranking, not a probability.</small>
        </div>
        <div class="table-container">
          <table class="table">
            <thead>
              <tr>
                <th>Drive Serial / ID</th>
                <th>Drive failure risk</th>
                <th>Priority index</th>
                <th>Unusual behavior</th>
                <th>Behavior deviation score</th>
                <th>History start</th>
                <th>History end</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of lastResponse.results">
                <td>
                  <a [routerLink]="['/drives', item.resource_id]" class="drive-link font-mono font-bold">
                    {{ item.identifier }}
                  </a>
                </td>
                <td>
                  <span class="badge"
                    [class.badge-low]="item.risk_level === 'LOW'"
                    [class.badge-medium]="item.risk_level === 'MEDIUM'"
                    [class.badge-high]="item.risk_level === 'HIGH'"
                    [class.badge-critical]="item.risk_level === 'CRITICAL'">
                    {{ riskLabel(item.risk_level) }}
                  </span>
                </td>
                <td>
                  <span class="font-mono font-bold">{{ item.risk_score | number:'1.3-3' }}</span>
                </td>
                <td>
                  <span class="badge" [class.badge-anomaly]="item.is_anomalous" [class.badge-neutral]="!item.is_anomalous">
                    {{ item.is_anomalous ? 'Flagged' : 'Not flagged' }}
                  </span>
                </td>
                <td class="font-mono">{{ item.anomaly_score | number:'1.4-4' }}</td>
                <td class="text-muted">{{ item.window_start | date:'yyyy-MM-dd' }}</td>
                <td class="text-muted">{{ item.window_end | date:'yyyy-MM-dd' }}</td>
                <td>
                  <a [routerLink]="['/drives', item.resource_id]" class="btn btn-secondary btn-sm">Inspect Drive</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Skipped / Constraints Warnings Table -->
      <div class="card errors-card" *ngIf="lastResponse && lastResponse.errors.length > 0">
        <div class="card-header">
          <h3>Drives Not Analyzed</h3>
        </div>
        <div class="table-container">
          <table class="table">
            <thead>
              <tr>
                <th>Drive Serial / ID</th>
                <th>Outcome</th>
                <th>Explanation</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let err of lastResponse.errors">
                <td class="font-mono">{{ err.identifier }}</td>
                <td><span class="badge" [class.badge-warning]="isSkipped(err.code)"
                  [class.badge-critical]="!isSkipped(err.code)">{{ isSkipped(err.code) ? 'SKIPPED' : 'FAILED' }}</span></td>
                <td class="text-muted">{{ err.error }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Show the actual API response in a focused result window after analysis. -->
      <div class="result-modal-backdrop" *ngIf="showResultWindow && lastResponse" (click)="closeResultWindow()">
        <section class="result-modal" role="dialog" aria-modal="true" aria-labelledby="analysis-result-title" (click)="$event.stopPropagation()">
          <div class="result-modal-header">
            <div>
              <p class="result-eyebrow">DRIVE HEALTH ANALYSIS</p>
              <h2 id="analysis-result-title">{{ lastResponse.outcome === 'full_success' ? 'Analysis complete' : lastResponse.outcome === 'partial_success' ? 'Analysis partially complete' : 'Analysis could not be completed' }}</h2>
            </div>
            <button type="button" class="modal-close" aria-label="Close results" (click)="closeResultWindow()">×</button>
          </div>

          <p class="result-modal-message">{{ outcomeMessage(lastResponse) }}</p>
          <div class="result-modal-summary">
            <div><span>Drives analyzed</span><strong>{{ lastResponse.scored_count }}</strong></div>
            <div><span>Not analyzed</span><strong>{{ lastResponse.errors.length }}</strong></div>
          </div>

          <div class="modal-results" *ngIf="lastResponse.results.length">
            <h3>Results</h3>
            <div class="modal-result-row" *ngFor="let item of lastResponse.results">
              <a [routerLink]="['/drives', item.resource_id]" (click)="closeResultWindow()">{{ item.identifier }}</a>
              <span>Risk: {{ riskLabel(item.risk_level) }} · Priority {{ item.risk_score | number:'1.3-3' }}</span>
              <span>Unusual behavior: {{ item.is_anomalous ? 'Flagged' : 'Not flagged' }}</span>
            </div>
          </div>

          <div class="modal-errors" *ngIf="lastResponse.errors.length">
            <h3>Drives needing attention</h3>
            <div class="modal-result-row" *ngFor="let item of lastResponse.errors">
              <strong>{{ item.identifier }}</strong><span>{{ item.error }}</span>
            </div>
          </div>

          <div class="result-modal-footer">
            <button type="button" class="btn btn-primary" (click)="closeResultWindow()">Close results</button>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .predictions-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .execution-outcome {
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: 0.85rem 1rem;
      font-weight: 600;
    }
    .outcome-success { color: var(--success); background: rgba(16, 185, 129, 0.08); }
    .outcome-partial { color: var(--warning); background: rgba(245, 158, 11, 0.1); }
    .outcome-failure { color: var(--danger); background: rgba(239, 68, 68, 0.08); }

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
      }
    }

    .initial-state { color: var(--text-muted); }
    .execution-summary-card {
      .summary-body {
        display: flex;
        gap: 2rem;
        margin-top: 0.5rem;

        .summary-stat {
          display: flex;
          flex-direction: column;
          .stat-label { font-size: 0.7rem; font-weight: 700; color: var(--text-muted); }
          .stat-val { font-size: 1.75rem; font-weight: 700; color: #0f172a; }
          .text-warning { color: #f59e0b; }
        }
      }
    }

    .font-mono {
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    .font-bold { font-weight: 700; }
    .drive-link {
      color: var(--primary);
      &:hover { text-decoration: underline; }
    }
    .result-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: grid;
      place-items: center;
      padding: 1rem;
      background: rgba(15, 23, 42, .58);
    }
    .result-modal {
      width: min(680px, 100%);
      max-height: min(85vh, 760px);
      overflow: auto;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      padding: 1.25rem;
      background: #fff;
      box-shadow: 0 24px 70px rgba(15, 23, 42, .25);
    }
    .result-modal-header, .result-modal-summary, .result-modal-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }
    .result-modal-header h2 { margin: .2rem 0 0; color: #0f172a; font-size: 1.25rem; }
    .result-eyebrow { margin: 0; color: var(--text-muted); font-size: .7rem; font-weight: 700; letter-spacing: .08em; }
    .modal-close { border: 0; background: transparent; color: var(--text-muted); cursor: pointer; font-size: 1.7rem; line-height: 1; }
    .result-modal-message { color: var(--text-muted); }
    .result-modal-summary { justify-content: flex-start; margin: 1rem 0; }
    .result-modal-summary div { min-width: 130px; padding: .75rem; border-radius: var(--radius-sm); background: #f8fafc; }
    .result-modal-summary span, .result-modal-summary strong { display: block; }
    .result-modal-summary span { color: var(--text-muted); font-size: .75rem; }
    .result-modal-summary strong { margin-top: .25rem; color: #0f172a; font-size: 1.35rem; }
    .modal-results h3, .modal-errors h3 { margin: 1rem 0 .5rem; font-size: .95rem; }
    .modal-result-row { display: grid; grid-template-columns: minmax(110px, .7fr) 1fr 1fr; gap: .65rem; padding: .65rem 0; border-top: 1px solid var(--border-color); font-size: .85rem; }
    .modal-result-row a { color: var(--primary); font-weight: 700; }
    .modal-errors .modal-result-row { grid-template-columns: minmax(110px, .7fr) 1fr; }
    .result-modal-footer { justify-content: flex-end; margin-top: 1rem; }
    @media (max-width: 600px) {
      .modal-result-row, .modal-errors .modal-result-row { grid-template-columns: 1fr; gap: .25rem; }
    }
  `],
})
export class PredictionsComponent {
  private predictionService = inject(PredictionService);
  private authService = inject(AuthService);

  readonly isITProOrSysAdmin = this.authService.isITProOrSysAdmin;

  running = false;
  lastResponse: PredictionRunResponse | null = null;
  runErrorMessage = '';
  showResultWindow = false;

  closeResultWindow(): void {
    this.showResultWindow = false;
  }

  outcomeMessage(response: PredictionRunResponse): string {
    if (response.outcome === 'full_success') {
            return 'All eligible drives were assessed successfully.';
    }
    if (response.outcome === 'partial_success') {
      return `Partial success: ${response.scored_count} drives scored; ${response.errors.length} could not be scored.`;
    }
    return response.message || 'Drive health analysis could not be completed.';
  }

  isSkipped(code: string): boolean {
    return code === 'no_new_prediction' || code === 'insufficient_history';
  }

  riskLabel(level: string | null): string {
    return level ? level.charAt(0) + level.slice(1).toLowerCase() : 'Not assessed';
  }

  onRunAllInference(): void {
    this.running = true;
    this.lastResponse = null;
    this.runErrorMessage = '';
    this.predictionService.runPrediction().subscribe({
      next: (resp) => {
        this.lastResponse = resp;
        this.showResultWindow = true;
        this.running = false;
      },
      error: (error) => {
        const response = error?.error as PredictionRunResponse | undefined;
        if (response && ['full_success', 'partial_success', 'complete_failure'].includes(response.outcome)
            && Array.isArray(response.results) && Array.isArray(response.errors)) {
          this.lastResponse = response;
          this.showResultWindow = true;
        } else {
          this.runErrorMessage = 'Drive health analysis could not be completed. Please try again.';
        }
        this.running = false;
      },
    });
  }
}
