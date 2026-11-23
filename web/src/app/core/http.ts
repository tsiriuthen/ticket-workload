import { inject } from '@angular/core';
import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { type CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionService } from './session.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  const token = session.token();
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    catchError((err: unknown) => {
      // An expired token sends the user back to log in. A wrong password on /session is also 401, so skip that call.
      if (err instanceof HttpErrorResponse && err.status === 401 && token && !req.url.endsWith('/session')) {
        session.logOut();
      }
      return throwError(() => err);
    }),
  );
};

export interface ApiError {
  code: string;
  details?: { fields?: Record<string, string>; failedPasswordChecks?: string[] };
}

export function apiError(err: unknown): ApiError {
  if (err instanceof HttpErrorResponse && err.error && typeof err.error.code === 'string') {
    return err.error as ApiError;
  }
  return { code: 'UNKNOWN' };
}

export const loggedInGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  return session.isLoggedIn() ? true : inject(Router).createUrlTree(['/login']);
};

export const loggedOutGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  if (!session.isLoggedIn()) return true;
  const org = session.organization();
  return inject(Router).createUrlTree([org ? session.homeFor(org) : '/organizations/choose']);
};

/**
 * Work pages need a chosen organisation (REQ-001 BR-10, AC-10) and an active membership: an inactive
 * member is sent to the inactive notice (REQ-002 BR-17, S1).
 */
export const organizationGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (!session.isLoggedIn()) return router.createUrlTree(['/login']);
  const org = session.organization();
  if (!org) return router.createUrlTree(['/organizations/choose']);
  return org.status === 'ACTIVE' ? true : router.createUrlTree(['/inactive']);
};

/** The inactive notice is only for an inactive membership. */
export const inactiveGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const org = session.organization();
  if (!org) return router.createUrlTree([session.isLoggedIn() ? '/organizations/choose' : '/login']);
  return org.status === 'INACTIVE' ? true : router.createUrlTree(['/status']);
};
