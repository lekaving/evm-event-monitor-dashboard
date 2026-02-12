import { Routes } from '@angular/router';

/**
 * Application routes configuration.
 * Currently, the dashboard is a single-page application without routing.
 * Add routes here as the application grows (e.g., settings, event details, etc.)
 */
export const routes: Routes = [
  // { path: 'settings', loadComponent: () => import('./components/settings/settings').then(m => m.Settings) },
  // { path: 'event/:txHash', loadComponent: () => import('./components/event-details/event-details').then(m => m.EventDetails) },
  { path: '', redirectTo: '', pathMatch: 'full' },
];
