import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';
import { PlanningBoardComponent } from './planning-board.component';

const endpoint = (path: string) => config.apiServer + path;
const boardRow = {
  id: 41, machineId: 11, groupId: 3, machineName: 'A6',
  dieId: 31, dieName: 'D1', urgent: null, dieComp: '',
  speedActual: 400, speedTarget: 500, qcStatus: 'OK',
  standByOneDieId: null, standByOneDieName: null,
  standByTwoDieId: null, standByTwoDieName: null,
  standByThreeDieId: null, standByThreeDieName: null,
  standByFourDieId: null, standByFourDieName: null,
  standByFiveDieId: null, standByFiveDieName: null,
  sortOneStatus: 'Sort', sortTwoStatus: 'No Sort', bal: 0.05, state: 'running',
};

function createBoardFixture() {
  const fixture = TestBed.createComponent(PlanningBoardComponent);
  fixture.detectChanges();
  return fixture;
}

describe('PlanningBoardComponent board API', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PlanningBoardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => {
    const http = TestBed.inject(HttpTestingController);
    http.match(endpoint('/api/die/listMapDieMachineGroup')).forEach(request => request.flush({ results: [] }));
    http.verify();
    TestBed.inject(PlanningAuthService).endPreview();
    localStorage.clear();
  });

  it('shows the mapped target for the selected stamping die and does not offer target editing', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }, { id: 32, name: 'D2' }] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    http.expectOne(endpoint('/api/die/listMapDieMachineGroup')).flush({ results: [
      { dieId: 31, machineId: 11, groupId: 3, target: 350 },
      { dieId: 31, machineId: 12, groupId: 3, target: 999 },
      { dieId: 31, machineId: 11, groupId: 4, target: 888 },
      { dieId: 32, machineId: 11, groupId: 3, target: 450 },
    ] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.speed-target')?.textContent).toContain('350');
    expect(fixture.nativeElement.querySelector('button.speed-target')).toBeNull();
    expect(board.targetSpeedFor(board.plans[0])).toBe(350);

    board.setJob(board.plans[0], 'stamping', 'D2');
    expect(board.targetSpeedFor(board.plans[0])).toBe(350);
    http.expectOne(endpoint('/api/board/update')).flush({ message: 'update_board_success' });
    fixture.detectChanges();
    expect(board.targetSpeedFor(board.plans[0])).toBe(450);
    expect(fixture.nativeElement.querySelector('.speed-target')?.textContent).toContain('450');

    board.setJob(board.plans[0], 'stamping', '');
    http.expectOne(endpoint('/api/board/update')).flush({ message: 'update_board_success' });
    fixture.detectChanges();
    expect(board.targetSpeedFor(board.plans[0])).toBeNull();
    expect(fixture.nativeElement.querySelector('.speed-target')?.textContent).toContain('เป้า ＋');
    expect(fixture.nativeElement.querySelector('button.speed-target')).toBeNull();
  });

  it('limits machines to the signed-in group and dies to the row machine mapping', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [
      { id: 11, name: 'A6' }, { id: 12, name: 'A7' }, { id: 13, name: 'B10' },
    ] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [
      { id: 31, name: 'D1' }, { id: 32, name: 'D2' }, { id: 33, name: 'D3' },
    ] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    http.expectOne(endpoint('/api/die/listMapDieMachineGroup')).flush({ results: [
      { dieId: 31, machineId: 11, groupId: 3, target: 350 },
      { dieId: 32, machineId: 12, groupId: 3, target: 450 },
      { dieId: 33, machineId: 13, groupId: 4, target: 600 },
      { dieId: 33, machineId: 11, groupId: 4, target: 700 },
    ] });
    fixture.detectChanges();
    const plan = board.plans[0];
    expect(board.availableMachines.map(machine => machine.name)).toEqual(['A7']);
    expect(fixture.nativeElement.querySelector('.machine-name')?.textContent).toBe('A6');
    expect(fixture.nativeElement.querySelector('.machine-select')).toBeNull();
    expect(board.jobOptionsFor(plan, 'stamping')).toEqual(['D1']);
    expect(board.jobOptionsFor(plan, 'standby1')).toEqual(['D1']);
    expect(board.targetSpeedFor(plan)).toBe(350);
    board.setJob(plan, 'standby1', 'D2');
    board.setJob(plan, 'stamping', 'D3');
    http.expectNone(endpoint('/api/board/update'));
    expect(board.jobOptionsFor(plan, 'standby1')).toEqual(['D1']);
    expect(board.targetSpeedFor(plan)).toBe(350);
  });

  it('shows an empty board from list and creates a row with the signed-in group', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }] });
    const list = http.expectOne(endpoint('/api/board/list'));
    expect(list.request.method).toBe('POST');
    expect(list.request.body).toEqual({ groupId: 3 });
    list.flush({ results: [] });
    http.expectOne(endpoint('/api/die/listMapDieMachineGroup')).flush({ results: [
      { dieId: 31, machineId: 11, groupId: 3, target: 350 },
    ] });
    fixture.detectChanges();
    expect(board.plans).toEqual([]);
    expect(fixture.nativeElement.querySelector('.whiteboard-table tbody .empty')?.textContent).toContain('ไม่มีแผนเครื่องจักร');

    board.newMachineId = 11;
    board.createBoard();
    const create = http.expectOne(endpoint('/api/board/create'));
    expect(create.request.body).toEqual({ userId: 7, machineId: 11, groupId: 3 });
    expect(create.request.headers.get('Authorization')).toBe('Bearer jwt-test');
    create.flush({ message: 'create_board_success' });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    expect(board.plans[0].machine).toBe('A6');
    expect(board.plans[0].id).toBe(41);
    expect(board.plans[0].stamping).toBe('D1');
  });

  it('confirms deletion, sends the board ID and token, then reloads the board', async () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    http.expectOne(endpoint('/api/die/listMapDieMachineGroup')).flush({ results: [] });
    fixture.detectChanges();

    const confirm = spyOn(Swal, 'fire').and.returnValue(Promise.resolve({
      isConfirmed: false, isDenied: false, isDismissed: true,
    }));
    const deleteButton = fixture.nativeElement.querySelector('.delete-plan-button') as HTMLButtonElement;
    expect(deleteButton.disabled).toBeFalse();
    deleteButton.click();
    expect(confirm).toHaveBeenCalled();
    expect(confirm.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
      icon: 'warning', showCancelButton: true,
    }));
    await fixture.whenStable();
    http.expectNone(endpoint('/api/board/delete'));

    confirm.and.returnValue(Promise.resolve({
      isConfirmed: true, isDenied: false, isDismissed: false,
    }));
    deleteButton.click();
    await fixture.whenStable();
    const request = http.expectOne(endpoint('/api/board/delete'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ transactionMachineId: 41, userId: 7 });
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-test');
    expect(board.isBoardBusy).toBeTrue();
    request.flush({ message: 'delete_board_success' });
    const reload = http.expectOne(endpoint('/api/board/list'));
    expect(reload.request.body).toEqual({ groupId: 3 });
    reload.flush({ results: [] });
    fixture.detectChanges();
    expect(board.plans).toEqual([]);
  });

  it('sends die IDs and changed numeric fields in update, then applies the saved value', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }, { id: 32, name: 'D2' }] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    http.expectOne(endpoint('/api/die/listMapDieMachineGroup')).flush({ results: [
      { dieId: 31, machineId: 11, groupId: 3, target: 350 },
      { dieId: 32, machineId: 11, groupId: 3, target: 450 },
    ] });
    const plan = board.plans[0];

    board.setJob(plan, 'standby1', 'D2');
    const dieUpdate = http.expectOne(endpoint('/api/board/update'));
    expect(dieUpdate.request.body).toEqual({ transactionMachineId: 41, userId: 7, standByOneDieId: 32 });
    expect(dieUpdate.request.headers.get('Authorization')).toBe('Bearer jwt-test');
    expect(plan.standby1).toBe('');
    dieUpdate.flush({ message: 'update_board_success' });
    expect(plan.standby1).toBe('D2');

    board.activeCell = { machine: 'A6', field: 'speed' };
    board.cellDraft = '450';
    board.saveCell();
    const speedUpdate = http.expectOne(endpoint('/api/board/update'));
    expect(speedUpdate.request.body).toEqual({ transactionMachineId: 41, userId: 7, speedActual: 450 });
    expect(plan.speed).toBe(400);
    speedUpdate.flush({ message: 'update_board_success' });
    expect(plan.speed).toBe(450);

    board.setDieComp(plan, 'Over');
    const dieCompUpdate = http.expectOne(endpoint('/api/board/update'));
    expect(dieCompUpdate.request.body).toEqual({ transactionMachineId: 41, userId: 7, dieComp: 'Over' });
    dieCompUpdate.flush({ message: 'update_board_success' });
    expect(plan.dieComp).toBe('Over');
  });

  it('lets a guest choose a group and shows an empty board when list has no rows', () => {
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [] });
    http.expectOne(endpoint('/api/group/list')).flush({ results: [{ id: 3, name: 'Lamination' }] });
    expect(board.plans).toEqual([]);
    board.selectGuestGroup('3');
    const list = http.expectOne(endpoint('/api/board/list'));
    expect(list.request.body).toEqual({ groupId: 3 });
    list.flush({ results: [] });
    expect(board.plans).toEqual([]);
    expect(board.canEditBoard).toBeFalse();
  });

  it('keeps the previous value after a failed update and sends null when clearing a die', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const board = createBoardFixture().componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });

    board.activeCell = { machine: 'A6', field: 'speed' };
    board.cellDraft = '600';
    board.saveCell();
    http.expectOne(endpoint('/api/board/update')).flush({ message: 'failure' }, { status: 500, statusText: 'Server Error' });
    expect(board.plans[0].speed).toBe(400);
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });

    board.setJob(board.plans[0], 'stamping', '');
    const clear = http.expectOne(endpoint('/api/board/update'));
    expect(clear.request.body).toEqual({ transactionMachineId: 41, userId: 7, dieId: null });
    clear.flush({ message: 'update_board_success' });
    expect(board.plans[0].stamping).toBe('');
  });

  it('persists URGENT through update and a fresh list response', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [{ id: 31, name: 'D1' }] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    fixture.detectChanges();

    const select = fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement;
    expect(select.value).toBe('');
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    const update = http.expectOne(endpoint('/api/board/update'));
    expect(update.request.body).toEqual({ transactionMachineId: 41, userId: 7, urgent: 1 });
    expect(update.request.headers.get('Authorization')).toBe('Bearer jwt-test');
    update.flush({ message: 'update_board_success', data: { transactionMachine: { urgent: '1' } } });
    const verification = http.expectOne(endpoint('/api/board/list'));
    expect(verification.request.body).toEqual({ groupId: 3 });
    verification.flush({ results: [{ ...boardRow, urgent: 1 }] });
    expect(board.plans[0].urgent).toBe(1);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement).value).toBe('1');
    board.loadBoard();
    http.expectOne(endpoint('/api/board/list')).flush({ results: [{ ...boardRow, urgent: 1 }] });
    expect(board.plans[0].urgent).toBe(1);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement).value).toBe('1');
  });

  it('reports when URGENT is missing from the list after an update response', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const board = createBoardFixture().componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });

    board.setUrgency(board.plans[0], '1');
    http.expectOne(endpoint('/api/board/update')).flush({ message: 'update_board_success' });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [boardRow] });
    expect(board.plans[0].urgent).toBeNull();
    expect(board.boardSaveError).toContain('URGENT ไม่ตรง');
  });

  it('shows a saved URGENT rank even when the group has fewer machine rows', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'jwt-test', id: 7, name: 'Operator', empNo: 'E7', role: 'User',
      groupId: 3, groupName: 'Lamination', sectionName: 'PD',
    });
    const fixture = createBoardFixture();
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(endpoint('/api/machine/list')).flush({ results: [{ id: 11, name: 'A6' }] });
    http.expectOne(endpoint('/api/die/list')).flush({ results: [] });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [{ ...boardRow, urgent: 5 }] });
    fixture.detectChanges();

    const select = fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement;
    expect(select.value).toBe('5');
    expect(board.urgencyOptions).toContain(6);
    select.value = '6';
    select.dispatchEvent(new Event('change'));
    const update = http.expectOne(endpoint('/api/board/update'));
    expect(update.request.body).toEqual({ transactionMachineId: 41, userId: 7, urgent: 6 });
    update.flush({ message: 'update_board_success' });
    http.expectOne(endpoint('/api/board/list')).flush({ results: [{ ...boardRow, urgent: 6 }] });
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement).value).toBe('6');
    board.loadBoard();
    http.expectOne(endpoint('/api/board/list')).flush({ results: [{ ...boardRow, urgent: 20 }] });
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.urgent-select') as HTMLSelectElement).value).toBe('20');
  });
});
