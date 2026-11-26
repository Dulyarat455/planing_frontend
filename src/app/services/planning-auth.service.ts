import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AuthService, PlanningSessionResponse } from './auth.service';

export interface PlanningUser {
  name: string;
  empNo: string;
  group: string;
  section: string;
  role: string;
}

@Injectable({ providedIn: 'root' })
export class PlanningAuthService {
  private readonly authorizedSubject = new BehaviorSubject<boolean>(!!this.readUser());
  private readonly userSubject = new BehaviorSubject<PlanningUser | null>(this.readUser());
  readonly isAuthorized$ = this.authorizedSubject.asObservable();
  readonly currentUser$ = this.userSubject.asObservable();

  constructor(private readonly session: AuthService) {}

  acceptLogin(response: PlanningSessionResponse): boolean {
    if (!response?.token || !response.name || !response.empNo || !response.role) return false;
    this.session.login(response);
    this.refresh();
    return true;
  }

  getCurrentUser(): PlanningUser | null {
    return this.userSubject.value;
  }

  refresh(): void {
    const user = this.readUser();
    this.userSubject.next(user);
    this.authorizedSubject.next(!!user);
  }

  endPreview(): void {
    this.session.logout();
    this.refresh();
  }

  private readUser(): PlanningUser | null {
    const token = localStorage.getItem('planning_token');
    if (!token?.trim() || token === 'preview-session') return null;
    try {
      const stored = localStorage.getItem('planning_user_v1');
      if (!stored) return null;
      const profile = JSON.parse(stored) as Partial<PlanningUser>;
      if (!profile || typeof profile.name !== 'string' || !profile.name.trim() ||
          typeof profile.empNo !== 'string' || !profile.empNo.trim() ||
          profile.empNo !== localStorage.getItem('planning_employee_no') ||
          typeof profile.group !== 'string' || typeof profile.section !== 'string' ||
          typeof profile.role !== 'string' || !profile.role.trim()) return null;
      return profile as PlanningUser;
    } catch {
      return null;
    }
  }
}
