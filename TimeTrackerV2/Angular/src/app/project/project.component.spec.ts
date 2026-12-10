import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ProjectComponent } from './project.component';
import { FeedbackComponent } from '../accessibility/feedback.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { environment } from '../../environments/environment';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgChartsModule } from 'ng2-charts';
import { NgxPaginationModule } from 'ngx-pagination';
import { TotalTimePipe } from '../pipes/total-time.pipe';

describe('ProjectComponent', () => {
  let component: ProjectComponent;
  let fixture: ComponentFixture<ProjectComponent>;
  let httpClient: jasmine.SpyObj<HttpClient>;
  let router: jasmine.SpyObj<Router>;
  let activatedRoute: jasmine.SpyObj<ActivatedRoute>;

  // Mock data
  const mockUser = {
    userID: 1,
    type: 'student',
  };

  const mockProjectUsers = [
    { userID: 1, firstName: 'John', lastName: 'Doe' },
    { userID: 2, firstName: 'Jane', lastName: 'Smith' },
  ];

  const mockProject = {
    projectID: 1,
    projectName: 'Test Project',
    isActive: true,
    courseID: 100,
  };

  const mockProjectUserTimes = [
    {
      timeslotID: 1,
      firstName: 'John',
      lastName: 'Doe',
      timeIn: new Date('2024-03-20T10:00:00').getTime(),
      timeOut: new Date('2024-03-20T12:00:00').getTime(),
    },
  ];

  const mockActivities = [
    {
      timeIn: new Date('2024-03-20T10:00:00').getTime(),
      timeOut: new Date('2024-03-20T12:00:00').getTime(),
      description: 'Test activity',
    },
  ];

  beforeEach(async () => {
    // Create spies for our dependencies
    httpClient = jasmine.createSpyObj('HttpClient', ['get', 'post']);
    router = jasmine.createSpyObj('Router', [
      'navigate',
      'getCurrentNavigation',
    ]);
    activatedRoute = jasmine.createSpyObj('ActivatedRoute', [], {
      snapshot: { params: { id: '1' } },
    });

    // Mock localStorage
    spyOn(localStorage, 'getItem').and.callFake((key: string) =>
      key === 'currentUser' ? JSON.stringify(mockUser) : null
    );

    // Mock router navigation state
    router.getCurrentNavigation.and.returnValue({
      extras: {
        state: {
          projectID: 1,
        },
      },
    } as any);

    await TestBed.configureTestingModule({
      declarations: [ProjectComponent, TotalTimePipe],
      imports: [
        FeedbackComponent,
        HttpClientTestingModule,
        RouterTestingModule,
        FormsModule,
        ReactiveFormsModule,
        NgChartsModule,
        NgxPaginationModule,
      ],
      providers: [
        { provide: HttpClient, useValue: httpClient },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: activatedRoute },
      ],
    }).compileComponents();

    // Set up default response for any unmatched GET requests
    httpClient.get.and.returnValue(of([]));

    // Mock HTTP responses for specific endpoints:
    httpClient.get
      .withArgs(
        `${environment.apiURL}/api/AddToProject/1/InProject`,
        jasmine.any(Object)
      )
      .and.returnValue(of(mockProjectUsers));

    httpClient.get
      .withArgs(`${environment.apiURL}/api/ProjectInfo/1`, jasmine.any(Object))
      .and.returnValue(of({ project: mockProject }));

    httpClient.get
      .withArgs(
        `${environment.apiURL}/api/Projects/1/Users/`,
        jasmine.any(Object)
      )
      .and.returnValue(of(mockProjectUserTimes));

    // httpClient.get
    //   .withArgs(
    //     `${environment.apiURL}/api/Users/1/1/activities/`,
    //     jasmine.any(Object)
    //   )
    //   .and.returnValue(of(mockActivities));
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ProjectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  //Testing the component creation:
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  //Testing that we can load the project users:
  it('should load all project users', () => {
    component.loadProjectUsers();

    expect(httpClient.get).toHaveBeenCalledWith(
      jasmine.stringMatching('/api/AddToProject/1/InProject'),
      jasmine.any(Object)
    );
    expect(component.projectUsers).toEqual(mockProjectUsers);
  });

  //Testing that we can load the project info:
  it('should load project info', () => {
    component.getProjectInfo();

    expect(httpClient.get).toHaveBeenCalledWith(
      jasmine.stringMatching('/api/ProjectInfo/1'),
      jasmine.any(Object)
    );
    expect(component.project).toEqual(mockProject);
  });

  //Testing that we can load the project users times:
  it('should load project users times', () => {
    component.loadProjectUserTimes();

    expect(httpClient.get).toHaveBeenCalledWith(
      jasmine.stringMatching('/api/Projects/1/Users/'),
      jasmine.any(Object)
    );
    expect(component.projectUserTimes).toEqual(mockProjectUserTimes);
  });

  //Tested the edit timecard function (redirecting to the edit-timecard page):
  it('should navigate to edit timecard page with correct parameters', () => {
    const projectID = 1;
    const timeslotID = 123;
    const firstName = 'John';
    const lastName = 'Doe';

    component.editTimeCard(projectID, timeslotID, firstName, lastName);

    expect(router.navigate).toHaveBeenCalledWith(['/edit-timecard'], {
      state: {
        projectID: projectID,
        timeslotID: timeslotID,
        firstName: firstName,
        lastName: lastName,
      },
    });
  });

  it('keeps Start, Stop and Save working with the timer status message', fakeAsync(() => {
    httpClient.post.and.returnValue(of({}));
    spyOn(localStorage, 'setItem');
    component.toggleTimer();
    fixture.detectChanges();
    tick(2000);
    expect(component.TimerRunning).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Timer running.');
    component.toggleTimer();
    component.autoForm.controls.description.setValue('Reviewed project work');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="timer"]').getAttribute('aria-live')).toBe('off');
    expect(fixture.nativeElement.textContent).toContain('Timer stopped at 00:00:02');
    component.autoSubmit();
    expect(httpClient.post).toHaveBeenCalledWith(
      `${environment.apiURL}/api/clock/`,
      jasmine.objectContaining({ isManualEntry: false, projectID: 1, description: 'Reviewed project work' }),
      jasmine.any(Object)
    );
    expect(component.successMsg).toBe('Time entry saved.');
    expect(component.timerStopped).toBeFalse();
    tick();
  }));

  it('describes invalid manual times and still submits a corrected time entry', fakeAsync(() => {
    httpClient.post.and.returnValue(of({}));
    component.manualTimeCardEntry = true;
    fixture.detectChanges();
    component.manualForm.setValue({
      timecardStart: '2025-01-15T12:00', timecardEnd: '2025-01-15T11:00', description: 'Project work',
    });
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    const start: HTMLInputElement = fixture.nativeElement.querySelector('#manual-start');
    expect(start.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#manual-range-error').textContent).toContain('must be before');
    component.manualSubmit();
    expect(httpClient.post).not.toHaveBeenCalled();
    component.manualForm.controls.timecardEnd.setValue('2025-01-15T13:00');
    fixture.detectChanges();
    component.manualSubmit();
    expect(httpClient.post).toHaveBeenCalledWith(
      `${environment.apiURL}/api/clock/`,
      jasmine.objectContaining({
        isManualEntry: true, userID: 1, projectID: 1,
        timeIn: new Date('2025-01-15T12:00').getTime(),
        timeOut: new Date('2025-01-15T13:00').getTime(),
      }),
      jasmine.any(Object)
    );
    expect(component.manualForm.controls.description.value).toBe('');
    tick();
  }));

  it('keeps manual submission disabled until both times are supplied', () => {
    component.manualTimeCardEntry = true;
    fixture.detectChanges();
    component.manualForm.controls.description.setValue('Project work');
    component.manualForm.controls.timecardStart.setValue('2025-01-15T12:00');
    fixture.detectChanges();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('#manual-start').closest('form');
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    component.manualForm.controls.timecardEnd.setValue('2025-01-15T13:00');
    fixture.detectChanges();
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeFalse();
  });
});
