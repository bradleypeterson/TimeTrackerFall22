import { CommonModule } from '@angular/common';
import { ComponentFixture, fakeAsync, flushMicrotasks, tick, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ManageEvalsComponent } from './manage-evals.component';
import { environment } from '../../environments/environment';
import { FeedbackComponent } from '../accessibility/feedback.component';
import { ModalDirective } from '../accessibility/modal.directive';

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
      imports: [CommonModule, FormsModule, HttpClientTestingModule, FeedbackComponent, ModalDirective],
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

  it('shows loading and fetch errors instead of a misleading empty state, and allows retry', fakeAsync(() => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading evaluation forms');
    expect(fixture.nativeElement.textContent).not.toContain('No evaluation forms yet');
    http.expectOne(formsURL).flush({ message: 'Forms could not be loaded.' }, { status: 500, statusText: 'Server Error' });
    http.expectOne(`${api}/questionTypes`).flush(['Text Response']);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Forms could not be loaded.');
    expect(fixture.nativeElement.textContent).not.toContain('No evaluation forms yet');
    const retry: HTMLButtonElement = fixture.nativeElement.querySelector('button.btn-outline-danger');
    retry.click();
    http.expectOne(formsURL).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No evaluation forms yet. Select Create Evaluation Form');
    expect(fixture.nativeElement.textContent).not.toContain('No forms match');
  }));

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

  it('can save edits to a newly added question after reloading the editor', () => {
    loadForms();
    component.selectTemplate(component.templates[0]);
    http.expectOne(`${api}/questions/1`).flush([]);
    component.newQuestionType = 'Text Response';
    component.newQuestionText = 'Describe your work.';
    component.addQuestion();
    http.expectOne(`${api}/AddQuestion`).flush({});
    http.expectOne(`${api}/questions/1`).flush([
      { questionID: '5', questionText: 'Describe your work.', questionType: 'Text Response', response: '' },
    ]);
    component.selectedTemplateQuestions[0].questionText = 'Describe your contribution.';
    component.submitAllUpdates();
    const update = http.expectOne(`${api}/updateQuestion/5`);
    expect(update.request.body.questionText).toBe('Describe your contribution.');
    update.flush({});
    http.expectOne(`${api}/questions/1`).flush([
      { questionID: '5', questionText: 'Describe your contribution.', questionType: 'Text Response', response: '' },
    ]);
  });

  it('ignores a delayed question response after selecting a different form', () => {
    loadForms();
    component.selectTemplate(component.templates[0]);
    const first = http.expectOne(`${api}/questions/1`);
    component.selectTemplate(component.templates[1]);
    const second = http.expectOne(`${api}/questions/2`);
    second.flush([{ questionID: '8', questionText: 'Team question', questionType: 'Text Response', response: '' }]);
    first.flush([{ questionID: '5', questionText: 'Old form question', questionType: 'Text Response', response: '' }]);
    fixture.detectChanges();
    expect(component.selectedTemplateId).toBe('2');
    expect(component.selectedTemplateQuestions.map(question => question.questionID)).toEqual(['8']);
    expect(component.loadingQuestions).toBeFalse();
    expect(component.initialQuestionsState['5']).toBeUndefined();
  });

  it('keeps unsaved edits when adding or deleting another question', () => {
    loadForms();
    component.selectTemplate(component.templates[0]);
    const original = { questionID: '5', questionText: 'Original question', questionType: 'Text Response', response: '' };
    const added = { ...original, questionID: '6', questionText: 'New question' };
    http.expectOne(`${api}/questions/1`).flush([original]);
    component.selectedTemplateQuestions[0].questionText = 'Unsaved revision';
    component.newQuestionType = 'Text Response';
    component.newQuestionText = added.questionText;
    component.addQuestion();
    http.expectOne(`${api}/AddQuestion`).flush({});
    http.expectOne(`${api}/questions/1`).flush([original, added]);
    expect(component.selectedTemplateQuestions[0].questionText).toBe('Unsaved revision');
    component.deleteQuestion('6');
    http.expectOne(`${api}/deleteQuestion/6`).flush({});
    http.expectOne(`${api}/questions/1`).flush([original]);
    expect(component.selectedTemplateQuestions[0].questionText).toBe('Unsaved revision');
    component.submitAllUpdates();
    component.submitAllUpdates();
    const save = http.expectOne(`${api}/updateQuestion/5`);
    expect(save.request.body.questionText).toBe('Unsaved revision');
    save.flush({});
    http.expectOne(`${api}/questions/1`).flush([{ ...original, questionText: 'Unsaved revision' }]);
  });

  it('does not silently discard a draft question when finishing a new form', () => {
    loadForms();
    component.openNewFormWizard();
    component.newFormStep = 'questions';
    component.newFormQuestionCount = 1;
    component.newQuestionText = 'A question not added yet';
    component.newQuestionType = 'Text Response';
    component.finishNewForm();
    expect(component.showModal).toBeTrue();
    expect(component.errorMessage).toContain('has not been added');
    expect(component.newQuestionText).toBe('A question not added yet');
    component.newQuestionText = '';
    component.newQuestionType = '';
    component.finishNewForm();
    expect(component.showModal).toBeFalse();
    expect(component.statusMessage).toContain('Evaluation form saved');
  });

  it('opens a named native modal, focuses its input and restores the trigger on Escape', fakeAsync(() => {
    loadForms();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('.manage-evals > div:first-child button');
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    tick();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.open).toBeTrue();
    expect(dialog.getAttribute('aria-labelledby')).toBe('new-form-title');
    expect(document.activeElement?.id).toBe('template-name');
    expect(dialog.querySelector('.btn-close')?.getAttribute('aria-label')).toContain('Close');
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  }));

  it('focuses and describes missing dialog fields without sending a request', fakeAsync(() => {
    loadForms();
    component.openNewFormWizard();
    fixture.detectChanges();
    tick();
    component.createTemplate();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    const name: HTMLInputElement = fixture.nativeElement.querySelector('#template-name');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.getAttribute('aria-describedby')).toBe('new-form-errors');
    expect(document.activeElement).toBe(name);
    expect(fixture.nativeElement.querySelector('#new-form-errors').textContent).toContain('name is required');
    http.expectNone(`${api}/addTemplate/2`);
  }));

  it('keeps focus within the wizard step change and prevents closing an in-flight save', fakeAsync(() => {
    loadForms();
    component.openNewFormWizard();
    fixture.detectChanges();
    tick();
    component.newTemplateName = 'New Reflection';
    component.createTemplate();
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(component.showModal).toBeTrue();
    http.expectOne(`${api}/addTemplate/2`).flush({ templateId: 4 });
    http.expectOne(formsURL).flush([...forms, { templateID: 4, templateName: 'New Reflection', isArchived: 0 }]);
    fixture.detectChanges();
    tick();
    expect(document.activeElement?.id).toBe('new-form-question-type');
    expect(dialog.textContent).toContain('Step 2 of 2');
    spyOn(window, 'confirm').and.returnValue(false);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(component.showModal).toBeTrue();
    expect(window.confirm).toHaveBeenCalledWith(jasmine.stringMatching('already saved'));
    component.cancelNewFormWizard();
  }));
});
