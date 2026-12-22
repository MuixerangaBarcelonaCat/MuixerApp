import { Route } from '@angular/router';

export const statisticsRoutes: Route[] = [
  {
    path: '',
    loadComponent: () =>
      import('./components/statistics-page.component').then((m) => m.StatisticsPageComponent),
  },
];
