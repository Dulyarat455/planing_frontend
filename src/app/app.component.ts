import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { NavbarComponent } from './navbar/navbar.component';
import { SidebarComponent } from './sidebar/sidebar.component';
import { PlanningAuthService } from './services/planning-auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, NavbarComponent, SidebarComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  desktopSidebarOpen = true;
  mobileSidebarOpen = false;

  constructor(
    private readonly auth: PlanningAuthService,
    private readonly router: Router,
    private readonly destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.mobileSidebarOpen = false;
        this.auth.refresh();
      });
  }

  get showSidebar(): boolean {
    return !this.router.url.startsWith('/signIn');
  }

  get sidebarExpanded(): boolean {
    return this.isMobile ? this.mobileSidebarOpen : this.desktopSidebarOpen;
  }

  toggleSidebar(): void {
    if (this.isMobile) {
      this.mobileSidebarOpen = !this.mobileSidebarOpen;
    } else {
      this.desktopSidebarOpen = !this.desktopSidebarOpen;
    }
  }

  closeMobileSidebar(): void {
    this.mobileSidebarOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeMobileSidebar();
  }

  @HostListener('window:resize')
  onResize(): void {
    if (!this.isMobile) this.mobileSidebarOpen = false;
  }

  private get isMobile(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 800px)').matches;
  }

  @HostListener('window:storage')
  refreshAuth(): void {
    this.auth.refresh();
    if (!this.auth.getCurrentUser() && this.router.url.startsWith('/report')) {
      void this.router.navigateByUrl('/planning');
    }
  }
}
