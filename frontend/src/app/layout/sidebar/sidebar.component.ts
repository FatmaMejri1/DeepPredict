import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <aside class="sidebar" [class.collapsed]="collapsed">
      <div class="sidebar-header">
        <div class="brand">
          <div class="brand-logo">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
            </svg>
          </div>
          <div class="brand-text" *ngIf="!collapsed">
            <span class="brand-name">DeepPredict</span>
            <span class="brand-tag">Drive Health Monitoring</span>
          </div>
        </div>
      </div>

      <nav class="sidebar-nav">
        <div class="nav-section-title" *ngIf="!collapsed">OVERVIEW</div>
        <a routerLink="/overview" routerLinkActive="active" class="nav-item" title="Overview">
          <span class="nav-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/>
              <rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Overview</span>
        </a>

        <div class="nav-section-title" *ngIf="!collapsed">FLEET</div>
        <a routerLink="/drives" routerLinkActive="active" class="nav-item" title="Fleet">
          <span class="nav-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect width="20" height="8" x="2" y="3" rx="2"/><rect width="20" height="8" x="2" y="13" rx="2"/>
              <circle cx="6" cy="7" r="1" fill="currentColor"/><circle cx="6" cy="17" r="1" fill="currentColor"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Fleet</span>
        </a>

        <div class="nav-section-title" *ngIf="!collapsed">DATA MANAGEMENT</div>
        <a routerLink="/data-management" routerLinkActive="active" class="nav-item" title="Data Management">
          <span class="nav-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Data Management</span>
        </a>

        <div class="nav-section-title" *ngIf="!collapsed">ALERTS</div>
        <a routerLink="/alerts" routerLinkActive="active" class="nav-item" title="Alerts">
          <span class="nav-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Alerts</span>
        </a>

        <div class="nav-section-title" *ngIf="!collapsed">INSIGHTS</div>
        <a routerLink="/ai-benchmark" routerLinkActive="active" class="nav-item" title="Predictive Insights">
          <span class="nav-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.8 1.8-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2.55v-.1a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.8-1.8.06-.06A1.7 1.7 0 0 0 8.1 15a1.7 1.7 0 0 0-1.56-1.03H6v-2.55h.1A1.7 1.7 0 0 0 7.66 10a1.7 1.7 0 0 0-.34-1.88l-.06-.06 1.8-1.8.06.06A1.7 1.7 0 0 0 11 6.66V6h2.55v.1A1.7 1.7 0 0 0 14.6 7.66a1.7 1.7 0 0 0 1.88-.34l.06-.06 1.8 1.8-.06.06A1.7 1.7 0 0 0 18.0 11H19v2.55h-.1A1.7 1.7 0 0 0 19.4 15Z"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Predictive Insights</span>
        </a>

        <div class="nav-section-title" *ngIf="!collapsed && isSysAdmin()">ADMINISTRATION</div>
        <a *ngIf="isSysAdmin()" routerLink="/users" routerLinkActive="active" class="nav-item" title="User Management">
          <span class="nav-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
              <path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Users & Roles</span>
        </a>

        <a *ngIf="isSysAdmin()" routerLink="/audit-logs" routerLinkActive="active" class="nav-item" title="Audit Logs">
          <span class="nav-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">Audit Logs</span>
        </a>

        <a *ngIf="isSysAdmin()" routerLink="/system-diagnostics" routerLinkActive="active" class="nav-item" title="System Diagnostics">
          <span class="nav-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-4 4"/>
            </svg>
          </span>
          <span class="nav-label" *ngIf="!collapsed">System Diagnostics</span>
        </a>

      </nav>

      <div class="sidebar-footer">
        <a routerLink="/profile" class="user-profile-badge" title="Profile Settings">
          <div class="user-avatar">{{ userInitials() }}</div>
          <div class="user-info" *ngIf="!collapsed">
            <div class="user-name">{{ currentUser()?.username }}</div>
            <div class="user-role badge" [class.badge-healthy]="isOperator()" [class.badge-warning]="currentUser()?.role === 'IT_PRO'" [class.badge-anomaly]="isSysAdmin()">
              {{ currentUser()?.role }}
            </div>
          </div>
        </a>
        <button class="logout-btn" (click)="onLogout()" title="Sign out" *ngIf="!collapsed">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>
          </svg>
        </button>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      width: 250px;
      min-width: 250px;
      height: 100vh;
      background: var(--bg-sidebar);
      color: #cbd5e1;
      display: flex;
      flex-direction: column;
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      z-index: 100;

      &.collapsed {
        width: 68px;
        min-width: 68px;
      }
    }

    .sidebar-header {
      padding: 1.25rem 1.25rem 1rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);

      .brand {
        display: flex;
        align-items: center;
        gap: 0.75rem;

        .brand-logo {
          width: 36px;
          height: 36px;
          border-radius: 8px;
          background: linear-gradient(135deg, #2563eb, #6366f1);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 10px rgba(37, 99, 235, 0.3);
        }

        .brand-text {
          display: flex;
          flex-direction: column;

          .brand-name {
            font-size: 1.1rem;
            font-weight: 700;
            color: #ffffff;
            letter-spacing: -0.02em;
          }

          .brand-tag {
            font-size: 0.65rem;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #94a3b8;
          }
        }
      }
    }

    .sidebar-nav {
      flex: 1;
      overflow-y: auto;
      padding: 1rem 0.75rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;

      .nav-section-title {
        font-size: 0.65rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #64748b;
        margin: 0.85rem 0.5rem 0.35rem;
      }

      .nav-item {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.65rem 0.75rem;
        border-radius: var(--radius-sm);
        color: #94a3b8;
        font-size: 0.875rem;
        font-weight: 500;
        transition: all 0.15s ease;

        &:hover {
          color: #ffffff;
          background: rgba(255, 255, 255, 0.05);
        }

        &.active {
          color: #ffffff;
          background: var(--bg-sidebar-active);
          box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);
        }

        .nav-icon {
          display: flex;
          align-items: center;
          justify-content: center;
        }
      }
    }

    .sidebar-footer {
      padding: 1rem;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      align-items: center;
      justify-content: space-between;

      .user-profile-badge {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        text-decoration: none;

        .user-avatar {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: #334155;
          color: #ffffff;
          font-weight: 600;
          font-size: 0.8rem;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1px solid rgba(255, 255, 255, 0.15);
        }

        .user-info {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;

          .user-name {
            font-size: 0.825rem;
            font-weight: 600;
            color: #ffffff;
          }
          .user-role {
            font-size: 0.65rem;
            padding: 0.15rem 0.4rem;
          }
        }
      }

      .logout-btn {
        color: #94a3b8;
        padding: 0.4rem;
        border-radius: var(--radius-sm);
        transition: all 0.15s ease;

        &:hover {
          color: #ef4444;
          background: rgba(239, 68, 68, 0.1);
        }
      }
    }
  `],
})
export class SidebarComponent {
  private authService = inject(AuthService);

  collapsed = false;

  readonly currentUser = this.authService.currentUser;
  readonly isSysAdmin = this.authService.isSysAdmin;
  readonly isOperator = this.authService.isOperator;

  readonly userInitials = computed(() => {
    const username = this.currentUser()?.username || 'U';
    return username.substring(0, 2).toUpperCase();
  });

  onLogout(): void {
    this.authService.logout();
  }
}
