import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';

interface Option { id: number; name: string; }
interface DieRow extends Option { state: string | null; status: string; timeStmp?: string | null; }
interface MappingRow {
  id: number; dieId: number; groupId: number; machineId: number; target: number | null;
  Die: Option; Group: Option; Machine: Option;
}
interface MasterImportResult {
  message: string;
  rows: { mater: number; machine: number };
  summary: {
    machines: { created: number; normalized: number; unchanged: number };
    dies: { created: number; normalized: number; unchanged: number };
    mappings: { created: number; updated: number; unchanged: number };
  };
  conflictCount: number;
  conflicts: { group: string; die: string; machine: string; firstRow: number;
    lastRow: number; previousTarget: number; target: number }[];
}
interface ClearMasterPreview {
  message: string;
  counts: { machines: number; dies: number; mappings: number };
  blockers: { model: string; count: number }[];
  snapshotToken: string;
}
interface LookupField {
  id: string; label: string; options: Option[]; query: string;
  selected: Option | null; expanded: boolean; activeIndex: number;
}
type Panel = 'die' | 'mapping';

const dieAlert = Swal.mixin({
  confirmButtonText: 'ตกลง', confirmButtonColor: '#176273', heightAuto: false,
});
const saveErrors = new Map([
  ['missing_required_fields', 'กรุณากรอกข้อมูลให้ครบ'],
  ['invalid_die_update_fields', 'ข้อมูลที่กรอกไม่ถูกต้อง'],
  ['Die_name_already', 'มีแม่พิมพ์ชื่อนี้อยู่แล้ว กรุณาระบุชื่ออื่น'],
  ['die_not_found', 'ไม่พบแม่พิมพ์นี้ในระบบ กรุณารีเฟรชรายการ'],
  ['die_mapping_not_found', 'ไม่พบคู่ที่เลือก กรุณารีเฟรชรายการ'],
  ['group_not_found', 'Group ที่เลือกไม่มีในรายการที่เปิดใช้งาน กรุณาโหลดรายการใหม่'],
  ['machine_not_found', 'Machine ที่เลือกไม่มีในรายการที่เปิดใช้งาน กรุณาโหลดรายการใหม่'],
  ['map_dieMachineGroup_already', 'มีการจับคู่ Die, Group และ Machine นี้อยู่แล้ว'],
]);
function createLookup(id: string, label: string): LookupField {
  return { id, label, options: [], query: '', selected: null, expanded: false, activeIndex: -1 };
}

