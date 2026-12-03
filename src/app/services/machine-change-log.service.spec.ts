import { TestBed } from '@angular/core/testing';
import { MachineChangeLogService } from './machine-change-log.service';
import { PlanningAuthService } from './planning-auth.service';

describe('MachineChangeLogService', () => {
  beforeEach(() => {
    localStorage.removeItem('planning_operator_v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
  });
  afterEach(() => {
    localStorage.removeItem('planning_operator_v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_employee_no');
    localStorage.removeItem('planning_user_v1');
  });

  it('keeps the recorder snapshot and before/after values at the time of change', () => {
    const service = TestBed.inject(MachineChangeLogService);
    service.saveProfile({ name: 'Tester', empNo: 'e123', section: 'PD', group: 'Lamination' });
    service.recordChange('A6', 'Stamping', '1917-700', '1917-802 + 2617-751');
    service.saveProfile({ name: 'Next user', empNo: 'e456', section: 'QC', group: 'General' });

    const record = service.getRecords()[0];
    expect(record.machine).toBe('A6');
    expect(record.field).toBe('Stamping');
    expect(record.previousValue).toBe('1917-700');
    expect(record.nextValue).toBe('1917-802 + 2617-751');
    expect(record.name).toBe('Tester');
    expect(record.empNo).toBe('E123');
    expect(record.section).toBe('PD');
    expect(record.group).toBe('Lamination');
    expect(record.demo).toBeFalse();
    expect(record.timestamp).toBeTruthy();
  });

  it('does not create a record when the value is unchanged', () => {
    const service = TestBed.inject(MachineChangeLogService);
    const count = service.getRecords().length;
    service.recordChange('A6', 'QC', 'OK', 'OK');
    expect(service.getRecords().length).toBe(count);
  });

  it('uses the signed-in employee for a new change record', () => {
    TestBed.inject(PlanningAuthService).acceptLogin({
      token: 'employee-session', name: 'Operator', empNo: 'EMP42', role: 'User',
      groupName: 'Press line', sectionName: 'Lamination',
    });
    const service = TestBed.inject(MachineChangeLogService);
    service.recordChange('A6', 'QC', 'OK', 'NG');
    expect(service.getRecords()[0]).toEqual(jasmine.objectContaining({
      name: 'Operator', empNo: 'EMP42', section: 'Lamination', group: 'Press line',
    }));
  });
});
