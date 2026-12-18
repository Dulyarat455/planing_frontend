import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import config from '../../config';
import { ConfirmDieComponent } from './confirm-die.component';

const listUrl = config.apiServer + '/api/die/listDieConfirm';
const updateUrl = config.apiServer + '/api/die/updateDieConfirm';
const rows = [
  { dieId: 10, dieName: 'D-10', dieState: 'false', groupId: 1, groupName: 'A', machine: 'A6', piority: 'stamping' },
  { dieId: 10, dieName: 'D-10', dieState: 'false', groupId: 2, groupName: 'B', machine: 'A6', piority: 'stamping' },
  { dieId: 20, dieName: 'D-20', dieState: 'true', groupId: 2, groupName: 'B', machine: 'B10', piority: 'standby' },
  { dieId: 30, dieName: 'D-30', dieState: null, groupId: null, groupName: '', machine: '', piority: '' },
];

describe('ConfirmDieComponent', () => {
  let fixture: ComponentFixture<ConfirmDieComponent>;
  let component: ConfirmDieComponent;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.setItem('planning_token', 'test-token');
    localStorage.setItem('planning_userId', '42');
    await TestBed.configureTestingModule({
      imports: [ConfirmDieComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ConfirmDieComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('planning_token');
    localStorage.removeItem('planning_userId');
  });

  it('loads and filters the API rows without sample records', () => {
    expect(component.records()).toEqual([]);
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: rows });
    fixture.detectChanges();

    expect(component.counts()).toEqual({ all: 3, ready: 1, hold: 2 });
    expect(component.records().map(die => die.dieId)).toEqual([10, 20, 30]);
    expect(component.groups().map(group => group.id)).toEqual([1, 2]);
    expect(component.records()[0].dieName).toBe('D-10');
    expect(component.records()[0].status).toBe('hold');
    expect(fixture.nativeElement.textContent).toContain('Stamping');
    expect(fixture.nativeElement.textContent).not.toContain('ข้อมูลตัวอย่าง');

    component.setGroupFilter('2');
    expect(component.filtered().length).toBe(1);
    component.setStatusFilter('ready');
    expect(component.filtered().map(die => die.dieId)).toEqual([20]);
  });

  it('posts the new state and updates the die only after success', () => {
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: rows });
    component.toggleStatus(component.records()[0]);
    const request = http.expectOne({ method: 'POST', url: updateUrl });
    expect(request.request.body).toEqual({ dieId: 10, dieState: 'true', userId: 42 });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(component.records()[0].status).toBe('hold');

    request.flush({ data: { die: { state: 'true' } } });
    expect(component.records().find(die => die.dieId === 10)?.status).toBe('ready');
    expect(component.records().find(die => die.dieId === 20)?.status).toBe('ready');
    expect(component.counts()).toEqual({ all: 3, ready: 2, hold: 1 });
  });

  it('keeps the server state on a failed update and supports an empty list', () => {
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: rows });
    component.toggleStatus(component.records()[0]);
    http.expectOne({ method: 'POST', url: updateUrl }).flush({ message: 'failed' }, { status: 500, statusText: 'Server Error' });
    expect(component.records()[0].status).toBe('hold');
    expect(component.saveError()).toContain('ไม่สำเร็จ');

    component.loadDieConfirm();
    http.expectOne({ method: 'GET', url: listUrl }).flush({ results: [] });
    expect(component.records()).toEqual([]);
    expect(component.counts()).toEqual({ all: 0, ready: 0, hold: 0 });
  });
});
