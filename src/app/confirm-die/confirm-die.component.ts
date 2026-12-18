import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import config from '../../config';

type DieStatus = 'ready' | 'hold';
type StatusFilter = 'all' | DieStatus;

interface DieConfirmRow {
  dieId: number;
  dieName: string;
  dieState: string | null;
  groupId: number | null;
  groupName: string;
  machine: string;
  piority: 'stamping' | 'standby' | '';
}

interface DieConfirmation extends DieConfirmRow {
  key: string;
  status: DieStatus;
}

interface UpdateDieConfirmResponse {
  data?: { die?: { state: string | null } };
}

@Component({
  selector: 'app-confirm-die',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './confirm-die.component.html',
  styleUrl: './confirm-die.component.css',
})
export class ConfirmDieComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly records = signal<DieConfirmation[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly groupFilter = signal('all');
  readonly selectedKey = signal<string | null>(null);
  readonly loading = signal(false);
  readonly savingDieId = signal<number | null>(null);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly feedback = signal('');

  readonly counts = computed(() => {
    const records = this.records();
    return {
      all: records.length,
      ready: records.filter(die => die.status === 'ready').length,
      hold: records.filter(die => die.status === 'hold').length,
    };
  });
  readonly groups = computed(() => {
    const groups = new Map<number, string>();
    for (const die of this.records()) {
      if (die.groupId !== null) groups.set(die.groupId, die.groupName);
    }
    return [...groups.entries()].map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  });
  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.records().filter(die =>
      (this.statusFilter() === 'all' || die.status === this.statusFilter()) &&
      (this.groupFilter() === 'all' || String(die.groupId) === this.groupFilter()) &&
      (!query || [die.dieName, die.groupName, die.machine, die.piority]
        .some(value => value.toLocaleLowerCase().includes(query)))
    );
  });
  readonly selected = computed(() => this.records().find(die => die.key === this.selectedKey()) ?? null);

  ngOnInit(): void {
    this.loadDieConfirm();
  }

  get canEdit(): boolean {
    const userId = Number(localStorage.getItem('planning_userId'));
    return !!localStorage.getItem('planning_token') && Number.isInteger(userId) && userId > 0;
  }

  loadDieConfirm(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.loadError.set('');
    this.http.get<{ results: DieConfirmRow[] }>(config.apiServer + '/api/die/listDieConfirm')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          const seenDieIds = new Set<number>();
          const records = (Array.isArray(response?.results) ? response.results : [])
            .filter(row => {
              if (seenDieIds.has(row.dieId)) return false;
              seenDieIds.add(row.dieId);
              return true;
            }).map(row => ({
            ...row,
            key: String(row.dieId),
            status: row.dieState === 'true' ? 'ready' as const : 'hold' as const,
          }));
          this.records.set(records);
          this.loading.set(false);
          this.syncSelection();
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('โหลดรายการแม่พิมพ์ไม่สำเร็จ');
        },
      });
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
    this.selectedKey.set(die.key);
    this.saveError.set('');
    this.feedback.set('');
  }

  priorityLabel(piority: DieConfirmRow['piority']): string {
    return piority === 'stamping' ? 'Stamping' : piority === 'standby' ? 'Stand By' : 'ยังไม่ขึ้นเครื่อง';
  }

  markReady(): void {
    const die = this.selected();
    if (die) this.updateStatus(die, 'ready');
  }

  markHold(): void {
    const die = this.selected();
    if (die) this.updateStatus(die, 'hold');
  }

  toggleStatus(die: DieConfirmation): void {
    this.selectedKey.set(die.key);
    this.updateStatus(die, die.status === 'ready' ? 'hold' : 'ready');
  }

  private updateStatus(die: DieConfirmation, status: DieStatus): void {
    if (die.status === status || this.savingDieId() !== null) return;
    const userId = Number(localStorage.getItem('planning_userId'));
    const token = localStorage.getItem('planning_token');
    if (!this.canEdit || !token) {
      this.saveError.set('กรุณาเข้าสู่ระบบก่อนเปลี่ยนสถานะ');
      return;
    }

    const dieState = status === 'ready' ? 'true' : 'false';
    this.savingDieId.set(die.dieId);
    this.saveError.set('');
    this.feedback.set('');
    this.http.post<UpdateDieConfirmResponse>(
      config.apiServer + '/api/die/updateDieConfirm',
      { dieId: die.dieId, dieState, userId },
      { headers: { Authorization: `Bearer ${token}` } }
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        const savedState = response?.data?.die?.state ?? dieState;
        const savedStatus: DieStatus = savedState === 'true' ? 'ready' : 'hold';
        this.records.update(records => records.map(record => record.dieId === die.dieId
          ? { ...record, dieState: savedState, status: savedStatus }
          : record));
        this.savingDieId.set(null);
        this.feedback.set(`${die.dieName}: เปลี่ยนสถานะเป็น${savedStatus === 'ready' ? 'พร้อมใช้' : 'ยังไม่พร้อม'}แล้ว`);
        this.syncSelection();
      },
      error: () => {
        this.savingDieId.set(null);
        this.saveError.set(`บันทึกสถานะ ${die.dieName} ไม่สำเร็จ`);
      },
    });
  }

  private syncSelection(): void {
    const visible = this.filtered();
    if (!visible.some(die => die.key === this.selectedKey())) {
      this.selectedKey.set(visible[0]?.key ?? null);
    }
  }
}
