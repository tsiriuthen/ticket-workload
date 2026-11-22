import type { Routes } from '@angular/router';
import { loggedInGuard, loggedOutGuard, organizationGuard } from './core/http';

export const routes: Routes = [
  { path: 'signup', canActivate: [loggedOutGuard], loadComponent: () => import('./pages/signup.component').then((m) => m.SignupComponent) },
  { path: 'login', canActivate: [loggedOutGuard], loadComponent: () => import('./pages/login.component').then((m) => m.LoginComponent) },
  { path: 'welcome', canActivate: [loggedInGuard], loadComponent: () => import('./pages/no-organization.component').then((m) => m.NoOrganizationComponent) },
  { path: 'organizations/choose', canActivate: [loggedInGuard], loadComponent: () => import('./pages/choose-organization.component').then((m) => m.ChooseOrganizationComponent) },
  { path: 'organizations/new', canActivate: [loggedInGuard], loadComponent: () => import('./pages/create-organization.component').then((m) => m.CreateOrganizationComponent) },
  { path: 'status', canActivate: [organizationGuard], loadComponent: () => import('./pages/trial-status.component').then((m) => m.TrialStatusComponent) },
  { path: '', pathMatch: 'full', redirectTo: 'status' },
  { path: '**', redirectTo: 'status' },
];
