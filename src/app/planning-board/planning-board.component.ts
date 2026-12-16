import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import config from '../../config';
import { MachineChangeLogService } from '../services/machine-change-log.service';
import { PlanningAuthService } from '../services/planning-auth.service';

type Status =
  | 'running'
  | 'setup'
  | 'dmAdjust'
  | 'pdAdjust'
  | 'qcSetup'
  | 'dieCompleteShot'
  | 'noLoad'
  | 'mcService'
  | 'mm';
type TaskType = 'request' | 'newDie' | 'scrap' | 'complete';
type FullscreenPanel = 'board' | 'tasks' | 'image';
type TaskField =
  | 'date'
  | 'machine'
  | 'dieNo'
  | 'material'
  | 'partNo'
  | 'approve'
  | 'waitSale'
  | 'trialSpare'
  | 'shotQty';
type TaskValues = Record<TaskField, string>;
interface TaskColumn {
  key: TaskField;
  label: string;
}
interface TaskGroup {
  type: TaskType;
  title: string;
  subtitle: string;
  columns: TaskColumn[];
}
type CellField =
  | 'speed'
  | 'qc'
  | 'sorting1'
  | 'sorting2'
  | 'balance'
  | 'status';
type JobField =
  | 'stamping'
  | 'standby1'
  | 'standby2'
  | 'standby3'
  | 'standby4'
  | 'standby5';
type SortingField = 'sorting1' | 'sorting2';
type SortingValue = 'Sort' | 'No Sort';
type DieCompValue = '' | 'Over' | 'Alarm';
interface Plan {
  id?: number;
  machineId?: number;
  groupId?: number;
  dieId?: number | null;
  machine: string;
  urgent: number | null;
  stamping: string;
  dieComp: DieCompValue;
  speed: number | null;
  targetSpeed: number | null;
  qc: string;
  standby1: string;
  sorting1: SortingValue;
  standby2: string;
  sorting2: SortingValue;
  standby3: string;
  standby4: string;
  standby5: string;
  balance: string;
  dieShotAlarm: number | null;
  status: Status;
  note: string;
}
interface Task {
  id: number;
  type: TaskType;
  values: TaskValues;
}
interface BoardImage {
  id: string;
  name: string;
}
interface BoardImagePreview {
  imageId: string;
  url: string | null;
  error: string;
}
interface NamedRow {
  id: number;
  name: string;
}
interface DieMachineMapping {
  dieId: number;
  machineId: number;
  groupId: number;
  target: number | null;
}
interface BoardRow {
  id: number;
  machineId: number;
  groupId: number;
  machineName: string;
  dieId: number | null;
  dieName: string | null;
  urgent: number | null;
  dieComp: DieCompValue;
  speedActual: number | null;
  speedTarget: number | null;
  qcStatus: string | null;
  standByOneDieId: number | null;
  standByOneDieName: string | null;
  standByTwoDieId: number | null;
  standByTwoDieName: string | null;
  standByThreeDieId: number | null;
  standByThreeDieName: string | null;
  standByFourDieId: number | null;
  standByFourDieName: string | null;
  standByFiveDieId: number | null;
  standByFiveDieName: string | null;
  sortOneStatus: string | null;
  sortTwoStatus: string | null;
  bal: number | null;
  state: string | null;
}

// APIs used by the planning board:
// GET /api/board/fullscreen-images
// GET /api/board/fullscreen-image/:id
// POST /api/board/fullscreen-image
// DELETE /api/board/fullscreen-image/:id
// GET /api/machine/list
// POST /api/board/list
// POST /api/board/create
// POST /api/board/update
// POST /api/board/delete
// GET /api/group/list
// GET /api/die/list
// GET /api/die/listMapDieMachineGroup
const dieFieldByJob: Record<JobField, string> = {
  stamping: 'dieId',
  standby1: 'standByOneDieId',
  standby2: 'standByTwoDieId',
  standby3: 'standByThreeDieId',
  standby4: 'standByFourDieId',
  standby5: 'standByFiveDieId',
};
const apiFieldByCell: Partial<Record<CellField, string>> = {
  speed: 'speedActual',
  qc: 'qcStatus',
  sorting1: 'sortOneStatus',
  sorting2: 'sortTwoStatus',
  balance: 'bal',
  status: 'state',
};
const boardImageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxBoardImageBytes = 10 * 1024 * 1024;
const defaultPanelDurationSeconds = 10;
const qcOptions = [
  'OK',
  'Sorting 100%',
  'Follow up',
  'Waiting result Follow up',
] as const;
const statusOptions: { value: Status; label: string; color: string }[] = [
  { value: 'running', label: 'Running', color: '#118060' },
  { value: 'setup', label: 'Setup', color: '#31a6c5' },
  { value: 'dmAdjust', label: 'DM Adjust', color: '#c96767' },
  { value: 'pdAdjust', label: 'PD Adjust', color: '#b85ca2' },
  { value: 'qcSetup', label: 'QC Setup', color: '#d6b740' },
  { value: 'dieCompleteShot', label: 'Die Complete Shot', color: '#526ac4' },
  { value: 'noLoad', label: 'No Load', color: '#85939b' },
  { value: 'mcService', label: 'MC Service', color: '#85939b' },
  { value: 'mm', label: 'MM', color: '#85939b' },
];

const blankTaskValues = (): TaskValues => ({
  date: '',
  machine: '',
  dieNo: '',
  material: '',
  partNo: '',
  approve: '',
  waitSale: '',
  trialSpare: '',
  shotQty: '',
});

const blankPlan = (machine: string): Plan => ({
  machine,
  urgent: null,
  stamping: '',
  dieComp: '',
  speed: null,
  targetSpeed: null,
  qc: '',
  standby1: '',
  sorting1: 'Sort',
  standby2: '',
  sorting2: 'Sort',
  standby3: '',
  standby4: '',
  standby5: '',
  balance: '',
  dieShotAlarm: null,
  status: 'noLoad',
  note: '',
});

