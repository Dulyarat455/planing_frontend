import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import config from '../../config';
import { SignInComponent } from './sign-in.component';
import { AuthService } from '../services/auth.service';

describe('SignInComponent', () => {
  let component: SignInComponent;
  let fixture: ComponentFixture<SignInComponent>;

  beforeEach(async () => {
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
    await TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SignInComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows only EmpNo and password in the employee sign-in form', () => {
    const form = fixture.nativeElement.querySelector('.signin-form') as HTMLFormElement;
    expect(Array.from(form.querySelectorAll('input')).map(input => input.id))
      .toEqual(['employee-no', 'employee-password']);
    expect(fixture.nativeElement.querySelector('.preview-profile')).toBeNull();
  });

  it('sends employee credentials and stores the server session', () => {
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    component.employeeNo = 'LC115';
    component.password = 'example-password';
    component.signInEmployee();
    const request = TestBed.inject(HttpTestingController).expectOne({
      method: 'POST', url: config.apiServer + '/api/user/signIn',
    });
    expect(request.request.body).toEqual({ empNo: 'LC115', password: 'example-password' });
    expect(localStorage.getItem('planning_token')).toBeNull();
    request.flush({
      token: 'server-token', id: 42, name: 'สมชาย', empNo: 'LC115', role: 'User',
      rfId: '1234567890', status: 'use', groupId: 2, groupName: 'Lamination',
      sectionId: 3, sectionName: 'PD',
    });
    expect(localStorage.getItem('planning_token')).toBe('server-token');
    expect(localStorage.getItem('planning_employee_no')).toBe('LC115');
    expect(localStorage.getItem('planning_userId')).toBe('42');
    expect(localStorage.getItem('planning_empNo')).toBe('LC115');
    expect(localStorage.getItem('planning_groupId')).toBe('2');
    expect(localStorage.getItem('planning_groupName')).toBe('Lamination');
    expect(localStorage.getItem('planning_sectionId')).toBe('3');
    expect(localStorage.getItem('planning_sectionName')).toBe('PD');
    expect(localStorage.getItem('planning_role')).toBe('User');
    expect(JSON.parse(localStorage.getItem('planning_user_v1') || '{}')).toEqual({
      name: 'สมชาย', empNo: 'LC115', group: 'Lamination', section: 'PD', role: 'User',
    });
    expect(component.password).toBe('');
    TestBed.inject(AuthService).logout();
    expect(localStorage.getItem('planning_token')).toBeNull();
    expect(localStorage.getItem('planning_groupId')).toBeNull();
  });

  it('sends RFID scans to the API', () => {
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    component.setMode('rfid');
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('.signin-form') as HTMLFormElement;
    expect(Array.from(form.querySelectorAll('input')).map(input => input.id)).toEqual(['rfid-code']);
    component.rfid = '1234567890';
    component.onRfidInput();
    const request = TestBed.inject(HttpTestingController).expectOne({
      method: 'POST', url: config.apiServer + '/api/user/signInRfId',
    });
    expect(request.request.body).toEqual({ rfId: '1234567890' });
    request.flush({ token: 'rfid-token', name: 'สมชาย', empNo: 'LC115', role: 'User', groupName: 'Lamination', sectionName: 'PD' });
    expect(localStorage.getItem('planning_token')).toBe('rfid-token');
    expect(localStorage.getItem('planning_employee_no')).toBe('LC115');
    expect(component.rfid).toBe('');
  });

  it('shortens Material after the press stroke, then feeds it forward', () => {
    const strip = fixture.nativeElement.querySelector('.steel-strip') as HTMLElement;
    const head = fixture.nativeElement.querySelector('.press-head') as HTMLElement;
    const materialMotion = strip.getAnimations()[0];
    const pressMotion = head.getAnimations()[0];
    expect(materialMotion).toBeDefined();
    expect(pressMotion).toBeDefined();
    materialMotion.pause();
    pressMotion.pause();

    materialMotion.currentTime = 0;
    pressMotion.currentTime = 0;
    const fullWidth = strip.getBoundingClientRect().width;
    const raisedHead = head.getBoundingClientRect().top;

    materialMotion.currentTime = 600;
    pressMotion.currentTime = 600;
    expect(strip.getBoundingClientRect().width).toBeCloseTo(fullWidth, 0);
    expect(head.getBoundingClientRect().top).toBeGreaterThan(raisedHead);

    materialMotion.currentTime = 960;
    pressMotion.currentTime = 960;
    expect(strip.getBoundingClientRect().width).toBeLessThan(fullWidth - 15);
    expect(head.getBoundingClientRect().top).toBeCloseTo(raisedHead, 0);

    materialMotion.currentTime = 1380;
    expect(strip.getBoundingClientRect().width).toBeCloseTo(fullWidth, 0);
  });

  afterEach(() => {
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
  });
});
