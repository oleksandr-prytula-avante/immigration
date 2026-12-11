import type { Routes } from '@angular/router';
import { DashboardPageComponent } from './features/dashboard/dashboard-page.component';

export const routes: Routes = [
  {
    path: '',
    component: DashboardPageComponent,
    title: 'Панель исследования иммиграции',
  },
  { path: '**', redirectTo: '' },
];
