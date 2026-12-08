import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';

interface LookupOption {
  id: number;
  name: string;
}

interface DieMapping {
  id?: number;
  target: number | null;
  Group: LookupOption;
  Machine: LookupOption;
}

interface DieRow extends LookupOption {
  status: string;
  MapDieMachineGroup?: DieMapping[];
}

interface DieTableRow extends DieRow {
  groupNames: string;
  machineNames: string;
  targetValues: string;
}

interface UnconfirmedSave {
  name: string;
  status: number;
  update?: DieUpdate;
}

interface DieUpdate {
  dieId: number;
  name: string;
  groupId: number;
  machineId: number;
  target: number;
  mappingId?: number;
}

interface LookupField {
  id: string;
  label: string;
  options: LookupOption[];
  query: string;
  selected: LookupOption | null;
  expanded: boolean;
  activeIndex: number;
}

const dieAlert = Swal.mixin({
  confirmButtonText: 'ตกลง',
  confirmButtonColor: '#176273',
  heightAuto: false,
});

const saveErrors = new Map([
  ['Die_name_already', 'มีแม่พิมพ์ชื่อนี้อยู่แล้ว กรุณาระบุชื่ออื่น'],
  ['die_not_found', 'ไม่พบแม่พิมพ์นี้ในระบบ กรุณารีเฟรชรายการ'],
  ['die_mapping_not_found', 'ไม่พบคู่ที่เลือก กรุณารีเฟรชรายการ'],
  ['die_mapping_id_required', 'แม่พิมพ์มีหลายคู่ กรุณารีเฟรชรายการแล้วเลือกคู่ที่จะแก้ไข'],
  ['group_not_found', 'Group ที่เลือกไม่มีในรายการที่เปิดใช้งาน กรุณาโหลดรายการใหม่'],
  ['machine_not_found', 'Machine ที่เลือกไม่มีในรายการที่เปิดใช้งาน กรุณาโหลดรายการใหม่'],
  ['die_update_conflict', 'ข้อมูลถูกแก้ไขพร้อมกัน กรุณารีเฟรชแล้วลองอีกครั้ง'],
]);

function createLookup(id: string, label: string): LookupField {
  return { id, label, options: [], query: '', selected: null, expanded: false, activeIndex: -1 };
}

