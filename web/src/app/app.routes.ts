import type { Routes } from '@angular/router';
import { inactiveGuard, loggedInGuard, loggedOutGuard, organizationGuard } from './core/http';

export const routes: Routes = [
  { path: 'signup', canActivate: [loggedOutGuard], loadComponent: () => import('./pages/signup.component').then((m) => m.SignupComponent) },
  { path: 'login', canActivate: [loggedOutGuard], loadComponent: () => import('./pages/login.component').then((m) => m.LoginComponent) },
  { path: 'welcome', canActivate: [loggedInGuard], loadComponent: () => import('./pages/no-organization.component').then((m) => m.NoOrganizationComponent) },
  { path: 'organizations/choose', canActivate: [loggedInGuard], loadComponent: () => import('./pages/choose-organization.component').then((m) => m.ChooseOrganizationComponent) },
  { path: 'organizations/new', canActivate: [loggedInGuard], loadComponent: () => import('./pages/create-organization.component').then((m) => m.CreateOrganizationComponent) },
  { path: 'status', canActivate: [organizationGuard], loadComponent: () => import('./pages/trial-status.component').then((m) => m.TrialStatusComponent) },
  { path: 'members/:userId', canActivate: [organizationGuard], loadComponent: () => import('./pages/member-detail.component').then((m) => m.MemberDetailComponent) },
  { path: 'dashboard', canActivate: [organizationGuard], loadComponent: () => import('./pages/dashboard.component').then((m) => m.DashboardComponent) },
  { path: 'members', canActivate: [organizationGuard], loadComponent: () => import('./pages/members.component').then((m) => m.MembersComponent) },
  { path: 'org-chart', canActivate: [organizationGuard], loadComponent: () => import('./pages/org-chart.component').then((m) => m.OrgChartComponent) },
  { path: 'projects', canActivate: [organizationGuard], loadComponent: () => import('./pages/projects.component').then((m) => m.ProjectsComponent) },
  { path: 'projects/:id', canActivate: [organizationGuard], loadComponent: () => import('./pages/project-detail.component').then((m) => m.ProjectDetailComponent) },
  { path: 'todo', canActivate: [organizationGuard], data: { which: 'todo' }, loadComponent: () => import('./pages/task-list.component').then((m) => m.TaskListComponent) },
  { path: 'follow-up', canActivate: [organizationGuard], data: { which: 'follow-up' }, loadComponent: () => import('./pages/task-list.component').then((m) => m.TaskListComponent) },
  { path: 'tasks/:id', canActivate: [organizationGuard], loadComponent: () => import('./pages/task-detail.component').then((m) => m.TaskDetailComponent) },
  { path: 'settings/organization', canActivate: [organizationGuard], loadComponent: () => import('./pages/organization-settings.component').then((m) => m.OrganizationSettingsComponent) },
  { path: 'inactive', canActivate: [inactiveGuard], loadComponent: () => import('./pages/inactive.component').then((m) => m.InactiveComponent) },
  { path: '', pathMatch: 'full', redirectTo: 'todo' }, // REQ-005 design T7
  { path: '**', redirectTo: 'status' },
];
