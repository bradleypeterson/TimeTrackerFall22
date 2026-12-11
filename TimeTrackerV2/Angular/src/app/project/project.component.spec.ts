import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ProjectComponent } from './project.component';
import { FeedbackComponent } from '../accessibility/feedback.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { defer, of } from 'rxjs';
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
  const hour = 60 * 60 * 1000;

  function timecard(
    userID: number,
    hours: number,
    timeslotID = userID,
    firstName = 'Alex',
    lastName = 'Taylor'
  ) {
    const timeIn = Date.UTC(2026, 0, 1, 10);
    return {
      userID,
      timeslotID,
      firstName,
      lastName,
      timeIn,
      timeOut: timeIn + hours * hour,
    };
  }

  function loadContributions(timecards: any[]): void {
    httpClient.get
      .withArgs(
        `${environment.apiURL}/api/Projects/1/Users/`,
        jasmine.any(Object)
      )
      .and.returnValue(defer(() => of(timecards.map(entry => ({ ...entry })))));
    component.loadProjectUserTimes();
  }

  function chartContributions(): Map<string, number> {
    return new Map(
      component.pieChartLabels.map((label: string, index: number) => [
        label,
        component.pieChartDatasets[0].data[index],
      ])
    );
  }

  function contributionRows(): string[][] {
    const root: HTMLElement = fixture.nativeElement;
    const tables = Array.from(root.querySelectorAll('table')).filter(
      table => table.tHead?.rows[0].cells.length === 2
    );
    expect(tables.length).toBe(1);
    return Array.from(tables[0].tBodies[0].rows).map(row =>
      Array.from(row.cells).map(cell => cell.textContent!.trim())
    );
  }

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
      userID: 1,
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
      .and.returnValue(of({ project: mockProject, users: [1, 2] }));

    httpClient.get
      .withArgs(
        `${environment.apiURL}/api/Projects/1/Users/`,
        jasmine.any(Object)
      )
      .and.returnValue(defer(() => of(mockProjectUserTimes.map(entry => ({ ...entry })))));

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

  it('should keep same-named students separate by user ID', () => {
    loadContributions([timecard(101, 2), timecard(102, 5)]);

    expect(component.totalTimeMap.size).toBe(2);
    expect(component.totalTimeMap.get(101)).toEqual({
      name: 'Alex Taylor',
      displayName: 'Alex Taylor (ID: 101)',
      totalTime: 2 * hour,
    });
    expect(component.totalTimeMap.get(102)).toEqual({
      name: 'Alex Taylor',
      displayName: 'Alex Taylor (ID: 102)',
      totalTime: 5 * hour,
    });
  });

  it('should chart separate contributions of 2 and 5 hours', () => {
    loadContributions([timecard(101, 2), timecard(102, 5)]);

    expect(component.pieChartDatasets[0].data.length).toBe(2);
    expect(chartContributions()).toEqual(new Map([
      ['Alex Taylor (ID: 101)', 2],
      ['Alex Taylor (ID: 102)', 5],
    ]));
  });

  it('should keep short contributions separate and proportional in hours', () => {
    const firstEntry = timecard(101, 0);
    firstEntry.timeOut = firstEntry.timeIn + 10320;
    const secondEntry = timecard(102, 0);
    secondEntry.timeOut = secondEntry.timeIn + 13293;
    loadContributions([firstEntry, secondEntry]);

    const contributions = chartContributions();
    expect(contributions.size).toBe(2);
    expect(contributions.get('Alex Taylor (ID: 101)')).toBe(10320 / hour);
    expect(contributions.get('Alex Taylor (ID: 102)')).toBe(13293 / hour);
    expect(component.pieChartDatasets[0].data.every((hours: number) => hours > 0)).toBeTrue();
    expect(component.pieChartDatasets[0].data.reduce((sum: number, hours: number) => sum + hours, 0))
      .toBeCloseTo((10320 + 13293) / hour, 12);
  });

  it('should preserve even a one-millisecond contribution in the chart', () => {
    const entry = timecard(101, 0);
    entry.timeOut = entry.timeIn + 1;
    loadContributions([entry]);

    expect(chartContributions()).toEqual(new Map([['Alex Taylor', 1 / hour]]));
  });

  it('should format tooltips in hours without displaying short contributions as zero', () => {
    const label = component.pieChartOptions.plugins!.tooltip!.callbacks!.label!;

    expect(label.call({} as any, { label: 'Alex Taylor', raw: 2 } as any))
      .toBe('Alex Taylor: 2.00 hrs');
    expect(label.call({} as any, { label: 'Alex Taylor', raw: 0.5 } as any))
      .toBe('Alex Taylor: 0.50 hrs');
    expect(label.call({} as any, { label: 'Alex Taylor', raw: 10320 / hour } as any))
      .toBe('Alex Taylor: <0.01 hrs');
  });

  it('should sum multiple timecards for each same-named student', () => {
    loadContributions([
      timecard(101, 1, 1),
      timecard(102, 2, 2),
      timecard(101, 1, 3),
      timecard(102, 3, 4),
    ]);

    expect(component.totalTimeMap.size).toBe(2);
    expect(component.totalTimeMap.get(101)!.totalTime).toBe(2 * hour);
    expect(component.totalTimeMap.get(102)!.totalTime).toBe(5 * hour);
    expect(chartContributions()).toEqual(new Map([
      ['Alex Taylor (ID: 101)', 2],
      ['Alex Taylor (ID: 102)', 5],
    ]));
  });

  it('should keep the plain name for one student with multiple timecards', () => {
    loadContributions([timecard(101, 1, 1), timecard(101, 1, 2)]);

    expect(component.totalTimeMap.size).toBe(1);
    expect(component.totalTimeMap.get(101)!.displayName).toBe('Alex Taylor');
    expect(chartContributions()).toEqual(new Map([['Alex Taylor', 2]]));
  });

  it('should treat numeric and string versions of a user ID as the same student', () => {
    loadContributions([
      timecard(101, 1, 1),
      { ...timecard(101, 1, 2), userID: '101' },
    ]);

    expect(component.totalTimeMap.size).toBe(1);
    expect(component.totalTimeMap.get(101)!.totalTime).toBe(2 * hour);
    expect(chartContributions()).toEqual(new Map([['Alex Taylor', 2]]));
  });

  for (const zeroFirst of [true, false]) {
    it(`should preserve another Alex Taylor's hours with the zero-hour student ${zeroFirst ? 'first' : 'last'}`, () => {
      const recorded = timecard(101, 2);
      const noTimecards = {
        ...timecard(102, 0),
        timeIn: null,
        timeOut: null,
        timeslotID: null,
      };
      loadContributions(zeroFirst ? [noTimecards, recorded] : [recorded, noTimecards]);
      fixture.detectChanges();

      expect(component.totalTimeMap.size).toBe(2);
      expect(component.totalTimeMap.get(101)!.totalTime).toBe(2 * hour);
      expect(component.totalTimeMap.get(102)!.totalTime).toBe(0);
      expect(contributionRows()).toEqual([
        ['Alex Taylor (ID: 101)', '2 hr 0 min 0 sec'],
        ['Alex Taylor (ID: 102)', '0 sec'],
      ]);
      expect(chartContributions()).toEqual(new Map([['Alex Taylor (ID: 101)', 2]]));
    });
  }

  it('should preserve plain names, totals, and alphabetical table order for different names', () => {
    loadContributions([
      timecard(102, 5, 2, 'Jane', 'Smith'),
      timecard(101, 2, 1, 'John', 'Doe'),
    ]);
    fixture.detectChanges();

    expect(contributionRows()).toEqual([
      ['Jane Smith', '5 hr 0 min 0 sec'],
      ['John Doe', '2 hr 0 min 0 sec'],
    ]);
    expect(chartContributions()).toEqual(new Map([
      ['Jane Smith', 5],
      ['John Doe', 2],
    ]));
  });

  it('should recalculate without accumulating stale totals or duplicate-name labels', () => {
    loadContributions([timecard(101, 2), timecard(102, 5)]);
    loadContributions([timecard(101, 2)]);
    component.calculateTotalTime();
    component.populateGraph();

    expect(component.totalTimeMap.size).toBe(1);
    expect(component.totalTimeMap.get(101)!.totalTime).toBe(2 * hour);
    expect(chartContributions()).toEqual(new Map([['Alex Taylor', 2]]));
  });

  it('should continue excluding nonpositive totals from the chart', () => {
    loadContributions([
      timecard(101, 2),
      timecard(102, 0, 2, 'Zero', 'Hours'),
      timecard(103, -1, 3, 'Negative', 'Hours'),
    ]);

    expect(component.totalTimeMap.size).toBe(3);
    expect(chartContributions()).toEqual(new Map([['Alex Taylor', 2]]));
  });

  it('should preserve the empty chart placeholder when there are no users', () => {
    loadContributions([]);
    fixture.detectChanges();

    expect(contributionRows()).toEqual([]);
    expect(component.pieChartLabels).toEqual(['No time cards created']);
    expect(component.pieChartDatasets).toEqual([{ data: [1] }]);
  });

  it('should preserve the empty chart placeholder when all students have no timecards', () => {
    loadContributions([101, 102].map(userID => ({
      ...timecard(userID, 0),
      timeIn: null,
      timeOut: null,
      timeslotID: null,
    })));
    fixture.detectChanges();

    expect(contributionRows()).toEqual([
      ['Alex Taylor (ID: 101)', '0 sec'],
      ['Alex Taylor (ID: 102)', '0 sec'],
    ]);
    expect(component.pieChartLabels).toEqual(['No time cards created']);
    expect(component.pieChartDatasets).toEqual([{ data: [1] }]);
  });

  for (const view of [
    { name: 'project member', isProjectUser: true, instructor: false },
    { name: 'nonmember', isProjectUser: false, instructor: false },
    { name: 'instructor', isProjectUser: false, instructor: true },
  ]) {
    it(`should display separate totals and chart legends in the ${view.name} view`, () => {
      component.isProjectUser = view.isProjectUser;
      component.instructor = view.instructor;
      loadContributions([timecard(102, 5), timecard(101, 2)]);
      fixture.detectChanges();

      expect(contributionRows()).toEqual([
        ['Alex Taylor (ID: 101)', '2 hr 0 min 0 sec'],
        ['Alex Taylor (ID: 102)', '5 hr 0 min 0 sec'],
      ]);
      const chart = component.chart.chart!;
      expect(chart.data.labels).toEqual(component.pieChartLabels);
      expect(chart.data.datasets[0].data).toEqual([2, 5]);
      expect(chart.legend!.legendItems!.map(item => item.text)).toEqual([
        'Alex Taylor (ID: 101)',
        'Alex Taylor (ID: 102)',
      ]);
    });
  }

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

  for (const instructor of [false, true]) {
    const prefix = instructor ? 'instructor' : 'manual';

    it(`describes future dates and submits a corrected ${prefix} entry`, fakeAsync(() => {
      httpClient.post.and.returnValue(of({}));
      component.instructor = instructor;
      component.isProjectUser = !instructor;
      component.manualTimeCardEntry = true;
      fixture.detectChanges();
      const form = instructor ? component.instructorManualForm : component.manualForm;
      const submit = () => instructor ? component.instructorManualSubmit() : component.manualSubmit();
      form.patchValue({
        ...(instructor ? { studentID: 1 } : {}),
        datecard: '2099-01-15', timecardStart: '12:00', timecardEnd: '13:00', description: 'Project work',
      });
      fixture.detectChanges();
      tick();
      fixture.detectChanges();
      const date: HTMLInputElement = fixture.nativeElement.querySelector(`#${prefix}-date`);
      const button = date.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(date.labels![0].textContent).toContain('Date');
      expect(date.getAttribute('aria-invalid')).toBe('true');
      expect(date.getAttribute('aria-describedby')).toContain(`${prefix}-date-error`);
      expect(fixture.nativeElement.querySelector(`#${prefix}-date-error`).textContent).toContain('cannot be later than today');
      expect(button.disabled).toBeTrue();
      submit();
      expect(httpClient.post).not.toHaveBeenCalled();
      form.controls.datecard.setValue('2025-01-15');
      fixture.detectChanges();
      expect(date.getAttribute('aria-invalid')).toBe('false');
      expect(button.disabled).toBeFalse();
      submit();
      expect(httpClient.post).toHaveBeenCalledWith(
        `${environment.apiURL}/api/clock/`,
        jasmine.objectContaining({
          isManualEntry: true, userID: 1, projectID: 1,
          timeIn: new Date('2025-01-15T12:00').getTime(),
          timeOut: new Date('2025-01-15T13:00').getTime(),
        }),
        jasmine.any(Object)
      );
      expect(form.controls.description.value).toBe('');
      tick();
    }));

    it(`allows a past overnight ${prefix} entry but blocks one ending tomorrow`, fakeAsync(() => {
      httpClient.post.and.returnValue(of({}));
      component.instructor = instructor;
      component.isProjectUser = !instructor;
      component.manualTimeCardEntry = true;
      fixture.detectChanges();
      const form = instructor ? component.instructorManualForm : component.manualForm;
      const submit = () => instructor ? component.instructorManualSubmit() : component.manualSubmit();
      form.patchValue({
        ...(instructor ? { studentID: 1 } : {}),
        datecard: component.defaultDate, timecardStart: '23:00', timecardEnd: '01:00', description: 'Overnight work',
      });
      fixture.detectChanges();
      tick();
      fixture.detectChanges();
      const end: HTMLInputElement = fixture.nativeElement.querySelector(`#${prefix}-end`);
      const button = end.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(end.type).toBe('time');
      expect(end.labels![0].textContent).toContain('End Time');
      expect(end.getAttribute('aria-invalid')).toBe('true');
      expect(end.getAttribute('aria-describedby')).toContain(`${prefix}-range-error`);
      expect(fixture.nativeElement.querySelector(`#${prefix}-range-error`).textContent).toContain('would end in the future');
      expect(button.disabled).toBeTrue();
      submit();
      expect(httpClient.post).not.toHaveBeenCalled();
      form.controls.datecard.setValue('2025-01-15');
      fixture.detectChanges();
      tick();
      fixture.detectChanges();
      expect(end.getAttribute('aria-invalid')).toBe('false');
      expect(fixture.nativeElement.textContent).toContain('This entry ends the next day on 01/16/2025.');
      expect(button.disabled).toBeFalse();
      submit();
      expect(httpClient.post).toHaveBeenCalledWith(
        `${environment.apiURL}/api/clock/`,
        jasmine.objectContaining({
          isManualEntry: true, userID: 1, projectID: 1,
          timeIn: new Date('2025-01-15T23:00').getTime(),
          timeOut: new Date('2025-01-16T01:00').getTime(),
        }),
        jasmine.any(Object)
      );
      tick();
    }));
  }

  it('keeps manual submission disabled until both times are supplied', () => {
    component.manualTimeCardEntry = true;
    fixture.detectChanges();
    component.manualForm.controls.description.setValue('Project work');
    component.manualForm.controls.datecard.setValue('2025-01-15');
    component.manualForm.controls.timecardStart.setValue('12:00');
    fixture.detectChanges();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('#manual-start').closest('form');
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeTrue();
    component.manualForm.controls.timecardEnd.setValue('13:00');
    fixture.detectChanges();
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBeFalse();
  });
});
