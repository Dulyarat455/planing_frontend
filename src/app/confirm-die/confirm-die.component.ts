import { Component, ElementRef, OnInit, ViewChild, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

type DieStatus = 'ready' | 'hold';
type StatusFilter = 'all' | DieStatus;

interface DieConfirmation {
  id: string;
  dieNo: string;
  partNo: string;
  group: string;
  machine: string;
  requestedBy: string;
  requestedAt: string;
  reason: string;
  status: DieStatus;
  decisionNote?: string;
  reviewedAt?: string;
  reviewedAtSort?: number;
}

const sampleDies: DieConfirmation[] = [
  { id: 'REQ-001', dieNo: 'LM-2048', partNo: 'ST-2108', group: 'A', machine: 'A6', requestedBy: 'ทีมผลิต A', requestedAt: '02 ธ.ค. 2569 · 08:40', reason: 'เตรียมขึ้นงานรอบเช้า', status: 'hold' },
  { id: 'REQ-002', dieNo: 'LM-2195', partNo: 'RT-3180', group: 'B', machine: 'B10', requestedBy: 'ทีมผลิต B', requestedAt: '02 ธ.ค. 2569 · 09:15', reason: 'ตรวจหลังเปลี่ยนชุดแม่พิมพ์', status: 'hold' },
  { id: 'REQ-003', dieNo: 'LM-2076', partNo: 'ST-2212', group: 'C', machine: 'C9', requestedBy: 'ทีมผลิต C', requestedAt: '02 ธ.ค. 2569 · 10:05', reason: 'เตรียมงานล็อตถัดไป', status: 'hold' },
  { id: 'REQ-004', dieNo: 'LM-2234', partNo: 'RT-3024', group: 'A', machine: 'A9', requestedBy: 'ทีมผลิต A', requestedAt: '02 ธ.ค. 2569 · 10:30', reason: 'ตรวจความพร้อมก่อนผลิต', status: 'hold' },
  { id: 'REQ-005', dieNo: 'LM-1984', partNo: 'ST-2081', group: 'B', machine: 'B12', requestedBy: 'ทีมผลิต B', requestedAt: '02 ธ.ค. 2569 · 07:55', reason: 'ตรวจหลังทำความสะอาด', status: 'ready', decisionNote: 'ยืนยันพร้อมใช้งานแล้ว', reviewedAt: '02 ธ.ค. 2569 · 08:25', reviewedAtSort: Date.parse('2026-12-02T08:25:00+07:00') },
  { id: 'REQ-006', dieNo: 'LM-2110', partNo: 'RT-3107', group: 'C', machine: 'C11', requestedBy: 'ทีมผลิต C', requestedAt: '02 ธ.ค. 2569 · 08:10', reason: 'ตรวจหลังซ่อมบำรุง', status: 'hold', decisionNote: 'พบรอยที่ผิวหน้าแม่พิมพ์ รอตรวจซ้ำ', reviewedAt: '02 ธ.ค. 2569 · 09:05', reviewedAtSort: Date.parse('2026-12-02T09:05:00+07:00') },
];
const confirmationStorageKey = 'confirm-die-demo-v1';

function loadRecords(): DieConfirmation[] {
  try {
    const saved = JSON.parse(localStorage.getItem(confirmationStorageKey) || '{}') as Record<string, Partial<DieConfirmation>>;
    return sampleDies.map(die => {
      const previous = saved?.[die.id];
      if (previous?.status !== 'ready' && previous?.status !== 'hold') return { ...die };
      return {
        ...die,
        status: previous.status,
        decisionNote: typeof previous.decisionNote === 'string' ? previous.decisionNote : undefined,
        reviewedAt: typeof previous.reviewedAt === 'string' ? previous.reviewedAt : die.reviewedAt,
        reviewedAtSort: typeof previous.reviewedAtSort === 'number' ? previous.reviewedAtSort : die.reviewedAtSort,
      };
    });
  } catch {
    return sampleDies.map(die => ({ ...die }));
  }
}

@Component({
  selector: 'app-confirm-die',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './confirm-die.component.html',
  styleUrl: './confirm-die.component.css',
})
export class ConfirmDieComponent implements OnInit {
  @ViewChild('holdDialog') holdDialog?: ElementRef<HTMLDialogElement>;

  readonly records = signal<DieConfirmation[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly groupFilter = signal('all');
  readonly selectedId = signal<string | null>(null);

  readonly counts = computed(() => {
    const records = this.records();
    return {
      all: records.length,
      ready: records.filter(die => die.status === 'ready').length,
      hold: records.filter(die => die.status === 'hold').length,
    };
  });
  readonly groups = computed(() => [...new Set(this.records().map(die => die.group))].sort());
  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const results = this.records().filter(die =>
      (this.statusFilter() === 'all' || die.status === this.statusFilter()) &&
      (this.groupFilter() === 'all' || die.group === this.groupFilter()) &&
      (!query || [die.dieNo, die.partNo, die.machine, die.id].some(value => value.toLocaleLowerCase().includes(query)))
    );
    return this.statusFilter() === 'ready' ? results.sort((a, b) => (b.reviewedAtSort ?? 0) - (a.reviewedAtSort ?? 0)) : results;
  });
  readonly selected = computed(() => this.records().find(die => die.id === this.selectedId()) ?? null);

  note = '';
  feedback = '';

  ngOnInit(): void {
    const records = loadRecords();
    this.records.set(records);
    this.selectedId.set(records[0]?.id ?? null);
  }

  get canMarkReady(): boolean {
    return !!this.selected() && this.selected()?.status !== 'ready';
  }

  get canMarkHold(): boolean {
    return !!this.selected() && this.selected()?.status !== 'hold' && !!this.note.trim();
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.syncSelection();
  }

  setStatusFilter(value: StatusFilter): void {
    this.statusFilter.set(value);
    this.syncSelection();
  }

  setGroupFilter(value: string): void {
    this.groupFilter.set(value);
    this.syncSelection();
  }

  selectDie(die: DieConfirmation): void {
    this.selectedId.set(die.id);
    this.feedback = '';
  }

  markReady(): void {
    const die = this.selected();
    if (die && this.canMarkReady) this.recordDecision(die, 'ready');
  }

  openHoldDialog(): void {
    if (!this.selected() || this.selected()?.status === 'hold') return;
    this.note = '';
    this.holdDialog?.nativeElement.showModal();
  }

  confirmHold(): void {
    if (!this.canMarkHold) return;
    this.recordDecision(this.selected()!, 'hold', this.note.trim());
    this.holdDialog?.nativeElement.close();
  }

  toggleStatus(die: DieConfirmation): void {
    this.selectedId.set(die.id);
    this.recordDecision(die, die.status === 'ready' ? 'hold' : 'ready');
  }

  private recordDecision(die: DieConfirmation, status: 'ready' | 'hold', note?: string): void {
    if (die.status === status) return;

    this.records.update(records => records.map(record => record.id === die.id ? {
      ...record,
      status,
      decisionNote: status === 'hold' ? note : undefined,
      reviewedAt: new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
      reviewedAtSort: Date.now(),
    } : record));
    localStorage.setItem(confirmationStorageKey, JSON.stringify(Object.fromEntries(this.records().map(record => [record.id, {
      status: record.status,
      decisionNote: record.decisionNote,
      reviewedAt: record.reviewedAt,
      reviewedAtSort: record.reviewedAtSort,
    }]))));
    this.feedback = `${die.dieNo}: เปลี่ยนสถานะเป็น${status === 'ready' ? 'พร้อมใช้' : 'ยังไม่พร้อม'}แล้ว`;
    this.syncSelection();
  }

  private syncSelection(): void {
    const visible = this.filtered();
    if (!visible.some(die => die.id === this.selectedId())) {
      const next = visible[0];
      this.selectedId.set(next?.id ?? null);
    }
  }
}
