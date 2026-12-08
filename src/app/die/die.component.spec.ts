import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import Swal from 'sweetalert2';
import config from '../../config';
import { AppComponent } from '../app.component';
import { routes } from '../app.routes';
import { PlanningAuthService } from '../services/planning-auth.service';

describe('Die management', () => {
  const dieListUrl = config.apiServer + '/api/die/list';
  const createUrl = config.apiServer + '/api/die/create';
  const updateUrl = config.apiServer + '/api/die/update';
  const groupListUrl = config.apiServer + '/api/group/list';
  const machineListUrl = config.apiServer + '/api/machine/list';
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
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [] });
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(PlanningAuthService).endPreview();
  });

  async function openForm(button = '.add-button'): Promise<HTMLDialogElement> {
    page.querySelector<HTMLButtonElement>(`app-die ${button}`)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return page.querySelector<HTMLDialogElement>('app-die dialog')!;
  }

  function loadOptions(): void {
    http.expectOne({ method: 'GET', url: groupListUrl }).flush({ results: [
      { id: 4, name: 'Finishing' }, { id: 5, name: 'Lamination' },
    ] });
    http.expectOne({ method: 'GET', url: machineListUrl }).flush({ results: [
      { id: 9, name: 'A10' }, { id: 12, name: 'A11' }, { id: 13, name: 'B12' },
    ] });
    fixture.detectChanges();
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function key(input: HTMLInputElement, keyName: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    return event;
  }

  async function submitDie(name: string): Promise<void> {
    const dialog = await openForm();
    loadOptions();
    type(dialog.querySelector<HTMLInputElement>('#die-name')!, name);
    const group = dialog.querySelector<HTMLInputElement>('#die-group')!;
    type(group, 'Finishing');
    key(group, 'Enter');
    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    type(machine, 'A11');
    key(machine, 'Enter');
    type(dialog.querySelector<HTMLInputElement>('#die-target')!, '100');
    fixture.detectChanges();
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  }

  function closeAlert(): void {
    Swal.getPopup()?.style.setProperty('animation', 'none');
    Swal.close();
  }

  function showDies(results: object[]): void {
    page.querySelector<HTMLButtonElement>('app-die .list-header button')!.click();
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results });
    fixture.detectChanges();
  }

  it('shows the mapped Groups and Machines in order and handles dies without mappings', () => {
    page.querySelector<HTMLButtonElement>('app-die .list-header button')!.click();
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [
      {
        id: 20, name: 'DIE-23', status: 'use',
        MapDieMachineGroup: [
          { target: 1200, Group: { id: 4, name: 'Finishing' }, Machine: { id: 9, name: 'A10' } },
          { target: 0, Group: { id: 5, name: 'Lamination' }, Machine: { id: 12, name: 'A11' } },
        ],
      },
      { id: 21, name: 'DIE-24', status: 'use', MapDieMachineGroup: [] },
      { id: 22, name: 'DIE-25', status: 'use' },
    ] });
    fixture.detectChanges();

    const headers = page.querySelectorAll('app-die table th');
    expect(Array.from(headers, header => header.textContent?.trim()).slice(2, 5)).toEqual(['Group', 'Machine', 'Target']);
    const rows = page.querySelectorAll<HTMLTableRowElement>('app-die tbody tr');
    expect(Array.from(rows, row => [row.cells[2].textContent?.trim(), row.cells[3].textContent?.trim(), row.cells[4].textContent?.trim()])).toEqual([
      ['Finishing, Lamination', 'A10, A11', '1,200, 0'],
      ['—', '—', '—'],
      ['—', '—', '—'],
    ]);
  });

  it('filters the table by name and mapped pairs and clears the filters without reloading', async () => {
    const finishing = { id: 4, name: 'Finishing' };
    const lamination = { id: 5, name: 'Lamination' };
    const a10 = { id: 9, name: 'A10' };
    const a11 = { id: 12, name: 'A11' };
    showDies([
      { id: 20, name: 'DIE-23', MapDieMachineGroup: [
        { Group: finishing, Machine: a10 }, { Group: lamination, Machine: a11 },
      ] },
      { id: 21, name: 'DIE-24', MapDieMachineGroup: [{ Group: lamination, Machine: a10 }] },
      { id: 22, name: 'Spare die', MapDieMachineGroup: [] },
      { id: 23, name: 'DIE-25' },
    ]);

    const filters = page.querySelector('app-die .die-filters')!;
    const search = filters.querySelector<HTMLInputElement>('input')!;
    const [group, machine] = Array.from(filters.querySelectorAll('select'));
    const clear = filters.querySelector<HTMLButtonElement>('button')!;
    const shownNames = () => Array.from(page.querySelectorAll('app-die tbody td:nth-child(2)'), cell =>
      cell.textContent?.trim());
    const choose = (select: HTMLSelectElement, index: number) => {
      select.selectedIndex = index;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
    };

    expect(Array.from(group.options, option => option.text)).toEqual(['ทุก Group', 'Finishing', 'Lamination']);
    expect(Array.from(machine.options, option => option.text)).toEqual(['ทุก Machine', 'A10', 'A11']);
    expect(clear.disabled).toBeTrue();

    type(search, '  dIe-2  ');
    fixture.detectChanges();
    expect(shownNames()).toEqual(['DIE-23', 'DIE-24', 'DIE-25']);
    choose(group, 2);
    expect(shownNames()).toEqual(['DIE-23', 'DIE-24']);
    choose(machine, 1);
    expect(shownNames()).toEqual(['DIE-24']);
    expect(page.querySelector('app-die .list-header p')?.textContent).toContain('แสดง 1 จาก 4 รายการ');

    type(search, 'DIE-23');
    fixture.detectChanges();
    expect(page.querySelector('app-die .empty-state')?.textContent).toContain('ไม่พบแม่พิมพ์ตามตัวกรอง');

    clear.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(search.value).toBe('');
    expect(group.selectedIndex).toBe(0);
    expect(machine.selectedIndex).toBe(0);
    expect(shownNames()).toEqual(['DIE-23', 'DIE-24', 'Spare die', 'DIE-25']);
    expect(clear.disabled).toBeTrue();
    http.expectNone(() => true);
  });

  it('prefills the edit form and updates the name and existing mapping', async () => {
    const original = { id: 20, name: 'DIE-23', status: 'use', MapDieMachineGroup: [
      { id: 31, target: 800, Group: { id: 4, name: 'Finishing' }, Machine: { id: 9, name: 'A10' } },
    ] };
    showDies([original]);
    const dialog = await openForm('.edit-button');
    loadOptions();

    const name = dialog.querySelector<HTMLInputElement>('#die-name')!;
    const group = dialog.querySelector<HTMLInputElement>('#die-group')!;
    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    const target = dialog.querySelector<HTMLInputElement>('#die-target')!;
    expect(dialog.querySelector('h2')?.textContent).toContain('แก้ไขแม่พิมพ์');
    expect(name.value).toBe('DIE-23');
    expect(group.value).toBe('Finishing');
    expect(machine.value).toBe('A10');
    expect(target.value).toBe('800');

    type(name, '  DIE-24  ');
    type(group, 'lamina');
    key(group, 'Enter');
    type(machine, 'b12');
    key(machine, 'Enter');
    type(target, '1200');
    fixture.detectChanges();
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const update = http.expectOne({ method: 'POST', url: updateUrl });
    expect(update.request.body).toEqual({ dieId: 20, name: 'DIE-24', groupId: 5, machineId: 13, target: 1200, mappingId: 31 });
    http.expectNone(createUrl);
    update.flush({ message: 'update_die_success' });
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [{
      ...original, name: 'DIE-24', MapDieMachineGroup: [
        { id: 31, target: 1200, Group: { id: 5, name: 'Lamination' }, Machine: { id: 13, name: 'B12' } },
      ],
    }] });
    fixture.detectChanges();

    expect(dialog.open).toBeFalse();
    const cells = page.querySelectorAll('app-die tbody td');
    expect(Array.from(cells, cell => cell.textContent?.trim()).slice(1, 5)).toEqual(['DIE-24', 'Lamination', 'B12', '1,200']);
    expect(Swal.getTitle()?.textContent).toBe('แก้ไขแม่พิมพ์เรียบร้อยแล้ว');
    closeAlert();
  });

  it('requires choosing a mapping and verifies that particular pair after an ambiguous update', async () => {
    const first = { id: 31, target: 100, Group: { id: 4, name: 'Finishing' }, Machine: { id: 9, name: 'A10' } };
    const second = { id: 32, target: 200, Group: { id: 5, name: 'Lamination' }, Machine: { id: 12, name: 'A11' } };
    const die = { id: 20, name: 'DIE-23', status: 'use', MapDieMachineGroup: [first, second] };
    showDies([die]);
    const dialog = await openForm('.edit-button');
    loadOptions();

    const submit = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const select = dialog.querySelector<HTMLSelectElement>('#die-mapping')!;
    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    const target = dialog.querySelector<HTMLInputElement>('#die-target')!;
    expect(submit.disabled).toBeTrue();
    expect(machine.disabled).toBeTrue();
    expect(target.disabled).toBeTrue();
    select.selectedIndex = 2;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(machine.value).toBe('A11');
    expect(target.value).toBe('200');

    type(machine, 'A10');
    key(machine, 'Enter');
    type(target, '250');
    fixture.detectChanges();
    submit.click();
    const update = http.expectOne({ method: 'POST', url: updateUrl });
    expect(update.request.body).toEqual({ dieId: 20, name: 'DIE-23', groupId: 5, machineId: 9, target: 250, mappingId: 32 });
    update.flush({ error: 'response failed' }, { status: 500, statusText: 'Internal Server Error' });
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [{
      ...die, MapDieMachineGroup: [{ ...first, Group: second.Group }, second],
    }] });
    fixture.detectChanges();
    expect(Swal.getTitle()?.textContent).toBe('ยังยืนยันผลการบันทึกไม่ได้');
    http.expectNone(updateUrl);
    closeAlert();
  });

  it('updates a die without an existing mapping using the newly selected pair', async () => {
    const die = { id: 20, name: 'DIE-23', status: 'use', MapDieMachineGroup: [] };
    showDies([die]);
    const dialog = await openForm('.edit-button');
    loadOptions();

    const group = dialog.querySelector<HTMLInputElement>('#die-group')!;
    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    expect(group.value).toBe('');
    expect(machine.value).toBe('');
    type(group, 'Finishing');
    key(group, 'Enter');
    type(machine, 'A10');
    key(machine, 'Enter');
    type(dialog.querySelector<HTMLInputElement>('#die-target')!, '0');
    fixture.detectChanges();
    dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const update = http.expectOne({ method: 'POST', url: updateUrl });
    expect(update.request.body).toEqual({ dieId: 20, name: 'DIE-23', groupId: 4, machineId: 9, target: 0 });
    update.flush({ message: 'update_die_success' });
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [{
      ...die, MapDieMachineGroup: [{ id: 31, target: 0, Group: { id: 4, name: 'Finishing' }, Machine: { id: 9, name: 'A10' } }],
    }] });
    fixture.detectChanges();
    expect(page.querySelector('app-die tbody')?.textContent).toContain('Finishing');
    expect(page.querySelector('app-die tbody tr td:nth-child(5)')?.textContent?.trim()).toBe('0');
    closeAlert();
  });

  it('filters both lists, saves the chosen IDs and refreshes the table', async () => {
    const dialog = await openForm();
    loadOptions();

    type(dialog.querySelector<HTMLInputElement>('#die-name')!, '  DIE-23  ');
    const group = dialog.querySelector<HTMLInputElement>('#die-group')!;
    group.focus();
    type(group, 'IsH');
    fixture.detectChanges();
    const groupOptions = dialog.querySelectorAll<HTMLElement>('#die-group-options [role="option"]');
    expect(Array.from(groupOptions, option => option.textContent?.trim())).toEqual(['Finishing']);
    groupOptions[0].click();
    expect(group.value).toBe('Finishing');

    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    machine.focus();
    type(machine, 'a1');
    fixture.detectChanges();
    const machineOptions = dialog.querySelectorAll('#die-machine-options [role="option"]');
    expect(Array.from(machineOptions, option => option.textContent?.trim())).toEqual(['A10', 'A11']);
    key(machine, 'ArrowDown');
    key(machine, 'ArrowDown');
    key(machine, 'Enter');
    fixture.detectChanges();
    expect(machine.value).toBe('A11');
    expect(dialog.querySelector('#die-machine-options')).toBeNull();
    http.expectNone(createUrl);

    const target = dialog.querySelector<HTMLInputElement>('#die-target')!;
    const submit = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submit.disabled).toBeTrue();
    type(target, '-1');
    fixture.detectChanges();
    expect(submit.disabled).toBeTrue();
    type(target, '500');
    fixture.detectChanges();
    expect(submit.disabled).toBeFalse();
    submit.click();
    const create = http.expectOne({ method: 'POST', url: createUrl });
    expect(create.request.body).toEqual({ name: 'DIE-23', groupId: 4, machineId: 12, target: 500 });
    const die = { id: 20, name: 'DIE-23', status: 'use' };
    create.flush({ message: 'create_die_success', data: { die } });
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [{ ...die, MapDieMachineGroup: [
      { id: 31, target: 500, Group: { id: 4, name: 'Finishing' }, Machine: { id: 12, name: 'A11' } },
    ] }] });
    fixture.detectChanges();

    expect(dialog.open).toBeFalse();
    expect(page.querySelector('app-die tbody')?.textContent).toContain('DIE-23');
    expect(page.querySelector('app-die tbody tr td:nth-child(5)')?.textContent?.trim()).toBe('500');
    expect(Swal.getTitle()?.textContent).toBe('เพิ่มแม่พิมพ์เรียบร้อยแล้ว');
    closeAlert();
  });

  it('confirms the die is listed after an ambiguous create response without posting again', async () => {
    await submitDie('Die1');
    http.expectOne({ method: 'POST', url: createUrl }).flush({ error: 'response failed' }, {
      status: 500, statusText: 'Internal Server Error',
    });
    const list = http.expectOne({ method: 'GET', url: dieListUrl });
    fixture.detectChanges();
    expect(page.querySelector('app-die .notice.warning')?.textContent).toContain('กำลังตรวจสอบ');

    list.flush({ results: [{ id: 21, name: 'Die1', status: 'use' }] });
    fixture.detectChanges();
    expect(Swal.getTitle()?.textContent).toBe('พบแม่พิมพ์ในรายการแล้ว');
    expect(Swal.getIcon()?.classList).toContain('swal2-success');
    expect(page.querySelector('app-die tbody')?.textContent).toContain('Die1');
    http.expectNone(createUrl);
    closeAlert();
  });

  it('warns when the list cannot verify an ambiguous create response', async () => {
    page.querySelector<HTMLButtonElement>('app-die .list-header button')!.click();
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ results: [{ id: 21, name: 'Die1', status: 'use' }] });
    fixture.detectChanges();

    await submitDie('Die1');
    http.expectOne({ method: 'POST', url: createUrl }).error(new ProgressEvent('error'));
    http.expectOne({ method: 'GET', url: dieListUrl }).flush({ error: 'unavailable' }, {
      status: 503, statusText: 'Service Unavailable',
    });
    fixture.detectChanges();
    expect(Swal.getTitle()?.textContent).toBe('ยังยืนยันผลการบันทึกไม่ได้');
    expect(Swal.getHtmlContainer()?.textContent).toContain('โหลดรายการเพื่อตรวจสอบไม่สำเร็จ');
    http.expectNone(createUrl);
    closeAlert();
  });

  it('clears unmatched text on blur and on Enter and prevents saving it', async () => {
    const dialog = await openForm();
    loadOptions();
    type(dialog.querySelector<HTMLInputElement>('#die-name')!, 'DIE-24');

    const group = dialog.querySelector<HTMLInputElement>('#die-group')!;
    group.focus();
    type(group, 'lamina');
    key(group, 'Enter');
    fixture.detectChanges();
    expect(group.value).toBe('Lamination');

    group.focus();
    type(group, 'missing group');
    fixture.detectChanges();
    expect(dialog.querySelector('#die-group-options')).toBeNull();
    group.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(group.value).toBe('');

    const machine = dialog.querySelector<HTMLInputElement>('#die-machine')!;
    machine.focus();
    type(machine, 'missing machine');
    expect(key(machine, 'Enter').defaultPrevented).toBeTrue();
    fixture.detectChanges();
    expect(machine.value).toBe('');
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    http.expectNone(createUrl);
  });

  it('keeps saving disabled when an option request fails and supports retrying', async () => {
    const dialog = await openForm();
    const groups = http.expectOne(groupListUrl);
    http.expectOne(machineListUrl).flush({ results: [{ id: 5, name: 'A05' }] });
    groups.flush({ error: 'unavailable' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('โหลดรายการ');
    expect(dialog.querySelector<HTMLInputElement>('#die-group')!.disabled).toBeTrue();
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    dialog.querySelector<HTMLButtonElement>('form > .secondary-button')!.click();
    loadOptions();
    expect(dialog.querySelector<HTMLInputElement>('#die-group')!.disabled).toBeFalse();
    expect(dialog.querySelector<HTMLInputElement>('#die-machine')!.disabled).toBeFalse();
  });
});
