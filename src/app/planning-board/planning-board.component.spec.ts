import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import config from '../../config';
import { PlanningBoardComponent } from './planning-board.component';
import { MachineChangeLogService } from '../services/machine-change-log.service';
import { PlanningAuthService } from '../services/planning-auth.service';

const imageEndpoint = config.apiServer + '/api/board/fullscreen-image';
const imageListEndpoint = config.apiServer + '/api/board/fullscreen-images';
const originalImage = { id: 'legacy', name: 'รูปแนบเดิม' };
const uploadedImage = { id: 'new-image', name: 'แผนการผลิต.png' };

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
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'board-session', name: 'Board tester', empNo: 'BOARD1', role: 'User',
      groupName: 'Lamination', sectionName: 'PD',
    });
  });
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem('lamination-planning-mock-v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_operator_v1');
    TestBed.inject(PlanningAuthService).endPreview();
  });

  it('records the machine field edited on the board', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    board.activeCell = { machine: 'A6', field: 'stamping' };
    board.cellDraft = '1917-999';
    board.saveCell();

    const record = TestBed.inject(MachineChangeLogService).getRecords()[0];
    expect(record.machine).toBe('A6');
    expect(record.field).toBe('Stamping');
    expect(record.previousValue).toBe('1917-802 + 2617-751');
    expect(record.nextValue).toBe('1917-999');
    expect(record.name).toBe('Board tester');
    expect(record.empNo).toBe('BOARD1');
    expect(record.demo).toBeFalse();
    tick(3200);
  }));

  it('keeps guest Planning read-only while allowing fullscreen rotation', () => {
    TestBed.inject(PlanningAuthService).endPreview();
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.heading-actions .btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.task-title .add')).toBeNull();
    expect(Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table .board-cell')).every((button: any) => button.disabled)).toBeTrue();
    expect(Array.from(fixture.nativeElement.querySelectorAll('.whiteboard-table select')).every((select: any) => select.disabled)).toBeTrue();

    board.activeCell = { machine: 'A6', field: 'dieShotAlarm' };
    board.cellDraft = '12000';
    board.saveCell();
    board.setUrgency(board.plans[0], '1');
    board.openTask('request');
    board.saveMetrics();
    expect(board.plans[0].dieShotAlarm).toBeNull();
    expect(board.plans[0].urgent).toBeNull();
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

  it('shows and saves a whole-shot die alarm threshold per machine', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('.whiteboard-table thead th:last-child') as HTMLElement;
    expect(header.textContent?.replace(/\s+/g, ' ').trim()).toBe('DIE SHOT ALARM');
    board.activeCell = { machine: 'A6', field: 'dieShotAlarm' };
    board.cellDraft = '12000';
    board.saveCell();
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    expect(row.lastElementChild?.textContent?.trim()).toBe('12000');
    expect(board.plans[0].dieShotAlarm).toBe(12000);
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').plans[0].dieShotAlarm).toBe(12000);
    const change = TestBed.inject(MachineChangeLogService).getRecords()[0];
    expect([change.field, change.previousValue, change.nextValue]).toEqual(['Die Shot Alarm', '—', '12000']);

    board.activeCell = { machine: 'A6', field: 'dieShotAlarm' };
    board.cellDraft = '1.5';
    board.saveCell();
    expect(board.plans[0].dieShotAlarm).toBe(12000);
    tick(3200);
  }));

  it('changes Sort 1 and Sort 2 from the table dropdowns and saves the selected values', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    const selects = row.querySelectorAll<HTMLSelectElement>('.sorting-select');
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
    expect(fixture.componentInstance.plans.map(plan => [plan.sorting1,plan.sorting2])).toEqual([
      ['No Sort','Sort'],['No Sort','Sort'],
    ]);
  });

  it('shows fourteen machines while preserving saved C12 and C13 data', fakeAsync(() => {
    const machineIds = ['A6','A7','A8','A9','A10','A11','A12','B10','B11','B12','B13','C9','C10','C11','C12','C13'];
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: machineIds.map(machine => ({ machine, stamping: machine === 'C12' ? 'saved C12 work' : '' })),
    }));

    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.map(plan => plan.machine)).toEqual(machineIds.slice(0, 14));

    board.saveMetrics();
    const saved = JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}');
    expect(saved.plans).toHaveSize(16);
    expect(saved.plans.find((plan: { machine: string }) => plan.machine === 'C12').stamping).toBe('saved C12 work');
    tick(3200);
  }));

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

  it('shows all reference statuses after M/C NO. with soft row colors', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('.whiteboard-table tbody tr') as HTMLTableRowElement;
    expect(row.children[1].classList).toContain('status-cell');
    expect(row.children[1].textContent).toContain('Running');
    expect(row.children[2].querySelector('.urgent-select')).not.toBeNull();
    expect(row.getAttribute('data-status')).toBe('running');
    expect(getComputedStyle(row).backgroundColor).toBe('rgb(197, 233, 209)');
    expect(getComputedStyle(row.children[0]).backgroundColor).toBe('rgb(169, 220, 188)');
    expect(board.statusOptions.map(option => option.label)).toEqual([
      'Running', 'Setup', 'DM Adjust', 'PD Adjust', 'QC Check', 'Die Complete Shot', 'No Load',
    ]);
    const filter = fixture.nativeElement.querySelector('select[aria-label="สถานะเครื่องจักร"]') as HTMLSelectElement;
    expect(Array.from(filter.options).map(option => option.textContent?.trim()).slice(1)).toEqual(board.statusOptions.map(option => option.label));

    const rowColors = [
      'rgb(197, 233, 209)', 'rgb(204, 236, 245)', 'rgb(245, 210, 210)',
      'rgb(241, 208, 230)', 'rgb(248, 237, 184)', 'rgb(214, 224, 250)', 'rgb(224, 229, 232)',
    ];
    board.statusOptions.forEach((option, index) => {
      board.plans[0].status = option.value;
      fixture.detectChanges();
      expect(row.getAttribute('data-status')).toBe(option.value);
      expect(row.children[1].textContent).toContain(option.label);
      expect(getComputedStyle(row).backgroundColor).toBe(rowColors[index]);
    });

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
      ],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.map(plan => plan.status)).toEqual(['running','setup','qcCheck','noLoad']);
  });

  it('clears earlier duplicate urgent numbers when restoring saved plans', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', urgent: 1 }, { machine: 'A7', urgent: 1 }, { machine: 'A8' }],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.map(plan => plan.urgent)).toEqual([null,1,null]);
    expect(board.urgencyOptions).toEqual([1,2,3]);
  });

  it('keeps the latest selected machine when restoring previously duplicated urgent numbers', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      plans: [{ machine: 'A6', urgent: 1 }, { machine: 'A7', urgent: 1 }, { machine: 'A8' }],
    }));
    TestBed.inject(MachineChangeLogService).recordChange('A6','Urgent','—','1');
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.plans.map(plan => plan.urgent)).toEqual([1,null,null]);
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
