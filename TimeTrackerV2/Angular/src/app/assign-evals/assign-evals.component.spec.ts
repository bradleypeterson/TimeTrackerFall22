import { CommonModule } from '@angular/common';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { AssignEvalsComponent } from './assign-evals.component';
import { environment } from '../../environments/environment';
import { FeedbackComponent } from '../accessibility/feedback.component';

describe('AssignEvalsComponent assignment workflow', () => {
  let fixture: ComponentFixture<AssignEvalsComponent>;
  let component: AssignEvalsComponent;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let savedUser: string | null;
  const api = `${environment.apiURL}/api`;
  const template = { templateID: 8, templateName: 'Reflection', evaluatorID: 2, isArchived: 0 };
  const students = [
    { userID: 3, firstName: 'First', lastName: 'Student' },
    { userID: 4, firstName: 'Second', lastName: 'Student' },
    { userID: 5, firstName: 'Third', lastName: 'Student' },
  ];

  beforeEach(async () => {
    savedUser = localStorage.getItem('currentUser');
    localStorage.setItem('currentUser', JSON.stringify({ userID: 2, type: 'instructor' }));
    await TestBed.configureTestingModule({
      declarations: [AssignEvalsComponent],
      imports: [CommonModule, FormsModule, HttpClientTestingModule, RouterTestingModule, FeedbackComponent],
    }).compileComponents();
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
    fixture = TestBed.createComponent(AssignEvalsComponent);
    component = fixture.componentInstance;
    component.courseID = 7;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
    if (savedUser === null) localStorage.removeItem('currentUser');
    else localStorage.setItem('currentUser', savedUser);
  });

  function loadOptions(roster = students): void {
    fixture.detectChanges();
    http.expectOne(`${api}/CourseInfo/7`).flush({ courseName: 'Course', isActive: 1 });
    http.expectOne(`${api}/Projects/7`).flush([
      { projectID: 10, projectName: 'Project A', isActive: 1 },
      { projectID: 11, projectName: 'Empty project', isActive: 1 },
      { projectID: 12, projectName: 'Inactive project', isActive: 0 },
    ]);
    http.expectOne(`${api}/templates/2`).flush([
      template, { ...template, templateID: 9, templateName: 'Archived form', isArchived: 1 },
    ]);
    flushMicrotasks();
    http.expectOne(`${api}/AddToProject/10/InProject`).flush(roster);
    http.expectOne(`${api}/AddToProject/11/InProject`).flush([]);
    flushMicrotasks();
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
  }

  function assignButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button[aria-describedby="assignment-selection"]');
  }

  it('requires a form and student recipients, excludes archived forms and labels empty projects', fakeAsync(() => {
    loadOptions();
    expect(assignButton().disabled).toBeTrue();
    component.evalSelected = component.evalTemplates[0];
    fixture.detectChanges();
    expect(assignButton().disabled).toBeTrue();
    const emptyCheckbox: HTMLInputElement = fixture.nativeElement.querySelector('#project-11');
    expect(emptyCheckbox.disabled).toBeTrue();
    component.toggleSelectAll(true);
    fixture.detectChanges();
    expect(assignButton().disabled).toBeFalse();
    expect(component.selectedStudentCount).toBe(3);
    expect(component.selectedProjects.length).toBe(1);
    expect(fixture.nativeElement.textContent).not.toContain('Archived form');
    expect(fixture.nativeElement.textContent).not.toContain('Inactive project');
    component.evalSelected = { ...template, isArchived: 1 };
    expect(component.canAssign).toBeFalse();
  }));

  it('does not enable assignment when the selected project has no students', fakeAsync(() => {
    loadOptions([]);
    component.evalSelected = component.evalTemplates[0];
    component.courseProjects[0].isSelected = true;
    fixture.detectChanges();
    expect(component.selectedStudentCount).toBe(0);
    expect(assignButton().disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('add students to this project before assigning');
  }));

  it('waits for all students and reports successes, duplicates, and failures without navigating away', fakeAsync(() => {
    loadOptions();
    component.evalSelected = component.evalTemplates[0];
    component.toggleSelectAll(true);
    component.AssignEvals();
    component.AssignEvals();
    const first = http.expectOne(`${api}/assignEvalToProjects`);
    expect(first.request.body.evaluateeID).toBe(3);
    first.flush({ message: 'Evaluation assigned.' }, { status: 201, statusText: 'Created' });
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.isAssigning).toBeTrue();
    expect(assignButton().disabled).toBeTrue();
    expect(component.summary).toBeUndefined();
    expect(navigate).not.toHaveBeenCalled();

    const second = http.expectOne(`${api}/assignEvalToProjects`);
    expect(second.request.body.evaluateeID).toBe(4);
    second.flush({ message: 'Already assigned.' }, { status: 409, statusText: 'Conflict' });
    flushMicrotasks();
    const third = http.expectOne(`${api}/assignEvalToProjects`);
    expect(third.request.body.evaluateeID).toBe(5);
    third.flush({ message: 'Assignment could not be saved.' }, { status: 500, statusText: 'Server Error' });
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.isAssigning).toBeFalse();
    expect(component.summary?.assigned).toBe(1);
    expect(component.summary?.duplicates).toBe(1);
    expect(component.summary?.failed).toBe(1);
    expect(component.summary?.results.length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('Third Student');
    expect(fixture.nativeElement.textContent).toContain('Assignment could not be saved.');
    expect(navigate).not.toHaveBeenCalled();
  }));

  it('shows actionable empty states when there are no active projects or forms', fakeAsync(() => {
    fixture.detectChanges();
    http.expectOne(`${api}/CourseInfo/7`).flush({ courseName: 'Course', isActive: 1 });
    http.expectOne(`${api}/Projects/7`).flush([]);
    http.expectOne(`${api}/templates/2`).flush([]);
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No active projects are available');
    expect(fixture.nativeElement.textContent).toContain('No active evaluation forms are available');
    expect(assignButton().disabled).toBeTrue();
  }));

  it('reports roster loading failures without confusing them with empty projects', fakeAsync(() => {
    fixture.detectChanges();
    http.expectOne(`${api}/CourseInfo/7`).flush({ courseName: 'Course', isActive: 1 });
    http.expectOne(`${api}/Projects/7`).flush([{ projectID: 10, projectName: 'Project A', isActive: 1 }]);
    http.expectOne(`${api}/templates/2`).flush([template]);
    flushMicrotasks();
    http.expectOne(`${api}/AddToProject/10/InProject`)
      .flush({ message: 'Roster unavailable.' }, { status: 500, statusText: 'Server Error' });
    flushMicrotasks();
    fixture.detectChanges();
    component.toggleSelectAll(true);
    expect(component.selectedProjects.length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Roster unavailable.');
    expect(fixture.nativeElement.textContent).not.toContain('No active projects are available');
    expect(assignButton().disabled).toBeTrue();
  }));

  it('shows a stale archived-form rejection as a failure rather than a duplicate', fakeAsync(() => {
    loadOptions([students[0]]);
    component.evalSelected = component.evalTemplates[0];
    component.toggleSelectAll(true);
    component.AssignEvals();
    http.expectOne(`${api}/assignEvalToProjects`).flush(
      { message: 'This form is archived and cannot be assigned.' },
      { status: 400, statusText: 'Bad Request' }
    );
    flushMicrotasks();
    expect(component.summary?.assigned).toBe(0);
    expect(component.summary?.duplicates).toBe(0);
    expect(component.summary?.failed).toBe(1);
    expect(component.summary?.results[0].message).toContain('archived');
  }));
});
