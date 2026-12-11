import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { MachineChangeLogService, MachineChangeRecord } from '../services/machine-change-log.service';
import config from '../../config';

@Component({
  selector: 'app-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './report.component.html',
  styleUrl: './report.component.css',
})
export class ReportComponent implements OnInit {
  records: MachineChangeRecord[] = [];

  search = '';
  machineFilter = 'all';
  fieldFilter = 'all';
  sectionFilter = 'all';
  groupFilter = 'all';
  dateFilter = '';
  scopeFilter = 'all';
  exporting = false;
  exportError = '';

  constructor(private readonly changeLog: MachineChangeLogService, private http: HttpClient) {}

  ngOnInit(): void {
    this.records = this.changeLog.getRecords();
  }

  get recordedCount(): number { return this.records.filter(record => !record.demo).length; }
  get machineCount(): number { return new Set(this.records.map(record => record.machine)).size; }
  get latestRecord(): MachineChangeRecord | undefined { return this.records[0]; }
  get machineOptions(): string[] { return [...new Set(this.records.map(record => record.machine))].sort(); }
  get fieldOptions(): string[] { return [...new Set(this.records.map(record => record.field))].sort(); }
  get sectionOptions(): string[] { return [...new Set(this.records.map(record => record.section))].sort(); }
  get groupOptions(): string[] { return [...new Set(this.records.map(record => record.group))].sort(); }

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

  clearFilters(): void {
    this.search = '';
    this.machineFilter = 'all';
    this.fieldFilter = 'all';
    this.sectionFilter = 'all';
    this.groupFilter = 'all';
    this.dateFilter = '';
    this.scopeFilter = 'all';
  }

  exportExcel(): void {
    if (this.exporting || this.filteredRecords.length === 0) return;
    this.exporting = true;
    this.exportError = '';
    this.http.post(config.apiServer + '/api/history/exportExcel', { records: this.filteredRecords }, { responseType: 'blob' })
      .subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `machine-change-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.exporting = false;
        },
        error: () => {
          this.exportError = 'ดาวน์โหลดไฟล์ Excel ไม่สำเร็จ กรุณาลองอีกครั้ง';
          this.exporting = false;
        },
      });
  }

  private localDate(timestamp: string): string {
    const date = new Date(timestamp);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }
}
