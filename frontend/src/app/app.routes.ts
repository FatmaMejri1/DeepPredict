import { Routes } from '@angular/router';
import { authGuard, itProOrSysadminGuard, sysadminGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/auth/login/login.component';
import { ShellComponent } from './layout/shell/shell.component';
import { OverviewComponent } from './features/overview/overview.component';
import { DriveListComponent } from './features/drives/drive-list/drive-list.component';
import { DriveDetailComponent } from './features/drives/drive-detail/drive-detail.component';
import { UploadComponent } from './features/upload/upload.component';
import { PredictionsComponent } from './features/predictions/predictions.component';
import { UsersComponent } from './features/users/users.component';
import { ProfileComponent } from './features/profile/profile.component';
import { AlertsListComponent } from './features/alerts/alerts-list/alerts-list.component';
import { AlertDetailComponent } from './features/alerts/alert-detail/alert-detail.component';
import { AuditLogsComponent } from './features/audit-logs/audit-logs.component';
import { BenchmarkComponent } from './features/benchmark/benchmark.component';
import { SystemDiagnosticsComponent } from './features/system-diagnostics/system-diagnostics.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'overview', pathMatch: 'full' },
      { path: 'overview', component: OverviewComponent },
      { path: 'drives', component: DriveListComponent },
      { path: 'high-risk-drives', redirectTo: 'drives?statusFilter=HIGH_RISK', pathMatch: 'full' },
      { path: 'drives/:id', component: DriveDetailComponent },
      { path: 'alerts', component: AlertsListComponent },
      { path: 'alerts/:id', component: AlertDetailComponent },
      { path: 'ai-benchmark', component: BenchmarkComponent },
      { path: 'data-management', component: UploadComponent },
      { path: 'upload', component: UploadComponent, canActivate: [itProOrSysadminGuard] },
      { path: 'validation', redirectTo: 'data-management', pathMatch: 'full' },
      { path: 'predictions', component: PredictionsComponent, canActivate: [itProOrSysadminGuard] },
      { path: 'models', redirectTo: 'ai-benchmark', pathMatch: 'full' },
      { path: 'benchmark', redirectTo: 'ai-benchmark', pathMatch: 'full' },
      { path: 'users', component: UsersComponent, canActivate: [sysadminGuard] },
      { path: 'audit-logs', component: AuditLogsComponent, canActivate: [sysadminGuard] },
      { path: 'system-diagnostics', component: SystemDiagnosticsComponent, canActivate: [sysadminGuard] },
      { path: 'profile', component: ProfileComponent },
    ],
  },
  { path: '**', redirectTo: 'overview' },
];
