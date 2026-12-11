import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import config from '../../config';
import { PlanningBoardComponent } from './planning-board.component';
import { MachineChangeLogService } from '../services/machine-change-log.service';
import { PlanningAuthService } from '../services/planning-auth.service';

const imageEndpoint = config.apiServer + '/api/board/fullscreen-image';
const imageListEndpoint = config.apiServer + '/api/board/fullscreen-images';
const machineListEndpoint = config.apiServer + '/api/machine/list';
const dieListEndpoint = config.apiServer + '/api/die/list';
const groupListEndpoint = config.apiServer + '/api/group/list';
const originalImage = { id: 'legacy', name: 'รูปแนบเดิม' };
const uploadedImage = { id: 'new-image', name: 'แผนการผลิต.png' };

// Legacy board data lives only in tests. The application starts with an empty board.
const legacyRows: [string, string, number | null, number | null, string, string, string, string, string][] = [
  ['A6','1917-802 + 2617-751',600,500,'OK','1917-802 + 2617-751','','0.05','running'],
  ['A7','1917-773 + 51824-33-11',600,400,'OK','1917-773 + 51824-33-11','','0.07','running'],
  ['A8','1923-754 + 2617-766',520,400,'OK','1923-754 + 2617-751','','','running'],
  ['A9','1917-802 + 2617-751',600,550,'OK','1917-802 + 2617-751','','0.10','running'],
  ['A10','1923-754 + 2617-766',460,400,'Waiting result Follow up','1923-754 + 2617-751','','','qcSetup'],
  ['A11','1923-737 + 2617-751',460,400,'OK','1923-770','1928-708 + 2617-751','','running'],
  ['A12','1929-701',450,250,'OK','FY4EH','1914-728','0.02','running'],
  ['B10','1914-799',400,400,'OK','2623-738','','','running'],
  ['B11','1917-779',460,400,'OK','1917-779','1914-779','','running'],
  ['B12','1917-773 + 51824-33-11',460,400,'OK','1917-773 + 51824-33-11','','','running'],
  ['B13','1917-773 + 51824-33-11',460,400,'OK','1917-773 + 2617-760','1917-773 + 51824-33-11','','running'],
  ['C9','',null,null,'','','','','noLoad'],
  ['C10','2623-738',600,550,'OK','2623-738','','','running'],
  ['C11','2623-745',400,400,'OK','1917-744','2608-717','0.04','running'],
  ['C12','',null,null,'','','','','noLoad'],
  ['C13','',null,null,'','','','','noLoad'],
];
const legacyPlans = legacyRows.map(([machine, stamping, speed, targetSpeed, qc, standby1, standby2, balance, status]) => ({
  machine, urgent: null, stamping, dieComp: '', speed, targetSpeed, qc, standby1,
  sorting1: standby1 ? 'No Sort' : 'Sort', standby2, sorting2: standby2 ? 'No Sort' : 'Sort',
  standby3: '', standby4: '', standby5: '', balance, dieShotAlarm: null, status, note: '',
}));
const legacyTasks = [
  { id: 1, type: 'request', values: { date: '24/11', machine: 'A12', dieNo: '1923-754 / 2617-745', material: 'Sx 150' } },
  { id: 2, type: 'newDie', values: { dieNo: '1940-9005', partNo: '1940-9004', approve: 'Wait', waitSale: 'Wait' } },
  { id: 3, type: 'newDie', values: { dieNo: '2613-745', partNo: '2613-745', approve: 'Wait', waitSale: 'Wait' } },
];
const legacyMetrics = { targetShot: 6750, outputShot: 4566.1, efficiency: 85.1,
  targetStator: 90, actualStator: 100.1, targetRotor: 270, actualRotor: 224.2 };

function createPngBytes() {
  const canvas = document.createElement('canvas');
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), character => character.charCodeAt(0));
}