@Component({
  selector: 'app-planning-board',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './planning-board.component.html',
  styleUrl: './planning-board.component.css',
})
export class PlanningBoardComponent implements OnInit, OnDestroy {
  plans: Plan[] = [];
  machineRecords: NamedRow[] = [];
  dieRecords: NamedRow[] = [];
  dieMachineMappings: DieMachineMapping[] = [];
  guestGroups: NamedRow[] = [];
  private guestGroupsRequested = false;
  selectedGuestGroupId = 0;
  activeGroupId = 0;
  activeGroupName = '';
  newMachineId = 0;
  isBoardLoading = false;
  isBoardBusy = false;
  boardApiActive = false;
  boardLoadError = '';
  boardSaveError = '';
  showExtraStandby = false;
  jobOptions: string[] = [];
  machineOptions: string[] = [];
  private archivedPlans: Plan[] = [];
  readonly statusOptions = statusOptions;
  readonly qcOptions = qcOptions;
  urgencyOptions: number[] = [];
  tasks: Task[] = [];
  metrics = {
    targetShot: 0,
    outputShot: 0,
    efficiency: 0,
    targetStator: 0,
    actualStator: 0,
    targetRotor: 0,
    actualRotor: 0,
  };
  search = '';
  group = 'all';
  statusFilter = 'all';
  editingTask: Task | null = null;
  activeCell: { machine: string; field: CellField } | null = null;
  cellDraft: string | number | null = '';
  cellPosition = { top: '0px', left: '0px' };
  showMetrics = false;
  notice = '';
  private metricsBeforeEdit: typeof this.metrics | null = null;
  isBoardFullscreen = false;
  fullscreenPanel: FullscreenPanel = 'board';
  showFullscreenMenu = false;
  isAutoPlaying = false;
  boardDurationSeconds = defaultPanelDurationSeconds;
  tasksDurationSeconds = defaultPanelDurationSeconds;
  imageDurationSettingId: string | null = null;
  readonly imageDurationControl = new FormControl<number | null>(
    defaultPanelDurationSeconds
  );
  private readonly imageDurations = new Map<string, number | null>();
  private boardImageOrder: string[] = [];
  readonly boardImageAccept = boardImageTypes.join(',');
  boardImages: BoardImage[] = [];
  lastMovedBoardImageId: string | null = null;
  boardImagePreview: BoardImagePreview | null = null;
  boardImageUrl: string | null = null;
  boardImageMessage = '';
  imageListError = '';
  imageManagerMessage = '';
  isLoadingImageList = false;
  isUploadingImage = false;
  isLoadingImage = false;
  deletingImageId: string | null = null;
  private selectedBoardImageId: string | null = null;
  private imageListRequest?: Subscription;
  private imagePreviewRequest?: Subscription;
  private imageRequest?: Subscription;
  private autoPlayTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly stopAutoPlayOnInteraction = (): void => this.stopAutoPlay();
  taskGroups: TaskGroup[] = [
    {
      type: 'request',
      title: 'ENG REQUEST TRY DIE',
      subtitle: 'คำขอทดลองแม่พิมพ์',
      columns: [
        { key: 'date', label: 'DATE' },
        { key: 'machine', label: 'M/C' },
        { key: 'dieNo', label: 'DIE NO.' },
        { key: 'material', label: "MAT'L" },
      ],
    },
    {
      type: 'newDie',
      title: 'NEW DIE WAIT IPP',
      subtitle: 'แม่พิมพ์ใหม่รออนุมัติ',
      columns: [
        { key: 'dieNo', label: 'DIE NO.' },
        { key: 'partNo', label: 'PART NO.' },
        { key: 'approve', label: 'APPROVE' },
        { key: 'waitSale', label: 'WAIT SALE' },
      ],
    },
    {
      type: 'scrap',
      title: 'DETAIL TRY SCRAP',
      subtitle: 'รายละเอียดงานทดลอง',
      columns: [
        { key: 'partNo', label: 'PART NO.' },
        { key: 'trialSpare', label: 'TRIAL SPARE' },
        { key: 'shotQty', label: 'SHOT QTY' },
      ],
    },
    {
      type: 'complete',
      title: 'DIE COMPLETE SHOT',
      subtitle: 'งานที่ผลิตครบ Shot',
      columns: [
        { key: 'dieNo', label: 'DIE NO.' },
        { key: 'shotQty', label: 'SHOT QTY' },
        { key: 'machine', label: 'M/C' },
      ],
    },
  ];
  constructor(
    private readonly changeLog: MachineChangeLogService,
    private readonly auth: PlanningAuthService,
    private readonly http: HttpClient,
    private readonly destroyRef: DestroyRef
  ) {
    this.restore();
    this.machineOptions = [
      ...new Set(
        [...this.plans, ...this.archivedPlans].map((plan) => plan.machine)
      ),
    ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    this.jobOptions = [
      ...new Set(
        [...this.plans, ...this.archivedPlans]
          .flatMap((plan) => [
            plan.stamping,
            plan.standby1,
            plan.standby2,
            plan.standby3,
            plan.standby4,
            plan.standby5,
          ])
          .filter(
            (value): value is string =>
              typeof value === 'string' && value.length > 0
          )
      ),
    ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    this.refreshUrgencyIndex();
  }

  ngOnInit(): void {
    this.loadMachineRecords();
    this.loadDieRecords();
    this.loadDieMappings();
    this.watchAuthorization();
    this.imageDurationControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((duration) => {
        if (this.imageDurationSettingId)
          this.imageDurations.set(this.imageDurationSettingId, duration);
      });
  }

  private loadMachineRecords(): void {
    this.http
      .get<{ results: NamedRow[] }>(config.apiServer + '/api/machine/list')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!Array.isArray(response?.results)) return;
          this.machineRecords = response.results.filter(
            (machine) =>
              Number.isInteger(machine?.id) &&
              typeof machine?.name === 'string' &&
              !!machine.name.trim()
          );
          const names = this.machineRecords.map((machine) =>
            machine.name.trim()
          );
          this.machineOptions = [
            ...new Set([
              ...(this.boardApiActive
                ? this.plans.map((plan) => plan.machine)
                : this.machineOptions),
              ...names,
            ]),
          ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        },
        error: () => {},
      });
  }

  private loadDieRecords(): void {
    this.http
      .get<{ results: NamedRow[] }>(config.apiServer + '/api/die/list')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!Array.isArray(response?.results)) return;
          this.dieRecords = response.results.filter(
            (die) =>
              Number.isInteger(die?.id) &&
              typeof die?.name === 'string' &&
              !!die.name.trim()
          );
          const activeJobs = this.boardApiActive
            ? this.plans.flatMap((plan) => [
                plan.stamping,
                plan.standby1,
                plan.standby2,
                plan.standby3,
                plan.standby4,
                plan.standby5,
              ])
            : this.jobOptions;
          this.jobOptions = [
            ...new Set([
              ...activeJobs,
              ...this.dieRecords.map((die) => die.name.trim()),
            ]),
          ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        },
        error: () => {},
      });
  }

  private loadDieMappings(): void {
    this.http
      .get<{ results: DieMachineMapping[] }>(config.apiServer + '/api/die/listMapDieMachineGroup')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.dieMachineMappings = Array.isArray(response?.results)
            ? response.results.filter(
                (mapping) =>
                  Number.isInteger(mapping?.dieId) &&
                  Number.isInteger(mapping?.machineId) &&
                  Number.isInteger(mapping?.groupId) &&
                  (mapping.target === null || Number.isInteger(mapping.target))
              )
            : [];
        },
        error: () => {
          this.dieMachineMappings = [];
        },
      });
  }

  private watchAuthorization(): void {
    this.auth.isAuthorized$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((authorized) => {
        if (authorized) {
          const groupId = Number(localStorage.getItem('planning_groupId'));
          if (Number.isInteger(groupId) && groupId > 0) {
            this.activeGroupName =
              localStorage.getItem('planning_groupName') || '';
            if (this.activeGroupId !== groupId) this.loadBoard(groupId);
          } else if (localStorage.getItem('planning_userId')) {
            this.plans = [];
            this.activeGroupId = 0;
            this.boardApiActive = false;
            this.boardLoadError = 'ผู้ใช้นี้ยังไม่ได้กำหนด Group';
            this.refreshUrgencyIndex();
          }
        } else {
          if (
            !this.selectedGuestGroupId ||
            this.activeGroupId !== this.selectedGuestGroupId
          ) {
            this.activeGroupId = 0;
            this.boardApiActive = false;
            if (!this.guestGroupsRequested) this.loadGuestGroups();
          }
        }
        if (authorized) this.imageDurationControl.enable({ emitEvent: false });
        else {
          this.imageDurationControl.disable({ emitEvent: false });
          this.boardDurationSeconds = defaultPanelDurationSeconds;
          this.tasksDurationSeconds = defaultPanelDurationSeconds;
          this.imageDurations.clear();
          this.imageDurationControl.setValue(defaultPanelDurationSeconds, {
            emitEvent: false,
          });
          this.activeCell = null;
          this.editingTask = null;
          this.closeMetrics();
        }
      });
  }

  ngOnDestroy(): void {
    this.stopAutoPlay();
    this.imageListRequest?.unsubscribe();
    this.closeBoardImagePreview();
    this.clearFullscreenImage();
  }
  get visiblePlans(): Plan[] {
    const q = this.search.trim().toLowerCase();
    return this.plans.filter(
      (p) =>
        (this.group === 'all' || p.machine.startsWith(this.group)) &&
        (this.statusFilter === 'all' || p.status === this.statusFilter) &&
        (!q ||
          [
            p.machine,
            p.stamping,
            p.standby1,
            p.standby2,
            p.standby3,
            p.standby4,
            p.standby5,
            p.note,
          ].some((v) => v.toLowerCase().includes(q)))
    );
  }
  get canEdit(): boolean {
    return !!this.auth.getCurrentUser();
  }
  get canEditBoard(): boolean {
    return (
      this.canEdit &&
      (this.boardApiActive
        ? !this.isBoardLoading && !this.isBoardBusy
        : !this.activeGroupId && !localStorage.getItem('planning_userId'))
    );
  }
  get availableMachines(): NamedRow[] {
    return this.machineRecords.filter(
      (machine) =>
        !this.plans.some((plan) => plan.machineId === machine.id) &&
        (!this.boardApiActive || this.machineMappedToGroup(machine.id, this.activeGroupId))
    );
  }
  private machineMappedToGroup(machineId: number, groupId: number): boolean {
    return this.dieMachineMappings.some(mapping => mapping.machineId === machineId && mapping.groupId === groupId);
  }
  private mappedDieIds(plan: Plan): Set<number> {
    return new Set(this.dieMachineMappings
      .filter(mapping => mapping.groupId === plan.groupId && mapping.machineId === plan.machineId)
      .map(mapping => mapping.dieId));
  }
  jobOptionsFor(plan: Plan, field: JobField): string[] {
    if (!this.boardApiActive) return this.jobOptions;
    const allowedIds = this.mappedDieIds(plan);
    return [...new Set([
      ...this.dieRecords.filter(die => allowedIds.has(die.id)).map(die => die.name),
      plan[field],
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }
  isMappedJob(plan: Plan, name: string): boolean {
    if (!this.boardApiActive) return true;
    return this.dieRecords.some(die => die.name === name && this.mappedDieIds(plan).has(die.id));
  }
  targetSpeedFor(plan: Plan): number | null {
    if (!plan.stamping) return null;
    if (!this.boardApiActive) return plan.targetSpeed;
    const dieId =
      plan.dieId ??
      this.dieRecords.find((die) => die.name === plan.stamping)?.id;
    if (dieId == null) return null;
    return this.dieMachineMappings.find(mapping =>
      mapping.groupId === plan.groupId && mapping.machineId === plan.machineId && mapping.dieId === dieId
    )?.target ?? null;
  }
  selectGuestGroup(value: string): void {
    const groupId = Number(value);
    this.selectedGuestGroupId =
      Number.isInteger(groupId) &&
      this.guestGroups.some((group) => group.id === groupId)
        ? groupId
        : 0;
    if (this.selectedGuestGroupId) {
      this.activeGroupName =
        this.guestGroups.find((group) => group.id === this.selectedGuestGroupId)
          ?.name || '';
      this.loadBoard(this.selectedGuestGroupId);
    } else {
      this.activeGroupId = 0;
      this.boardApiActive = false;
      this.plans = [];
      this.refreshUrgencyIndex();
    }
  }
  private loadGuestGroups(): void {
    this.guestGroupsRequested = true;
    this.plans = [];
    this.refreshUrgencyIndex();
    this.http
      .get<{ results: NamedRow[] }>(config.apiServer + '/api/group/list')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.guestGroups = Array.isArray(response?.results)
            ? response.results.filter(
                (group) =>
                  Number.isInteger(group?.id) && typeof group?.name === 'string'
              )
            : [];
          if (!this.auth.getCurrentUser() && !this.selectedGuestGroupId) {
            this.plans = [];
            this.refreshUrgencyIndex();
          }
        },
        error: () => {
          this.guestGroupsRequested = false;
          if (!this.auth.getCurrentUser()) {
            this.boardLoadError = 'โหลดรายชื่อ Group ไม่สำเร็จ';
            this.plans = [];
            this.refreshUrgencyIndex();
          }
        },
      });
  }
  loadBoard(
    groupId = this.activeGroupId,
    afterLoad?: (plans: Plan[]) => void
  ): void {
    if (!groupId) return;
    const preserveCurrent =
      this.boardApiActive && this.activeGroupId === groupId;
    this.activeGroupId = groupId;
    this.isBoardLoading = true;
    if (!preserveCurrent) {
      this.plans = [];
      this.refreshUrgencyIndex();
    }
    this.boardLoadError = '';
    this.http
      .post<{ results: BoardRow[] }>(config.apiServer + '/api/board/list', { groupId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (this.activeGroupId !== groupId) return;
          this.plans = Array.isArray(response?.results)
            ? response.results.map((row) => this.planFromBoardRow(row))
            : [];
          this.boardApiActive = true;
          this.isBoardLoading = false;
          this.refreshUrgencyIndex();
          if (localStorage.getItem('lamination-planning-mock-v1')) {
            localStorage.setItem(
              'lamination-planning-mock-v1',
              JSON.stringify({ tasks: this.tasks, metrics: this.metrics })
            );
          }
          this.machineOptions = [
            ...new Set([
              ...this.machineRecords.map((machine) => machine.name),
              ...this.plans.map((plan) => plan.machine),
            ]),
          ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          this.jobOptions = [
            ...new Set(
              [
                ...this.dieRecords.map((die) => die.name),
                ...this.plans.flatMap((plan) => [
                  plan.stamping,
                  plan.standby1,
                  plan.standby2,
                  plan.standby3,
                  plan.standby4,
                  plan.standby5,
                ]),
              ].filter(Boolean)
            ),
          ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          afterLoad?.(this.plans);
        },
        error: () => {
          if (this.activeGroupId !== groupId) return;
          this.plans = [];
          this.boardApiActive = false;
          this.isBoardLoading = false;
          this.boardLoadError = 'โหลดแผนเครื่องจักรไม่สำเร็จ';
          this.refreshUrgencyIndex();
        },
      });
  }
  private planFromBoardRow(row: BoardRow): Plan {
    return {
      id: row.id,
      machineId: row.machineId,
      groupId: row.groupId,
      dieId: row.dieId,
      machine: row.machineName,
      urgent: row.urgent,
      stamping: row.dieName || '',
      dieComp: row.dieComp || '',
      speed: row.speedActual,
      targetSpeed: row.speedTarget,
      qc: row.qcStatus || '',
      standby1: row.standByOneDieName || '',
      standby2: row.standByTwoDieName || '',
      standby3: row.standByThreeDieName || '',
      standby4: row.standByFourDieName || '',
      standby5: row.standByFiveDieName || '',
      sorting1: this.restoreSorting(row.sortOneStatus),
      sorting2: this.restoreSorting(row.sortTwoStatus),
      balance: row.bal == null ? '' : String(row.bal),
      dieShotAlarm: null,
      status: this.restoreStatus(row.state),
      note: '',
    };
  }
  createBoard(): void {
    if (
      !this.canEditBoard ||
      !this.boardApiActive ||
      !this.activeGroupId ||
      !this.newMachineId ||
      !this.machineMappedToGroup(this.newMachineId, this.activeGroupId)
    )
      return;
    const userId = Number(localStorage.getItem('planning_userId'));
    const token = localStorage.getItem('planning_token');
    if (!Number.isInteger(userId) || userId <= 0 || !token) {
      this.toast('กรุณาเข้าสู่ระบบใหม่');
      return;
    }
    this.isBoardBusy = true;
    this.http
      .post(
        config.apiServer + '/api/board/create',
        { userId, machineId: this.newMachineId, groupId: this.activeGroupId },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isBoardBusy = false;
          this.newMachineId = 0;
          this.loadBoard();
          this.toast('เพิ่มแผนเครื่องแล้ว');
        },
        error: () => {
          this.isBoardBusy = false;
          this.toast('เพิ่มแผนเครื่องไม่สำเร็จ');
        },
      });
  }
  async deleteBoard(plan: Plan): Promise<void> {
    if (!this.canEditBoard || !this.boardApiActive || !plan.id) return;
    const userId = Number(localStorage.getItem('planning_userId'));
    const token = localStorage.getItem('planning_token');
    if (!Number.isInteger(userId) || userId <= 0 || !token) {
      this.toast('กรุณาเข้าสู่ระบบใหม่');
      return;
    }
    const confirmation = await Swal.fire({
      target: document.querySelector<HTMLElement>('.board-expanded') ?? document.body,
      icon: 'warning',
      title: 'ยืนยันการลบแผนเครื่อง',
      text: `ลบแผนเครื่อง ${plan.machine} ออกจากบอร์ด?`,
      showCancelButton: true,
      confirmButtonText: 'ลบแผนเครื่อง',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#b42318',
      heightAuto: false,
    });
    if (!confirmation.isConfirmed || !this.canEditBoard || !this.plans.includes(plan)) return;

    this.isBoardBusy = true;
    this.boardSaveError = '';
    this.http
      .post(
        config.apiServer + '/api/board/delete',
        { transactionMachineId: plan.id, userId },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isBoardBusy = false;
          this.loadBoard();
          this.toast('ลบแผนเครื่องแล้ว');
        },
        error: (error: HttpErrorResponse) => {
          this.isBoardBusy = false;
          const code =
            typeof error.error?.message === 'string'
              ? error.error.message
              : `HTTP ${error.status || 0}`;
          this.boardSaveError = `ลบแผนเครื่องไม่สำเร็จ (${code})`;
          this.toast(this.boardSaveError);
        },
      });
  }
  private updateBoardPlan(
    plan: Plan,
    fields: Record<string, unknown>,
    afterSave: () => void
  ): void {
    const userId = Number(localStorage.getItem('planning_userId'));
    const token = localStorage.getItem('planning_token');
    if (!plan.id || !Number.isInteger(userId) || userId <= 0 || !token) {
      this.toast('กรุณาเข้าสู่ระบบใหม่');
      return;
    }
    this.isBoardBusy = true;
    this.boardSaveError = '';
    this.http
      .post(
        config.apiServer + '/api/board/update',
        { transactionMachineId: plan.id, userId, ...fields },
        { headers: { Authorization: `Bearer ${token}` } }
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isBoardBusy = false;
          afterSave();
        },
        error: (error: HttpErrorResponse) => {
          this.isBoardBusy = false;
          const code =
            typeof error.error?.message === 'string'
              ? error.error.message
              : `HTTP ${error.status || 0}`;
          this.boardSaveError = `บันทึกแผนเครื่องไม่สำเร็จ (${code})`;
          this.toast(this.boardSaveError);
          this.loadBoard();
        },
      });
  }
  private refreshUrgencyIndex(): void {
    const standardRanks = Array.from(
      { length: Math.max(16, this.plans.length) },
      (_, index) => index + 1
    );
    const savedRanks = this.plans
      .map((plan) => plan.urgent)
      .filter(
        (rank): rank is number =>
          rank !== null && Number.isInteger(rank) && rank > 0
      );
    this.urgencyOptions = [...new Set([...standardRanks, ...savedRanks])].sort(
      (a, b) => a - b
    );
  }
  get runningCount(): number {
    return this.plans.filter((p) => p.status === 'running').length;
  }
  get noLoadCount(): number {
    return this.plans.filter((p) => p.status === 'noLoad').length;
  }
  get otherStatusCount(): number {
    return this.plans.length - this.runningCount - this.noLoadCount;
  }
  tasksOf(type: TaskType): Task[] {
    return this.tasks.filter((t) => t.type === type);
  }
  emptyTaskRows(type: TaskType): number[] {
    return Array.from(
      { length: Math.max(0, 4 - this.tasksOf(type).length) },
      (_, i) => i
    );
  }
  columnsFor(type: TaskType): TaskColumn[] {
    return this.taskGroups.find((group) => group.type === type)?.columns ?? [];
  }
  statusLabel(status: Status): string {
    return (
      statusOptions.find((option) => option.value === status)?.label ?? status
    );
  }
  fieldLabel(field: CellField | JobField): string {
    return {
      stamping: 'Stamping',
      speed: 'Speed (SPM)',
      qc: 'QC',
      standby1: 'Stand By 1',
      sorting1: 'Sort 1',
      standby2: 'Stand By 2',
      sorting2: 'Sort 2',
      standby3: 'Stand By 3',
      standby4: 'Stand By 4',
      standby5: 'Stand By 5',
      balance: 'Balance',
      status: 'Status',
    }[field];
  }
  setJob(plan: Plan, field: JobField, value: string): void {
    if (
      !this.canEditBoard ||
      (value !== '' && !this.jobOptionsFor(plan, field).includes(value))
    )
      return;
    if (plan[field] === value) return;
    const previous = plan[field];
    if (this.boardApiActive) {
      const matches = value
        ? this.dieRecords.filter((item) => item.name === value)
        : [];
      if (value && matches.length !== 1) {
        this.toast('ไม่พบ Die หรือชื่อ Die ซ้ำในระบบ');
        return;
      }
      const die = matches[0];
      if (die && !this.mappedDieIds(plan).has(die.id)) return;
      this.updateBoardPlan(
        plan,
        { [dieFieldByJob[field]]: die?.id ?? null },
        () => {
          plan[field] = value;
          if (field === 'stamping') plan.dieId = die?.id ?? null;
          this.changeLog.recordChange(
            plan.machine,
            this.fieldLabel(field),
            previous || '—',
            value || '—'
          );
        }
      );
      return;
    }
    plan[field] = value;
    this.persist();
    this.changeLog.recordChange(
      plan.machine,
      this.fieldLabel(field),
      previous || '—',
      value || '—'
    );
  }
  setUrgency(plan: Plan, value: string): void {
    if (!this.canEditBoard) return;
    const target = value === '' ? null : Number(value);
    if (target !== null && !this.urgencyOptions.includes(target)) return;
    const previous = plan.urgent;
    if (previous === target) return;
    if (this.boardApiActive) {
      const other =
        target === null
          ? undefined
          : this.plans.find((item) => item !== plan && item.urgent === target);
      const updateSelected = () =>
        this.updateBoardPlan(plan, { urgent: target }, () => {
          this.loadBoard(this.activeGroupId, (plans) => {
            const saved = plans.find((item) => item.id === plan.id);
            if (!saved || saved.urgent !== target) {
              this.boardSaveError =
                'URGENT ไม่ตรงกับข้อมูลที่อ่านกลับจากเซิร์ฟเวอร์ กรุณาลองใหม่';
              return;
            }
            this.changeLog.recordChange(
              plan.machine,
              'Urgent',
              previous === null ? '—' : String(previous),
              target === null ? '—' : String(target)
            );
          });
        });
      if (other) {
        this.updateBoardPlan(other, { urgent: null }, () => {
          other.urgent = null;
          this.changeLog.recordChange(
            other.machine,
            'Urgent',
            String(target),
            '—'
          );
          updateSelected();
        });
      } else updateSelected();
      return;
    }
    if (target !== null) {
      for (const other of this.plans) {
        if (other !== plan && other.urgent === target) {
          other.urgent = null;
          this.changeLog.recordChange(
            other.machine,
            'Urgent',
            String(target),
            '—'
          );
        }
      }
    }
    plan.urgent = target;
    this.persist();
    this.changeLog.recordChange(
      plan.machine,
      'Urgent',
      previous === null ? '—' : String(previous),
      target === null ? '—' : String(target)
    );
  }
  setSorting(plan: Plan, field: SortingField, value: string): void {
    if (!this.canEditBoard) return;
    if (value !== 'Sort' && value !== 'No Sort') return;
    if (plan[field] === value) return;
    const previous = plan[field];
    if (this.boardApiActive) {
      this.updateBoardPlan(plan, { [apiFieldByCell[field]!]: value }, () => {
        plan[field] = value;
        this.changeLog.recordChange(
          plan.machine,
          this.fieldLabel(field),
          previous,
          value
        );
      });
      return;
    }
    plan[field] = value;
    this.persist();
    this.changeLog.recordChange(
      plan.machine,
      this.fieldLabel(field),
      previous,
      value
    );
  }
  setDieComp(plan: Plan, value: string): void {
    if (
      !this.canEditBoard ||
      (value !== '' && value !== 'Over' && value !== 'Alarm')
    )
      return;
    if (plan.dieComp === value) return;
    const previous = plan.dieComp;
    if (this.boardApiActive) {
      this.updateBoardPlan(plan, { dieComp: value || null }, () => {
        plan.dieComp = value as DieCompValue;
        this.changeLog.recordChange(
          plan.machine,
          'Die Shot Alarm',
          previous || '—',
          value || '—'
        );
      });
      return;
    }
    plan.dieComp = value;
    this.persist();
    this.changeLog.recordChange(
      plan.machine,
      'Die Shot Alarm',
      previous || '—',
      value || '—'
    );
  }
  openCell(event: MouseEvent, plan: Plan, field: CellField): void {
    if (!this.canEditBoard) return;
    event.stopPropagation();
    if (
      this.activeCell?.machine === plan.machine &&
      this.activeCell.field === field
    ) {
      this.activeCell = null;
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const width = 250,
      height = 215;
    const top =
      rect.bottom + height > window.innerHeight - 12
        ? Math.max(12, rect.top - height - 5)
        : rect.bottom + 5;
    this.cellPosition = {
      top: top + 'px',
      left:
        Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) +
        'px',
    };
    this.cellDraft = String(plan[field] ?? '');
    this.activeCell = { machine: plan.machine, field };
  }
  saveCell(): void {
    if (!this.canEditBoard) return;
    if (!this.activeCell) return;
    const plan = this.plans.find((p) => p.machine === this.activeCell?.machine);
    if (!plan) return;
    const field = this.activeCell.field;
    const previous = plan[field];
    let next: string | number | null;
    if (field === 'speed') {
      const raw = String(this.cellDraft ?? '').trim();
      const value = raw === '' ? null : Number(raw);
      if (value !== null && (!Number.isFinite(value) || value < 0)) {
        this.toast('กรุณาระบุตัวเลขที่ถูกต้อง');
        return;
      }
      next = value;
    } else if (field === 'sorting1' || field === 'sorting2') {
      if (this.cellDraft !== 'Sort' && this.cellDraft !== 'No Sort') return;
      next = this.cellDraft;
    } else if (field === 'status') {
      if (!statusOptions.some((option) => option.value === this.cellDraft))
        return;
      next = this.cellDraft as Status;
    } else if (field === 'qc') {
      const value = String(this.cellDraft ?? '');
      if (value !== '' && !qcOptions.some((option) => option === value)) return;
      next = value;
    } else {
      next = String(this.cellDraft ?? '').trim();
      if (field === 'balance' && this.boardApiActive && next !== '') {
        const balance = Number(next);
        if (!Number.isFinite(balance)) {
          this.toast('กรุณาระบุตัวเลขที่ถูกต้อง');
          return;
        }
        next = String(balance);
      }
    }
    this.activeCell = null;
    if (this.boardApiActive) {
      if (previous === next) return;
      const apiValue =
        field === 'balance'
          ? next === ''
            ? null
            : Number(next)
          : next === ''
          ? null
          : next;
      this.updateBoardPlan(plan, { [apiFieldByCell[field]!]: apiValue }, () => {
        (plan as unknown as Record<string, unknown>)[field] = next;
        this.changeLog.recordChange(
          plan.machine,
          this.fieldLabel(field),
          this.auditValue(field, previous),
          this.auditValue(field, next)
        );
        this.toast(
          'บันทึก ' +
            this.fieldLabel(field) +
            ' ของเครื่อง ' +
            plan.machine +
            ' แล้ว'
        );
      });
      return;
    }
    (plan as unknown as Record<string, unknown>)[field] = next;
    this.persist();
    if (previous !== next) {
      this.changeLog.recordChange(
        plan.machine,
        this.fieldLabel(field),
        this.auditValue(field, previous),
        this.auditValue(field, next)
      );
    }
    this.toast(
      'บันทึก ' +
        this.fieldLabel(field) +
        ' ของเครื่อง ' +
        plan.machine +
        ' แล้ว'
    );
  }
  private auditValue(field: CellField, value: string | number | null): string {
    if (field === 'status') return this.statusLabel(value as Status);
    return value === null || value === '' ? '—' : String(value);
  }
  @HostListener('document:click')
  closeCell(): void {
    this.activeCell = null;
  }
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showFullscreenMenu) this.showFullscreenMenu = false;
    else if (this.activeCell) this.activeCell = null;
    else if (this.isBoardFullscreen && !document.fullscreenElement) {
      this.exitFullscreen();
    }
  }
  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    if (!document.fullscreenElement) {
      this.exitFullscreen();
    }
  }
  toggleBoardFullscreen(): void {
    if (this.isBoardFullscreen) this.exitFullscreen();
    else this.enterFullscreen();
  }
  toggleTasksFullscreen(): void {
    if (this.isBoardFullscreen) this.exitFullscreen();
  }
  toggleFullscreenMenu(): void {
    this.stopAutoPlay();
    this.showFullscreenMenu = !this.showFullscreenMenu;
    if (this.showFullscreenMenu && this.fullscreenPanel !== 'image')
      this.loadBoardImages();
  }
  selectFullscreenPanel(panel: FullscreenPanel): void {
    this.stopAutoPlay();
    this.clearFullscreenImage();
    this.fullscreenPanel = panel;
    this.showFullscreenMenu = false;
    this.activeCell = null;
    if (panel === 'image') this.loadBoardImages();
  }

  get boardImageIndex(): number {
    return this.boardImages.findIndex(
      (image) => image.id === this.selectedBoardImageId
    );
  }

  get selectedBoardImage(): BoardImage | undefined {
    return this.boardImages[this.boardImageIndex];
  }

  selectImageDurationSetting(imageId: string | null): void {
    this.imageDurationSettingId = imageId;
    const duration = imageId ? this.imageDurations.get(imageId) : undefined;
    this.imageDurationControl.setValue(
      duration ?? defaultPanelDurationSeconds,
      { emitEvent: false }
    );
  }

  moveBoardImage(imageId: string, offset: -1 | 1): void {
    if (!this.canEdit) return;
    const from = this.boardImages.findIndex((image) => image.id === imageId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= this.boardImages.length) return;

    const images = [...this.boardImages];
    const previousOrder = images.map((image) => image.name).join(' → ');
    const [image] = images.splice(from, 1);
    images.splice(to, 0, image);
    this.boardImages = images;
    this.boardImageOrder = images.map((item) => item.id);
    this.lastMovedBoardImageId = imageId;
    this.changeLog.recordChange(
      '—',
      'Fullscreen image order',
      previousOrder,
      images.map((item) => item.name).join(' → ')
    );
  }

  openImageManager(dialog: HTMLDialogElement): void {
    if (!this.canEdit) return;
    this.imageManagerMessage = '';
    this.lastMovedBoardImageId = null;
    dialog.showModal();
    this.loadBoardImages();
  }

  toggleBoardImagePreview(image: BoardImage): void {
    const wasOpen = this.boardImagePreview?.imageId === image.id;
    this.closeBoardImagePreview();
    if (wasOpen) return;

    const preview: BoardImagePreview = {
      imageId: image.id,
      url: null,
      error: '',
    };
    this.boardImagePreview = preview;
    this.imagePreviewRequest = this.getBoardImageFile(image).subscribe({
      next: (file) => (preview.url = URL.createObjectURL(file)),
      error: () => (preview.error = 'โหลดตัวอย่างรูปไม่สำเร็จ'),
    });
  }

  onBoardImagePreviewError(preview: BoardImagePreview): void {
    if (preview !== this.boardImagePreview || !preview.url) return;
    URL.revokeObjectURL(preview.url);
    preview.url = null;
    preview.error = 'เปิดไฟล์รูปนี้ไม่ได้';
  }

  closeBoardImagePreview(): void {
    this.imagePreviewRequest?.unsubscribe();
    this.imagePreviewRequest = undefined;
    if (this.boardImagePreview?.url)
      URL.revokeObjectURL(this.boardImagePreview.url);
    this.boardImagePreview = null;
  }

  chooseBoardImage(input: HTMLInputElement): void {
    if (this.getImageChangeToken()) input.click();
  }

  uploadBoardImage(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.isUploadingImage || this.deletingImageId) return;
    const token = this.getImageChangeToken();
    if (!token) return;
    if (
      !boardImageTypes.includes(file.type) ||
      file.size === 0 ||
      file.size > maxBoardImageBytes
    ) {
      this.imageManagerMessage =
        'เลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 10 MB';
      return;
    }

    this.isUploadingImage = true;
    this.http
      .post<void>(config.apiServer + '/api/board/fullscreen-image', file, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': file.type,
          'X-Image-Name': encodeURIComponent(file.name),
        },
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.isUploadingImage = false))
      )
      .subscribe({
        next: () => {
          this.imageManagerMessage = 'เพิ่มรูปแล้ว';
          this.changeLog.recordChange('—', 'Fullscreen image', '—', file.name);
          this.loadBoardImages();
        },
        error: (error: HttpErrorResponse) => {
          this.imageManagerMessage =
            error.status === 401
              ? 'กรุณาเข้าสู่ระบบใหม่ก่อนแนบรูป'
              : 'แนบรูปไม่สำเร็จ กรุณาตรวจสอบไฟล์แล้วลองใหม่';
        },
      });
  }

  deleteBoardImage(image: BoardImage): void {
    if (this.isUploadingImage || this.deletingImageId) return;
    const token = this.getImageChangeToken();
    if (!token || !window.confirm(`ลบรูป «${image.name}» ออกจากบอร์ด?`)) return;
    this.deletingImageId = image.id;
    this.http
      .delete<void>(`${config.apiServer}/api/board/fullscreen-image/${encodeURIComponent(image.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.deletingImageId = null))
      )
      .subscribe({
        next: () => {
          this.imageManagerMessage = 'ลบรูปแล้ว';
          this.changeLog.recordChange('—', 'Fullscreen image', image.name, '—');
          if (this.boardImagePreview?.imageId === image.id)
            this.closeBoardImagePreview();
          this.imageDurations.delete(image.id);
          this.boardImages = this.boardImages.filter(
            (item) => item.id !== image.id
          );
          this.loadBoardImages();
        },
        error: (error: HttpErrorResponse) => {
          this.imageManagerMessage =
            error.status === 401
              ? 'กรุณาเข้าสู่ระบบใหม่ก่อนลบรูป'
              : 'ลบรูปไม่สำเร็จ กรุณาลองใหม่';
        },
      });
  }

  loadBoardImages(): void {
    this.imageListRequest?.unsubscribe();
    this.isLoadingImageList = true;
    this.imageListError = '';
    if (this.fullscreenPanel === 'image') this.clearFullscreenImage();
    this.imageListRequest = this.http
      .get<{ images: BoardImage[] }>(config.apiServer + '/api/board/fullscreen-images')
      .pipe(
        finalize(() => {
          this.isLoadingImageList = false;
          this.scheduleNextPanel();
        })
      )
      .subscribe({
        next: ({ images }) => {
          this.setBoardImages(images);
          if (
            !images.some((image) => image.id === this.imageDurationSettingId)
          ) {
            this.selectImageDurationSetting(this.boardImages[0]?.id ?? null);
          }
          const previewId = this.boardImagePreview?.imageId;
          if (previewId && !images.some((image) => image.id === previewId))
            this.closeBoardImagePreview();
          if (this.fullscreenPanel !== 'image') return;
          const image = this.selectedBoardImage ?? this.boardImages[0];
          if (image) this.loadFullscreenImage(image);
          else {
            this.selectedBoardImageId = null;
            this.boardImageMessage = 'ยังไม่มีรูปแนบ';
          }
        },
        error: () => {
          this.imageListError = 'โหลดรายการรูปไม่สำเร็จ กรุณาลองใหม่';
        },
      });
  }

  private setBoardImages(images: BoardImage[]): void {
    if (!this.boardImageOrder.length) {
      this.boardImages = images;
      return;
    }

    const positions = new Map(
      this.boardImageOrder.map((id, index) => [id, index])
    );
    this.boardImages = [...images].sort(
      (first, second) =>
        (positions.get(first.id) ?? positions.size) -
        (positions.get(second.id) ?? positions.size)
    );
    this.boardImageOrder = this.boardImages.map((image) => image.id);
  }

  selectAdjacentBoardImage(offset: number): void {
    const image = this.boardImages[this.boardImageIndex + offset];
    if (image) this.loadFullscreenImage(image);
  }

  private getImageChangeToken(): string | null {
    const token = this.canEdit ? localStorage.getItem('planning_token') : null;
    this.imageManagerMessage = token
      ? ''
      : 'กรุณาเข้าสู่ระบบก่อนเพิ่มหรือลบรูป';
    return token;
  }

  private loadFullscreenImage(image: BoardImage): void {
    this.clearFullscreenImage();
    this.selectedBoardImageId = image.id;
    this.boardImageMessage = '';
    this.isLoadingImage = true;
    this.imageRequest = this.getBoardImageFile(image)
      .pipe(
        finalize(() => {
          this.isLoadingImage = false;
          this.scheduleNextPanel();
        })
      )
      .subscribe({
        next: (file) => (this.boardImageUrl = URL.createObjectURL(file)),
        error: (error: HttpErrorResponse) => {
          this.boardImageMessage =
            error.status === 404
              ? 'ไม่พบรูปนี้ กดโหลดใหม่เพื่ออัปเดตรายการ'
              : 'โหลดรูปไม่สำเร็จ กรุณาลองใหม่';
        },
      });
  }

  private getBoardImageFile(image: BoardImage) {
    return this.http.get(`${config.apiServer}/api/board/fullscreen-image/${encodeURIComponent(image.id)}`, {
      responseType: 'blob',
    });
  }

  onFullscreenImageError(): void {
    this.clearFullscreenImage();
    this.boardImageMessage = 'เปิดไฟล์รูปนี้ไม่ได้ กรุณาแนบรูปใหม่';
  }

  private clearFullscreenImage(): void {
    this.imageRequest?.unsubscribe();
    this.imageRequest = undefined;
    if (this.boardImageUrl) URL.revokeObjectURL(this.boardImageUrl);
    this.boardImageUrl = null;
  }

  get canStartAutoPlay(): boolean {
    return this.isBoardFullscreen && !this.isLoadingImageList;
  }

  startAutoPlay(event: MouseEvent): void {
    event.stopPropagation();
    if (!this.canStartAutoPlay) return;
    this.stopAutoPlay();
    this.boardDurationSeconds = this.validDuration(this.boardDurationSeconds);
    this.tasksDurationSeconds = this.validDuration(this.tasksDurationSeconds);
    for (const [id, duration] of this.imageDurations) {
      this.imageDurations.set(id, this.validDuration(duration));
    }
    this.selectImageDurationSetting(this.imageDurationSettingId);
    if (this.fullscreenPanel === 'image') {
      const firstImage = this.imageListError ? undefined : this.boardImages[0];
      if (!firstImage) this.fullscreenPanel = 'board';
      else if (firstImage.id !== this.selectedBoardImageId)
        this.loadFullscreenImage(firstImage);
    }
    this.showFullscreenMenu = false;
    this.isAutoPlaying = true;
    document.addEventListener(
      'pointerdown',
      this.stopAutoPlayOnInteraction,
      true
    );
    document.addEventListener('click', this.stopAutoPlayOnInteraction, true);
    this.scheduleNextPanel();
  }
  stopAutoPlay(): void {
    this.isAutoPlaying = false;
    if (this.autoPlayTimer !== null) clearTimeout(this.autoPlayTimer);
    this.autoPlayTimer = null;
    document.removeEventListener(
      'pointerdown',
      this.stopAutoPlayOnInteraction,
      true
    );
    document.removeEventListener('click', this.stopAutoPlayOnInteraction, true);
  }
  private validDuration(value: number | null | undefined): number {
    const seconds = Number(value ?? defaultPanelDurationSeconds);
    return Number.isFinite(seconds)
      ? Math.min(3600, Math.max(1, Math.round(seconds)))
      : defaultPanelDurationSeconds;
  }
  private scheduleNextPanel(): void {
    if (!this.isAutoPlaying || !this.isBoardFullscreen) return;
    if (this.autoPlayTimer !== null) clearTimeout(this.autoPlayTimer);
    this.autoPlayTimer = null;
    if (
      this.isLoadingImageList ||
      (this.fullscreenPanel === 'image' && this.isLoadingImage)
    )
      return;

    const imageDuration = this.selectedBoardImageId
      ? this.imageDurations.get(this.selectedBoardImageId)
      : undefined;
    const durations = {
      board: this.boardDurationSeconds,
      tasks: this.tasksDurationSeconds,
      image: this.validDuration(imageDuration),
    };
    this.autoPlayTimer = setTimeout(() => {
      this.autoPlayTimer = null;
      this.advanceAutoPlay();
      this.scheduleNextPanel();
    }, durations[this.fullscreenPanel] * 1000);
  }

  private advanceAutoPlay(): void {
    if (this.fullscreenPanel === 'board') {
      this.fullscreenPanel = 'tasks';
      return;
    }
    const nextIndex =
      this.fullscreenPanel === 'tasks' ? 0 : this.boardImageIndex + 1;
    const nextImage = this.imageListError
      ? undefined
      : this.boardImages[nextIndex];
    if (nextImage) {
      this.fullscreenPanel = 'image';
      this.loadFullscreenImage(nextImage);
    } else {
      this.clearFullscreenImage();
      this.fullscreenPanel = 'board';
    }
  }
  private enterFullscreen(): void {
    this.stopAutoPlay();
    this.fullscreenPanel = 'board';
    this.showFullscreenMenu = false;
    this.activeCell = null;
    this.search = '';
    this.group = 'all';
    this.statusFilter = 'all';
    this.isBoardFullscreen = true;
    // CSS presentation mode remains available if the browser blocks the Fullscreen API.
    if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  private exitFullscreen(): void {
    this.stopAutoPlay();
    this.clearFullscreenImage();
    this.selectedBoardImageId = null;
    this.isBoardFullscreen = false;
    this.fullscreenPanel = 'board';
    this.showFullscreenMenu = false;
    this.activeCell = null;
    if (document.fullscreenElement) void document.exitFullscreen();
  }
  openTask(type: TaskType, task?: Task): void {
    if (!this.canEdit) return;
    this.editingTask = task
      ? structuredClone(task)
      : { id: 0, type, values: blankTaskValues() };
  }
  saveTask(): void {
    if (!this.canEdit || !this.editingTask) return;
    const values = blankTaskValues();
    for (const key of Object.keys(values) as TaskField[])
      values[key] = this.editingTask.values[key].trim();
    if (
      !this.columnsFor(this.editingTask.type).some(
        (column) => values[column.key]
      )
    ) {
      this.toast('กรุณากรอกข้อมูลอย่างน้อยหนึ่งช่อง');
      return;
    }
    values.machine = values.machine.toUpperCase();
    const task = { ...this.editingTask, values };
    const previousTask = task.id
      ? this.tasks.find((item) => item.id === task.id)
      : undefined;
    if (task.id) {
      const i = this.tasks.findIndex((t) => t.id === task.id);
      if (i >= 0) this.tasks[i] = task;
    } else {
      task.id = Math.max(0, ...this.tasks.map((t) => t.id)) + 1;
      this.tasks.push(task);
    }
    this.editingTask = null;
    this.persist();
    this.changeLog.recordChange(
      task.values.machine || previousTask?.values.machine || '—',
      'Board task',
      previousTask ? this.describeTask(previousTask) : '—',
      this.describeTask(task)
    );
    this.toast('บันทึกรายการแล้ว');
  }
  removeTask(): void {
    if (
      !this.canEdit ||
      !this.editingTask?.id ||
      !window.confirm('ลบรายการนี้?')
    )
      return;
    const task = this.tasks.find((item) => item.id === this.editingTask?.id);
    this.tasks = this.tasks.filter((t) => t.id !== this.editingTask?.id);
    this.editingTask = null;
    this.persist();
    if (task)
      this.changeLog.recordChange(
        task.values.machine || '—',
        'Board task',
        this.describeTask(task),
        '—'
      );
    this.toast('ลบรายการแล้ว');
  }
  private describeTask(task: Task): string {
    const title =
      this.taskGroups.find((group) => group.type === task.type)?.title ??
      task.type;
    const details = this.columnsFor(task.type)
      .filter((column) => task.values[column.key])
      .map((column) => `${column.label}: ${task.values[column.key]}`);
    return [title, ...details].join(' | ');
  }
  openMetrics(): void {
    if (!this.canEdit) return;
    this.metricsBeforeEdit = { ...this.metrics };
    this.showMetrics = true;
  }
  closeMetrics(): void {
    if (this.metricsBeforeEdit) this.metrics = { ...this.metricsBeforeEdit };
    this.metricsBeforeEdit = null;
    this.showMetrics = false;
  }
  saveMetrics(): void {
    if (!this.canEdit) return;
    const previous = this.metricsBeforeEdit;
    this.metricsBeforeEdit = null;
    this.showMetrics = false;
    this.persist();
    if (previous) {
      const labels: Record<keyof typeof this.metrics, string> = {
        targetShot: 'Target Shot',
        outputShot: 'Output Shot',
        efficiency: 'Efficiency',
        targetStator: 'Target Stator',
        actualStator: 'Actual Stator',
        targetRotor: 'Target Rotor',
        actualRotor: 'Actual Rotor',
      };
      for (const key of Object.keys(labels) as (keyof typeof this.metrics)[]) {
        this.changeLog.recordChange(
          '—',
          labels[key],
          String(previous[key]),
          String(this.metrics[key])
        );
      }
    }
    this.toast('บันทึกผลการผลิตแล้ว');
  }
  private persist(): void {
    if (!this.canEdit) return;
    localStorage.setItem(
      'lamination-planning-mock-v1',
      JSON.stringify(
        this.boardApiActive
          ? { tasks: this.tasks, metrics: this.metrics }
          : {
              plans: [...this.plans, ...this.archivedPlans],
              boardMachines: this.plans.map((plan) => plan.machine),
              tasks: this.tasks,
              metrics: this.metrics,
            }
      )
    );
  }
  private restore(): void {
    try {
      const raw = localStorage.getItem('lamination-planning-mock-v1');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.plans)) {
        const storedOrder = Array.isArray(data.boardMachines)
          ? data.boardMachines
          : [];
        const boardOrder: string[] =
          storedOrder.length > 0 &&
          storedOrder.every(
            (machine: unknown) => typeof machine === 'string' && machine.trim()
          ) &&
          new Set(storedOrder).size === storedOrder.length
            ? storedOrder
            : data.plans
                .map((plan: Plan) => plan?.machine)
                .filter((machine: unknown) => typeof machine === 'string');
        const selectedMachines = new Set(boardOrder);
        this.archivedPlans = data.plans.filter(
          (plan: Plan) => plan?.machine && !selectedMachines.has(plan.machine)
        );
        const savedPlans = new Map<string, Plan>(
          data.plans
            .filter((plan: Plan) => selectedMachines.has(plan?.machine))
            .map((plan: Plan): [string, Plan] => [plan.machine, plan])
        );
        if (savedPlans.size)
          this.plans = boardOrder.map((machine): Plan => {
            const defaultPlan = blankPlan(machine);
            const plan = {
              ...defaultPlan,
              ...(savedPlans.get(machine) ?? {}),
              machine,
            };
            const urgent =
              Number.isInteger(plan.urgent) &&
              plan.urgent !== null &&
              plan.urgent > 0 &&
              plan.urgent <= boardOrder.length
                ? plan.urgent
                : null;
            const dieShotAlarm =
              typeof plan.dieShotAlarm === 'number' &&
              Number.isSafeInteger(plan.dieShotAlarm) &&
              plan.dieShotAlarm > 0
                ? plan.dieShotAlarm
                : null;
            const dieComp: DieCompValue =
              plan.dieComp === 'Over' || plan.dieComp === 'Alarm'
                ? plan.dieComp
                : '';
            const qc =
              plan.qc === 'รอตรวจ'
                ? 'Waiting result Follow up'
                : plan.qc === 'NG'
                ? 'Follow up'
                : plan.qc;
            return {
              ...plan,
              urgent,
              dieComp,
              dieShotAlarm,
              qc,
              status: this.restoreStatus(plan.status),
              sorting1: this.restoreSorting(plan.sorting1),
              sorting2: this.restoreSorting(plan.sorting2),
            };
          });
        const latestOwnerByRank = new Map<number, string>();
        for (const change of this.changeLog.getRecords()) {
          if (change.demo || change.field !== 'Urgent') continue;
          const rank = Number(change.nextValue);
          if (
            Number.isInteger(rank) &&
            rank > 0 &&
            !latestOwnerByRank.has(rank)
          )
            latestOwnerByRank.set(rank, change.machine);
        }
        const plansByRank = new Map<number, Plan[]>();
        for (const plan of this.plans) {
          if (plan.urgent === null) continue;
          const rankedPlans = plansByRank.get(plan.urgent) ?? [];
          rankedPlans.push(plan);
          plansByRank.set(plan.urgent, rankedPlans);
        }
        for (const [rank, rankedPlans] of plansByRank) {
          const latestMachine = latestOwnerByRank.get(rank);
          const owner =
            rankedPlans.find((plan) => plan.machine === latestMachine) ??
            rankedPlans[rankedPlans.length - 1];
          for (const plan of rankedPlans)
            if (plan !== owner) plan.urgent = null;
        }
      }
      if (Array.isArray(data.tasks))
        this.tasks = data.tasks
          .map((task: unknown) => this.restoreTask(task))
          .filter((task: Task | null): task is Task => task !== null);
      if (data.metrics && typeof data.metrics === 'object')
        this.metrics = { ...this.metrics, ...data.metrics };
    } catch {
      localStorage.removeItem('lamination-planning-mock-v1');
    }
  }
  private restoreSorting(value: unknown): SortingValue {
    return value === true || value === 'OK' || value === 'No Sort'
      ? 'No Sort'
      : 'Sort';
  }
  private restoreStatus(value: unknown): Status {
    if (value === 'waiting') return 'setup';
    if (value === 'attention' || value === 'qcCheck') return 'qcSetup';
    if (value === 'idle') return 'noLoad';
    return (
      statusOptions.find((option) => option.value === value)?.value ?? 'noLoad'
    );
  }
  private restoreTask(value: unknown): Task | null {
    if (!value || typeof value !== 'object') return null;
    const raw = value as Record<string, unknown>;
    if (
      typeof raw['id'] !== 'number' ||
      !Number.isFinite(raw['id']) ||
      !['request', 'newDie', 'scrap', 'complete'].includes(String(raw['type']))
    )
      return null;
    const type = raw['type'] as TaskType;
    const values = blankTaskValues();
    if (raw['values'] && typeof raw['values'] === 'object') {
      const stored = raw['values'] as Record<string, unknown>;
      for (const key of Object.keys(values) as TaskField[])
        if (typeof stored[key] === 'string')
          values[key] = stored[key] as string;
    } else {
      // Convert notes saved by the previous card layout into the matching board columns.
      const old = (key: string) =>
        typeof raw[key] === 'string' ? (raw[key] as string) : '';
      if (type === 'request')
        Object.assign(values, {
          machine: old('machine'),
          dieNo: old('dieNo'),
          material: old('detail'),
        });
      if (type === 'newDie')
        Object.assign(values, {
          dieNo: old('dieNo'),
          approve: old('state'),
          waitSale: old('detail'),
        });
      if (type === 'scrap')
        Object.assign(values, {
          partNo: old('dieNo'),
          trialSpare: old('detail'),
          shotQty: old('state'),
        });
      if (type === 'complete')
        Object.assign(values, {
          dieNo: old('dieNo'),
          shotQty: old('detail'),
          machine: old('machine'),
        });
    }
    return { id: raw['id'] as number, type, values };
  }
  private toast(message: string): void {
    this.notice = message;
    setTimeout(() => (this.notice = ''), 3200);
  }
}
