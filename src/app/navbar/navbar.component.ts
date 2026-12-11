import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { PlanningAuthService } from '../services/planning-auth.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css',
})
export class NavbarComponent implements OnInit {
  @Input() sidebarAvailable = false;
  @Input() sidebarExpanded = false;
  @Output() toggleSidebar = new EventEmitter<void>();
  isAuthorized$!: Observable<boolean>;
  readonly today = new Date();

  constructor(private readonly auth: PlanningAuthService, private readonly router: Router) {}

  ngOnInit(): void {
    this.isAuthorized$ = this.auth.isAuthorized$;
  }

  get currentPage(): string {
    if (this.isSignInPage) return 'Sign in';
    if (this.router.url.startsWith('/signUp')) return 'Sign up';
    if (this.router.url.startsWith('/machine')) return 'Machine';
    if (this.router.url.startsWith('/confirm-die')) return 'Confirm Die';
    if (this.router.url.startsWith('/die')) return 'Die';
    return this.isReportPage ? 'Change report' : 'Planning board';
  }

  get isPlanningPage(): boolean {
    return this.router.url === '/' || this.router.url.startsWith('/planning');
  }

  get isReportPage(): boolean {
    return this.router.url.startsWith('/report');
  }

  get isSignInPage(): boolean {
    return this.router.url.startsWith('/signIn');
  }
}
