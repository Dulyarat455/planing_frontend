import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';
import { SignUpComponent } from './sign-up.component';

describe('SignUpComponent', () => {
  beforeEach(async () => {
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
    await TestBed.configureTestingModule({
      imports: [SignUpComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => {
    if (Swal.isVisible()) Swal.close();
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
  });

  function adminLogin(): void {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'admin-token', name: 'ผู้ดูแล', empNo: 'ADMIN1', role: 'Admin',
      groupName: 'Planning', sectionName: 'Press',
    });
  }

  it('does not request or create users for a visitor', () => {
    const fixture = TestBed.createComponent(SignUpComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.openForm();
    component.createUser();
    expect(component.showForm).toBeFalse();
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it('loads membership options with no existing users and creates an account with the chosen IDs', async () => {
    adminLogin();
    const fixture = TestBed.createComponent(SignUpComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const initialList = http.expectOne(config.apiServer + '/api/user/list');
    expect(initialList.request.method).toBe('POST');
    initialList.flush({ results: [] });

    const component = fixture.componentInstance;
    component.openForm();
    const groups = http.expectOne({ method: 'GET', url: config.apiServer + '/api/group/list' });
    const sections = http.expectOne({ method: 'GET', url: config.apiServer + '/api/section/list' });
    groups.flush({ results: [{ id: 2, name: 'Planning', status: 'use' }] });
    sections.flush({ results: [{ id: 3, name: 'Press', status: 'use' }] });
    component.name = 'สมชาย';
    component.empNo = 'LC115';
    component.password = component.confirmPassword = 'password';
    component.rfId = '1234567890';
    fixture.detectChanges();
    await fixture.whenStable();

    const groupSelect = fixture.nativeElement.querySelector('select[name="groupId"]') as HTMLSelectElement;
    const sectionSelect = fixture.nativeElement.querySelector('select[name="sectionId"]') as HTMLSelectElement;
    expect(groupSelect.options[1].text).toBe('Planning');
    expect(sectionSelect.options[1].text).toBe('Press');
    groupSelect.selectedIndex = sectionSelect.selectedIndex = 1;
    groupSelect.dispatchEvent(new Event('change'));
    sectionSelect.dispatchEvent(new Event('change'));

    component.createUser();
    const create = http.expectOne(config.apiServer + '/api/user/create');
    expect(create.request.body).toEqual({
      name: 'สมชาย', empNo: 'LC115', password: 'password', rfId: '1234567890',
      role: 'User', groupId: 2, sectionId: 3,
    });
    create.flush({ message: 'create_user_success' });
    expect(component.showForm).toBeFalse();
    expect(Swal.getTitle()?.textContent).toBe('เพิ่มผู้ใช้เรียบร้อยแล้ว');
    expect(Swal.getIcon()?.classList).toContain('swal2-success');
    Swal.clickConfirm();
    await fixture.whenStable();
    http.expectOne(config.apiServer + '/api/user/list').flush({ results: [{
      id: 1, name: 'สมชาย', empNo: 'LC115', rfId: '1234567890',
      role: 'User', status: 'use', groupId: 2, groupName: 'Planning',
      sectionId: 3, sectionName: 'Press',
    }] });
    expect(component.filteredUsers.length).toBe(1);
    component.keyword = 'LC115';
    expect(component.filteredUsers.length).toBe(1);
    component.groupFilter = '2';
    component.sectionFilter = '3';
    expect(component.filteredUsers.length).toBe(1);
    component.sectionFilter = '4';
    expect(component.filteredUsers.length).toBe(0);
    component.resetFilters();
    expect(component.filteredUsers.length).toBe(1);
    component.openDetail(component.users[0]);
    expect(component.selectedUser?.empNo).toBe('LC115');
    fixture.detectChanges();
    const detailValues = fixture.nativeElement.querySelectorAll('.detail-grid dd') as NodeListOf<HTMLElement>;
    expect(Array.from(detailValues).slice(-2).map(value => value.textContent?.trim())).toEqual(['Planning', 'Press']);
    component.closeDetail();
    expect(component.selectedUser).toBeNull();
  });

  it('blocks account creation when membership options fail and allows retrying from the popup', async () => {
    adminLogin();
    const fixture = TestBed.createComponent(SignUpComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(config.apiServer + '/api/user/list').flush({ results: [] });

    fixture.componentInstance.openForm();
    const groups = http.expectOne(config.apiServer + '/api/group/list');
    http.expectOne(config.apiServer + '/api/section/list').flush({ results: [{ id: 3, name: 'Press' }] });
    groups.flush({ error: 'unavailable' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const popup = fixture.nativeElement.querySelector('.form-dialog') as HTMLElement;
    const backdrop = popup.parentElement!;
    expect(Swal.getTitle()?.textContent).toBe('โหลดรายการ Group และ Section ไม่สำเร็จ');
    expect(Swal.getHtmlContainer()?.textContent).toBe('unavailable');
    expect(Number(getComputedStyle(Swal.getContainer()!).zIndex)).toBeGreaterThan(Number(getComputedStyle(backdrop).zIndex));
    expect(popup.querySelector('[role="alert"]')?.textContent).toContain('โหลดรายการ Group และ Section ไม่สำเร็จ');
    expect(popup.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBeTrue();
    http.expectNone(config.apiServer + '/api/user/create');

    Swal.clickConfirm();
    await fixture.whenStable();
    popup.querySelector<HTMLButtonElement>('.retry-button')!.click();
    http.expectOne(config.apiServer + '/api/group/list').flush({ results: [] });
    http.expectOne(config.apiServer + '/api/section/list').flush({ results: [{ id: 3, name: 'Press' }] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(popup.querySelector('[role="alert"]')).toBeNull();
    expect(popup.querySelector('[role="status"]')?.textContent).toContain('ไม่พบ Group ที่เปิดใช้งาน');
    expect(popup.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBeTrue();
  });

  it('shows the API error when the user list cannot load', () => {
    adminLogin();
    const fixture = TestBed.createComponent(SignUpComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(config.apiServer + '/api/user/list')
      .flush({ error: 'list unavailable' }, { status: 500, statusText: 'Server Error' });

    expect(Swal.getTitle()?.textContent).toBe('โหลดรายชื่อผู้ใช้ไม่สำเร็จ');
    expect(Swal.getHtmlContainer()?.textContent).toBe('list unavailable');
    expect(Swal.getIcon()?.classList).toContain('swal2-error');
  });

  it('shows create API warnings and errors while preserving the form for retry', async () => {
    adminLogin();
    const fixture = TestBed.createComponent(SignUpComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(config.apiServer + '/api/user/list').flush({ results: [] });

    const component = fixture.componentInstance;
    component.openForm();
    http.expectOne(config.apiServer + '/api/group/list').flush({ results: [{ id: 2, name: 'Planning' }] });
    http.expectOne(config.apiServer + '/api/section/list').flush({ results: [{ id: 3, name: 'Press' }] });
    component.name = 'สมชาย';
    component.empNo = 'LC115';
    component.password = component.confirmPassword = 'password';
    component.rfId = '1234567890';
    component.groupId = 2;
    component.sectionId = 3;

    component.createUser();
    http.expectOne(config.apiServer + '/api/user/create')
      .flush({ message: 'User_name_already' }, { status: 400, statusText: 'Bad Request' });
    expect(Swal.getTitle()?.textContent).toBe('เพิ่มผู้ใช้ไม่สำเร็จ');
    expect(Swal.getHtmlContainer()?.textContent).toBe('รหัสพนักงานนี้มีอยู่แล้ว');
    expect(Swal.getIcon()?.classList).toContain('swal2-warning');
    expect(component.showForm).toBeTrue();
    expect(component.empNo).toBe('LC115');
    Swal.clickConfirm();
    await fixture.whenStable();

    component.createUser();
    http.expectOne(config.apiServer + '/api/user/create')
      .flush({ error: 'create unavailable' }, { status: 500, statusText: 'Server Error' });
    expect(Swal.getHtmlContainer()?.textContent).toBe('create unavailable');
    expect(Swal.getIcon()?.classList).toContain('swal2-error');
    expect(component.showForm).toBeTrue();
  });
});
