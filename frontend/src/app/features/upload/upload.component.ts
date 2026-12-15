import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { TelemetryService } from '../../core/services/telemetry.service';
import { TelemetryUploadResponse, ValidationReport } from '../../core/models/telemetry.models';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-upload',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <div class="upload-page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Data Management</h1>
          <p class="page-subtitle">Add drive telemetry, check its quality, then continue to fleet analysis.</p>
        </div>
      </div>

      <p class="upload-note card">Choose a CSV or JSON file with drive identifiers, dates, and SMART readings. Review the file checks before analyzing the updated fleet.</p>

      <!-- Upload Zone Card -->
      <div class="card upload-card">
        <div class="card-header">
          <h3>Add telemetry</h3>
          <span class="file-types-hint">Supported formats: CSV, JSON</span>
        </div>

        <div
          class="drop-zone"
          [class.dragover]="isDragging"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave($event)"
          (drop)="onDrop($event)"
          (click)="fileInput.click()"
        >
          <input
            #fileInput
            type="file"
            (change)="onFileSelected($event)"
            accept=".csv, .json"
            style="display: none"
          />
          <div class="drop-content">
            <div class="upload-icon">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>
              </svg>
            </div>
            <div class="upload-prompt" *ngIf="!selectedFile">
              <strong>Choose a file</strong> or drag and drop telemetry
              <span class="upload-hint">Include a date, drive serial number, drive model, and SMART readings.</span>
            </div>
            <div class="file-selected" *ngIf="selectedFile">
              <span class="file-name font-mono">{{ selectedFile.name }}</span>
              <span class="file-size">{{ (selectedFile.size / 1024).toFixed(1) }} KB</span>
            </div>
          </div>
        </div>

        <div class="action-bar" *ngIf="selectedFile">
          <button class="btn btn-secondary" (click)="onValidate()" [disabled]="validating || uploading">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
            </svg>
          <span>{{ validating ? 'Checking file…' : 'Validate file' }}</span>
          </button>

          <button *ngIf="canUpload()" class="btn btn-primary" (click)="onUpload()" [disabled]="uploading || validating">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          <span>{{ uploading ? 'Adding telemetry…' : 'Add telemetry to fleet' }}</span>
          </button>
        </div>
        <p class="read-only-note" *ngIf="!canUpload()">You can check a file here. Telemetry upload is available to IT_PRO and SYSADMIN users.</p>
      </div>

      <!-- Validation Report Display -->
      <div class="card validation-card" *ngIf="validationReport" aria-live="polite">
        <div class="card-header">
          <div class="val-header-title">
            <h3>File Check Results</h3>
            <span class="badge" [class.badge-passed]="validationReport.ready_for_prediction" [class.badge-warning]="!validationReport.ready_for_prediction">
              {{ validationReport.ready_for_prediction ? 'READY FOR ANALYSIS' : 'NEEDS ATTENTION' }}
            </span>
          </div>
        </div>

        <div class="val-metrics-grid" *ngIf="validationReport.metrics">
          <div class="val-metric"><span class="metric-label">READINGS</span><span class="metric-val">{{ validationReport.metrics.total_readings }}</span></div>
          <div class="val-metric"><span class="metric-label">CALENDAR DAYS</span><span class="metric-val" [class.text-danger]="validationReport.metrics.calendar_days < 14">{{ validationReport.metrics.calendar_days }} / 14 minimum</span></div>
          <div class="val-metric"><span class="metric-label">MISSING DAYS</span><span class="metric-val">{{ validationReport.metrics.missing_days || 0 }}</span></div>
          <div class="val-metric"><span class="metric-label">SMART READINGS</span><span class="metric-val">{{ validationReport.metrics.available_features }}</span></div>
        </div>
        <p class="compatibility-note" *ngIf="validationReport.model_compatibility_verified">Drive compatibility has been verified.</p>
        <div class="val-checks-list">
          <div class="val-check-item" *ngFor="let check of validationReport.checks">
            <span class="check-icon" [class.check-passed]="check.status === 'passed'" [class.check-error]="check.status === 'error'" [class.check-warning]="check.status === 'warning'">
              {{ check.status === 'passed' ? '✓' : '!' }}
            </span>
            <div class="check-details">
              <strong>{{ checkLabel(check.name) }}</strong>
              <p>{{ check.message }}</p>
            </div>
          </div>
        </div>
        <div class="report-messages" *ngIf="validationReport.errors?.length">
          <h4>Items to correct</h4><ul><li *ngFor="let item of validationReport.errors">{{ item }}</li></ul>
        </div>
        <div class="report-messages warning-messages" *ngIf="validationReport.warnings?.length">
          <h4>Warnings</h4><ul><li *ngFor="let item of validationReport.warnings">{{ item }}</li></ul>
        </div>
        <div class="report-messages" *ngIf="validationReport.recommendations?.length">
          <h4>Suggested fixes</h4><ul><li *ngFor="let item of validationReport.recommendations">{{ item }}</li></ul>
        </div>
      </div>

      <!-- Upload Results Alert -->
      <div class="card result-card" *ngIf="uploadResult">
        <div class="result-header">
          <span class="result-badge badge badge-healthy">TELEMETRY ADDED</span>
          <h3>Upload complete</h3>
        </div>
        <div class="result-body">
          <p><strong>{{ uploadResult.ingested_readings }}</strong> SMART telemetry readings saved to database.</p>
          <p *ngIf="uploadResult.drives_affected?.length">
            Affected drive units: <code *ngFor="let d of uploadResult.drives_affected" class="drive-chip">{{ d }}</code>
          </p>
        </div>
        <div class="result-footer">
          <a *ngIf="validationReport?.ready_for_prediction" routerLink="/predictions" class="btn btn-primary btn-sm">Continue to drive-health analysis →</a>
          <p *ngIf="!validationReport?.ready_for_prediction" class="result-next-step">Check the selected file and address any required items before continuing to analysis.</p>
        </div>
      </div>

      <div class="error-banner" *ngIf="errorMessage">
        {{ errorMessage }}
      </div>
    </div>
  `,
  styles: [`
    .upload-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .page-header {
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

    .upload-note { margin: 0; padding: .75rem 1rem; color: var(--text-muted); font-size: .82rem; }

    .upload-card {
      .file-types-hint {
        font-size: 0.75rem;
        color: var(--text-muted);
      }

      .drop-zone {
        border: 2px dashed #cbd5e1;
        border-radius: var(--radius-md);
        padding: 3rem 2rem;
        text-align: center;
        background: #f8fafc;
        cursor: pointer;
        transition: all 0.2s ease;

        &:hover, &.dragover {
          border-color: var(--primary);
          background: #eff6ff;
        }

        .drop-content {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.75rem;

          .upload-icon {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: #ffffff;
            border: 1px solid var(--border-color);
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--primary);
            box-shadow: var(--shadow-sm);
          }

          .upload-prompt {
            font-size: 0.95rem;
            color: var(--text-main);

            .upload-hint {
              display: block;
              font-size: 0.8rem;
              color: var(--text-muted);
              margin-top: 0.25rem;
            }
          }

          .file-selected {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            background: #ffffff;
            border: 1px solid var(--border-color);
            padding: 0.5rem 1rem;
            border-radius: var(--radius-sm);

            .file-name {
              font-weight: 600;
              color: var(--primary);
            }
            .file-size {
              font-size: 0.75rem;
              color: var(--text-muted);
            }
          }
        }
      }

      .action-bar {
        display: flex;
        justify-content: flex-end;
        gap: 0.75rem;
        margin-top: 1.25rem;
      }
    }

    .read-only-note, .result-next-step, .compatibility-note { color: var(--text-muted); font-size: .85rem; margin-top: .75rem; }
    .scenarios-card .demo-desc { color: var(--text-muted); font-size: .85rem; margin-bottom: .75rem; }
    .scenario-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .val-metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .75rem; margin: 1rem 0; }
    .val-metric { display: flex; flex-direction: column; gap: .2rem; padding: .75rem; background: #f8fafc; border: 1px solid var(--border-color); border-radius: var(--radius-sm); }
    .metric-label { color: var(--text-muted); font-size: .68rem; font-weight: 700; }
    .metric-val { color: #0f172a; font-size: 1.05rem; font-weight: 700; }
    .metric-val.text-danger { color: var(--danger-text); }
    .report-messages { margin-top: 1rem; padding: .75rem 1rem; background: #fef2f2; border-radius: var(--radius-sm); color: var(--danger-text); }
    .report-messages.warning-messages { background: #fffbeb; color: #92400e; }
    .report-messages h4 { margin-bottom: .35rem; font-size: .85rem; }
    .report-messages ul { margin: 0; padding-left: 1.25rem; font-size: .82rem; }

    .validation-card {
      .val-header-title {
        display: flex;
        align-items: center;
        gap: 1rem;
      }

      .val-checks-list {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;

        .val-check-item {
          display: flex;
          align-items: flex-start;
          gap: 0.75rem;
          padding: 0.75rem;
          border-radius: var(--radius-sm);
          background: #f8fafc;
          border: 1px solid var(--border-color);

          .check-icon {
            width: 24px;
            height: 24px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            font-size: 0.8rem;

            &.check-passed { background: #d1fae5; color: #065f46; }
            &.check-warning { background: #fef3c7; color: #92400e; }
            &.check-error { background: #fee2e2; color: #991b1b; }
          }

          .check-details {
            font-size: 0.825rem;
            strong { color: var(--text-main); }
            p { color: var(--text-muted); margin-top: 0.15rem; }
          }
        }
      }
    }

    .result-card {
      border-left: 4px solid var(--success);

      .result-header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin-bottom: 0.5rem;
      }

      .result-body {
        font-size: 0.875rem;
        color: var(--text-main);

        .drive-chip {
          display: inline-block;
          margin-left: 0.5rem;
          padding: 0.15rem 0.5rem;
          background: #f1f5f9;
          border-radius: 4px;
          font-family: ui-monospace, monospace;
          font-weight: 600;
        }
      }

      .result-footer {
        margin-top: 1rem;
      }
    }

    .error-banner {
      padding: 1rem;
      background: var(--danger-bg);
      border: 1px solid var(--danger-border);
      border-radius: var(--radius-sm);
      color: var(--danger-text);
      font-size: 0.875rem;
    }
  `],
})
export class UploadComponent {
  private telemetryService = inject(TelemetryService);
  private authService = inject(AuthService);
  readonly canUpload = this.authService.isITProOrSysAdmin;

  selectedFile: File | null = null;
  isDragging = false;
  validating = false;
  uploading = false;
  validationReport: ValidationReport | null = null;
  uploadResult: TelemetryUploadResponse | null = null;
  errorMessage = '';

  checkLabel(name: string): string {
    const labels: Record<string, string> = {
      column_compatibility: 'Column names', required_features: 'Required telemetry readings',
      drive_model: 'Drive compatibility', drive_model_compatibility: 'Drive compatibility',
      date_order: 'Date order', duplicate_dates: 'Duplicate dates', numeric_values: 'Reading values',
      negative_values: 'Negative readings', missing_values: 'Missing readings', date_gaps: 'Date gaps',
      historical_coverage: 'History coverage',
    };
    return labels[name] ?? name.replace(/_/g, ' ');
  }

  onDragOver(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = false;
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    this.isDragging = false;
    if (e.dataTransfer?.files?.length) {
      this.selectedFile = e.dataTransfer.files[0];
      this.validationReport = null;
      this.uploadResult = null;
      this.errorMessage = '';
    }
  }

  onFileSelected(e: Event): void {
    const target = e.target as HTMLInputElement;
    if (target.files?.length) {
      this.selectedFile = target.files[0];
      this.validationReport = null;
      this.uploadResult = null;
      this.errorMessage = '';
    }
  }

  onValidate(): void {
    if (!this.selectedFile) return;

    this.validating = true;
    this.errorMessage = '';
    this.validationReport = null;
    this.uploadResult = null;
    this.telemetryService.validateFile(this.selectedFile).subscribe({
      next: (rep) => {
        this.validationReport = rep;
        this.validating = false;
      },
      error: (err) => {
        this.validating = false;
        this.errorMessage = `Validation error: ${err.error?.errors?.[0] || err.message}`;
      },
    });
  }

  runScenario(type: 'valid' | 'short' | 'gap'): void {
    this.validating = true;
    this.validationReport = null;
    this.uploadResult = null;
    this.errorMessage = '';
    const readings: Record<string, unknown>[] = [];
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() - 20);
    const count = type === 'short' ? 6 : 14;
    for (let i = 0; i < count; i++) {
      const date = new Date(baseDate);
      date.setDate(date.getDate() + (type === 'gap' && i >= 5 ? i + 6 : i));
      readings.push({
        serial_number: 'TEST-DISK', model: 'ST12000NM0007', date: date.toISOString().split('T')[0],
        smart_5_raw: 5, smart_9_raw: 9000, smart_187_raw: 0, smart_197_raw: 0,
      });
    }
    this.telemetryService.validateReadings(readings).subscribe({
      next: (report) => { this.validationReport = report; this.validating = false; },
      error: (err) => { this.validating = false; this.errorMessage = `Validation error: ${err.error?.errors?.[0] || err.message}`; },
    });
  }

  onUpload(): void {
    if (!this.selectedFile) return;

    this.uploading = true;
    this.errorMessage = '';
    this.telemetryService.uploadFile(this.selectedFile).subscribe({
      next: (res) => {
        this.uploadResult = res;
        this.uploading = false;
      },
      error: (err) => {
        this.uploading = false;
        this.errorMessage = `Upload failed: ${err.error?.error || err.message}`;
      },
    });
  }

  onInjectSampleSequence(): void {
    this.uploading = true;
    this.errorMessage = '';
    this.uploadResult = null;

    // Generate 14 continuous daily readings for DEMO-DISK-01 with ascending reallocated sectors
    const readings = [];
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() - 14);

    for (let i = 0; i < 14; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];

      readings.push({
        serial_number: 'DEMO-DISK-01',
        model: 'ST12000NM0007',
        vendor: 'Seagate',
        datacenter: 'DC-1',
        date: dateStr,
        smart_5_raw: 10 + i * 5,
        smart_9_raw: 8000 + i * 24,
        smart_187_raw: i > 7 ? (i - 7) * 2 : 0,
        smart_197_raw: i > 10 ? (i - 10) * 3 : 0,
        smart_198_raw: 0,
      });
    }

    this.telemetryService.uploadReadings(readings).subscribe({
      next: (res) => {
        this.uploadResult = res;
        this.uploading = false;
      },
      error: (err) => {
        this.uploading = false;
        this.errorMessage = `Failed to generate sample sequence: ${err.error?.error || err.message}`;
      },
    });
  }
}
