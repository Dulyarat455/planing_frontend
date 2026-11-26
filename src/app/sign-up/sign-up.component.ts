import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, from } from 'rxjs';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';

interface PlanningUserRow {
  id: number;
  name: string;
  empNo: string;
  rfId: string;
  role: string;
  status: string;
  groupId: number | null;
  groupName: string;
  sectionId: number | null;
  sectionName: string;
}

interface MembershipOption {
  id: number;
  name: string;
}

interface MembershipOptionsResponse {
  results: MembershipOption[];
}

const userAlert = Swal.mixin({
  confirmButtonText: 'ตกลง',
  confirmButtonColor: '#176273',
  customClass: { container: 'planning-user-alert' },
});

@Component({
  selector: 'app-sign-up',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './sign-up.component.html',
  styleUrl: './sign-up.component.css',
})
export class SignUpComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  users: PlanningUserRow[] = [];
  keyword = '';
  roleFilter = 'All';
  groupFilter = 'All';
  sectionFilter = 'All';
  selectedUser: PlanningUserRow | null = null;
  isLoading = false;
  isSaving = false;
  showForm = false;
  listError = '';
  groupOptions: MembershipOption[] = [];
  sectionOptions: MembershipOption[] = [];
  isLoadingOptions = false;
  optionsError = '';
  error = '';
  name = '';
  empNo = '';
  password = '';
  confirmPassword = '';
  rfId = '';
  role: 'User' | 'Admin' = 'User';
  groupId: number | null = null;
  sectionId: number | null = null;

  constructor(private readonly http: HttpClient, private readonly auth: PlanningAuthService) {}

  get isAdmin(): boolean {
    return this.auth.getCurrentUser()?.role?.toLowerCase() === 'admin';
  }

  get filteredUsers(): PlanningUserRow[] {
    const query = this.keyword.trim().toLowerCase();
    return this.users.filter(user => {
      if (this.roleFilter !== 'All' && user.role.toLowerCase() !== this.roleFilter.toLowerCase()) return false;
      if (this.groupFilter !== 'All' && String(user.groupId) !== this.groupFilter) return false;
      if (this.sectionFilter !== 'All' && String(user.sectionId) !== this.sectionFilter) return false;
      return !query || [user.name, user.empNo, user.rfId, user.groupName, user.sectionName]
        .some(value => String(value ?? '').toLowerCase().includes(query));
    });
  }

  get adminCount(): number {
    return this.users.filter(user => user.role.toLowerCase() === 'admin').length;
  }

  get userCount(): number {
    return this.users.filter(user => user.role.toLowerCase() === 'user').length;
  }

  get groups(): MembershipOption[] {
    return this.uniqueOptions('groupId', 'groupName');
  }

  get sections(): MembershipOption[] {
    return this.uniqueOptions('sectionId', 'sectionName');
  }

  resetFilters(): void {
    this.keyword = '';
    this.roleFilter = 'All';
    this.groupFilter = 'All';
    this.sectionFilter = 'All';
  }

  openDetail(user: PlanningUserRow): void {
    this.selectedUser = user;
  }

  closeDetail(): void {
    this.selectedUser = null;
  }

  ngOnInit(): void {
    if (this.isAdmin) this.loadUsers();
  }

  loadUsers(): void {
    if (!this.isAdmin || this.isLoading) return;
    this.isLoading = true;
    this.listError = '';
    this.http.post<{ results: PlanningUserRow[] }>(config.apiServer + '/api/user/list', {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.users = Array.isArray(response?.results) ? response.results : [];
          this.isLoading = false;
        },
        error: (error: HttpErrorResponse) => {
          this.isLoading = false;
          this.listError = this.apiErrorMessage(error, 'กรุณาลองโหลดรายชื่อผู้ใช้อีกครั้ง');
          this.showErrorAlert('โหลดรายชื่อผู้ใช้ไม่สำเร็จ', this.listError);
        },
      });
  }

  openForm(): void {
    if (!this.isAdmin) return;
    this.resetForm();
    this.showForm = true;
    this.loadMembershipOptions();
  }

  loadMembershipOptions(): void {
    if (!this.isAdmin || !this.showForm || this.isLoadingOptions || this.isSaving) return;
    this.isLoadingOptions = true;
    this.optionsError = '';
    this.groupOptions = [];
    this.sectionOptions = [];

    forkJoin({
      groups: this.http.get<MembershipOptionsResponse>(config.apiServer + '/api/group/list'),
      sections: this.http.get<MembershipOptionsResponse>(config.apiServer + '/api/section/list'),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ groups, sections }) => {
        this.isLoadingOptions = false;
        if (!Array.isArray(groups?.results) || !Array.isArray(sections?.results)) {
          this.optionsError = 'ข้อมูล Group และ Section ไม่ครบ กรุณาลองใหม่';
          this.showErrorAlert('โหลดรายการ Group และ Section ไม่สำเร็จ', this.optionsError);
          return;
        }
        this.groupOptions = groups.results;
        this.sectionOptions = sections.results;
      },
      error: (error: HttpErrorResponse) => {
        this.isLoadingOptions = false;
        this.optionsError = 'โหลดรายการ Group และ Section ไม่สำเร็จ กรุณาลองใหม่';
        this.showErrorAlert('โหลดรายการ Group และ Section ไม่สำเร็จ', this.apiErrorMessage(error, 'กรุณาลองใหม่'));
      },
    });
  }

  closeForm(): void {
    if (this.isSaving) return;
    this.showForm = false;
    this.resetForm();
  }

  createUser(): void {
    if (!this.isAdmin || !this.showForm || this.isSaving || this.isLoadingOptions) return;
    this.error = '';
    if (!this.name.trim() || !this.empNo.trim() || !this.password || !this.rfId.trim()) {
      this.error = 'กรุณากรอกชื่อ รหัสพนักงาน รหัสผ่าน และรหัสบัตร RFID';
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน';
      return;
    }
    const { groupId, sectionId } = this;
    if (groupId === null || sectionId === null ||
        !this.groupOptions.some(group => group.id === groupId) ||
        !this.sectionOptions.some(section => section.id === sectionId)) {
      this.error = 'กรุณาเลือก Group และ Section จากรายการ';
      return;
    }
    this.isSaving = true;
    const payload = {
      name: this.name.trim(),
      empNo: this.empNo.trim(),
      password: this.password,
      rfId: this.rfId.trim(),
      role: this.role,
      groupId,
      sectionId,
    };
    this.http.post<{ message: string }>(config.apiServer + '/api/user/create', payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.isSaving = false;
          if (response?.message !== 'create_user_success') {
            this.showCreateError(response?.message || 'กรุณาลองใหม่');
            return;
          }
          this.showForm = false;
          this.resetForm();
          from(userAlert.fire({ icon: 'success', title: 'เพิ่มผู้ใช้เรียบร้อยแล้ว' }))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.loadUsers());
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.showCreateError(this.apiErrorMessage(error, 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ'));
        },
      });
  }

  private showCreateError(message: string): void {
    const title = 'เพิ่มผู้ใช้ไม่สำเร็จ';
    switch (message) {
      case 'User_name_already':
        this.showErrorAlert(title, 'รหัสพนักงานนี้มีอยู่แล้ว', 'warning');
        break;
      case 'missing_required_fields':
        this.showErrorAlert(title, 'กรุณากรอกข้อมูลให้ครบ', 'warning');
        break;
      default:
        this.showErrorAlert(title, message);
    }
  }

  private showErrorAlert(title: string, text: string, icon: 'error' | 'warning' = 'error'): void {
    void userAlert.fire({ icon, title, text });
  }

  private apiErrorMessage(error: HttpErrorResponse, fallback: string): string {
    const message = error.error?.message || error.error?.error;
    return typeof message === 'string' && message.trim() ? message : fallback;
  }

  private resetForm(): void {
    this.name = '';
    this.empNo = '';
    this.password = '';
    this.confirmPassword = '';
    this.rfId = '';
    this.role = 'User';
    this.groupId = null;
    this.sectionId = null;
    this.error = '';
  }

  private uniqueOptions(idKey: 'groupId' | 'sectionId', nameKey: 'groupName' | 'sectionName'): MembershipOption[] {
    const values = new Map<number, string>();
    for (const user of this.users) {
      const id = user[idKey];
      if (id != null && id > 0) values.set(id, user[nameKey] && user[nameKey] !== '-' ? user[nameKey] : String(id));
    }
    return [...values].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }
}
