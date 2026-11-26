import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import Swal from 'sweetalert2';
import config from '../../config';
import { PlanningAuthService } from '../services/planning-auth.service';

interface MachineRow {
  id: number;
  name: string;
  status: string;
}

const machineAlert = Swal.mixin({
  confirmButtonText: 'ตกลง',
  confirmButtonColor: '#176273',
  heightAuto: false,
});

@Component({
  selector: 'app-machine',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './machine.component.html',
  styleUrl: '../management-page.css',
})
export class MachineComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  machines: MachineRow[] = [];
  name = '';
  isLoading = false;
  isSaving = false;
  listError = '';
  formError = '';
  saveFeedback: { text: string; confirmed: boolean } | null = null;

  constructor(private readonly http: HttpClient, private readonly auth: PlanningAuthService) {}

  get isAdmin(): boolean {
    return this.auth.getCurrentUser()?.role?.toLowerCase() === 'admin';
  }

  ngOnInit(): void {
    this.loadMachines();
  }

  loadMachines(): void {
    if (!this.isAdmin || this.isLoading || this.isSaving) return;

    this.isLoading = true;
    this.listError = '';
    this.http.get<{ results: MachineRow[] }>(config.apiServer + '/api/machine/list')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.isLoading = false;
          if (Array.isArray(response?.results)) {
            this.machines = response.results;
          } else {
            this.listError = 'รูปแบบรายการเครื่องจักรไม่ถูกต้อง กรุณาลองรีเฟรชอีกครั้ง';
          }
        },
        error: () => {
          this.isLoading = false;
          this.listError = 'โหลดรายการเครื่องจักรไม่สำเร็จ กรุณาลองรีเฟรชอีกครั้ง';
        },
      });
  }

  openForm(dialog: HTMLDialogElement): void {
    if (!this.isAdmin) return;
    this.name = '';
    this.formError = '';
    dialog.showModal();
  }

  createMachine(dialog: HTMLDialogElement): void {
    const name = this.name.trim();
    if (!this.isAdmin || !dialog.open || !name || this.isSaving || this.isLoading) return;

    this.isSaving = true;
    this.formError = '';
    this.saveFeedback = null;
    this.http.post(config.apiServer + '/api/machine/create', { name })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving = false;
          this.saveFeedback = { text: `เพิ่มเครื่องจักร “${name}” แล้ว`, confirmed: true };
          dialog.close();
          void machineAlert.fire({ icon: 'success', title: 'เพิ่มเครื่องจักรเรียบร้อยแล้ว', text: name });
          this.loadMachines();
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          if (error.status === 0 || error.status >= 500) {
            // The POST may have saved the machine before the response failed.
            this.saveFeedback = {
              text: `ยังยืนยันการบันทึก “${name}” ไม่ได้ กรุณาตรวจสอบรายการก่อนเพิ่มอีกครั้ง`,
              confirmed: false,
            };
            dialog.close();
            void machineAlert.fire({ icon: 'warning', title: 'ยังยืนยันผลการบันทึกไม่ได้', text: this.saveFeedback.text });
            this.loadMachines();
            return;
          }

          if (error.error?.message === 'machine_name_already') {
            this.formError = 'มีเครื่องจักรชื่อนี้อยู่แล้ว กรุณาระบุชื่ออื่น';
          } else if (error.error?.message === 'missing_required_fields') {
            this.formError = 'กรุณาระบุชื่อเครื่องจักร';
          } else {
            this.formError = 'เพิ่มเครื่องจักรไม่สำเร็จ กรุณาลองอีกครั้ง';
          }
          // Keep the alert within the native dialog's top layer.
          void machineAlert.fire({
            target: dialog,
            icon: error.status === 400 ? 'warning' : 'error',
            title: 'เพิ่มเครื่องจักรไม่สำเร็จ',
            text: this.formError,
          });
        },
      });
  }
}
