import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import Swal from 'sweetalert2';
import config from '../../config';
import { AppComponent } from '../app.component';
import { routes } from '../app.routes';
import { PlanningAuthService } from '../services/planning-auth.service';

describe('Machine management', () => {
  const listUrl = config.apiServer + '/api/machine/list';
  const createUrl = config.apiServer + '/api/machine/create';
  let fixture: ComponentFixture<AppComponent>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    TestBed.inject(PlanningAuthService).endPreview();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AppComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    if (Swal.isVisible()) {
      // Remove the popup before Angular destroys the dialog fixture.
      Swal.update({ hideClass: { popup: '' } });
      Swal.close();
    }
    http.verify();
    TestBed.inject(PlanningAuthService).endPreview();
  });

  async function openFromSidebar(results: { id: number; name: string; status: string }[] = []): Promise<void> {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'admin-token', name: 'ผู้ดูแล', empNo: 'ADMIN1', role: 'Admin',
      groupName: 'Planning', sectionName: 'Press',
    });
    fixture.detectChanges();
    page.querySelector<HTMLAnchorElement>('app-sidebar a[href="/machine"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/machine');
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results });
    fixture.detectChanges();
  }

  async function openCreateForm(name: string): Promise<HTMLDialogElement> {
    page.querySelector<HTMLButtonElement>('app-machine .add-button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const dialog = page.querySelector<HTMLDialogElement>('app-machine dialog')!;
    expect(dialog.open).toBeTrue();
    const input = dialog.querySelector('input')!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return dialog;
  }

  it('requires an Admin session on direct navigation', async () => {
    expect(page.querySelector('app-sidebar a[href="/machine"]')).toBeNull();
    await TestBed.inject(Router).navigateByUrl('/machine');
    fixture.detectChanges();
    expect(page.querySelector('app-machine .access-card')?.textContent).toContain('Admin');
    http.expectNone(listUrl);
  });

  it('shows ten machine rows and keeps the header visible while scrolling to the eleventh', async () => {
    const results = Array.from({ length: 11 }, (_, index) => ({
      id: index + 1, name: `A${index + 1}`, status: 'use',
    }));
    await openFromSidebar(results.slice(0, 10));

    const scroll = page.querySelector<HTMLElement>('app-machine .table-scroll')!;
    expect(scroll.scrollHeight).toBe(scroll.clientHeight);

    page.querySelector<HTMLButtonElement>('app-machine .list-header button')!.click();
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results });
    fixture.detectChanges();

    const rows = scroll.querySelectorAll('tbody tr');
    const header = scroll.querySelector('th')!;
    const viewport = scroll.getBoundingClientRect();
    expect(rows[9].getBoundingClientRect().bottom).toBeCloseTo(viewport.bottom);
    expect(rows[10].getBoundingClientRect().top).toBeCloseTo(viewport.bottom);

    scroll.scrollTop = scroll.scrollHeight;
    expect(scroll.scrollTop).toBeGreaterThan(0);
    expect(header.getBoundingClientRect().top).toBeCloseTo(viewport.top);
    expect(rows[10].getBoundingClientRect().bottom).toBeCloseTo(viewport.bottom);
  });

  it('adds a machine from the sidebar page and reloads the table', async () => {
    await openFromSidebar();
    expect(page.querySelector('app-sidebar a[href="/machine"]')?.getAttribute('aria-current')).toBe('page');
    expect(page.querySelector('app-machine tbody')?.textContent).toContain('ยังไม่มีเครื่องจักรในรายการ');

    const dialog = await openCreateForm('  A06  ');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const create = http.expectOne({ method: 'POST', url: createUrl });
    expect(create.request.body).toEqual({ name: 'A06' });
    const machine = { id: 1, name: 'A06', status: 'use' };
    create.flush({ message: 'add_machine_success', data: machine });
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: [machine] });
    fixture.detectChanges();

    expect(dialog.open).toBeFalse();
    expect(Swal.getTitle()?.textContent).toBe('เพิ่มเครื่องจักรเรียบร้อยแล้ว');
    expect(Swal.getIcon()?.classList).toContain('swal2-success');
    expect(page.querySelector('app-machine .notice')?.textContent).toContain('เพิ่มเครื่องจักร');
    expect(page.querySelector('app-machine tbody')?.textContent).toContain('A06');
    expect(page.querySelector('app-machine tbody')?.textContent).toContain('ใช้งาน');
  });

  it('refreshes the list and reports an uncertain result when the create response fails', async () => {
    await openFromSidebar();
    const dialog = await openCreateForm('A07');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http.expectOne({ method: 'POST', url: createUrl }).flush({ error: 'group is not defined' }, {
      status: 500, statusText: 'Internal Server Error',
    });
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: [{ id: 2, name: 'A07', status: 'use' }] });
    fixture.detectChanges();

    expect(dialog.open).toBeFalse();
    expect(Swal.getTitle()?.textContent).toBe('ยังยืนยันผลการบันทึกไม่ได้');
    expect(Swal.getIcon()?.classList).toContain('swal2-warning');
    expect(page.querySelector('app-machine .notice.warning')?.textContent).toContain('กรุณาตรวจสอบรายการ');
    expect(page.querySelector('app-machine tbody')?.textContent).toContain('A07');
  });

  it('shows the duplicate-name warning inside the open form', async () => {
    await openFromSidebar();
    const dialog = await openCreateForm('A06');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http.expectOne({ method: 'POST', url: createUrl }).flush({ message: 'machine_name_already' }, {
      status: 400, statusText: 'Bad Request',
    });
    fixture.detectChanges();

    expect(dialog.open).toBeTrue();
    expect(dialog.contains(Swal.getContainer())).toBeTrue();
    expect(Swal.getHtmlContainer()?.textContent).toContain('มีเครื่องจักรชื่อนี้อยู่แล้ว');
    expect(dialog.querySelector('input')?.value).toBe('A06');
    http.expectNone(listUrl);
  });
});
