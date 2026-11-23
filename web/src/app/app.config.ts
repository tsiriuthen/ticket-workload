import { type ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';
import { TicketWorkloadPreset } from './core/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    // State lives in signals, so the app runs without zone.js.
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAnimationsAsync(),
    // PrimeNG UI kit with our brand preset; dark mode is off until the app supports it.
    providePrimeNG({ theme: { preset: TicketWorkloadPreset, options: { darkModeSelector: false } } }),
  ],
};
