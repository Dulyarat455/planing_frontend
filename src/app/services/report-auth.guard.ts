import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PlanningAuthService } from './planning-auth.service';

export const reportAuthGuard: CanActivateFn = () =>
  inject(PlanningAuthService).getCurrentUser() ? true : inject(Router).createUrlTree(['/planning']);
