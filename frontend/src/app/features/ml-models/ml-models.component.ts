import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

/** Compatibility view for older internal links; the active route redirects to Predictive Insights. */
@Component({
  selector: 'app-ml-models',
  standalone: true,
  imports: [RouterModule],
  template: `
    <main class="insights-redirect">
      <h1>Predictive Insights</h1>
      <p>Review current fleet risks and drive assessments.</p>
      <a class="btn btn-primary" routerLink="/ai-benchmark">Open Predictive Insights</a>
    </main>
  `,
  styles: [`
    .insights-redirect { display: flex; flex-direction: column; align-items: flex-start; gap: .75rem; color: var(--text-main); }
    h1, p { margin: 0; }
    p { color: var(--text-muted); }
  `],
})
export class MlModelsComponent {}
