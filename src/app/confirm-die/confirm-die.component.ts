import { Component, ElementRef, ViewChild, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

type DieStatus = 'pending' | 'ready' | 'hold';
type StatusFilter = 'pending' | 'confirmed';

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
  { id: 'REQ-001', dieNo: 'LM-2048', partNo: 'ST-2108', group: 'A', machine: 'A6', requestedBy: 'ทีมผลิต A', requestedAt: '02 ธ.ค. 2569 · 08:40', reason: 'เตรียมขึ้นงานรอบเช้า', status: 'pending' },
  { id: 'REQ-002', dieNo: 'LM-2195', partNo: 'RT-3180', group: 'B', machine: 'B10', requestedBy: 'ทีมผลิต B', requestedAt: '02 ธ.ค. 2569 · 09:15', reason: 'ตรวจหลังเปลี่ยนชุดแม่พิมพ์', status: 'pending' },
  { id: 'REQ-003', dieNo: 'LM-2076', partNo: 'ST-2212', group: 'C', machine: 'C9', requestedBy: 'ทีมผลิต C', requestedAt: '02 ธ.ค. 2569 · 10:05', reason: 'เตรียมงานล็อตถัดไป', status: 'pending' },
  { id: 'REQ-004', dieNo: 'LM-2234', partNo: 'RT-3024', group: 'A', machine: 'A9', requestedBy: 'ทีมผลิต A', requestedAt: '02 ธ.ค. 2569 · 10:30', reason: 'ตรวจความพร้อมก่อนผลิต', status: 'pending' },
  { id: 'REQ-005', dieNo: 'LM-1984', partNo: 'ST-2081', group: 'B', machine: 'B12', requestedBy: 'ทีมผลิต B', requestedAt: '02 ธ.ค. 2569 · 07:55', reason: 'ตรวจหลังทำความสะอาด', status: 'ready', decisionNote: 'ยืนยันพร้อมใช้งานแล้ว', reviewedAt: '02 ธ.ค. 2569 · 08:25', reviewedAtSort: Date.parse('2026-12-02T08:25:00+07:00') },
  { id: 'REQ-006', dieNo: 'LM-2110', partNo: 'RT-3107', group: 'C', machine: 'C11', requestedBy: 'ทีมผลิต C', requestedAt: '02 ธ.ค. 2569 · 08:10', reason: 'ตรวจหลังซ่อมบำรุง', status: 'hold', decisionNote: 'พบรอยที่ผิวหน้าแม่พิมพ์ รอตรวจซ้ำ', reviewedAt: '02 ธ.ค. 2569 · 09:05', reviewedAtSort: Date.parse('2026-12-02T09:05:00+07:00') },
];

@Component({
  selector: 'app-confirm-die',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './confirm-die.component.html',
  styleUrl: './confirm-die.component.css',
})
export class ConfirmDieComponent {
  @ViewChild('holdDialog') holdDialog?: ElementRef<HTMLDialogElement>;

  readonly records = signal<DieConfirmation[]>(sampleDies.map(die => ({ ...die })));
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('pending');
  readonly groupFilter = signal('all');
  readonly selectedId = signal<string | null>(sampleDies[0].id);
  readonly historyMode = computed(() => this.statusFilter() === 'confirmed');

  readonly counts = computed(() => {
    const records = this.records();
    return {
      all: records.length,
      pending: records.filter(die => die.status === 'pending').length,
      ready: records.filter(die => die.status === 'ready').length,
      hold: records.filter(die => die.status === 'hold').length,
      confirmed: records.filter(die => die.status !== 'pending').length,
    };
  });
  readonly groups = computed(() => [...new Set(this.records().map(die => die.group))].sort());
  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const results = this.records().filter(die =>
      (this.historyMode() ? die.status !== 'pending' : die.status === 'pending') &&
      (this.groupFilter() === 'all' || die.group === this.groupFilter()) &&
      (!query || [die.dieNo, die.partNo, die.machine, die.id].some(value => value.toLocaleLowerCase().includes(query)))
    );
    return this.historyMode() ? results.sort((a, b) => (b.reviewedAtSort ?? 0) - (a.reviewedAtSort ?? 0)) : results;
  });
  readonly selected = computed(() => this.records().find(die => die.id === this.selectedId()) ?? null);

  note = '';
  feedback = '';

  get canMarkReady(): boolean {
    return this.selected()?.status === 'pending';
  }

  get canMarkHold(): boolean {
    return this.selected()?.status === 'pending' && !!this.note.trim();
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
    if (this.canMarkReady) this.recordDecision('ready');
  }

  openHoldDialog(): void {
    if (this.selected()?.status !== 'pending') return;
    this.note = '';
    this.holdDialog?.nativeElement.showModal();
  }

  confirmHold(): void {
    if (!this.canMarkHold) return;
    this.recordDecision('hold');
    this.holdDialog?.nativeElement.close();
  }

  private recordDecision(status: 'ready' | 'hold'): void {
    const die = this.selected();
    if (!die || die.status !== 'pending') return;

    this.records.update(records => records.map(record => record.id === die.id ? {
      ...record,
      status,
      decisionNote: status === 'hold' ? this.note.trim() : undefined,
      reviewedAt: new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
      reviewedAtSort: Date.now(),
    } : record));
    this.feedback = `${die.dieNo}: เปลี่ยนสถานะเป็น${status === 'ready' ? 'พร้อมใช้' : 'ยังไม่พร้อม'}ในหน้าตัวอย่างแล้ว`;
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
