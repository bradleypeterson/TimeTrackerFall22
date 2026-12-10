import { CommonModule } from '@angular/common';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { EvalComponent } from './eval.component';
import { FeedbackComponent } from '../accessibility/feedback.component';
import { environment } from '../../environments/environment';

describe('EvalComponent accessible answers', () => {
  let fixture: ComponentFixture<EvalComponent>;
  let component: EvalComponent;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let savedUser: string | null;
  const api = `${environment.apiURL}/api`;
  const rating = {
    questionID: 9, questionText: 'How did the project go?', questionType: '1-5 Rating',
    templateID: 1, evaluatorID: 2, evalID: 10, projectName: 'Example Project',
  };
  const text = { ...rating, questionID: 11, questionText: 'Describe your work.', questionType: 'Text Response' };
  const other = { ...rating, questionID: 12, templateID: 2, evalID: 20, questionText: 'Another form' };

  beforeEach(async () => {
    savedUser = localStorage.getItem('currentUser');
    localStorage.setItem('currentUser', JSON.stringify({ userID: 3, firstName: 'Example', lastName: 'Student' }));
    await TestBed.configureTestingModule({
      declarations: [EvalComponent],
      imports: [CommonModule, FormsModule, ReactiveFormsModule, HttpClientTestingModule, RouterTestingModule, FeedbackComponent],
    }).compileComponents();
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
    fixture = TestBed.createComponent(EvalComponent);
    component = fixture.componentInstance;
    component.projectID = 5;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
    if (savedUser === null) localStorage.removeItem('currentUser');
    else localStorage.setItem('currentUser', savedUser);
  });

  function load(data = [rating, text]): void {
    fixture.detectChanges();
    http.expectOne(`${api}/getAssignedEvals/3/5`).flush(data);
    fixture.detectChanges();
  }

  it('associates each rating label with its actual answer and names text answers with the question', () => {
    load();
    const root: HTMLElement = fixture.nativeElement;
    for (let value = 1; value <= 5; value++) {
      const input = root.querySelector<HTMLInputElement>(`#rating-9-${value}`)!;
      const label = root.querySelector<HTMLLabelElement>(`label[for="${input.id}"]`)!;
      expect(label.control).toBe(input);
      expect(label.textContent!.trim()).toBe(String(value));
      label.click();
      expect(component.evalForm.controls.response_9.value).toBe(value);
    }
    const textarea = root.querySelector('textarea')!;
    expect(root.querySelector('#' + textarea.getAttribute('aria-labelledby'))?.textContent).toContain(text.questionText);
    expect(root.querySelector('fieldset legend')?.textContent).toContain(rating.questionText);
  });

  it('focuses an unanswered field and announces the correction without posting answers', fakeAsync(() => {
    load();
    component.SubmitResponses();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#rating-9-1');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('evaluation-errors');
    expect(fixture.nativeElement.querySelector('#evaluation-errors[role="alert"]').textContent).toContain('questions 1, 2');
    http.expectNone(`${api}/submitResponses`);
  }));

  it('renders multiple pending forms separately and only completes the selected assignment', fakeAsync(() => {
    fixture.detectChanges();
    http.expectOne(`${api}/getAssignedEvals/3/5`).flush([[rating, text], [other]]);
    fixture.detectChanges();
    flushMicrotasks();
    expect(fixture.nativeElement.textContent).toContain(rating.questionText);
    expect(fixture.nativeElement.textContent).not.toContain(other.questionText);
    component.evalForm.controls.response_9.setValue(2);
    component.selectEvaluation(20);
    fixture.detectChanges();
    flushMicrotasks();
    expect(fixture.nativeElement.textContent).toContain(other.questionText);
    expect(fixture.nativeElement.querySelectorAll('fieldset').length).toBe(1);
    expect(component.evalForm.get('response_9')).toBeNull();
    component.evalForm.controls.response_12.setValue(5);
    component.SubmitResponses();
    component.SubmitResponses();
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
    const response = http.expectOne(`${api}/submitResponses`);
    expect(response.request.body.evalID).toBe(20);
    expect(response.request.body.questionID).toBe(12);
    expect(fixture.nativeElement.querySelector('#pending-evaluation').disabled).toBeTrue();
    response.flush({});
    flushMicrotasks();
    const completion = http.expectOne(`${api}/evalCompleted`);
    expect(completion.request.body).toEqual({ evalID: 20 });
    completion.flush({});
    flushMicrotasks();
    expect(navigate).toHaveBeenCalledWith(['/dashboard'], { state: { successMsg: 'Evaluation submitted.' } });
  }));

  it('announces completion failures and keeps answers for correction or retry', fakeAsync(() => {
    load([rating]);
    component.evalForm.controls.response_9.setValue(3);
    component.SubmitResponses();
    http.expectOne(`${api}/submitResponses`).flush({});
    flushMicrotasks();
    http.expectOne(`${api}/evalCompleted`).flush({ message: 'Completion failed.' }, { status: 500, statusText: 'Server Error' });
    flushMicrotasks();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(component.isSubmitting).toBeFalse();
    expect(component.evalForm.controls.response_9.value).toBe(3);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Completion failed.');
    expect(navigate).not.toHaveBeenCalled();
  }));
});
