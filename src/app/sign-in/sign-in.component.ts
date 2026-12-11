import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import config from '../../config';
import { PlanningSessionResponse } from '../services/auth.service';
import { PlanningAuthService } from '../services/planning-auth.service';

@Component({
  selector: 'app-sign-in',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.css',
})
export class SignInComponent implements OnInit {
  isAuthorized$!: Observable<boolean>;
  mode: 'employee' | 'rfid' = 'employee';
  employeeNo = '';
  password = '';
  rfid = '';
  showPassword = false;
  error = '';
  isLoading = false;

  constructor(
    private readonly http: HttpClient,
    private readonly auth: PlanningAuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.isAuthorized$ = this.auth.isAuthorized$;
  }

  get previewIdentity(): string {
    return this.auth.getCurrentUser()?.name || '';
  }

  setMode(mode: 'employee' | 'rfid'): void {
    this.mode = mode;
    this.error = '';
  }

  signInEmployee(): void {
    const empNo = this.employeeNo.trim();
    if (!empNo || !this.password) {
      this.error = 'กรุณากรอกรหัสพนักงานและรหัสผ่าน';
      return;
    }
    this.isLoading = true;
    const payload = { empNo, password: this.password };
    this.http.post<PlanningSessionResponse>(config.apiServer + '/api/user/signIn', payload).subscribe({
      next: response => this.handleLogin(response),
      error: (error: HttpErrorResponse) => this.handleError(error),
    });
  }

  onRfidInput(): void {
    this.error = '';
    if (this.rfid.trim().length >= 10 && !this.isLoading) this.signInRfid();
  }

  signInRfid(): void {
    const rfId = this.rfid.trim();
    if (rfId.length < 10) {
      this.error = 'กรุณาสแกนหรือกรอกรหัสบัตรอย่างน้อย 10 ตัว';
      return;
    }
    if (this.isLoading) return;
    this.isLoading = true;
    const payload = { rfId };
    this.http.post<PlanningSessionResponse>(config.apiServer + '/api/user/signInRfId', payload).subscribe({
      next: response => this.handleLogin(response),
      error: (error: HttpErrorResponse) => this.handleError(error),
    });
  }

  clearForm(): void {
    this.employeeNo = '';
    this.password = '';
    this.rfid = '';
    this.error = '';
  }

  signOut(): void {
    this.auth.endPreview();
    this.clearForm();
  }

  private handleLogin(response: PlanningSessionResponse): void {
    this.isLoading = false;
    if (!this.auth.acceptLogin(response)) {
      this.error = 'ข้อมูลตอบกลับจากเซิร์ฟเวอร์ไม่สมบูรณ์';
      return;
    }
    this.password = '';
    this.rfid = '';
    this.error = '';
    void this.router.navigateByUrl('/planning');
  }

  private handleError(error: HttpErrorResponse): void {
    this.isLoading = false;
    this.error = error.status === 401 || error.error?.message === 'unauthorized'
      ? 'รหัสพนักงาน รหัสผ่าน หรือบัตร RFID ไม่ถูกต้อง'
      : error.error?.message || error.error?.error || 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ';
  }
}
