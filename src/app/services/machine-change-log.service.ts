import { Injectable } from '@angular/core';
import { PlanningAuthService } from './planning-auth.service';

export type OperatorSection = string;
export type OperatorGroup = string;

export interface OperatorProfile {
  name: string;
  empNo: string;
  section: OperatorSection;
  group: OperatorGroup;
}

export interface MachineChangeRecord extends OperatorProfile {
  id: string;
  machine: string;
  field: string;
  previousValue: string;
  nextValue: string;
  timestamp: string;
  demo: boolean;
}

const PROFILE_KEY = 'planning_operator_v1';
const CHANGES_KEY = 'planning_change_logs_v1';
const DEFAULT_PROFILE: OperatorProfile = { name: '', empNo: '', section: 'PD', group: 'Lamination' };

function sampleRecords(): MachineChangeRecord[] {
  const now = Date.now();
  return [
    { id: 'demo-1', machine: 'A6', field: 'Stamping', previousValue: '1917-700', nextValue: '1917-802 + 2617-751', timestamp: new Date(now - 20 * 60_000).toISOString(), name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-001', section: 'PD', group: 'Lamination', demo: true },
    { id: 'demo-2', machine: 'A10', field: 'QC', previousValue: 'OK', nextValue: 'รอตรวจ', timestamp: new Date(now - 52 * 60_000).toISOString(), name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-002', section: 'QC', group: 'General', demo: true },
    { id: 'demo-3', machine: 'B13', field: 'Stand By 1', previousValue: '1917-773', nextValue: '1917-773 + 2617-760', timestamp: new Date(now - 105 * 60_000).toISOString(), name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-003', section: 'PC', group: 'Stator', demo: true },
    { id: 'demo-4', machine: 'C12', field: 'Speed (SPM)', previousValue: '350', nextValue: '400', timestamp: new Date(now - 185 * 60_000).toISOString(), name: 'ข้อมูลตัวอย่าง', empNo: 'DEMO-001', section: 'PD', group: 'Lamination', demo: true },
  ];
}

@Injectable({ providedIn: 'root' })
export class MachineChangeLogService {
  private profile = this.loadProfile();
  private records = this.loadRecords();

  constructor(private readonly auth: PlanningAuthService) {}

  getProfile(): OperatorProfile {
    return { ...this.profile };
  }

  getRecords(): MachineChangeRecord[] {
    return [...this.records];
  }

  saveProfile(profile: OperatorProfile): void {
    this.profile = {
      name: profile.name.trim(),
      empNo: profile.empNo.trim().toUpperCase(),
      section: profile.section,
      group: profile.group,
    };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
  }

  recordChange(machine: string, field: string, previousValue: string, nextValue: string): void {
    if (previousValue === nextValue) return;
    const user = this.auth.getCurrentUser();
    const record: MachineChangeRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      machine,
      field,
      previousValue,
      nextValue,
      timestamp: new Date().toISOString(),
      name: user?.name || this.profile.name || 'ยังไม่ระบุ',
      empNo: user?.empNo || this.profile.empNo || '—',
      section: user?.section || this.profile.section,
      group: user?.group || this.profile.group,
      demo: false,
    };
    this.records = [record, ...this.records];
    localStorage.setItem(CHANGES_KEY, JSON.stringify(this.records));
  }

  private loadProfile(): OperatorProfile {
    try {
      const stored = localStorage.getItem(PROFILE_KEY);
      if (stored) return { ...DEFAULT_PROFILE, ...JSON.parse(stored) };
    } catch { /* Invalid local mockup data falls back to defaults. */ }
    return { ...DEFAULT_PROFILE };
  }

  private loadRecords(): MachineChangeRecord[] {
    try {
      const stored = localStorage.getItem(CHANGES_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed as MachineChangeRecord[];
      }
    } catch { /* Invalid local mockup data falls back to sample records. */ }
    return sampleRecords();
  }
}
