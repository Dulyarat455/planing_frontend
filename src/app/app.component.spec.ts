import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppComponent } from './app.component';
import { routes } from './app.routes';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import config from '../config';
import { PlanningAuthService } from './services/planning-auth.service';

describe('AppComponent layout', () => {
  beforeEach(async () => {
    localStorage.removeItem('planning_token');
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => TestBed.inject(PlanningAuthService).endPreview());

  it('shows the sidebar on Planning without a session', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-navbar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-sidebar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });

  it('shows the sidebar when a Planning session exists', () => {
    localStorage.setItem('planning_token', 'mock-session');
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });

  it('opens and closes the desktop sidebar from the navbar', () => {
    spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.sidebar-toggle') as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('true');

    button.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar').classList).toContain('desktop-collapsed');
    expect(button.getAttribute('aria-expanded')).toBe('false');

    button.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar').classList).not.toContain('desktop-collapsed');
  });

  it('closes the mobile sidebar on navigation and Escape', () => {
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.sidebar-toggle') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar').classList).toContain('mobile-open');

    (fixture.nativeElement.querySelector('app-sidebar .brand') as HTMLAnchorElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar').classList).not.toContain('mobile-open');

    button.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar').classList).not.toContain('mobile-open');
  });

  it('loads PlanningBoardComponent from /planning', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/planning');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-planning-board')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Planning for Lamination');
  });

  it('loads ReportComponent from /report', async () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'report-session', name: 'Reporter', empNo: 'REPORT1', role: 'User',
      groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/report');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-report')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Machine Change Report');
  });

  it('hides Report navigation and redirects a guest who opens /report directly', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.main-nav a[href="/report"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-sidebar a[href="/report"]')).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/report');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/planning');
    expect(fixture.nativeElement.querySelector('app-report')).toBeNull();
  });

  it('loads SignInComponent from /signIn', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/signIn');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sign-in')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeNull();
    expect(fixture.nativeElement.querySelector('#signin-title')?.textContent).toContain('เข้าสู่ระบบ');
  });

  it('opens user management from the admin sidebar and keeps the link active', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar a[href="/signUp"]')).toBeNull();

    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'admin-token', name: 'ผู้ดูแล', empNo: 'ADMIN1', role: 'Admin',
      groupName: 'Planning', sectionName: 'Press',
    });
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('app-sidebar a[href="/signUp"]') as HTMLAnchorElement;
    expect(link.textContent).toContain('จัดการผู้ใช้งาน');
    link.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne({ method: 'POST', url: config.apiServer + '/api/user/list' }).flush({ results: [] });
    http.verify();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/signUp');
    expect(fixture.nativeElement.querySelector('app-sign-up')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-sidebar a[href="/signUp"]')?.getAttribute('aria-current')).toBe('page');
  });
});
