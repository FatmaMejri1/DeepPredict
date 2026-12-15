import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MlModelsComponent } from './ml-models.component';

describe('MlModelsComponent', () => {
  it('offers the operational Predictive Insights page without exposing model internals', async () => {
    await TestBed.configureTestingModule({ imports: [MlModelsComponent], providers: [provideRouter([])] }).compileComponents();

    const fixture = TestBed.createComponent(MlModelsComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';

    expect(text).toContain('Predictive Insights');
    expect(text).toContain('Review current fleet risks and drive assessments.');
    expect(root.querySelector('a[routerLink="/ai-benchmark"]')).not.toBeNull();
    expect(text).not.toMatch(/\bGRU\b|LSTM|PR-AUC|threshold|model version/i);
  });
});
