import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { timeout } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { BenchmarkResponse } from '../models/benchmark.models';

@Injectable({ providedIn: 'root' })
export class BenchmarkService {
  private http = inject(HttpClient);

  getBenchmark(): Observable<BenchmarkResponse> {
    return this.http.get<BenchmarkResponse>(`${environment.apiUrl}/ml-models/benchmark/`).pipe(
      timeout({ first: 10_000 }),
    );
  }
}