@Component({
  selector: 'app-die',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './die.component.html',
  styleUrls: ['../management-page.css', './die.component.css'],
})
export class DieComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dieLookup = createLookup('map-die', 'Die');
  private readonly groupLookup = createLookup('map-group', 'Group');
  private readonly machineLookup = createLookup('map-machine', 'Machine');
  readonly mappingLookups = [this.dieLookup, this.groupLookup, this.machineLookup];

  activePanel: Panel = 'die';
  readonly dies = signal<DieRow[]>([]);
  readonly mappings = signal<MappingRow[]>([]);
  readonly dieSearch = signal('');
  readonly mappingSearch = signal('');
  readonly groupFilter = signal<number | null>(null);
  readonly machineFilter = signal<number | null>(null);
  readonly filteredDies = computed(() => {
    const query = this.dieSearch().trim().toLowerCase();
    return query ? this.dies().filter(die => die.name.toLowerCase().includes(query)) : this.dies();
  });
  readonly mappingFilterOptions = computed(() => {
    const groups = new Map<number, Option>();
    const machines = new Map<number, Option>();
    for (const mapping of this.mappings()) {
      groups.set(mapping.Group.id, mapping.Group);
      machines.set(mapping.Machine.id, mapping.Machine);
    }
    const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, undefined, { numeric: true });
    return { groups: [...groups.values()].sort(byName), machines: [...machines.values()].sort(byName) };
  });
  readonly filteredMappings = computed(() => {
    const query = this.mappingSearch().trim().toLowerCase();
    return this.mappings().filter(mapping =>
      (!query || [mapping.Die.name, mapping.Group.name, mapping.Machine.name]
        .some(name => name.toLowerCase().includes(query))) &&
      (this.groupFilter() === null || mapping.groupId === this.groupFilter()) &&
      (this.machineFilter() === null || mapping.machineId === this.machineFilter())
    );
  });

  editingDie: DieRow | null = null;
  editingMapping: MappingRow | null = null;
  dieName = '';
  target: number | null = null;
  isLoadingDies = false;
  isLoadingMappings = false;
  isLoadingOptions = false;
  isSaving = false;
  dieListError = '';
  mappingListError = '';
  optionsError = '';
  dieFormError = '';
  mappingFormError = '';
  dieFeedback = '';
  mappingFeedback = '';
  selectedMasterFile: File | null = null;
  masterPreview: MasterImportResult | null = null;
  masterError = '';
  masterFeedback = '';
  isCheckingMaster = false;
  clearPreview: ClearMasterPreview | null = null;
  isLoadingClearPreview = false;
  clearError = '';
  clearFeedback = '';

  constructor(private readonly http: HttpClient, private readonly auth: PlanningAuthService) {}

  get isAdmin(): boolean { return this.auth.getCurrentUser()?.role?.toLowerCase() === 'admin'; }
  get canSaveDie(): boolean { return this.isAdmin && !this.isSaving && !!this.dieName.trim(); }
  get canSaveMapping(): boolean {
    return this.isAdmin && !this.isSaving && !this.isLoadingOptions &&
      this.target !== null && Number.isInteger(this.target) && this.target >= 0 && this.target <= 2147483647 &&
      (this.editingMapping !== null || this.hasSelectedOption(this.dieLookup)) &&
      this.hasSelectedOption(this.groupLookup) && this.hasSelectedOption(this.machineLookup);
  }

  ngOnInit(): void {
    if (!this.isAdmin) return;
    this.loadDies();
    this.loadMappings();
  }
  selectPanel(panel: Panel): void { this.activePanel = panel; }
  clearMappingFilters(): void {
    this.mappingSearch.set('');
    this.groupFilter.set(null);
    this.machineFilter.set(null);
  }

  selectMasterFile(input: HTMLInputElement): void {
    this.selectedMasterFile = null;
    this.masterPreview = null;
    this.masterError = '';
    this.masterFeedback = '';
    const file = input.files?.[0];
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      this.masterError = 'กรุณาเลือกไฟล์ .xlsx';
      return;
    }
    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      this.masterError = 'ไฟล์ต้องมีข้อมูลและมีขนาดไม่เกิน 5 MB';
      return;
    }
    this.selectedMasterFile = file;
  }

  previewMaster(): void {
    if (!this.isAdmin || !this.selectedMasterFile || this.isCheckingMaster || this.isSaving || this.isLoadingClearPreview) return;
    this.isCheckingMaster = true;
    this.masterError = '';
    this.masterPreview = null;
    this.http.post<MasterImportResult>(config.apiServer + '/api/die/importMaster?preview=true',
      this.selectedMasterFile, { headers: this.masterImportHeaders() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isCheckingMaster = false;
          if (response?.message === 'preview_master_success') this.masterPreview = response;
          else this.masterError = 'ตรวจไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง';
        },
        error: (error: HttpErrorResponse) => {
          this.isCheckingMaster = false;
          this.masterError = this.masterImportError(error);
        },
      });
  }

  importMaster(input: HTMLInputElement): void {
    if (!this.isAdmin || !this.selectedMasterFile || !this.masterPreview || this.isSaving || this.isCheckingMaster || this.isLoadingClearPreview) return;
    this.isSaving = true;
    this.masterError = '';
    this.http.post<MasterImportResult>(config.apiServer + '/api/die/importMaster',
      this.selectedMasterFile, { headers: this.masterImportHeaders() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isSaving = false;
          if (response?.message !== 'import_master_success') {
            this.masterError = 'ยังยืนยันผลการนำเข้าไม่ได้ กรุณารีเฟรชรายการ';
            return;
          }
          const { machines, dies, mappings } = response.summary;
          this.masterFeedback = `นำเข้าสำเร็จ: เพิ่ม Machine ${machines.created}, Die ${dies.created}, ปรับชื่อ Die ${dies.normalized}, เพิ่มคู่จับงาน ${mappings.created} และอัปเดต Target ${mappings.updated} รายการ`;
          this.masterPreview = null;
          this.clearPreview = null;
          this.selectedMasterFile = null;
          input.value = '';
          this.loadDies();
          this.loadMappings();
          void dieAlert.fire({ icon: 'success', title: 'นำเข้า Master เรียบร้อยแล้ว', text: this.masterFeedback });
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.masterError = error.status === 0 || error.status >= 500
            ? 'ยังยืนยันผลการนำเข้าไม่ได้ กรุณารีเฟรชรายการก่อนลองอีกครั้ง'
            : this.masterImportError(error);
          if (error.status === 0 || error.status >= 500) {
            this.masterPreview = null;
            this.loadDies();
            this.loadMappings();
          }
        },
      });
  }

  loadClearPreview(): void {
    if (!this.isAdmin || this.isSaving || this.isCheckingMaster || this.isLoadingClearPreview) return;
    this.isLoadingClearPreview = true;
    this.clearPreview = null;
    this.clearError = '';
    this.clearFeedback = '';
    this.http.get<ClearMasterPreview>(config.apiServer + '/api/die/clearMasterPreview',
      { headers: { Authorization: `Bearer ${localStorage.getItem('planning_token') ?? ''}` } })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isLoadingClearPreview = false;
          if (response?.message === 'preview_clear_master_success') this.clearPreview = response;
          else this.clearError = 'ตรวจจำนวนข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง';
        },
        error: () => {
          this.isLoadingClearPreview = false;
          this.clearError = 'ตรวจจำนวนข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง';
        },
      });
  }

  async clearMaster(input: HTMLInputElement): Promise<void> {
    const preview = this.clearPreview;
    if (!this.isAdmin || !preview || preview.blockers.length || this.isSaving ||
        this.isCheckingMaster || this.isLoadingClearPreview) return;
    const total = preview.counts.machines + preview.counts.dies + preview.counts.mappings;
    if (!total) return;
    const confirmation = await dieAlert.fire({
      icon: 'warning',
      title: 'ล้างข้อมูล Master ทั้ง 3 model',
      text: `จะลบ Machine ${preview.counts.machines}, Die ${preview.counts.dies} และคู่จับงาน ${preview.counts.mappings} รายการถาวร`,
      input: 'text',
      inputLabel: 'พิมพ์คำว่า ล้างข้อมูล เพื่อยืนยัน',
      inputValidator: value => value === 'ล้างข้อมูล' ? undefined : 'กรุณาพิมพ์ ล้างข้อมูล ให้ตรง',
      showCancelButton: true,
      cancelButtonText: 'ยกเลิก',
      confirmButtonText: 'ล้างข้อมูลทั้งหมด',
      confirmButtonColor: '#b42318',
    });
    if (!confirmation.isConfirmed || confirmation.value !== 'ล้างข้อมูล') return;
    this.isSaving = true;
    this.clearError = '';
    this.http.delete<{ message: string; counts: ClearMasterPreview['counts'] }>(
      config.apiServer + '/api/die/clearMaster', {
        body: { snapshotToken: preview.snapshotToken },
        headers: {
          Authorization: `Bearer ${localStorage.getItem('planning_token') ?? ''}`,
          'X-Confirm-Clear': 'CLEAR_MACHINE_DIE_MAP',
        },
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isSaving = false;
          this.clearPreview = null;
          if (response?.message !== 'clear_master_success') {
            this.clearError = 'ยังยืนยันผลการล้างข้อมูลไม่ได้ กรุณารีเฟรชรายการ';
            this.loadDies();
            this.loadMappings();
            return;
          }
          this.dies.set([]);
          this.mappings.set([]);
          this.masterPreview = null;
          this.selectedMasterFile = null;
          input.value = '';
          this.clearFeedback = `ล้าง Machine ${response.counts.machines}, Die ${response.counts.dies} และคู่จับงาน ${response.counts.mappings} รายการแล้ว`;
          this.loadDies();
          this.loadMappings();
          void dieAlert.fire({ icon: 'success', title: 'ล้างข้อมูลเรียบร้อยแล้ว', text: this.clearFeedback });
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.clearPreview = null;
          if (error.error?.message === 'master_changed')
            this.clearError = 'ข้อมูลเปลี่ยนหลังจากตรวจจำนวน กรุณาตรวจจำนวนใหม่ก่อนล้าง';
          else if (error.error?.message === 'master_has_references') {
            const blockers = error.error?.blockers as ClearMasterPreview['blockers'] | undefined;
            this.clearError = blockers?.length
              ? `ล้างไม่ได้ เพราะมีข้อมูลอ้างอิง: ${blockers.map(item => `${item.model} ${item.count}`).join(', ')}`
              : 'ล้างไม่ได้ เพราะมีข้อมูลจากตารางอื่นอ้างอิง Machine หรือ Die';
          } else this.clearError = error.status === 0 || error.status >= 500
            ? 'ยังยืนยันผลการล้างข้อมูลไม่ได้ กรุณารีเฟรชรายการก่อนลองอีกครั้ง'
            : 'ล้างข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง';
          if (error.status === 0 || error.status >= 500) {
            this.loadDies();
            this.loadMappings();
          }
        },
      });
  }

  private masterImportHeaders(): { [name: string]: string } {
    return {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      Authorization: `Bearer ${localStorage.getItem('planning_token') ?? ''}`,
    };
  }

  private masterImportError(error: HttpErrorResponse): string {
    const body = error.error;
    if (Array.isArray(body?.issues) && body.issues.length) return body.issues.slice(0, 5).join(' • ');
    if (typeof body?.detail === 'string') return body.detail;
    if (body?.message === 'invalid_master_template') return 'รูปแบบไฟล์ไม่ตรงกับ Master Boad Planning (ต้องมีชีต Mater และ Machine)';
    if (body?.message === 'invalid_master_file') return 'อ่านไฟล์ Excel ไม่ได้ กรุณาตรวจสอบไฟล์ .xlsx';
    if (body?.message === 'master_file_too_large') return 'ไฟล์มีขนาดเกิน 5 MB';
    if (error.status === 401 || error.status === 403) return 'บัญชีนี้ไม่มีสิทธิ์นำเข้า Master กรุณาเข้าสู่ระบบด้วย Admin';
    return 'นำเข้า Master ไม่สำเร็จ กรุณาลองอีกครั้ง';
  }

  loadDies(): void {
    if (!this.isAdmin || this.isLoadingDies || this.isSaving) return;
    this.isLoadingDies = true;
    this.dieListError = '';
    this.http.get<{ results: DieRow[] }>(config.apiServer + '/api/die/list')
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isLoadingDies = false;
          if (Array.isArray(response?.results)) this.dies.set(response.results);
          else this.dieListError = 'รูปแบบรายการ Die ไม่ถูกต้อง กรุณาลองรีเฟรช';
        },
        error: () => {
          this.isLoadingDies = false;
          this.dieListError = 'โหลดรายการ Die ไม่สำเร็จ กรุณาลองรีเฟรช';
        },
      });
  }

  loadMappings(): void {
    if (!this.isAdmin || this.isLoadingMappings || this.isSaving) return;
    this.isLoadingMappings = true;
    this.mappingListError = '';
    this.http.get<{ results: MappingRow[] }>(config.apiServer + '/api/die/listMapDieMachineGroup')
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isLoadingMappings = false;
          if (!Array.isArray(response?.results)) {
            this.mappingListError = 'รูปแบบรายการจับคู่ไม่ถูกต้อง กรุณาลองรีเฟรช';
            return;
          }
          this.mappings.set(response.results);
          const { groups, machines } = this.mappingFilterOptions();
          if (!groups.some(group => group.id === this.groupFilter())) this.groupFilter.set(null);
          if (!machines.some(machine => machine.id === this.machineFilter())) this.machineFilter.set(null);
        },
        error: () => {
          this.isLoadingMappings = false;
          this.mappingListError = 'โหลดรายการจับคู่ไม่สำเร็จ กรุณาลองรีเฟรช';
        },
      });
  }

  openDieForm(dialog: HTMLDialogElement, die: DieRow | null = null): void {
    if (!this.isAdmin || this.isSaving || this.isLoadingDies) return;
    this.editingDie = die;
    this.dieName = die?.name ?? '';
    this.dieFormError = '';
    dialog.showModal();
  }

  openMappingForm(dialog: HTMLDialogElement, mapping: MappingRow | null = null): void {
    if (!this.isAdmin || this.isSaving || this.isLoadingMappings) return;
    this.editingMapping = mapping;
    this.target = mapping?.target ?? null;
    this.mappingFormError = '';
    this.optionsError = '';
    this.selectOption(this.dieLookup, mapping?.Die ?? null);
    this.selectOption(this.groupLookup, mapping?.Group ?? null);
    this.selectOption(this.machineLookup, mapping?.Machine ?? null);
    dialog.showModal();
    this.loadMappingOptions();
  }

  loadMappingOptions(): void {
    if (!this.isAdmin || this.isLoadingOptions || this.isSaving) return;
    this.isLoadingOptions = true;
    this.optionsError = '';
    for (const field of this.mappingLookups) field.options = [];
    forkJoin({
      dies: this.http.get<{ results: DieRow[] }>(config.apiServer + '/api/die/list'),
      groups: this.http.get<{ results: Option[] }>(config.apiServer + '/api/group/list'),
      machines: this.http.get<{ results: Option[] }>(config.apiServer + '/api/machine/list'),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ dies, groups, machines }) => {
        this.isLoadingOptions = false;
        if (!Array.isArray(dies?.results) || !Array.isArray(groups?.results) || !Array.isArray(machines?.results)) {
          this.optionsError = 'ข้อมูล Die, Group หรือ Machine ไม่ครบ กรุณาลองโหลดใหม่';
          return;
        }
        this.dies.set(dies.results);
        this.dieLookup.options = dies.results;
        this.groupLookup.options = groups.results;
        this.machineLookup.options = machines.results;
      },
      error: () => {
        this.isLoadingOptions = false;
        this.optionsError = 'โหลดรายการ Die, Group หรือ Machine ไม่สำเร็จ';
      },
    });
  }

  hasSelectedOption(field: LookupField): boolean {
    return field.options.some(option => option.id === field.selected?.id);
  }
  matchingOptions(field: LookupField): Option[] {
    const query = field.query.trim().toLowerCase();
    return query ? field.options.filter(option => option.name.toLowerCase().includes(query)) : field.options;
  }
  search(field: LookupField, query: string): void {
    field.query = query;
    field.selected = null;
    field.expanded = true;
    field.activeIndex = -1;
  }
  selectOption(field: LookupField, option: Option | null, input?: HTMLInputElement): void {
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
    const exact = this.exactMatch(field.query, this.matchingOptions(field));
    if (exact) this.selectOption(field, exact, input);
    else { field.query = ''; input.value = ''; }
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
        field.activeIndex = event.key === 'ArrowDown'
          ? (field.activeIndex + 1) % matches.length
          : field.activeIndex <= 0 ? matches.length - 1 : field.activeIndex - 1;
        const optionId = field.id + '-option-' + matches[field.activeIndex].id;
        requestAnimationFrame(() => input.ownerDocument.getElementById(optionId)?.scrollIntoView({ block: 'nearest' }));
        break;
      }
      case 'Enter': {
        event.preventDefault();
        const option = matches[field.activeIndex] ?? this.exactMatch(field.query, matches) ??
          (field.query.trim() && matches.length === 1 ? matches[0] : undefined);
        if (option) this.selectOption(field, option, input);
        else if (!matches.length) this.finishSearch(field, input);
        else field.expanded = true;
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
    if (!dialog.open || !this.canSaveDie) return;
    const name = this.dieName.trim();
    const editing = this.editingDie;
    const url = editing ? '/api/die/update' : '/api/die/create';
    const payload = editing ? { dieId: editing.id, name } : { name };
    const expectedMessage = editing ? 'update_die_success' : 'add_die_success';
    this.isSaving = true;
    this.dieFormError = '';
    this.http.post<{ message: string }>(config.apiServer + url, payload)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isSaving = false;
          if (response?.message !== expectedMessage) {
            this.dieFormError = 'เซิร์ฟเวอร์ตอบกลับไม่ตรงกับผลที่คาดไว้ กรุณารีเฟรชรายการก่อนลองอีกครั้ง';
            return;
          }
          dialog.close();
          this.dieFeedback = `${editing ? 'แก้ไข' : 'เพิ่ม'} Die “${name}” แล้ว`;
          void dieAlert.fire({ icon: 'success', title: 'บันทึก Die เรียบร้อยแล้ว', text: name });
          this.loadDies();
          if (editing) this.loadMappings();
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          if (error.status === 0 || error.status >= 500) {
            dialog.close();
            this.dieFeedback = 'ยังยืนยันผลการบันทึกไม่ได้ กรุณาตรวจสอบรายการก่อนลองอีกครั้ง';
            void dieAlert.fire({ icon: 'warning', title: 'ยังยืนยันผลการบันทึกไม่ได้', text: this.dieFeedback });
            this.loadDies();
            return;
          }
          this.dieFormError = saveErrors.get(error.error?.message) ?? 'บันทึก Die ไม่สำเร็จ กรุณาลองอีกครั้ง';
        },
      });
  }

  saveMapping(dialog: HTMLDialogElement): void {
    if (!dialog.open || !this.canSaveMapping) return;
    const die = this.dieLookup.selected;
    const group = this.groupLookup.selected!;
    const machine = this.machineLookup.selected!;
    const target = this.target!;
    const editing = this.editingMapping;
    const url = editing ? '/api/die/updateMapDieMachineGroup' : '/api/die/mapDieMachineGroup';
    const payload = editing
      ? { mappingId: editing.id, groupId: group.id, machineId: machine.id, target }
      : { dieId: die!.id, groupId: group.id, machineId: machine.id, target };
    const expectedMessage = editing ? 'update_mapDieMachineGroup_success' : 'create_mapDieMachineGroup_success';
    this.isSaving = true;
    this.mappingFormError = '';
    this.http.post<{ message: string }>(config.apiServer + url, payload)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          this.isSaving = false;
          if (response?.message !== expectedMessage) {
            this.mappingFormError = 'เซิร์ฟเวอร์ตอบกลับไม่ตรงกับผลที่คาดไว้ กรุณารีเฟรชรายการก่อนลองอีกครั้ง';
            return;
          }
          dialog.close();
          this.mappingFeedback = `${editing ? 'แก้ไข' : 'เพิ่ม'}การจับคู่ ${die?.name ?? editing?.Die.name} แล้ว`;
          void dieAlert.fire({ icon: 'success', title: 'บันทึกการจับคู่เรียบร้อยแล้ว' });
          this.loadMappings();
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          if (error.status === 0 || error.status >= 500) {
            dialog.close();
            this.mappingFeedback = 'ยังยืนยันผลการบันทึกไม่ได้ กรุณาตรวจสอบรายการก่อนลองอีกครั้ง';
            void dieAlert.fire({ icon: 'warning', title: 'ยังยืนยันผลการบันทึกไม่ได้', text: this.mappingFeedback });
            this.loadMappings();
            return;
          }
          this.mappingFormError = saveErrors.get(error.error?.message) ?? 'บันทึกการจับคู่ไม่สำเร็จ กรุณาลองอีกครั้ง';
        },
      });
  }

  private exactMatch(query: string, matches: Option[]): Option | undefined {
    const normalized = query.trim().toLowerCase();
    const exact = matches.filter(option => option.name.trim().toLowerCase() === normalized);
    return exact.length === 1 ? exact[0] : undefined;
  }
}
