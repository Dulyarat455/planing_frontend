import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SidebarComponent } from './sidebar.component';
import { provideRouter } from '@angular/router';
import { Router } from '@angular/router';
import { PlanningAuthService } from '../services/planning-auth.service';
import { provideHttpClient } from '@angular/common/http';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;

  beforeEach(async () => {
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [provideRouter([]), provideHttpClient()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a sign-in link before sign-in', () => {
    const card = fixture.nativeElement.querySelector('.profile-card') as HTMLElement;
    expect(card).toBeNull();
    expect(fixture.nativeElement.querySelector('.signin-link')).not.toBeNull();
  });

  it('shows the signed-in employee and clears the session on Logout', () => {
    const auth = TestBed.inject(PlanningAuthService);
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    auth.acceptLogin({ token: 'server-token', name: 'สมชาย', empNo: 'LC115', groupName: 'Lamination', sectionName: 'PD', role: 'User' });
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.profile-card') as HTMLElement;
    expect(card.textContent).toContain('สมชาย');
    expect(card.textContent).toContain('LC115');
    expect(card.textContent).toContain('Lamination');
    expect(card.textContent).toContain('PD');
    expect(card.textContent).toContain('User');

    (fixture.nativeElement.querySelector('.logout-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(localStorage.getItem('planning_token')).toBeNull();
    expect(localStorage.getItem('planning_employee_no')).toBeNull();
    expect(localStorage.getItem('planning_user_v1')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-card')).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/signIn');
  });

  afterEach(() => {
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
  });
});
