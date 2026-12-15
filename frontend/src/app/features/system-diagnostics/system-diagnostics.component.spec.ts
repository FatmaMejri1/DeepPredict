import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BenchmarkResponse } from '../../core/models/benchmark.models';
import { BenchmarkService } from '../../core/services/benchmark.service';
import { SystemDiagnosticsComponent } from './system-diagnostics.component';

const recordedBenchmark: BenchmarkResponse = {
  predictive: {
    protocol: '5-fold cross-validation grouped by drive',
    dataset_drives: 18652,
    failed_drives: 274,
    evaluated_failed_drives: 189,
    window_count: 1031533,
    positive_windows: 419,
    pr_auc_source: 'Recorded evaluation artifact source.',
    models: [
      {
        model_type: 'FAILURE_PREDICTION', name: 'Disk failure risk', version: 'internal-version', architecture: 'GRU',
        pr_auc: 0.052, pr_auc_unit: '14-day prediction windows',
        operating_points: [{ label: 'HIGH', threshold: 0.78, recall: 0.55, false_positive_rate: 0.01 }], source: 'evaluation artifact',
      },
      {
        model_type: 'ANOMALY_DETECTION', name: 'Disk anomaly', version: 'internal-version', architecture: 'LSTM_AUTOENCODER',
        pr_auc: 0.0114, pr_auc_unit: '14-day prediction windows',
        operating_points: [{ label: 'ANOMALY', threshold: 1.61, recall: 0.14, false_positive_rate: 0.01 }], source: 'evaluation artifact',
      },
    ],
  },
  system_performance: {
    kind: 'historical_api_read_load', source: 'Recorded load-test source.', start_utc: '2026-11-19T08:09:39Z',
    finish_utc: '2026-11-19T08:10:38Z', duration_seconds: 59, peak_users: 20, request_count: 1723,
    failure_count: 0, average_response_ms: 43.7648, p95_response_ms: 83, requests_per_second: 29.02,
    target_environment: null, inference_latency_measured: false, cpu_ram_measured: false,
    caveat: 'Historical read-load results only; target environment is not recorded.',
  },
};

describe('SystemDiagnosticsComponent', () => {
  async function render(getBenchmark = vi.fn().mockReturnValue(of(recordedBenchmark))) {
    await TestBed.configureTestingModule({
      imports: [SystemDiagnosticsComponent],
      providers: [{ provide: BenchmarkService, useValue: { getBenchmark } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(SystemDiagnosticsComponent);
    fixture.detectChanges();
    return { fixture, getBenchmark };
  }

  it('renders the recorded evaluation and load-test response without implementation identifiers', async () => {
    const { fixture, getBenchmark } = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(getBenchmark).toHaveBeenCalledOnce();
    expect(text).toContain('Drive failure-risk detection');
    expect(text).toContain('Unusual-behavior detection');
    expect(text).toContain('0.052');
    expect(text).toContain('55.0%');
    expect(text).toContain('1,723');
    expect(text).toContain('43.8');
    expect(text).toContain('83');
    expect(text).toContain('Drive-analysis latency was not measured.');
    expect(text).toContain('CPU and memory usage were not measured.');
    expect(text).toContain('target environment is not recorded');
    expect(text).not.toContain('GRU');
    expect(text).not.toContain('LSTM');
    expect(text).not.toContain('internal-version');
    fixture.destroy();
  });

});
