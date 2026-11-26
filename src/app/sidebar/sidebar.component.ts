import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Observable } from 'rxjs';
import { PlanningAuthService, PlanningUser } from '../services/planning-auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  @Output() navigate = new EventEmitter<void>();
  readonly displayUser$: Observable<PlanningUser | null>;
  readonly isAuthorized$: Observable<boolean>;

  constructor(private readonly auth: PlanningAuthService, private readonly router: Router) {
    this.displayUser$ = auth.currentUser$;
    this.isAuthorized$ = auth.isAuthorized$;
  }

  get isAdmin(): boolean {
    return this.auth.getCurrentUser()?.role?.toLowerCase() === 'admin';
  }

  signOut(): void {
    this.auth.endPreview();
    this.navigate.emit();
    void this.router.navigateByUrl('/signIn');
  }
}