@Component({
  selector: 'app-die',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './die.component.html',
  styleUrls: ['../management-page.css', './die.component.css'],
})
export class DieComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly group = createLookup('die-group', 'Group');
  private readonly machine = createLookup('die-machine', 'Machine');
  readonly lookups = [this.group, this.machine];

  readonly dies = signal<DieTableRow[]>([]);
  readonly nameFilter = signal('');
  readonly groupFilter = signal<number | null>(null);
  readonly machineFilter = signal<number | null>(null);
  readonly hasFilters = computed(() => Boolean(this.nameFilter().trim()) ||
    this.groupFilter() !== null || this.machineFilter() !== null);
  readonly filterOptions = computed(() => {
    const groups = new Map<number, LookupOption>();
    const machines = new Map<number, LookupOption>();
    for (const die of this.dies()) {
      for (const { Group, Machine } of die.MapDieMachineGroup ?? []) {
        groups.set(Group.id, Group);
        machines.set(Machine.id, Machine);
      }
    }

    const byName = (a: LookupOption, b: LookupOption) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return { groups: [...groups.values()].sort(byName), machines: [...machines.values()].sort(byName) };
  });
  readonly filteredDies = computed(() => {
    const name = this.nameFilter().trim().toLowerCase();
    const groupId = this.groupFilter();
    const machineId = this.machineFilter();
    const dies = this.dies();
    if (!this.hasFilters()) return dies;

    return dies.filter(die => die.name.toLowerCase().includes(name) &&
      ((groupId === null && machineId === null) || die.MapDieMachineGroup?.some(mapping =>
        (groupId === null || mapping.Group.id === groupId) &&
        (machineId === null || mapping.Machine.id === machineId))));
  });

  name = '';
  target: number | null = null;
  editingDie: DieRow | null = null;
  editingMapping: DieMapping | null = null;
  isLoading = false;
  isLoadingOptions = false;
  isSaving = false;
  listError = '';
  optionsError = '';
  saveFeedback: { text: string; confirmed: boolean } | null = null;

  constructor(private readonly http: HttpClient, private readonly auth: PlanningAuthService) {}

  get isAdmin(): boolean {
    return this.auth.getCurrentUser()?.role?.toLowerCase() === 'admin';
  }

  get editMappings(): DieMapping[] {
    return this.editingDie?.MapDieMachineGroup ?? [];
  }

  get needsMapping(): boolean {
    return this.editMappings.length > 1 && this.editingMapping?.id == null;
  }

  get canSave(): boolean {
    return Boolean(this.name.trim() && !this.needsMapping &&
      this.target !== null && Number.isInteger(this.target) && this.target >= 0 && this.target <= 2147483647 &&
      this.hasSelectedOption(this.group) && this.hasSelectedOption(this.machine) &&
      !this.isLoading && !this.isLoadingOptions && !this.isSaving);
  }

  ngOnInit(): void {
    this.loadDies();
  }

  clearFilters(): void {
    this.nameFilter.set('');
    this.groupFilter.set(null);
    this.machineFilter.set(null);
  }

  loadDies(saveToCheck?: UnconfirmedSave): void {
    if (!this.isAdmin || this.isLoading || this.isSaving) return;

    this.isLoading = true;
    this.listError = '';
    this.http.get<{ results: DieRow[] }>(config.apiServer + '/api/die/list')
      .pipe(
        catchError(() => {
          this.listError = 'โหลดรายการแม่พิมพ์ไม่สำเร็จ กรุณาลองรีเฟรชอีกครั้ง';
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(response => {
        this.isLoading = false;
        const results = Array.isArray(response?.results) ? response.results : null;
        if (results) {
          this.dies.set(results.map(die => ({
            ...die,
            groupNames: die.MapDieMachineGroup?.map(mapping => mapping.Group.name).join(', ') || '—',
            machineNames: die.MapDieMachineGroup?.map(mapping => mapping.Machine.name).join(', ') || '—',
            targetValues: die.MapDieMachineGroup?.map(mapping =>
              mapping.target == null ? '—' : mapping.target.toLocaleString('en-US')).join(', ') || '—',
          })));
          const { groups, machines } = this.filterOptions();
          if (!groups.some(group => group.id === this.groupFilter())) this.groupFilter.set(null);
          if (!machines.some(machine => machine.id === this.machineFilter())) this.machineFilter.set(null);
        } else {
          this.listError ||= 'รูปแบบรายการแม่พิมพ์ไม่ถูกต้อง กรุณาลองรีเฟรชอีกครั้ง';
        }
        if (saveToCheck) this.reportSaveCheck(saveToCheck, results);
      });
  }

  openForm(dialog: HTMLDialogElement, die: DieRow | null = null): void {
    if (!this.isAdmin || this.isLoading || this.isSaving) return;

    this.editingDie = die;
    this.name = die?.name ?? '';
    this.selectMapping(this.editMappings.length === 1 ? this.editMappings[0] : null);
    dialog.showModal();
    this.loadOptions();
  }

  selectMapping(mapping: DieMapping | null): void {
    this.editingMapping = mapping;
    this.target = mapping?.target ?? null;
    this.selectOption(this.group, mapping?.Group ?? null);
    this.selectOption(this.machine, mapping?.Machine ?? null);
  }

  hasSelectedOption(field: LookupField): boolean {
    return field.options.some(option => option.id === field.selected?.id);
  }

  loadOptions(): void {
    if (!this.isAdmin || this.isLoadingOptions || this.isSaving) return;

    this.isLoadingOptions = true;
    this.optionsError = '';
    this.group.options = [];
    this.machine.options = [];
    forkJoin({
      groups: this.http.get<{ results: LookupOption[] }>(config.apiServer + '/api/group/list'),
      machines: this.http.get<{ results: LookupOption[] }>(config.apiServer + '/api/machine/list'),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ groups, machines }) => {
        this.isLoadingOptions = false;
        if (Array.isArray(groups?.results) && Array.isArray(machines?.results)) {
          this.group.options = groups.results;
          this.machine.options = machines.results;
        } else {
          this.optionsError = 'ข้อมูล Group หรือ Machine ไม่ครบ กรุณาลองโหลดใหม่';
        }
      },
      error: () => {
        this.isLoadingOptions = false;
        this.optionsError = 'โหลดรายการ Group หรือ Machine ไม่สำเร็จ';
      },
    });
  }

  matchingOptions(field: LookupField): LookupOption[] {
    const query = field.query.trim().toLowerCase();
    return query ? field.options.filter(option => option.name.toLowerCase().includes(query)) : field.options;
  }

  search(field: LookupField, query: string): void {
    field.query = query;
    field.selected = null;
    field.expanded = true;
    field.activeIndex = -1;
  }

  selectOption(field: LookupField, option: LookupOption | null, input?: HTMLInputElement): void {
    field.selected = option;
    field.query = option?.name ?? '';
    if (input) input.value = field.query;
    field.expanded = false;
    field.activeIndex = -1;
  }

  finishSearch(field: LookupField, input: HTMLInputElement): void {
    field.expanded = false;
    field.activeIndex = -1;
    if (field.selected) return;

    const matches = this.matchingOptions(field);
    const exact = this.exactMatch(field.query, matches);
    if (exact) {
      this.selectOption(field, exact, input);
    } else if (!matches.length || !field.query.trim()) {
      field.query = '';
      input.value = '';
    }
  }

  onLookupKey(event: KeyboardEvent, field: LookupField, input: HTMLInputElement): void {
    if (event.isComposing) return;

    const matches = this.matchingOptions(field);
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        field.expanded = true;
        if (!matches.length) return;

        const next = event.key === 'ArrowDown'
          ? (field.activeIndex + 1) % matches.length
          : field.activeIndex <= 0 ? matches.length - 1 : field.activeIndex - 1;
        field.activeIndex = next;
        const optionId = field.id + '-option-' + matches[next].id;
        requestAnimationFrame(() => input.ownerDocument.getElementById(optionId)?.scrollIntoView({ block: 'nearest' }));
        break;
      }
      case 'Enter': {
        event.preventDefault();
        const option = matches[field.activeIndex] ?? this.exactMatch(field.query, matches) ??
          (field.query.trim() && matches.length === 1 ? matches[0] : undefined);
        if (option) {
          this.selectOption(field, option, input);
        } else if (!matches.length) {
          this.finishSearch(field, input);
        } else {
          field.expanded = true;
        }
        break;
      }
      case 'Escape':
        if (field.expanded) {
          event.preventDefault();
          event.stopPropagation();
          field.expanded = false;
          field.activeIndex = -1;
        }
        break;
    }
  }

  saveDie(dialog: HTMLDialogElement): void {
    const { selected: group } = this.group;
    const { selected: machine } = this.machine;
    const target = this.target;
    if (!this.isAdmin || !dialog.open || !this.canSave || !group || !machine || target === null) return;

    const payload = { name: this.name.trim(), groupId: group.id, machineId: machine.id, target };
    const mappingId = this.editingMapping?.id;
    const update: DieUpdate | undefined = this.editingDie
      ? { ...payload, dieId: this.editingDie.id, ...(mappingId == null ? {} : { mappingId }) }
      : undefined;
    const action = update ? 'แก้ไข' : 'เพิ่ม';
    this.isSaving = true;
    this.saveFeedback = null;
    this.http.post(config.apiServer + (update ? '/api/die/update' : '/api/die/create'), update ?? payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.saveFeedback = { text: `${action}แม่พิมพ์ “${payload.name}” แล้ว`, confirmed: true };
          dialog.close();
          void dieAlert.fire({ icon: 'success', title: `${action}แม่พิมพ์เรียบร้อยแล้ว`, text: payload.name });
          this.loadDies();
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          dialog.close();
          if (error.status === 0 || error.status >= 500) {
            this.saveFeedback = {
              text: `กำลังตรวจสอบ “${payload.name}” ในรายการแม่พิมพ์...`,
              confirmed: false,
            };
            this.loadDies({ name: payload.name, status: error.status, update });
            return;
          }

          const message = error.error?.message;
          void dieAlert.fire({
            icon: saveErrors.has(message) ? 'warning' : 'error',
            title: `${action}แม่พิมพ์ไม่สำเร็จ`,
            text: saveErrors.get(message) ?? 'กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง',
            didClose: () => {
              if (dialog.isConnected && this.isAdmin) dialog.showModal();
            },
          });
        },
      });
  }

  private reportSaveCheck({ name, status, update }: UnconfirmedSave, results: DieRow[] | null): void {
    const match = update ? this.matchesUpdate(results, update) : results?.some(die => die.name === name);
    if (match) {
      const title = update ? 'พบข้อมูลแม่พิมพ์ตามที่แก้ไขแล้ว' : 'พบแม่พิมพ์ในรายการแล้ว';
      this.saveFeedback = { text: `${title} “${name}”`, confirmed: true };
      void dieAlert.fire({ icon: 'success', title, text: name });
      return;
    }

    const reason = status === 0 ? 'ไม่ได้รับผลตอบกลับจากเซิร์ฟเวอร์' : `เซิร์ฟเวอร์ตอบ HTTP ${status}`;
    const check = results
      ? (update ? 'ยังไม่พบข้อมูลที่ตรงกับการแก้ไข' : `ยังไม่พบ “${name}” ในรายการ`)
      : 'โหลดรายการเพื่อตรวจสอบไม่สำเร็จ';
    this.saveFeedback = { text: `${reason} และ${check} กรุณารีเฟรชก่อนบันทึกอีกครั้ง`, confirmed: false };
    void dieAlert.fire({ icon: 'warning', title: 'ยังยืนยันผลการบันทึกไม่ได้', text: this.saveFeedback.text });
  }

  private matchesUpdate(results: DieRow[] | null, update: DieUpdate): boolean {
    const die = results?.find(row => row.id === update.dieId && row.name === update.name);
    return die?.MapDieMachineGroup?.some(mapping =>
      (update.mappingId == null || mapping.id === update.mappingId) &&
      mapping.Group.id === update.groupId && mapping.Machine.id === update.machineId &&
      mapping.target === update.target,
    ) ?? false;
  }

  private exactMatch(query: string, matches: LookupOption[]): LookupOption | undefined {
    const normalized = query.trim().toLowerCase();
    const exact = matches.filter(option => option.name.trim().toLowerCase() === normalized);
    return exact.length === 1 ? exact[0] : undefined;
  }
}
