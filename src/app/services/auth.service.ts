import { Injectable } from '@angular/core';

export interface PlanningSessionResponse {
  token: string;
  id?: number;
  name: string;
  empNo: string;
  role: string;
  rfId?: string;
  status?: string;
  groupId?: number | null;
  groupName: string | null;
  sectionId?: number | null;
  sectionName: string | null;
}

const SESSION_KEYS = [
  'planning_token', 'planning_userId', 'planning_name', 'planning_empNo',
  'planning_employee_no', 'planning_role', 'planning_rfId', 'planning_status',
  'planning_groupId', 'planning_groupName', 'planning_sectionId',
  'planning_sectionName', 'planning_user_v1',
];

@Injectable({ providedIn: 'root' })
export class AuthService {
  login(user: PlanningSessionResponse): void {
    this.set('planning_token', user.token);
    this.set('planning_userId', user.id);
    this.set('planning_name', user.name);
    this.set('planning_empNo', user.empNo);
    this.set('planning_employee_no', user.empNo);
    this.set('planning_role', user.role);
    this.set('planning_rfId', user.rfId);
    this.set('planning_status', user.status);
    this.set('planning_groupId', user.groupId);
    this.set('planning_groupName', user.groupName);
    this.set('planning_sectionId', user.sectionId);
    this.set('planning_sectionName', user.sectionName);
    localStorage.setItem('planning_user_v1', JSON.stringify({
      name: user.name,
      empNo: user.empNo,
      group: user.groupName || '-',
      section: user.sectionName || '-',
      role: user.role,
    }));
  }

  logout(): void {
    for (const key of SESSION_KEYS) localStorage.removeItem(key);
  }

  private set(key: string, value: string | number | null | undefined): void {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  }
}
