import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MachineChangeLogService, MachineChangeRecord, OperatorProfile } from '../services/machine-change-log.service';

@Component({
  selector: 'app-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './report.component.html',
  styleUrl: './report.component.css',
})
export class ReportComponent {
  records: MachineChangeRecord[];
  profile: OperatorProfile;
  profileDraft: OperatorProfile;
  profileNotice = '';

  search = '';
  machineFilter = 'all';
  fieldFilter = 'all';
  sectionFilter = 'all';
  groupFilter = 'all';
  dateFilter = '';
  scopeFilter = 'all';

  constructor(private readonly changeLog: MachineChangeLogService) {
    this.records = changeLog.getRecords();
    this.profile = changeLog.getProfile();
    this.profileDraft = { ...this.profile };
  }

  get recordedCount(): number { return this.records.filter(record => !record.demo).length; }
  get machineCount(): number { return new Set(this.records.map(record => record.machine)).size; }
  get latestRecord(): MachineChangeRecord | undefined { return this.records[0]; }
  get hasProfile(): boolean { return !!this.profile.name && !!this.profile.empNo; }
  get machineOptions(): string[] { return [...new Set(this.records.map(record => record.machine))].sort(); }
  get fieldOptions(): string[] { return [...new Set(this.records.map(record => record.field))].sort(); }

  get filteredRecords(): MachineChangeRecord[] {
    const query = this.search.trim().toLowerCase();
    return this.records.filter(record =>
      (this.machineFilter === 'all' || record.machine === this.machineFilter) &&
      (this.fieldFilter === 'all' || record.field === this.fieldFilter) &&
      (this.sectionFilter === 'all' || record.section === this.sectionFilter) &&
      (this.groupFilter === 'all' || record.group === this.groupFilter) &&
      (this.scopeFilter === 'all' || (this.scopeFilter === 'demo' ? record.demo : !record.demo)) &&
      (!this.dateFilter || this.localDate(record.timestamp) === this.dateFilter) &&
      (!query || [record.machine, record.field, record.previousValue, record.nextValue, record.name, record.empNo]
        .some(value => value.toLowerCase().includes(query)))
    );
  }

  saveProfile(): void {
    if (!this.profileDraft.name.trim() || !this.profileDraft.empNo.trim()) return;
    this.changeLog.saveProfile(this.profileDraft);
    this.profile = this.changeLog.getProfile();
    this.profileDraft = { ...this.profile };
    this.profileNotice = 'บันทึกข้อมูลผู้บันทึกแล้ว การเปลี่ยนแปลงครั้งต่อไปจะใช้ข้อมูลนี้';
    setTimeout(() => this.profileNotice = '', 4000);
  }

  clearFilters(): void {
    this.search = '';
    this.machineFilter = 'all';
    this.fieldFilter = 'all';
    this.sectionFilter = 'all';
    this.groupFilter = 'all';
    this.dateFilter = '';
    this.scopeFilter = 'all';
  }

  exportCsv(): void {
    const headers = ['Timestamp', 'M/C No.', 'Field', 'Before', 'After', 'Name', 'Emp No', 'Section', 'Group', 'Sample'];
    const rows = this.filteredRecords.map(record => [
      new Date(record.timestamp).toLocaleString('th-TH'), record.machine, record.field,
      record.previousValue, record.nextValue, record.name, record.empNo,
      record.section, record.group, record.demo ? 'Yes' : 'No',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map(row => row.map(value =>
      '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'machine-change-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  private localDate(timestamp: string): string {
    const date = new Date(timestamp);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }
}
