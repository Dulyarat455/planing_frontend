import { Routes } from '@angular/router';
import { PlanningBoardComponent } from './planning-board/planning-board.component';
import { ReportComponent } from './report/report.component';
import { SignInComponent } from './sign-in/sign-in.component';
import { SignUpComponent } from './sign-up/sign-up.component';
import { MachineComponent } from './machine/machine.component';
import { DieComponent } from './die/die.component';
import { ConfirmDieComponent } from './confirm-die/confirm-die.component';
import { reportAuthGuard } from './services/report-auth.guard';



export const routes: Routes = [
  {
    path: '',
    component: PlanningBoardComponent,
  },
  {
    path: 'planning',
    component: PlanningBoardComponent,
  },
  {
    path: 'report',
    component: ReportComponent,
    canActivate: [reportAuthGuard],
  },
  {
    path: 'signIn',
    component: SignInComponent,
  },
  {
    path: 'signUp',
    component: SignUpComponent,
  },
  {
    path: 'machine',
    component: MachineComponent,
  },
  {
    path: 'die',
    component: DieComponent,
  },
  {
    path: 'confirm-die',
    component: ConfirmDieComponent,
  },
  
  {
    path: '**',
    redirectTo: '',
  },
];
