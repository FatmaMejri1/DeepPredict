export interface BenchmarkOperatingPoint {
  label: string;
  threshold: number;
  recall: number;
  false_positive_rate: number;
}

export interface PredictiveBenchmarkModel {
  model_type: 'FAILURE_PREDICTION' | 'ANOMALY_DETECTION';
  name: string;
  version: string;
  architecture: string;
  pr_auc: number;
  pr_auc_unit: string;
  operating_points: BenchmarkOperatingPoint[];
  source: string;
}

export interface PredictiveBenchmark {
  protocol: string;
  dataset_drives: number;
  failed_drives: number;
  evaluated_failed_drives: number;
  window_count: number;
  positive_windows: number;
  pr_auc_source: string;
  models: PredictiveBenchmarkModel[];
}

export interface SystemPerformanceBenchmark {
  kind: string;
  source: string;
  start_utc: string | null;
  finish_utc: string | null;
  duration_seconds: number | null;
  peak_users: number | null;
  request_count: number | null;
  failure_count: number | null;
  average_response_ms: number | null;
  p95_response_ms: number | null;
  requests_per_second: number | null;
  target_environment: string | null;
  inference_latency_measured: boolean;
  cpu_ram_measured: boolean;
  caveat: string;
}

export interface BenchmarkResponse {
  predictive: PredictiveBenchmark;
  system_performance: SystemPerformanceBenchmark;
}
