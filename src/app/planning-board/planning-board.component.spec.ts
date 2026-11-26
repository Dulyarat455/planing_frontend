import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import config from '../../config';
import { PlanningBoardComponent } from './planning-board.component';
import { MachineChangeLogService } from '../services/machine-change-log.service';

const imageEndpoint = config.apiServer + '/api/board/fullscreen-image';
const imageListEndpoint = config.apiServer + '/api/board/fullscreen-images';
const originalImage = { id: 'legacy', name: 'รูปแนบเดิม' };
const uploadedImage = { id: 'new-image', name: 'แผนการผลิต.png' };

function createPngBytes() {
  const canvas = document.createElement('canvas');
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), character => character.charCodeAt(0));
}

describe('PlanningBoardComponent change history', () => {
  beforeEach(() => {
    localStorage.removeItem('lamination-planning-mock-v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_operator_v1');
    localStorage.removeItem('planning_token');
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanningBoardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem('lamination-planning-mock-v1');
    localStorage.removeItem('planning_change_logs_v1');
    localStorage.removeItem('planning_operator_v1');
    localStorage.removeItem('planning_token');
  });

  it('records the machine field edited on the board', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    board.activeCell = { machine: 'A6', field: 'stamping' };
    board.cellDraft = '1917-999';
    board.saveCell();

    const record = TestBed.inject(MachineChangeLogService).getRecords()[0];
    expect(record.machine).toBe('A6');
    expect(record.field).toBe('Stamping');
    expect(record.previousValue).toBe('1917-802 + 2617-751');
    expect(record.nextValue).toBe('1917-999');
    expect(record.demo).toBeFalse();
    tick(3200);
  }));

  it('shows the four field-board tables with the columns from the reference', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const sections = Array.from(fixture.nativeElement.querySelectorAll('.task-section')) as HTMLElement[];
    expect(sections.length).toBe(4);
    const headers = sections.map(section => Array.from(section.querySelectorAll('th')).map(th => th.textContent?.trim()));
    expect(headers).toEqual([
      ['DATE', 'M/C', 'DIE NO.', "MAT'L"],
      ['DIE NO.', 'PART NO.', 'APPROVE', 'WAIT SALE'],
      ['PART NO.', 'TRIAL SPARE', 'SHOT QTY'],
      ['DIE NO.', 'SHOT QTY', 'M/C'],
    ]);
    expect(sections[2].querySelectorAll('.task-blank').length).toBe(4);
    expect(sections[3].querySelectorAll('.task-blank').length).toBe(4);
  });

  it('edits a row using the columns of its section and persists it', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    board.openTask('scrap');
    board.editingTask!.values.partNo = 'TEST-001';
    board.editingTask!.values.trialSpare = 'Sample';
    board.saveTask();
    fixture.detectChanges();

    expect(board.tasksOf('scrap')[0].values.partNo).toBe('TEST-001');
    expect((fixture.nativeElement.querySelector('.task-section--scrap .task-row') as HTMLElement).textContent).toContain('Sample');
    expect(JSON.parse(localStorage.getItem('lamination-planning-mock-v1') || '{}').tasks.length).toBe(4);
    tick(3200);
  }));

  it('keeps previously saved task notes in the new table layout', () => {
    localStorage.setItem('lamination-planning-mock-v1', JSON.stringify({
      tasks: [{ id: 8, type: 'request', machine: 'A12', dieNo: '1923-754', detail: 'Sx 150', state: 'รอดำเนินการ' }],
    }));
    const board = TestBed.createComponent(PlanningBoardComponent).componentInstance;
    expect(board.tasksOf('request')[0].values).toEqual(jasmine.objectContaining({
      machine: 'A12', dieNo: '1923-754', material: 'Sx 150',
    }));
  });

  it('opens the machine board first and switches fullscreen panels one at a time', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const board = fixture.componentInstance;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.panel-menu-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('.tasks-fullscreen-button')).toBeNull();

    board.toggleBoardFullscreen();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');
    expect(fixture.nativeElement.querySelector('.board').classList).toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks').classList).not.toContain('tasks-expanded');

    (fixture.nativeElement.querySelector('.board .panel-menu-button') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.board .panel-menu-options button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('tasks');
    expect(fixture.nativeElement.querySelector('.tasks').classList).toContain('tasks-expanded');
    expect(fixture.nativeElement.querySelector('.board').classList).not.toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks .panel-menu-button')).not.toBeNull();

    (fixture.nativeElement.querySelector('.tasks .panel-menu-button') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.tasks .panel-menu-options button')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');
    expect(fixture.nativeElement.querySelector('.board').classList).toContain('board-expanded');
    expect(fixture.nativeElement.querySelector('.tasks').classList).not.toContain('tasks-expanded');

    board.selectFullscreenPanel('tasks');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.tasks .tasks-fullscreen-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(board.isBoardFullscreen).toBeFalse();
    expect(fixture.nativeElement.querySelector('.panel-menu-button')).toBeNull();
  });

  it('loops between the machine board and tasks when no images exist, and stops on interaction', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const board = fixture.componentInstance;
    board.toggleBoardFullscreen();
    board.boardDurationSeconds = 2;
    board.tasksDurationSeconds = 3;
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.panel-autoplay-settings input').length).toBe(2);

    (fixture.nativeElement.querySelector('.board .panel-autoplay-start') as HTMLButtonElement).click();
    http.expectNone(imageListEndpoint);
    fixture.detectChanges();
    expect(board.isAutoPlaying).toBeTrue();
    expect(board.fullscreenPanel).toBe('board');
    tick(1999);
    expect(board.fullscreenPanel).toBe('board');
    tick(1);
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('tasks');
    tick(3000);
    fixture.detectChanges();
    expect(board.fullscreenPanel).toBe('board');

    const cell = fixture.nativeElement.querySelector('.board-cell') as HTMLElement;
    cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(board.isAutoPlaying).toBeFalse();
    tick(5000);
    expect(board.fullscreenPanel).toBe('board');

    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [] });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.board .panel-autoplay-start') as HTMLButtonElement).click();
    tick(2000);
    expect(board.fullscreenPanel).toBe('tasks');
    board.toggleTasksFullscreen();
    expect(board.isAutoPlaying).toBeFalse();
    tick(5000);
    expect(board.isBoardFullscreen).toBeFalse();
    expect(board.fullscreenPanel).toBe('board');
    fixture.destroy();
  }));

  it('adds a file from the manager and lets the fullscreen viewer switch between saved images', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    localStorage.setItem('planning_token', 'board-session');
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    const manager = fixture.nativeElement.querySelector('.board-image-manager') as HTMLDialogElement;
    expect(manager.open).toBeTrue();
    http.expectOne({ method: 'GET', url: imageListEndpoint }).flush({ images: [originalImage] });
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list')?.textContent).toContain(originalImage.name);
    const bytes = createPngBytes();
    const file = new File([bytes], uploadedImage.name, { type: 'image/png' });
    const input = manager.querySelector('input[type=file]') as HTMLInputElement;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change'));

    const upload = http.expectOne({ method: 'POST', url: imageEndpoint });
    expect(upload.request.body).toBe(file);
    expect(upload.request.headers.get('Content-Type')).toBe('image/png');
    expect(upload.request.headers.get('Authorization')).toBe('Bearer board-session');
    expect(upload.request.headers.get('X-Image-Name')).toBe(encodeURIComponent(uploadedImage.name));
    upload.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    expect(manager.querySelectorAll('.board-image-list li').length).toBe(2);
    manager.close();
    expect(fixture.nativeElement.querySelector('.board-image-expanded')).toBeNull();

    fixture.componentInstance.toggleBoardFullscreen();
    fixture.componentInstance.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    const imagePanelOption = Array.from(fixture.nativeElement.querySelectorAll('.board .panel-menu-options button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim() === 'รูปแนบ');
    imagePanelOption!.click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    const download = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${uploadedImage.id}` });
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob([bytes], { type: 'image/png' }));
    fixture.detectChanges();

    const displayedImage = fixture.nativeElement.querySelector('.board-image-expanded img') as HTMLImageElement;
    expect(displayedImage.src).toMatch(/^blob:/);
    expect(fixture.nativeElement.querySelector('main').hasAttribute('inert')).toBeTrue();
    (fixture.nativeElement.querySelector('[aria-label="รูปถัดไป"]') as HTMLButtonElement).click();
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(new Blob([bytes], { type: 'image/png' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-position').textContent).toContain('2 / 2');
    expect(fixture.nativeElement.querySelector('[aria-label="รูปถัดไป"]').disabled).toBeTrue();
    fixture.componentInstance.toggleBoardFullscreen();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-expanded')).toBeNull();
    expect(fixture.componentInstance.boardImageUrl).toBeNull();
  });

  it('previews the chosen attachment inside the manager and hides it on request', () => {
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('.preview-board-image') as NodeListOf<HTMLButtonElement>;
    buttons[0].click();
    const firstImage = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${uploadedImage.id}` });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-preview [role=status]').textContent).toContain('กำลังโหลดรูป');

    buttons[1].click();
    expect(firstImage.cancelled).toBeTrue();
    const secondImage = http.expectOne({ method: 'GET', url: `${imageEndpoint}/${originalImage.id}` });
    expect(secondImage.request.responseType).toBe('blob');
    secondImage.flush(new Blob([createPngBytes()], { type: 'image/png' }));
    fixture.detectChanges();

    const preview = fixture.nativeElement.querySelector('.board-image-manager .board-image-preview img') as HTMLImageElement;
    expect(preview.alt).toBe(originalImage.name);
    expect(preview.src).toMatch(/^blob:/);
    const previewUrl = preview.src;
    expect(buttons[1].getAttribute('aria-expanded')).toBe('true');
    buttons[1].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-preview')).toBeNull();
    expect(revoke).toHaveBeenCalledWith(previewUrl);
  });

  it('deletes only the confirmed image from the manager', () => {
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    localStorage.setItem('planning_token', 'board-session');
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    const deleteButton = fixture.nativeElement.querySelector('.delete-board-image') as HTMLButtonElement;
    deleteButton.click();
    http.expectNone({ method: 'DELETE', url: `${imageEndpoint}/${uploadedImage.id}` });

    confirm.and.returnValue(true);
    deleteButton.click();
    const request = http.expectOne({ method: 'DELETE', url: `${imageEndpoint}/${uploadedImage.id}` });
    expect(request.request.headers.get('Authorization')).toBe('Bearer board-session');
    request.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(imageListEndpoint).flush({ images: [originalImage] });
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.board-image-list li');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain(originalImage.name);
  });

  it('configures each image from the board menu and uses its own duration in the fullscreen rotation', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    board.toggleBoardFullscreen();
    board.boardDurationSeconds = 2;
    board.tasksDurationSeconds = 3;
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    tick();

    const settings = fixture.nativeElement.querySelector('.board .panel-autoplay-settings') as HTMLElement;
    const imageSelect = settings.querySelector('select')!;
    const durationInput = settings.querySelector('input[aria-label="เวลาค้างของรูปที่เลือกเป็นวินาที"]') as HTMLInputElement;
    expect(settings.querySelectorAll('input').length).toBe(3);
    expect(imageSelect.options.length).toBe(2);
    expect(imageSelect.value).toBe(uploadedImage.id);
    expect(durationInput.value).toBe('10');
    durationInput.value = '4';
    durationInput.dispatchEvent(new Event('input'));

    imageSelect.value = originalImage.id;
    imageSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    tick();
    expect(durationInput.value).toBe('10');
    durationInput.value = '7';
    durationInput.dispatchEvent(new Event('input'));

    imageSelect.value = uploadedImage.id;
    imageSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    tick();
    expect(durationInput.value).toBe('4');
    expect(board.fullscreenPanel).toBe('board');
    (settings.querySelector('.panel-autoplay-start') as HTMLButtonElement).click();

    expect(board.isAutoPlaying).toBeTrue();
    tick(2000);
    expect(board.fullscreenPanel).toBe('tasks');
    tick(3000);
    expect(board.fullscreenPanel).toBe('image');
    const firstImage = http.expectOne(`${imageEndpoint}/${uploadedImage.id}`);
    tick(5000);
    http.expectNone(`${imageEndpoint}/${originalImage.id}`);
    firstImage.flush(new Blob());
    tick(3999);
    expect(board.selectedBoardImage?.id).toBe(uploadedImage.id);
    tick(1);
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(new Blob());
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);
    tick(6999);
    expect(board.fullscreenPanel).toBe('image');
    tick(1);
    expect(board.fullscreenPanel).toBe('board');
    http.expectNone(`${imageEndpoint}/${uploadedImage.id}`);
    fixture.destroy();
  }));

  it('shows an empty state when the backend has no attached image', () => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    fixture.componentInstance.toggleBoardFullscreen();
    fixture.componentInstance.selectFullscreenPanel('image');
    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'GET', url: imageListEndpoint })
      .flush({ images: [] });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.board-image-expanded [role=status]').textContent)
      .toContain('ยังไม่มีรูปแนบ');
    fixture.componentInstance.toggleFullscreenMenu();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.board-image-expanded .image-duration-picker')).toBeNull();
    (fixture.nativeElement.querySelector('.board-image-expanded .panel-autoplay-start') as HTMLButtonElement).click();
    expect(fixture.componentInstance.fullscreenPanel).toBe('board');
  });

  it('highlights the moved image in the manager and starts fullscreen rotation with the top image', fakeAsync(() => {
    spyOn(document.documentElement, 'requestFullscreen').and.resolveTo();
    const fixture = TestBed.createComponent(PlanningBoardComponent);
    const board = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.open-image-manager') as HTMLButtonElement).click();
    const manager = fixture.nativeElement.querySelector('.board-image-manager') as HTMLDialogElement;
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();

    const firstRow = manager.querySelectorAll('.board-image-list li')[0];
    const lastRow = manager.querySelectorAll('.board-image-list li')[1];
    const moveUp = lastRow.querySelector<HTMLButtonElement>('.move-board-image-up')!;
    expect(firstRow.querySelector<HTMLButtonElement>('.move-board-image-up')!.disabled).toBeTrue();
    expect(lastRow.querySelector<HTMLButtonElement>('.move-board-image-down')!.disabled).toBeTrue();
    moveUp.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li span')?.textContent).toBe(originalImage.name);
    expect(manager.querySelector('.image-row-moved')).toBe(lastRow);
    expect(getComputedStyle(lastRow).backgroundColor).not.toBe(getComputedStyle(firstRow).backgroundColor);
    expect(moveUp.disabled).toBeTrue();
    firstRow.querySelector<HTMLButtonElement>('.move-board-image-up')!.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li span')?.textContent).toBe(uploadedImage.name);
    expect(manager.querySelector('.image-row-moved')).toBe(firstRow);
    expect(lastRow.classList).not.toContain('image-row-moved');
    firstRow.querySelector<HTMLButtonElement>('.move-board-image-down')!.click();
    fixture.detectChanges();
    expect(manager.querySelector('.board-image-list li:last-child')).toBe(firstRow);
    expect(manager.querySelector('.image-row-moved')).toBe(firstRow);
    manager.close();

    board.toggleBoardFullscreen();
    board.toggleFullscreenMenu();
    http.expectOne(imageListEndpoint).flush({ images: [uploadedImage, originalImage] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.panel-autoplay-settings select').length).toBe(1);
    expect(board.boardImages.map(image => image.id)).toEqual([originalImage.id, uploadedImage.id]);
    board.boardDurationSeconds = 1;
    board.tasksDurationSeconds = 1;
    board.startAutoPlay(new MouseEvent('click'));
    tick(2000);
    const png = new Blob([createPngBytes()], { type: 'image/png' });
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(png);
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);

    board.stopAutoPlay();
    board.selectAdjacentBoardImage(1);
    http.expectOne(`${imageEndpoint}/${uploadedImage.id}`).flush(png);
    board.startAutoPlay(new MouseEvent('click'));
    http.expectOne(`${imageEndpoint}/${originalImage.id}`).flush(png);
    expect(board.selectedBoardImage?.id).toBe(originalImage.id);
    fixture.destroy();
  }));
});
