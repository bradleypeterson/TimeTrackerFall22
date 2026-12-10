import { CommonModule } from '@angular/common';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ManageEvalsComponent } from './manage-evals.component';
import { environment } from '../../environments/environment';

describe('ManageEvalsComponent form organization', () => {
  let fixture: ComponentFixture<ManageEvalsComponent>;
  let component: ManageEvalsComponent;
  let http: HttpTestingController;
  let savedUser: string | null;
  const api = `${environment.apiURL}/api`;
  const formsURL = `${api}/templates/2?includeArchived=true`;
  const forms = [
    { templateID: 1, templateName: 'Project Reflection', isArchived: 0 },
    { templateID: 2, templateName: 'Team Feedback', isArchived: 0 },
    { templateID: 3, templateName: 'Past Reflection', isArchived: 1 },
  ];

  beforeEach(async () => {
    savedUser = localStorage.getItem('currentUser');
    localStorage.setItem('currentUser', JSON.stringify({ userID: 2, type: 'instructor' }));
    await TestBed.configureTestingModule({
      declarations: [ManageEvalsComponent],
      imports: [CommonModule, FormsModule, HttpClientTestingModule],
    }).compileComponents();
    fixture = TestBed.createComponent(ManageEvalsComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
    if (savedUser === null) localStorage.removeItem('currentUser');
    else localStorage.setItem('currentUser', savedUser);
  });

  function loadForms(data = forms): void {
    fixture.detectChanges();
    http.expectOne(formsURL).flush(data);
    http.expectOne(`${api}/questionTypes`).flush(['Text Response']);
    fixture.detectChanges();
  }

  it('searches both sections by a trimmed, case-insensitive partial name and clears filters', fakeAsync(() => {
    loadForms();
    const search: HTMLInputElement = fixture.nativeElement.querySelector('#form-search');
    search.value = '  rEfLeCt  ';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.filteredTemplates.map((form) => form.templateName)).toEqual([
      'Project Reflection', 'Past Reflection',
    ]);
    expect(fixture.nativeElement.textContent).toContain('Showing 2 of 3 forms.');
    expect(fixture.nativeElement.textContent).not.toContain('Team Feedback');
    component.formStatusFilter = 'active';
    fixture.detectChanges();
    expect(component.filteredTemplates.length).toBe(1);
    const clear: HTMLButtonElement = fixture.nativeElement.querySelector('button.btn-outline-secondary');
    clear.click();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.formStatusFilter).toBe('all');
    expect(component.formSearch).toBe('');
    expect(search.value).toBe('');
    expect(component.filteredTemplates.length).toBe(3);
  }));

  it('distinguishes archived forms by label and section with no editing controls', () => {
    loadForms();
    component.formStatusFilter = 'archived';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#active-forms-heading')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Archived Forms (1)');
    const archived: HTMLElement = fixture.nativeElement.querySelector('.archived-form');
    expect(archived.textContent).toContain('Past Reflection');
    expect(archived.querySelector('.badge')?.textContent).toBe('Archived');
    expect(archived.querySelector('button')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('cannot be edited or assigned again');
  });

  it('distinguishes no matches from an empty collection or empty status section', () => {
    loadForms([forms[2]]);
    expect(fixture.nativeElement.textContent).toContain('No active forms yet.');
    expect(fixture.nativeElement.textContent).not.toContain('No evaluation forms yet.');
    component.formSearch = 'nothing matches';
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No forms match your search and status filter.');
    expect(fixture.nativeElement.textContent).toContain('Showing 0 of 1 forms.');
    expect(fixture.nativeElement.querySelectorAll('.form-card').length).toBe(0);
  });

  it('shows loading and fetch errors instead of a misleading empty state, and allows retry', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading evaluation forms');
    expect(fixture.nativeElement.textContent).not.toContain('No evaluation forms yet');
    http.expectOne(formsURL).flush({ message: 'Forms could not be loaded.' }, { status: 500, statusText: 'Server Error' });
    http.expectOne(`${api}/questionTypes`).flush(['Text Response']);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Forms could not be loaded.');
    expect(fixture.nativeElement.textContent).not.toContain('No evaluation forms yet');
    const retry: HTMLButtonElement = fixture.nativeElement.querySelector('button.btn-outline-danger');
    retry.click();
    http.expectOne(formsURL).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No evaluation forms yet. Select Create Evaluation Form');
    expect(fixture.nativeElement.textContent).not.toContain('No forms match');
  });

  it('moves an archived form to the archived section and updates counts without losing search', () => {
    loadForms();
    component.formSearch = 'reflection';
    component.selectTemplate(component.templates[0]);
    http.expectOne(`${api}/questions/1`).flush([]);
    spyOn(window, 'confirm').and.returnValue(true);
    component.archiveTemplate(component.templates[0]);
    http.expectOne(`${api}/templates/1/archive`).flush({ message: 'Evaluation form archived.' });
    http.expectOne(formsURL).flush([{ ...forms[0], isArchived: 1 }, forms[1], forms[2]]);
    fixture.detectChanges();
    expect(component.selectedTemplateId).toBeNull();
    expect(component.formSearch).toBe('reflection');
    expect(fixture.nativeElement.textContent).toContain('Active Forms (1)');
    expect(fixture.nativeElement.textContent).toContain('Archived Forms (2)');
    expect(fixture.nativeElement.querySelectorAll('.archived-form').length).toBe(2);
  });

  it('reapplies name search after a form is renamed', () => {
    loadForms();
    component.formSearch = 'feedback';
    component.openRenameModal(component.templates[1]);
    component.renameTemplateName = 'Course Review';
    component.renameTemplate();
    http.expectOne(`${api}/templates/2`).flush({ message: 'Evaluation form renamed.' });
    http.expectOne(formsURL).flush([forms[0], { ...forms[1], templateName: 'Course Review' }, forms[2]]);
    fixture.detectChanges();
    expect(component.filteredTemplates.length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('No forms match your search and status filter.');
  });
});
