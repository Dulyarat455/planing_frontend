import { TestBed } from '@angular/core/testing';
import { ConfirmDieComponent } from './confirm-die.component';

const storageKey = 'confirm-die-demo-v1';

describe('ConfirmDieComponent', () => {
  beforeEach(async () => {
    localStorage.removeItem(storageKey);
    await TestBed.configureTestingModule({ imports: [ConfirmDieComponent] }).compileComponents();
  });

  afterEach(() => localStorage.removeItem(storageKey));

  it('toggles each die between ready and not ready from its status switch', () => {
    const fixture = TestBed.createComponent(ConfirmDieComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    expect(board.filtered().some(die => die.id === 'REQ-006')).toBeTrue();
    expect(board.records().every(die => die.status === 'ready' || die.status === 'hold')).toBeTrue();
    expect(board.counts()).toEqual({ all: 6, ready: 1, hold: 5 });
    const statusFilter = fixture.nativeElement.querySelector('.status-field select') as HTMLSelectElement;
    expect(Array.from(statusFilter.options, option => option.value)).toEqual(['all', 'hold', 'ready']);

    const statusSwitch = () => fixture.nativeElement.querySelector(
      'button[role="switch"][aria-label="ความพร้อมแม่พิมพ์ LM-2048"]',
    ) as HTMLButtonElement;
    expect(statusSwitch().getAttribute('aria-checked')).toBe('false');

    statusSwitch().click();
    fixture.detectChanges();
    expect(board.records().find(die => die.id === 'REQ-001')?.status).toBe('ready');
    expect(statusSwitch().getAttribute('aria-checked')).toBe('true');
    expect(board.records().find(die => die.id === 'REQ-002')?.status).toBe('hold');
    expect(board.counts().ready).toBe(2);
    expect(board.filtered().some(die => die.id === 'REQ-001')).toBeTrue();

    board.setStatusFilter('ready');
    fixture.detectChanges();
    statusSwitch().click();
    fixture.detectChanges();
    expect(board.records().find(die => die.id === 'REQ-001')?.status).toBe('hold');
    expect(board.counts().hold).toBe(5);
    expect(board.counts().ready).toBe(1);
    expect(board.filtered().some(die => die.id === 'REQ-001')).toBeFalse();

    board.setStatusFilter('hold');
    fixture.detectChanges();
    expect(board.filtered().some(die => die.id === 'REQ-001')).toBeTrue();
    statusSwitch().click();
    fixture.detectChanges();
    expect(board.records().find(die => die.id === 'REQ-001')?.status).toBe('ready');
    expect(JSON.parse(localStorage.getItem(storageKey) || '{}')['REQ-001'].status).toBe('ready');
    const restored = TestBed.createComponent(ConfirmDieComponent);
    restored.detectChanges();
    expect(restored.componentInstance.records()
      .find(die => die.id === 'REQ-001')?.status).toBe('ready');
  });

  it('lets a confirmed die change status from its detail panel', () => {
    const fixture = TestBed.createComponent(ConfirmDieComponent);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    board.setStatusFilter('ready');
    board.selectDie(board.records().find(die => die.id === 'REQ-005')!);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.detail-card .hold-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.holdDialog?.nativeElement.open).toBeTrue();
    board.note = 'ต้องตรวจซ้ำ';
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.dialog-actions .hold-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.records().find(die => die.id === 'REQ-005')?.status).toBe('hold');
    expect(board.records().find(die => die.id === 'REQ-005')?.decisionNote).toBe('ต้องตรวจซ้ำ');
    expect(board.filtered().some(die => die.id === 'REQ-005')).toBeFalse();

    board.setStatusFilter('hold');
    board.selectDie(board.records().find(die => die.id === 'REQ-005')!);
    fixture.detectChanges();
    expect(board.filtered().some(die => die.id === 'REQ-005')).toBeTrue();
    (fixture.nativeElement.querySelector('.detail-card .ready-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.records().find(die => die.id === 'REQ-005')?.status).toBe('ready');
    expect(board.records().find(die => die.id === 'REQ-005')?.decisionNote).toBeUndefined();
    expect(board.records().find(die => die.id === 'REQ-006')?.status).toBe('hold');
  });

  it('treats an old pending sample as not ready', () => {
    localStorage.setItem(storageKey, JSON.stringify({ 'REQ-001': { status: 'pending' } }));
    const fixture = TestBed.createComponent(ConfirmDieComponent);
    fixture.detectChanges();
    const board = fixture.componentInstance;
    expect(board.records().find(die => die.id === 'REQ-001')?.status).toBe('hold');
    expect(board.records().every(die => die.status === 'ready' || die.status === 'hold')).toBeTrue();
  });
});
