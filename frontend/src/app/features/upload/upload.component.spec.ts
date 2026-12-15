import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PredictionRunResponse } from '../../core/models/prediction.models';
import { TelemetryUploadResponse } from '../../core/models/telemetry.models';
import { AuthService } from '../../core/services/auth.service';
import { PredictionService } from '../../core/services/prediction.service';
import { TelemetryService } from '../../core/services/telemetry.service';
import { UploadComponent } from './upload.component';

describe('UploadComponent', () => {
  const uploaded: TelemetryUploadResponse = {
    status: 'success',
    ingested_readings: 20,
    drives_affected: ['CSV-DRIVE-001'],
    resources_affected: [{ resource_id: 'resource-1', identifier: 'CSV-DRIVE-001' }],
  };
  const scored: PredictionRunResponse = {
    outcome: 'full_success',
    scored_count: 1,
    results: [{
      resource_id: 'resource-1',
      identifier: 'CSV-DRIVE-001',
      health_status: 'HIGH_RISK',
      risk_score: 0.72,
      risk_level: 'HIGH',
      is_anomalous: false,
      anomaly_score: 0.02,
      window_start: '2026-11-01T00:00:00Z',
      window_end: '2026-11-20T00:00:00Z',
    }],
    errors: [],
  };

  async function createComponent(
    telemetryService: Partial<TelemetryService>,
    predictionService: Partial<PredictionService>,
  ) {
    await TestBed.configureTestingModule({
      imports: [UploadComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isITProOrSysAdmin: () => true } },
        { provide: TelemetryService, useValue: telemetryService },
        { provide: PredictionService, useValue: predictionService },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(UploadComponent);
    fixture.detectChanges();
    fixture.componentInstance.selectedFile = new File(['csv'], 'telemetry.csv', { type: 'text/csv' });
    return fixture;
  }

  it('runs prediction after upload and displays the actual returned health result', async () => {
    const requestedResources: string[] = [];
    const fixture = await createComponent(
      { uploadFile: () => of(uploaded) },
      { runPrediction: (resourceId?: string) => {
        requestedResources.push(resourceId ?? '');
        return of(scored);
      } },
    );

    fixture.componentInstance.onUpload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(requestedResources).toEqual(['resource-1']);
    expect(fixture.componentInstance.predictionResult?.outcome).toBe('full_success');
    expect(fixture.nativeElement.textContent).toContain('20 SMART telemetry readings saved');
    expect(fixture.nativeElement.textContent).toContain('HIGH_RISK');
    expect(fixture.nativeElement.textContent).toContain('Risk HIGH (0.720)');
    expect(fixture.nativeElement.querySelector('a[routerLink="/overview"]')).not.toBeNull();
    fixture.destroy();
  });

  it('reports partial inference failures alongside successful uploaded-drive results', async () => {
    const partialUpload: TelemetryUploadResponse = {
      ...uploaded,
      resources_affected: [
        { resource_id: 'resource-1', identifier: 'CSV-DRIVE-001' },
        { resource_id: 'resource-2', identifier: 'CSV-DRIVE-002' },
      ],
    };
    const insufficientHistory: PredictionRunResponse = {
      outcome: 'complete_failure',
      message: 'No drives were successfully scored.',
      scored_count: 0,
      results: [],
      errors: [{
        resource_id: 'resource-2',
        identifier: 'CSV-DRIVE-002',
        code: 'insufficient_history',
        error: 'Insufficient valid telemetry history for prediction.',
      }],
    };
    const fixture = await createComponent(
      { uploadFile: () => of(partialUpload) },
      {
        runPrediction: (resourceId?: string) => resourceId === 'resource-2'
          ? throwError(() => new HttpErrorResponse({ status: 422, error: insufficientHistory }))
          : of(scored),
      },
    );

    fixture.componentInstance.onUpload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.predictionResult?.outcome).toBe('partial_success');
    expect(fixture.componentInstance.predictionResult?.scored_count).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('CSV-DRIVE-002');
    expect(fixture.nativeElement.textContent).toContain('Insufficient valid telemetry history');
    fixture.destroy();
  });

  it('shows invalid upload errors and does not start predictions', async () => {
    let predictionCalls = 0;
    const fixture = await createComponent(
      {
        uploadFile: () => throwError(() => new HttpErrorResponse({
          status: 400,
          error: { error: 'Invalid telemetry data: Row 1: provide a valid date or timestamp.' },
        })),
      },
      { runPrediction: () => {
        predictionCalls++;
        return of(scored);
      } },
    );

    fixture.componentInstance.onUpload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(predictionCalls).toBe(0);
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain('provide a valid date or timestamp');
    fixture.destroy();
  });

  it('does not start predictions when the upload persisted no drive rows', async () => {
    let predictionCalls = 0;
    const fixture = await createComponent(
      { uploadFile: () => of({ ...uploaded, ingested_readings: 0, resources_affected: [] }) },
      { runPrediction: () => {
        predictionCalls++;
        return of(scored);
      } },
    );

    fixture.componentInstance.onUpload();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(predictionCalls).toBe(0);
    expect(fixture.nativeElement.textContent)
      .toContain('prediction was not started');
    fixture.destroy();
  });
});
