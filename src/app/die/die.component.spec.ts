import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import Swal from 'sweetalert2';
import config from '../../config';
import { AppComponent } from '../app.component';
import { routes } from '../app.routes';
import { PlanningAuthService } from '../services/planning-auth.service';

describe('Die management panels', () => {
  const api = config.apiServer + '/api/die';
  const dieListUrl = api + '/list';
  const mappingListUrl = api + '/listMapDieMachineGroup';
  const groupListUrl = config.apiServer + '/api/group/list';
  const machineListUrl = config.apiServer + '/api/machine/list';
  const die = { id: 20, name: 'DIE-23', state: 'false', status: 'use' };
  const mapping = {
    id: 31, dieId: 20, groupId: 4, machineId: 9, target: 800,
    Die: { id: 20, name: 'DIE-23' },
    Group: { id: 4, name: 'Finishing' },
    Machine: { id: 9, name: 'A10' },
  };
  let fixture: ComponentFixture<AppComponent>;
  let page: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const auth = TestBed.inject(PlanningAuthService);
    auth.endPreview();
    auth.acceptLogin({
      token: 'admin-token', name: 'ผู้ดูแล', empNo: 'ADMIN1', role: 'Admin',
      groupName: 'Planning', sectionName: 'Press',
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AppComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    page.querySelector<HTMLAnchorElement>('app-sidebar a[href="/die"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/die');
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [die] });
    http.expectOne({ method: 'GET', url: mappingListUrl }).flush({ results: [mapping] });
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    Swal.close();
    TestBed.inject(PlanningAuthService).endPreview();
  });

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
  function choose(input: HTMLInputElement, value: string): void {
    type(input, value);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }
  function mappingPanel(): void {
    page.querySelector<HTMLButtonElement>('#mapping-tab')!.click();
    fixture.detectChanges();
  }
  function loadOptions(): void {
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [die] });
    http.expectOne({ method: 'GET', url: groupListUrl }).flush({ results: [
      { id: 4, name: 'Finishing' }, { id: 5, name: 'Lamination' },
    ] });
    http.expectOne({ method: 'GET', url: machineListUrl }).flush({ results: [
      { id: 9, name: 'A10' }, { id: 12, name: 'A11' },
    ] });
    fixture.detectChanges();
  }
  function openDieForm(edit = false): HTMLDialogElement {
    const selector = edit ? '#die-panel .edit-button' : '#die-panel .panel-actions .save-button';
    page.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
    return page.querySelector<HTMLDialogElement>('#die-form-title')!.closest('dialog')!;
  }
  function openMappingForm(edit = false): HTMLDialogElement {
    mappingPanel();
    const selector = edit ? '#mapping-panel .edit-button' : '#mapping-panel .panel-actions .save-button';
    page.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
    const dialog = page.querySelector<HTMLDialogElement>('#mapping-form-title')!.closest('dialog')!;
    loadOptions();
    return dialog;
  }

  it('shows separate Die and mapping tables, including multiple criteria for one Die', () => {
    expect(page.querySelector('#die-panel tbody')?.textContent).toContain('DIE-23');
    expect(page.querySelector('#die-panel tbody')?.textContent).not.toContain('Finishing');
    mappingPanel();
    expect(page.querySelector('#die-panel')).toBeNull();
    expect(page.querySelector('#mapping-panel tbody')?.textContent).toContain('Finishing');
    page.querySelector<HTMLButtonElement>('#mapping-panel .panel-actions .secondary-button')!.click();
    http.expectOne(mappingListUrl).flush({ results: [
      mapping,
      { ...mapping, id: 32, groupId: 5, machineId: 12, target: 0,
        Group: { id: 5, name: 'Lamination' }, Machine: { id: 12, name: 'A11' } },
    ] });
    fixture.detectChanges();
    const rows = page.querySelectorAll<HTMLTableRowElement>('#mapping-panel tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('800');
    expect(rows[1].textContent).toContain('0');
    expect(rows[1].textContent).toContain('DIE-23');

    type(page.querySelector<HTMLInputElement>('#mapping-panel input[type="search"]')!, 'Lamination');
    expect(page.querySelectorAll('#mapping-panel tbody tr').length).toBe(1);
    expect(page.querySelector('#mapping-panel tbody')?.textContent).toContain('A11');
  });

  it('creates a Die with only its name', () => {
    const dialog = openDieForm();
    type(dialog.querySelector<HTMLInputElement>('#die-name')!, '  DIE-24  ');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne({ method: 'POST', url: api + '/create' });
    expect(request.request.body).toEqual({ name: 'DIE-24' });
    request.flush({ message: 'add_die_success', data: { id: 21, name: 'DIE-24' } });
    http.expectOne(dieListUrl).flush({ results: [die, { id: 21, name: 'DIE-24', state: 'false', status: 'use' }] });
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
    expect(page.querySelector('#die-panel tbody')?.textContent).toContain('DIE-24');
    http.expectNone(mappingListUrl);
  });

  it('updates only the Die name and refreshes mapping names', () => {
    const dialog = openDieForm(true);
    type(dialog.querySelector<HTMLInputElement>('#die-name')!, 'DIE-24');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne({ method: 'POST', url: api + '/update' });
    expect(request.request.body).toEqual({ dieId: 20, name: 'DIE-24' });
    request.flush({ message: 'update_die_success' });
    http.expectOne(dieListUrl).flush({ results: [{ ...die, name: 'DIE-24' }] });
    http.expectOne(mappingListUrl).flush({ results: [{ ...mapping, Die: { id: 20, name: 'DIE-24' } }] });
    fixture.detectChanges();
    mappingPanel();
    expect(page.querySelector('#mapping-panel tbody')?.textContent).toContain('DIE-24');
  });

  it('creates a mapping with a chosen Die, Group, Machine and zero Target', () => {
    const dialog = openMappingForm();
    choose(dialog.querySelector<HTMLInputElement>('#map-die')!, 'DIE-23');
    choose(dialog.querySelector<HTMLInputElement>('#map-group')!, 'Finishing');
    choose(dialog.querySelector<HTMLInputElement>('#map-machine')!, 'A11');
    type(dialog.querySelector<HTMLInputElement>('#map-target')!, '0');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne({ method: 'POST', url: api + '/mapDieMachineGroup' });
    expect(request.request.body).toEqual({ dieId: 20, groupId: 4, machineId: 12, target: 0 });
    request.flush({ message: 'create_mapDieMachineGroup_success' });
    http.expectOne(mappingListUrl).flush({ results: [mapping] });
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
    http.expectNone(api + '/create');
  });

  it('edits one mapping without changing its Die or another mapping', async () => {
    const dialog = openMappingForm(true);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.querySelector('#map-die')).toBeNull();
    expect(dialog.querySelector('.locked-die')?.textContent).toContain('DIE-23');
    expect(dialog.querySelector<HTMLInputElement>('#map-target')?.value).toBe('800');
    choose(dialog.querySelector<HTMLInputElement>('#map-group')!, 'Lamination');
    choose(dialog.querySelector<HTMLInputElement>('#map-machine')!, 'A11');
    type(dialog.querySelector<HTMLInputElement>('#map-target')!, '1200');
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne({ method: 'POST', url: api + '/updateMapDieMachineGroup' });
    expect(request.request.body).toEqual({ mappingId: 31, groupId: 5, machineId: 12, target: 1200 });
    request.flush({ message: 'update_mapDieMachineGroup_success' });
    http.expectOne(mappingListUrl).flush({ results: [
      { ...mapping, groupId: 5, machineId: 12, target: 1200,
        Group: { id: 5, name: 'Lamination' }, Machine: { id: 12, name: 'A11' } },
    ] });
    fixture.detectChanges();
    expect(page.querySelector('#mapping-panel tbody')?.textContent).toContain('1,200');
    http.expectNone(api + '/update');
  });

  it('keeps the mapping form open for a duplicate and does not retry an uncertain save', () => {
    const dialog = openMappingForm(true);
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http.expectOne(api + '/updateMapDieMachineGroup').flush(
      { message: 'map_dieMachineGroup_already' }, { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(dialog.open).toBeTrue();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('มีการจับคู่');

    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    http.expectOne(api + '/updateMapDieMachineGroup').flush(
      { error: 'unavailable' }, { status: 500, statusText: 'Server Error' },
    );
    http.expectOne(mappingListUrl).flush({ results: [mapping] });
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();
    expect(page.querySelector('#mapping-panel .notice')?.textContent).toContain('ยังยืนยัน');
    http.expectNone(api + '/updateMapDieMachineGroup');
  });
});