describe('PlanningBoardComponent change history', () => {
  beforeEach(() => {
    localStorage.removeItem('lamination-planning-mock-v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_operator_v1');
    localStorage.removeItem('planning_token');
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanningBoardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: legacyPlans, boardMachines: legacyPlans.map(plan => plan.machine),
      tasks: legacyTasks, metrics: legacyMetrics,
    }));
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'board-session', name: 'Board tester', empNo: 'BOARD1', role: 'User',
      groupName: 'Lamination', sectionName: 'PD',
    });
  });
  afterEach(() => {
    const http = TestBed.inject(HttpTestingController);
    http.match(machineListEndpoint).filter(request => !request.cancelled)
      .forEach(request => request.flush({ results: [] }));
    http.match(dieListEndpoint).filter(request => !request.cancelled)
      .forEach(request => request.flush({ results: [] }));
    http.match(groupListEndpoint).filter(request => !request.cancelled)
      .forEach(request => request.flush({ results: [] }));
    http.verify();
    localStorage.removeItem('lamination-planning-mock-v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_operator_v1');
    TestBed.inject(PlanningAuthService).endPreview();
  });

  it('records a Stamping value selected from the board dropdown', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select[aria-label="Stamping เครื่อง A6"]') as HTMLSelectElement;
    expect(select.options[0].value).toBe('');
    expect(select.options[0].textContent?.trim()).toBe('-');
    expect(Array.from(select.options, option => option.value)).toContain('1929-701');
    expect(select.value).toBe('1917-802 + 2617-751');
    select.value = '1929-701';
    select.dispatchEvent(new Event('change'));

    const record = TestBed.inject(MachineChangeLogService).getRecords()[0];
    expect(record.machine).toBe('A6');
    expect(record.field).toBe('Stamping');
    expect(record.previousValue).toBe('1917-802 + 2617-751');
    expect(record.nextValue).toBe('1929-701');
    expect(record.name).toBe('Board tester');
    expect(record.empNo).toBe('BOARD1');
    expect(record.demo).toBeFalse();
    expect(board.plans[0].stamping).toBe('1929-701');
  });

  it('selects and clears Stamping and both Stand By fields in regular and fullscreen views', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const select = (field: string) => fixture.nativeElement.querySelector(`select[aria-label="${field} เครื่อง A6"]`) as HTMLSelectElement;
    const stamping = select('Stamping');
    const standby1 = select('Stand By 1');
    const standby2 = select('Stand By 2');
    expect(standby2.value).toBe('');
    expect(standby2.options[0].disabled).toBeFalse();
    expect(Array.from(standby2.options, option => option.value)).toContain('1914-728');

    stamping.value = '';
    stamping.dispatchEvent(new Event('change'));
    standby1.value = '';
    standby1.dispatchEvent(new Event('change'));
    standby2.value = '1914-728';
    standby2.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect([board.plans[0].stamping,board.plans[0].standby1,board.plans[0].standby2]).toEqual(['','','1914-728']);
    expect([stamping.value,standby1.value,standby2.value]).toEqual(['','','1914-728']);

    board.isBoardFullscreen = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board').classList).toContain('board-expanded');
    expect([select('Stamping').value,select('Stand By 1').value,select('Stand By 2').value]).toEqual(['','','1914-728']);
    standby2.value = '';
    standby2.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(board.plans[0].standby2).toBe('');
    expect(Array.from(standby2.options, option => option.value)).toContain('1914-728');

    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect([saved.plans[0].stamping,saved.plans[0].standby1,saved.plans[0].standby2]).toEqual(['','','']);
    const changes = TestBed.inject(MachineChangeLogService).getRecords().filter(change => !change.demo);
    expect(changes.map(change => [change.field,change.nextValue])).toEqual([
      ['Stand By 2','—'],['Stand By 2','1914-728'],['Stand By 1','—'],['Stamping','—'],
    ]);
  });

  it('reveals Stand By 3 through 5 from the right and keeps their values when hidden', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const toggle = fixture.nativeElement.querySelector('.extra-standby-button') as HTMLButtonElement;
    const table = () => fixture.nativeElement.querySelector('.whiteboard-table') as HTMLTableElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(table().querySelectorAll('thead th').length).toBe(13);

    toggle.click();
    fixture.detectChanges();
    const headers = Array.from(table().querySelectorAll('thead th'), th => th.textContent?.trim());
    expect(headers.slice(-5)).toEqual(['BAL. M/C', 'STAND BY 3', 'STAND BY 4', 'STAND BY 5', 'ลบ']);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const firstRow = table().querySelector('tbody tr') as HTMLTableRowElement;
    expect(firstRow.children.length).toBe(16);
    const standby3 = firstRow.querySelector('select[aria-label="Stand By 3 เครื่อง A6"]') as HTMLSelectElement;
    const standby4 = firstRow.querySelector('select[aria-label="Stand By 4 เครื่อง A6"]') as HTMLSelectElement;
    const standby5 = firstRow.querySelector('select[aria-label="Stand By 5 เครื่อง A6"]') as HTMLSelectElement;
    expect(standby3.options[0].value).toBe('');
    expect(standby4.options[0].textContent?.trim()).toBe('-');
    expect(standby5.options[0].value).toBe('');
    expect(Array.from(standby3.options, option => option.value)).toContain('1929-701');
    standby3.value = '1929-701';
    standby3.dispatchEvent(new Event('change'));
    standby4.value = '1914-728';
    standby4.dispatchEvent(new Event('change'));
    standby5.value = '1923-770';
    standby5.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect([board.plans[0].standby3, board.plans[0].standby4, board.plans[0].standby5]).toEqual(['1929-701', '1914-728', '1923-770']);

    toggle.click();
    fixture.detectChanges();
    expect(table().querySelectorAll('thead th').length).toBe(13);
    toggle.click();
    board.isBoardFullscreen = true;
    fixture.detectChanges();
    const restoredRow = table().querySelector('tbody tr') as HTMLTableRowElement;
    const restoredStandby3 = restoredRow.querySelector('select[aria-label="Stand By 3 เครื่อง A6"]') as HTMLSelectElement;
    const restoredStandby4 = restoredRow.querySelector('select[aria-label="Stand By 4 เครื่อง A6"]') as HTMLSelectElement;
    const restoredStandby5 = restoredRow.querySelector('select[aria-label="Stand By 5 เครื่อง A6"]') as HTMLSelectElement;
    expect([restoredStandby3.value, restoredStandby4.value, restoredStandby5.value]).toEqual(['1929-701', '1914-728', '1923-770']);
    const wrap = table().closest('.table-wrap') as HTMLElement;
    expect(table().getBoundingClientRect().width).toBeLessThanOrEqual(wrap.clientWidth + 1);
    expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth + 1);
    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect([saved.plans[0].standby3, saved.plans[0].standby4, saved.plans[0].standby5]).toEqual(['1929-701', '1914-728', '1923-770']);
    expect(TestBed.inject(MachineChangeLogService).getRecords()[0].field).toBe('Stand By 5');
  });

  it('keeps guest Planning read-only while allowing fullscreen rotation', () => {
    TestBed.inject(PlanningAuthService).endPreview();
    localStorage.removeItem('lamination-planning-mock-v1');
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.heading-actions .btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.task-title .add')).toBeNull();
    expect(Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table .board-cell')).every((button: any) => button.disabled)).toBeTrue();
    expect(Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table select')).every((select: any) => select.disabled)).toBeTrue();

    board.activeCell = { machine: 'A6', field: 'speed' };
    board.cellDraft = '12000';
    board.saveCell();
    board.setUrgency(board.plans[0], '1');
    board.openTask('request');
    board.saveMetrics();
    expect(board.plans).toEqual([]);
    expect(board.editingTask).toBeNull();
    expect(localStorage.getItem('lamination-planning-mock-v1')).toBeNull();
    expect(localStorage.getItem('planning_change_logs_v1')).toBeNull();

    board.toggleBoardFullscreen();
    board.showFullscreenMenu = true;
    fixture.detectChanges();
    expect(board.isBoardFullscreen).toBeTrue();
    expect(fixture.nativeElement.querySelector('.panel-autoplay-settings input')).toBeNull();
    expect(fixture.nativeElement.querySelector('.panel-autoplay-start')).not.toBeNull();
    board.startAutoPlay(new MouseEvent('click'));
    expect(board.isAutoPlaying).toBeTrue();
    board.stopAutoPlay();
  });

  it('shows one Die Shot Alarm column and preserves legacy shot thresholds', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', dieShotAlarm: 12000 }],
    }));
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();

    const headers = Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table thead th')) as HTMLElement[];
    expect(headers.length).toBe(13);
    expect(headers[4].textContent?.trim()).toBe('DIE SHOT ALARM');
    expect(headers[11].textContent?.trim()).toBe('BAL. M/C');
    expect(headers[12].textContent?.trim()).toBe('ลบ');
    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    expect(row.children.length).toBe(13);
    expect(board.plans[0].dieShotAlarm).toBe(12000);
    expect(row.querySelector('button[aria-label^="แก้ไขจำนวน Shot"]')).toBeNull();

    const select = row.querySelector('.die-comp-select') as HTMLSelectElement;
    select.value = 'Over';
    select.dispatchEvent(new Event('change'));
    expect(board.plans[0].dieShotAlarm).toBe(12000);
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].dieShotAlarm).toBe(12000);
  });

  it('selects an unused machine, saves it, and shows a disabled delete placeholder', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne({ method: 'GET', url: machineListEndpoint }).flush({
      results: [{ id: 1, name: 'A6' }, { id: 2, name: 'A7' }, { id: 3, name: 'C14' }],
    });
    fixture.detectChanges();

    const firstRow = () => fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    const machineSelect = firstRow().querySelector('.machine-select') as HTMLSelectElement;
    expect(machineSelect.value).toBe('A6');
    expect(Array.from(machineSelect.options, option => [option.value, option.disabled])).toContain(['A7', true]);
    expect(Array.from(machineSelect.options, option => [option.value, option.disabled])).toContain(['C14', false]);

    machineSelect.value = 'A7';
    machineSelect.dispatchEvent(new Event('change'));
    expect(board.plans[0].machine).toBe('A6');
    machineSelect.value = 'C14';
    machineSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(board.plans[0].machine).toBe('C14');
    expect(new Set(board.plans.map(plan => plan.machine)).size).toBe(16);
    expect(firstRow().querySelector('.machine-select')?.getAttribute('aria-label')).toContain('C14');
    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.boardMachines[0]).toBe('C14');
    expect(saved.plans.find((plan: { machine: string }) => plan.machine === 'A6')).toBeDefined();
    expect(TestBed.inject(MachineChangeLogService).getRecords().find(change => change.field === 'M/C No.')?.nextValue).toBe('C14');

    const deleteButton = firstRow().querySelector('.delete-plan-button') as HTMLButtonElement;
    expect(deleteButton.disabled).toBeTrue();
    deleteButton.click();
    expect(board.plans).toHaveSize(16);

    const restored = TestBed.createComponent(PlanningBoardComponent);
    http.expectOne({ method: 'GET', url: machineListEndpoint }).flush({ results: [{ id: 3, name: 'C14' }] });
    expect(restored.componentInstance.plans[0].machine).toBe('C14');
    expect(restored.componentInstance.plans).toHaveSize(16);
  });

  it('restores saved work when selecting a machine that was previously outside the board', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', stamping: 'A6 work' }, { machine: 'C14', stamping: 'C14 work' }],
      boardMachines: ['A6'],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    board.setMachine(board.plans[0], 'C14');
    expect(board.plans[0].stamping).toBe('C14 work');
    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans.find((plan: { machine: string }) => plan.machine === 'A6').stamping).toBe('A6 work');
    expect(saved.plans.filter((plan: { machine: string }) => plan.machine === 'C14')).toHaveSize(1);
    expect(TestBed.createComponent(PlanningBoardComponent).componentInstance.plans[0].stamping).toBe('C14 work');
  });

  it('shows every column in fullscreen and fits long board values in both views', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const longestJob = board.jobOptions.reduce((longest, job) => job.length > longest.length ? job : longest, '');
    Object.assign(board.plans[0], {
      stamping: longestJob, standby1: longestJob, standby2: longestJob,
      qc: 'Waiting result Follow up', status: 'dieCompleteShot',
    });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;

    for (const fullscreen of [false, true]) {
      board.isBoardFullscreen = fullscreen;
      fixture.detectChanges();
      const table = fixture.nativeElement.querySelector('.whiteboard-table') as HTMLTableElement;
      const headers = Array.from(table.querySelectorAll('thead th')) as HTMLElement[];
      expect(headers.length).toBe(13);
      headers.forEach(header => expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth + 1));
      const qcWidthPercent = headers[6].getBoundingClientRect().width / table.getBoundingClientRect().width * 100;
      expect(qcWidthPercent).toBeGreaterThan(fullscreen ? 8 : 9);
      expect(qcWidthPercent).toBeLessThan(fullscreen ? 10 : 11);

      if (fullscreen) {
        const wrap = table.closest('.table-wrap') as HTMLElement;
        expect(table.getBoundingClientRect().width).toBeLessThanOrEqual(wrap.clientWidth + 1);
        expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth + 1);
      }

      const row = table.querySelector('tbody tr') as HTMLTableRowElement;
      const jobs = Array.from(row.querySelectorAll('.job-select')) as HTMLSelectElement[];
      expect(jobs.length).toBe(3);
      jobs.forEach(select => {
        if (fullscreen) {
          const value = select.nextElementSibling as HTMLElement;
          const text = value.firstElementChild as HTMLElement;
          expect(text.textContent?.trim()).toBe(longestJob);
          expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 1);
          expect(text.scrollHeight).toBeLessThanOrEqual(value.clientHeight + 1);
        } else {
          const style = getComputedStyle(select);
          context.font = style.font;
          const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 12;
          expect(context.measureText(longestJob).width).toBeLessThanOrEqual(available);
        }
      });

      const qcButton = row.children[6].querySelector('.board-cell') as HTMLButtonElement;
      const qcText = qcButton.querySelector('.qc') as HTMLElement;
      expect(qcText.getBoundingClientRect().right).toBeLessThanOrEqual(qcButton.getBoundingClientRect().right - 1);
      if (fullscreen) {
        expect(qcText.scrollHeight).toBeLessThanOrEqual(qcButton.clientHeight + 1);
        expect(qcText.clientHeight).toBeGreaterThan(parseFloat(getComputedStyle(qcText).lineHeight));
      }
    }
  });

  it('edits Actual speed through the number input and updates its color against Target', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const actual = fixture.nativeElement.querySelector('button[aria-label="แก้ไข Speed เครื่อง A6"]') as HTMLButtonElement;

    const saveActual = (value: string) => {
      actual.click();
      fixture.detectChanges();
      tick();
      const editor = fixture.nativeElement.querySelector('.cell-editor') as HTMLElement;
      const input = editor.querySelector('input[type="number"]') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      tick();
      fixture.detectChanges();
      expect(typeof board.cellDraft).toBe('number');
      editor.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();
    };

    saveActual('450');
    expect(board.plans[0].speed).toBe(450);
    expect(actual.classList).toContain('is-below-target');
    expect(getComputedStyle(actual).color).toBe('rgb(198, 40, 40)');
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].speed).toBe(450);

    saveActual('500');
    expect(board.plans[0].speed).toBe(500);
    expect(actual.classList).not.toContain('is-below-target');
    tick(3200);
  }));

  it('shows the four QC choices and saves a selected value', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button[aria-label="แก้ไข QC เครื่อง A6"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    tick();
    const editor = fixture.nativeElement.querySelector('.cell-editor') as HTMLElement;
    const select = editor.querySelector('select[aria-label="QC"]') as HTMLSelectElement;
    expect(Array.from(select.options, option => option.value)).toEqual([
      '', 'OK', 'Sorting 100%', 'Follow up', 'Waiting result Follow up',
    ]);
    select.value = 'Sorting 100%';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    tick();
    fixture.detectChanges();
    editor.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
    expect(board.plans[0].qc).toBe('Sorting 100%');
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].qc).toBe('Sorting 100%');
    tick(3200);
  }));

  it('converts old QC values when restoring saved board data', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', qc: 'รอตรวจ' }, { machine: 'A7', qc: 'NG' }],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.slice(0,2).map(plan => plan.qc)).toEqual(['Waiting result Follow up','Follow up']);
  });

  it('saves Die Shot Alarm per machine and allows clearing it with the dash option', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const headers = Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table thead th')) as HTMLElement[];
    expect(headers[4].textContent?.trim()).toBe('DIE SHOT ALARM');

    const select = fixture.nativeElement.querySelector('.whiteboard-table tbody tr .die-comp-select') as HTMLSelectElement;
    expect(Array.from(select.options).map(option => option.value)).toEqual(['', 'Over', 'Alarm']);
    expect(select.options[0].textContent?.trim()).toBe('-');
    expect(select.options[0].disabled).toBeFalse();
    expect(select.value).toBe('');

    select.value = 'Over';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(select.classList.contains('is-over')).toBeTrue();
    expect(getComputedStyle(select).backgroundColor).toBe('rgb(189, 48, 48)');
    expect(fixture.componentInstance.plans[0].dieComp).toBe('Over');

    select.value = 'Alarm';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(select.classList.contains('is-alarm')).toBeTrue();
    expect(select.classList.contains('is-over')).toBeFalse();
    expect(getComputedStyle(select).backgroundColor).toBe('rgb(255, 222, 98)');
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].dieComp).toBe('Alarm');

    select.value = '';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(select.classList.contains('is-over')).toBeFalse();
    expect(select.classList.contains('is-alarm')).toBeFalse();
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].dieComp).toBe('');

    const restored = TestBed.createComponent(PlanningBoardComponent);
    restored.detectChanges();
    expect(restored.componentInstance.plans[0].dieComp).toBe('');
    const changes = TestBed.inject(MachineChangeLogService).getRecords().filter(change => change.field === 'Die Shot Alarm');
    expect(changes.map(change => [change.previousValue, change.nextValue])).toEqual([['Alarm', '—'], ['Over', 'Alarm'], ['—', 'Over']]);
  });

  it('changes Sort 1 and Sort 2 from the table dropdowns and saves the selected values', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    const selects = row.querySelectorAll<HTMLSelectElement>('.sort-select');
    expect(selects.length).toBe(2);
    expect(Array.from(selects[0].options).map(option => option.value)).toEqual(['Sort', 'No Sort']);
    expect(selects[0].value).toBe('No Sort');
    expect(selects[1].value).toBe('Sort');

    selects[0].value = 'Sort';
    selects[0].dispatchEvent(new Event('change'));
    selects[1].value = 'No Sort';
    selects[1].dispatchEvent(new Event('change'));

    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans[0].sorting1).toBe('Sort');
    expect(saved.plans[0].sorting2).toBe('No Sort');
    const changes = TestBed.inject(MachineChangeLogService).getRecords().filter(change => !change.demo);
    expect(changes.map(change => [change.field, change.previousValue, change.nextValue])).toEqual([
      ['Sort 2', 'Sort', 'No Sort'],
      ['Sort 1', 'No Sort', 'Sort'],
    ]);
  });

  it('converts saved sorting checkmarks and old labels to the new dropdown values', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [
        { machine: 'A6', sorting1: true, sorting2: false },
        { machine: 'A7', sorting1: 'OK', sorting2: 'Sorting' },
      ],
    }));
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    expect(fixture.componentInstance.plans.slice(0,2).map(plan => [plan.sorting1,plan.sorting2])).toEqual([
      ['No Sort','Sort'],['No Sort','Sort'],
    ]);
  });

  it('shows every saved machine without filling rows from mock data', fakeAsync(() => {
    const machineIds = ['A6','A7','A8','A9','A10','A11','A12','B10','B11','B12','B13','C9','C10','C11','C12','C13','C14'];
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: machineIds.map(machine => ({ machine, stamping: `saved ${machine} work` })),
    }));

    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    expect(board.plans.map(plan => plan.machine)).toEqual(machineIds);
    expect(board.plans.find(plan => plan.machine === 'C12')?.stamping).toBe('saved C12 work');
    fixture.detectChanges();
    board.isBoardFullscreen = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.whiteboard-table tbody tr').length).toBe(17);

    board.saveMetrics();
    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans).toHaveSize(17);
    expect(saved.plans.find((plan: { machine: string }) => plan.machine === 'C14').stamping).toBe('saved C14 work');
    tick(3200);
  }));

  it('does not invent missing machines when restoring a saved board', () => {
    const machineIds = ['A6','A7','A8','A9','A10','A11','A12','B10','B11','B12','B13','C9','C10','C11'];
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: machineIds.map(machine => ({ machine, stamping: machine === 'A6' ? 'saved work' : '' })),
    }));

    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    expect(board.plans.map(plan => plan.machine)).toEqual(machineIds);
    expect(board.plans[0].stamping).toBe('saved work');
    expect(board.urgencyOptions).toHaveSize(16);
    expect(fixture.nativeElement.querySelectorAll('.whiteboard-table tbody tr').length).toBe(14);
  });

  it('moves an urgent number to the latest selected machine without swapping another number', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const headers = Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table thead th') as NodeListOf<HTMLElement>);
    expect(headers.slice(0,4).map(header => header.textContent?.trim())).toEqual(['M/C NO.', 'STATUS', 'URGENT', 'STAMPING']);
    const selects = fixture.nativeElement.querySelectorAll('.whiteboard-table tbody .urgent-select') as NodeListOf<HTMLSelectElement>;
    expect(selects.length).toBe(board.plans.length);
    expect(selects[0].options.length).toBe(board.plans.length+1);
    expect(selects[0].value).toBe('');
    expect(selects[0].classList).not.toContain('is-normal');

    selects[5].value = '2';
    selects[5].dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(board.visiblePlans[0].machine).toBe('A6');
    expect(board.plans.find(plan => plan.machine === 'A11')?.urgent).toBe(2);
    expect(board.plans.find(plan => plan.machine === 'A7')?.urgent).toBeNull();
    const updatedSelects = fixture.nativeElement.querySelectorAll('.whiteboard-table tbody .urgent-select') as NodeListOf<HTMLSelectElement>;
    expect(updatedSelects[5].classList).toContain('is-urgent');
    expect(updatedSelects[1].options[2].disabled).toBeFalse();
    updatedSelects[1].value = '2';
    updatedSelects[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(board.plans[1].urgent).toBe(2);
    expect(board.plans[5].urgent).toBeNull();
    expect(updatedSelects[1].value).toBe('2');
    expect(updatedSelects[5].value).toBe('');
    let saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans[1].urgent).toBe(2);
    expect(saved.plans[5].urgent).toBeNull();
    const changes = TestBed.inject(MachineChangeLogService).getRecords().filter(change => !change.demo && change.field === 'Urgent');
    expect(changes.length).toBe(3);
    expect(changes.map(change => [change.machine,change.previousValue,change.nextValue])).toContain(['A11','2','—']);
    expect(changes.map(change => [change.machine,change.previousValue,change.nextValue])).toContain(['A7','—','2']);

    updatedSelects[5].value = '6';
    updatedSelects[5].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    updatedSelects[1].value = '6';
    updatedSelects[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(board.plans[1].urgent).toBe(6);
    expect(board.plans[5].urgent).toBeNull();
    expect(updatedSelects[1].classList).toContain('is-normal');
    saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans[1].urgent).toBe(6);
    expect(saved.plans[5].urgent).toBeNull();

    updatedSelects[5].value = '2';
    updatedSelects[5].dispatchEvent(new Event('change'));
    updatedSelects[1].value = '';
    updatedSelects[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(board.plans[1].urgent).toBeNull();
    expect(board.plans[5].urgent).toBe(2);
  });

  it('keeps machine rows in place after assigning urgent ranks to arbitrary rows', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.whiteboard-table tbody tr') as NodeListOf<HTMLTableRowElement>;
    const machines = () => Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table tbody tr .machine-tag') as NodeListOf<HTMLElement>)
      .map(tag => tag.textContent?.trim());
    const originalOrder = machines();
    const laterRowSelect = rows[5].querySelector('.urgent-select') as HTMLSelectElement;
    laterRowSelect.value = '1';
    laterRowSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(machines()).toEqual(originalOrder);
    expect(laterRowSelect.value).toBe('1');

    const earlierRowSelect = rows[1].querySelector('.urgent-select') as HTMLSelectElement;
    earlierRowSelect.value = '2';
    earlierRowSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(machines()).toEqual(originalOrder);
    expect(board.plans[5].urgent).toBe(1);
    expect(board.plans[1].urgent).toBe(2);
    expect(laterRowSelect.value).toBe('1');
    expect(earlierRowSelect.value).toBe('2');
  });

  it('highlights M/C NO. through DIE SHOT ALARM for every status in regular and fullscreen views', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    expect(row.children[1].classList).toContain('status-cell');
    expect(row.children[1].textContent).toContain('Running');
    expect(row.children[2].querySelector('.urgent-select')).not.toBeNull();
    expect(row.getAttribute('data-status')).toBe('running');
    expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(row.children[0]).backgroundColor).toBe('rgb(169, 220, 188)');
    expect(board.statusOptions.map(option => option.label)).toEqual([
      'Running', 'Setup', 'DM Adjust', 'PD Adjust', 'QC Setup', 'Die Complete Shot', 'No Load', 'MC Service', 'MM',
    ]);
    const filter = fixture.nativeElement.querySelector('select[aria-label="สถานะเครื่องจักร"]') as HTMLSelectElement;
    expect(Array.from(filter.options).map(option => option.textContent?.trim()).slice(1)).toEqual(board.statusOptions.map(option => option.label));

    const rowColors = [
      'rgb(197, 233, 209)', 'rgb(204, 236, 245)', 'rgb(245, 210, 210)',
      'rgb(241, 208, 230)', 'rgb(248, 237, 184)', 'rgb(214, 224, 250)',
      'rgb(224, 229, 232)', 'rgb(224, 229, 232)', 'rgb(224, 229, 232)',
    ];
    for (const fullscreen of [false, true]) {
      board.isBoardFullscreen = fullscreen;
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.board').classList.contains('board-expanded')).toBe(fullscreen);
      board.statusOptions.forEach((option, index) => {
        board.plans[0].status = option.value;
        fixture.detectChanges();
        expect(row.getAttribute('data-status')).toBe(option.value);
        expect(row.children[1].textContent).toContain(option.label);
        expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0)');
        expect(getComputedStyle(row.children[0]).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
        for (let cell = 1; cell <= 4; cell++) {
          expect(getComputedStyle(row.children[cell]).backgroundColor).toBe(rowColors[index]);
        }
        for (let cell = 5; cell < row.children.length; cell++) {
          expect(getComputedStyle(row.children[cell]).backgroundColor).toBe('rgba(0, 0, 0, 0)');
        }
        if (option.value === 'noLoad' || option.value === 'mcService' || option.value === 'mm') {
          expect(row.querySelector('.machine-tag')?.classList).toContain('is-idle');
        }
        const icon = row.querySelector('.machine-state-icon .fas');
        if (option.value === 'noLoad') expect(icon?.classList).toContain('fa-pause-circle');
        if (option.value === 'qcSetup') expect(icon?.classList).toContain('fa-clipboard-list');
        if (option.value === 'mcService') expect(icon?.classList).toContain('fa-cogs');
        if (option.value === 'mm') expect(icon?.classList).toContain('fa-tools');
        if (option.value === 'qcSetup' || option.value === 'mcService' || option.value === 'mm') {
          expect(row.querySelector('.machine-state-icon')?.classList).toContain('is-detailed');
        }
      });
    }
    board.isBoardFullscreen = false;
    fixture.detectChanges();

    board.activeCell = { machine: 'A6', field: 'status' };
    board.cellDraft = 'setup';
    board.saveCell();
    fixture.detectChanges();
    expect(row.getAttribute('data-status')).toBe('setup');
    expect(row.children[1].textContent).toContain('Setup');
    tick(3200);
  }));

  it('converts saved legacy machine statuses to the new choices', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [
        { machine: 'A6', status: 'running' },
        { machine: 'A7', status: 'waiting' },
        { machine: 'A8', status: 'attention' },
        { machine: 'A9', status: 'idle' },
        { machine: 'A10', status: 'qcCheck' },
      ],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.slice(0,5).map(plan => plan.status)).toEqual(['running','setup','qcSetup','noLoad','qcSetup']);
  });

  it('saves MC Service and MM as machine statuses', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    board.activeCell = { machine: 'A6', field: 'status' };
    board.cellDraft = 'running';
    fixture.detectChanges();
    const editor = fixture.nativeElement.querySelector('select[aria-label="สถานะ"]') as HTMLSelectElement;
    expect(Array.from(editor.options, option => option.textContent?.trim())).toContain('MC Service');
    expect(Array.from(editor.options, option => option.textContent?.trim())).toContain('MM');
    for (const status of ['mcService', 'mm'] as const) {
      board.activeCell = { machine: 'A6', field: 'status' };
      board.cellDraft = status;
      board.saveCell();
      expect(board.plans[0].status).toBe(status);
    }
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].status).toBe('mm');
    const restored = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(restored.plans[0].status).toBe('mm');
    tick(3200);
  }));

  it('clears earlier duplicate urgent numbers when restoring saved plans', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', urgent: 1 }, { machine: 'A7', urgent: 1 }, { machine: 'A8' }],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.slice(0,3).map(plan => plan.urgent)).toEqual([null,1,null]);
    expect(board.urgencyOptions).toEqual(Array.from({ length: 16 }, (_, index) => index + 1));
  });

  it('keeps the latest selected machine when restoring previously duplicated urgent numbers', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', urgent: 1 }, { machine: 'A7', urgent: 1 }, { machine: 'A8' }],
    }));
    TestBed.inject(MachineChangeLogService).recordChange('A6','Urgent','—','1');
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.slice(0,3).map(plan => plan.urgent)).toEqual([1,null,null]);
  });

  it('shows the four field-board tables with the columns from the reference', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const sections = Array.from(fixture.nativeElement.querySelectorAll('.task-section')) as HTMLElement[];
    expect(sections.length).toBe(4);
    const headers = sections.map(section => Array.from(section.querySelectorAll('th')).map(th => th.textContent?.trim()));
    expect(headers).toEqual([
      ['DATE', 'M/C', 'DIE NO.', "MAT'L"],
      ['DIE NO.', 'PART NO.', 'APPROVE', 'WAIT SALE'],
      ['PART NO.', 'TRIAL SPARE', 'SHOT QTY'],
      ['DIE NO.', 'SHOT QTY', 'M/C'],
    ]);
    expect(sections[2].querySelectorAll('.task-blank').length).toBe(4);
    expect(sections[3].querySelectorAll('.task-blank').length).toBe(4);
  });

  it('edits a row using the columns of its section and persists it', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    board.openTask('scrap');
    board.editingTask!.values.partNo = 'TEST-001';
    board.editingTask!.values.trialSpare = 'Sample';
    board.saveTask();
    fixture.detectChanges();

    expect(board.tasksOf('scrap')[0].values.partNo).toBe('TEST-001');
    expect((fixture.nativeElement.querySelector('.task-section--scrap .task-row') as HTMLElement).textContent).toContain('Sample');
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').tasks.length).toBe(4);
    expect(TestBed.inject(MachineChangeLogService).getRecords()[0]).toEqual(jasmine.objectContaining({
      field: 'Board task', name: 'Board tester', previousValue: '—',
    }));
    tick(3200);
  }));

  it('records a saved production metric with the logged-in employee', fakeAsync(() => {
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    board.openMetrics();
    board.metrics.outputShot = 4700;
    board.saveMetrics();
    expect(TestBed.inject(MachineChangeLogService).getRecords()[0]).toEqual(jasmine.objectContaining({
      field: 'Output Shot', previousValue: '4566.1', nextValue: '4700',
      name: 'Board tester', empNo: 'BOARD1',
    }));
    tick(3200);
  }));

  it('keeps previously saved task notes in the new table layout', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      tasks: [{ id: 8, type: 'request', machine: 'A12', dieNo: '1923-754', detail: 'Sx 150', state: 'รอดำเนินการ' }],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.tasksOf('request')[0].values).toEqual(jasmine.objectContaining({
      machine: 'A12', dieNo: '1923-754', material: 'Sx 150',
    }));
  });

  it('opens the machine board first and switches fullscreen panels one at a time', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.panel-menu-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('.tasks-fullscreen-button')).toBeNull();

    board.toggleBoardFullscreen();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');
    expect(fixture.nativeElement.querySelector('.board').classList).toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks').classList).not.toContain('tasks-expanded');

    (fixture.nativeElement.querySelector('.board .panel-menu-button') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.board .panel-menu-options button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('tasks');
    expect(fixture.nativeElement.querySelector('.tasks').classList).toContain('tasks-expanded');
    expect(fixture.nativeElement.querySelector('.board').classList).not.toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks .panel-menu-button')).not.toBeNull();

    (fixture.nativeElement.querySelector('.tasks .panel-menu-button') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.tasks .panel-menu-options button')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');
    expect(fixture.nativeElement.querySelector('.board').classList).toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks').classList).not.toContain('tasks-expanded');

    board.selectFullscreenPanel('tasks');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.tasks .tasks-fullscreen-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.isBoardFullscreen).toBeFalse();
    expect(fixture.nativeElement.querySelector('.panel-menu-button')).toBeNull();
  });

  it('loops between the machine board and tasks when no images exist, and stops on interaction', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const board = fixture.componentInstance;
    board.toggleBoardFullscreen();
    board.boardDurationSeconds = 2;
    board.tasksDurationSeconds = 3;
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.panel-autoplay-settings input').length).toBe(2);

    (fixture.nativeElement.querySelector('.board .panel-autoplay-start') as HTMLButtonElement).click();
    http.expectNone(imageListEndpoint);
    fixture.detectChanges();
    expect(board.isAutoPlaying).toBeTrue();
    expect(board.fullscreenPanel).toBe('board');
    tick(1999);
    expect(board.fullscreenPanel).toBe('board');
    tick(1);
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('tasks');
    tick(3000);
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');

    const cell = fixture.nativeElement.querySelector('.board-cell') as HTMLElement;
    cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(board.isAutoPlaying).toBeFalse();
    tick(5000);
    expect(board.fullscreenPanel).toBe('board');

    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.board .panel-autoplay-start') as HTMLButtonElement).click();
    tick(2000);
    expect(board.fullscreenPanel).toBe('tasks');
    board.toggleTasksFullscreen();
    expect(board.isAutoPlaying).toBeFalse();
    tick(5000);
    expect(board.isBoardFullscreen).toBeFalse();
    expect(board.fullscreenPanel).toBe('board');
    fixture.destroy();
  }));

  it('adds a file from the manager and lets the fullscreen viewer switch between saved images', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    localStorage.setItem('planning_token', 'board-session');
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    const manager = fixture.nativeElement.querySelector('.board-image-manager') as HTMLDialogElement;
    expect(manager.open).toBeTrue();
    http.expectOne({ method: 'GET', url: imageListEndpoint }).flush({ images: [originalImage] });
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list')?.textContent).toContain(originalImage.name);
    const bytes = createPngBytes();
    const file = new File([bytes], uploadedImage.name, { type: 'image/png' });
    const input = manager.querySelector('input[type=file]') as HTMLInputElement;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change'));

    const upload = http.expectOne({ method: 'POST', url: imageEndpoint });
    expect(upload.request.body).toBe(file);
    expect(upload.request.headers.get('Content-Type')).toBe('image/png');
    expect(upload.request.headers.get('Authorization')).toBe('Bearer board-session');
    expect(upload.request.headers.get('X-Image-Name')).toBe(encodeURIComponent(uploadedImage.name));
    upload.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    expect(manager.querySelectorAll('.board-image-list li').length).toBe(2);
    manager.close();
    expect(fixture.nativeElement.querySelector('.board-image-expanded')).toBeNull();

    fixture.componentInstance.toggleBoardFullscreen();
    fixture.componentInstance.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    const imagePanelOption = Array.from(fixture.nativeElement.querySelectorAll('.board .panel-menu-options button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim() === 'รูปแนบ');
    imagePanelOption!.click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    const download = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${uploadedImage.id}` });
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob([bytes], { type: 'image/png' }));
    fixture.detectChanges();

    const displayedImage = fixture.nativeElement.querySelector('.board-image-expanded img') as HTMLImageElement;
    expect(displayedImage.src).toMatch(/^blob:/);
    expect(fixture.nativeElement.querySelector('main').hasAttribute('inert')).toBeTrue();
    (fixture.nativeElement.querySelector('[aria-label="รูปถัดไป"]') as HTMLButtonElement).click();
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(new Blob([bytes], { type: 'image/png' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-position').textContent).toContain('2 / 2');
    expect(fixture.nativeElement.querySelector('[aria-label="รูปถัดไป"]').disabled).toBeTrue();
    fixture.componentInstance.toggleBoardFullscreen();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-expanded')).toBeNull();
    expect(fixture.componentInstance.boardImageUrl).toBeNull();
  });

  it('previews the chosen attachment inside the manager and hides it on request', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('.preview-board-image') as NodeListOf<HTMLButtonElement>;
    buttons[0].click();
    const firstImage = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${uploadedImage.id}` });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-preview [role=status]').textContent).toContain('กำลังโหลดรูป');

    buttons[1].click();
    expect(firstImage.cancelled).toBeTrue();
    const secondImage = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${originalImage.id}` });
    expect(secondImage.request.responseType).toBe('blob');
    secondImage.flush(new Blob([createPngBytes()], { type: 'image/png' }));
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector('.board-image-manager .board-image-preview img') as HTMLImageElement;
    expect(preview.alt).toBe(originalImage.name);
    expect(preview.src).toMatch(/^blob:/);
    const previewUrl = preview.src;
    expect(buttons[1].getAttribute('aria-expanded')).toBe('true');
    buttons[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-preview')).toBeNull();
    expect(revoke).toHaveBeenCalledWith(previewUrl);
  });

  it('deletes only the confirmed image from the manager', () => {
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    localStorage.setItem('planning_token', 'board-session');
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    const deleteButton = fixture.nativeElement.querySelector('.delete-board-image') as HTMLButtonElement;
    deleteButton.click();
    http.expectNone({ method: 'DELETE', url: `${imageEndpoint}/${uploadedImage.id}` });

    confirm.and.returnValue(true);
    deleteButton.click();
    const request = http.expectOne({ method: 'DELETE', url: `${imageEndpoint}/${uploadedImage.id}` });
    expect(request.request.headers.get('Authorization')).toBe('Bearer board-session');
    request.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(imageListEndpoint).flush({ images: [originalImage] });
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.board-image-list li');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain(originalImage.name);
  });

  it('configures each image from the board menu and uses its own duration in the fullscreen rotation', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    board.toggleBoardFullscreen();
    board.boardDurationSeconds = 2;
    board.tasksDurationSeconds = 3;
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    tick();

    const settings = fixture.nativeElement.querySelector('.board .panel-autoplay-settings') as HTMLElement;
    const imageSelect = settings.querySelector('select')!;
    const durationInput = settings.querySelector('input[aria-label="เวลาค้างของรูปที่เลือกเป็นวินาที"]') as HTMLInputElement;
    expect(settings.querySelectorAll('input').length).toBe(3);
    expect(imageSelect.options.length).toBe(2);
    expect(imageSelect.value).toBe(uploadedImage.id);
    expect(durationInput.value).toBe('10');
    durationInput.value = '4';
    durationInput.dispatchEvent(new Event('input'));

    imageSelect.value = originalImage.id;
    imageSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    tick();
    expect(durationInput.value).toBe('10');
    durationInput.value = '7';
    durationInput.dispatchEvent(new Event('input'));

    imageSelect.value = uploadedImage.id;
    imageSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    tick();
    expect(durationInput.value).toBe('4');
    expect(board.fullscreenPanel).toBe('board');
    (settings.querySelector('.panel-autoplay-start') as HTMLButtonElement).click();

    expect(board.isAutoPlaying).toBeTrue();
    tick(2000);
    expect(board.fullscreenPanel).toBe('tasks');
    tick(3000);
    expect(board.fullscreenPanel).toBe('image');
    const firstImage = http.expectOne(`${imageEndpoint}/${uploadedImage.id}`);
    tick(5000);
    http.expectNone(`${imageEndpoint}/${originalImage.id}`);
    firstImage.flush(new Blob());
    tick(3999);
    expect(board.selectedBoardImage?.id).toBe(uploadedImage.id);
    tick(1);
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(new Blob());
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);
    tick(6999);
    expect(board.fullscreenPanel).toBe('image');
    tick(1);
    expect(board.fullscreenPanel).toBe('board');
    http.expectNone(`${imageEndpoint}/${uploadedImage.id}`);
    fixture.destroy();
  }));

  it('shows an empty state when the backend has no attached image', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.componentInstance.toggleBoardFullscreen();
    fixture.componentInstance.selectFullscreenPanel('image');
    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'GET', url: imageListEndpoint })
      .flush({ images: [] });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.board-image-expanded [role=status]').textContent)
      .toContain('ยังไม่มีรูปแนบ');
    fixture.componentInstance.toggleFullscreenMenu();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-expanded .image-duration-picker')).toBeNull();
    (fixture.nativeElement.querySelector('.board-image-expanded .panel-autoplay-start') as HTMLButtonElement).click();
    expect(fixture.componentInstance.fullscreenPanel).toBe('board');
  });

  it('highlights the moved image in the manager and starts fullscreen rotation with the top image', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    const manager = fixture.nativeElement.querySelector('.board-image-manager') as HTMLDialogElement;
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();

    const firstRow = manager.querySelectorAll('.board-image-list li')[0];
    const lastRow = manager.querySelectorAll('.board-image-list li')[1];
    const moveUp = lastRow.querySelector<HTMLButtonElement>('.move-board-image-up')!;
    expect(firstRow.querySelector<HTMLButtonElement>('.move-board-image-up')!.disabled).toBeTrue();
    expect(lastRow.querySelector<HTMLButtonElement>('.move-board-image-down')!.disabled).toBeTrue();
    moveUp.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li span')?.textContent).toBe(originalImage.name);
    expect(manager.querySelector('.image-row-moved')).toBe(lastRow);
    expect(getComputedStyle(lastRow).backgroundColor).not.toBe(getComputedStyle(firstRow).backgroundColor);
    expect(moveUp.disabled).toBeTrue();
    firstRow.querySelector<HTMLButtonElement>('.move-board-image-up')!.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li span')?.textContent).toBe(uploadedImage.name);
    expect(manager.querySelector('.image-row-moved')).toBe(firstRow);
    expect(lastRow.classList).not.toContain('image-row-moved');
    firstRow.querySelector<HTMLButtonElement>('.move-board-image-down')!.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li:last-child')).toBe(firstRow);
    expect(manager.querySelector('.image-row-moved')).toBe(firstRow);
    manager.close();

    board.toggleBoardFullscreen();
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.panel-autoplay-settings select').length).toBe(1);
    expect(board.boardImages.map(image => image.id)).toEqual([originalImage.id, uploadedImage.id]);
    board.boardDurationSeconds = 1;
    board.tasksDurationSeconds = 1;
    board.startAutoPlay(new MouseEvent('click'));
    tick(2000);
    const png = new Blob([createPngBytes()], { type: 'image/png' });
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(png);
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);

    board.stopAutoPlay();
    board.selectAdjacentBoardImage(1);
    http.expectOne(`${imageEndpoint}/${uploadedImage.id}`).flush(png);
    board.startAutoPlay(new MouseEvent('click'));
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(png);
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);
    fixture.destroy();
  }));
});
