import { Route } from '@angular/router';

export const statisticsRoutes: Route[] = [
  {
    path: 'events/:eventId',
    loadComponent: () =>
      import('./components/event-view/event-statistics-page.component').then((m) => m.EventStatisticsPageComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./components/statistics-page.component').then((m) => m.StatisticsPageComponent),
  },
];
