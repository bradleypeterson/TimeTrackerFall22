import { Component, OnInit, ViewChild } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { formatDate, KeyValue } from '@angular/common';
// import { Stopwatch } from "ts-stopwatch";
import { AbstractControl, FormGroup, UntypedFormControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { environment } from '../../environments/environment';

interface ProjectContribution {
    name: string;
    displayName: string;
    totalTime: number;
}

@Component({
    selector: 'app-project',
    templateUrl: './project.component.html',
    styleUrls: ['./project.component.css']
})

export class ProjectComponent implements OnInit {
    public pageTitle = 'TimeTrackerV2 | Project'
    public errMsg = '';
    public successMsg = '';
    public project: any;
    public projectUsers: any;
    public projectUserTimes: any;
    public totalTimeMap = new Map<number, ProjectContribution>();
    public compareContributions = (
        a: KeyValue<number, ProjectContribution>,
        b: KeyValue<number, ProjectContribution>
    ): number => {
        if (a.value.name === b.value.name) {
            return a.key - b.key;
        }
        return a.value.name < b.value.name ? -1 : 1;
    };
    public projectID;
    public p: number = 1;

    public pieChartOptions: ChartOptions<'pie'> = {
        // responsive: false,
        plugins: {
          tooltip: {
            callbacks: {
              label: (context) => {
                const label = context.label || '';
                
                // 'context.raw' is the numeric value from pieChartDatasets
                const rawValue = context.raw as number;
                let formattedHours = rawValue.toFixed(2);
                if (rawValue > 0 && rawValue < 0.01) {
                    formattedHours = '<0.01';
                }
                return `${label}: ${formattedHours} hrs`;
              }
            }
          },
          legend: {
              position: 'left'
          }
        }
    };
    public pieChartLabels: any = [];
    public pieChartDatasets: any = [{ data: [] }];
    public pieChartLegend = true;
    public pieChartPlugins = [];
    public punches = [];

    @ViewChild(BaseChartDirective) chart: BaseChartDirective;
    // Shared fields, this is because this will allow this field's value to be shared in both forms, so if you typed the description but you are in the wrong mode, you don't have to copy the description from the other form to another
    description = new UntypedFormControl('');
    descriptionINS = new UntypedFormControl('');
    // Forms
    // Auto time card form
    autoForm = new FormGroup({
        description: this.description
    });
    // Manual time card form
    manualForm = new FormGroup({
        
        datecard: new UntypedFormControl(),
        timecardStart: new UntypedFormControl(''),
        timecardEnd: new UntypedFormControl(''),
        description: this.description
    }, {
        validators: [this.CreateTimeDifferenceValidator(),
        this.CreateManualFieldsValidator(),
        this.CreateMaximumDateValidator(),
        this.CreateMidnightDateValidator(),]
    });
    // Instructor Manual time card form
    instructorManualForm = new FormGroup({
        studentID: new UntypedFormControl(''),
        datecard: new UntypedFormControl(),
        timecardStart: new UntypedFormControl(''),
        timecardEnd: new UntypedFormControl(''),
        description: this.descriptionINS
    }, {
        validators: [this.CreateTimeDifferenceValidator(),
          this.CreateMaximumDateValidator(),
          this.CreateMidnightDateValidator(),]
    });

    // This function is used to check if an end time is less than a start time so we can give a warning.
    CreateTimeDifferenceValidator(): ValidatorFn {
      return (form: AbstractControl): ValidationErrors | null => {
        const date: string = form.get("datecard")?.value;
        const start: string = form.get("timecardStart")!.value;
        const end: string = form.get("timecardEnd")!.value;

        if (start && end && date) {
            // We have to use this format to translate fields into a Date
            const dateStart = new Date(`${date}T${start}`);
            const dateEnd = new Date(`${date}T${end}`);
            const isRangeValid = (dateEnd.getTime() > dateStart.getTime());
            return isRangeValid ? null : { timeRange: true };
        }
        return null;
      }
    }

    // Checks if every field is filled out
    CreateManualFieldsValidator(): ValidatorFn {
      return (form: AbstractControl): ValidationErrors | null => {
        const date: string = form.get("datecard")?.value;
        const start: string = form.get("timecardStart")!.value;
        const end: string = form.get("timecardEnd")!.value;
        const descript = form.get("description")!.value;

        return (start && end && date && descript) ? null : { fieldsCheck: true }
      }
    }

    // Checks if the date entered isn't after the system date, does not return an error if there is no entered date
    CreateMaximumDateValidator(): ValidatorFn {
      return (form: AbstractControl): ValidationErrors | null => {
        const date: string = form.get("datecard")?.value;
        if (date) {
          const dateValue = new Date(form.get("datecard")?.value);
          return ( (dateValue <= this.date) ) ? null : { dateCheck: true }
        }
        return null;
      }
    }

    CreateMidnightDateValidator(): ValidatorFn {
      return (form: AbstractControl): ValidationErrors | null => {
        // First, we should check if we have a time during midnight
        const timeDiffValidator = this.CreateTimeDifferenceValidator();
        const date: string = form.get("datecard")?.value;
        return !(timeDiffValidator(form) && date == this.defaultDate) ? null : { midnightOvershoot: true }
      }
    }

    activities: any = [];

    manualTimeCardEntry: boolean = false;  // This will be overwritten in the constructor() method below

    date: Date = new Date();
    //This value is used for the automatic submission
    currDate = formatDate(this.date, 'MM/dd/yyyy', 'en-US');
    //This value is used for getting a default value on manual submission
    defaultDate = formatDate(this.date, 'yyyy-MM-dd', 'en-US');

    seconds: any = '0' + 0;
    minutes: any = '0' + 0;
    hours: any = '0' + 0;

    start: any;
    TimerRunning = false;
    timerStopped = false;
    timerStoppedAt: number | null = null;
    totalTime: any = "00:00:00";

    private getTimerStorageKey(): string {
      return `studentTimer_${this.userID}_${this.projectID}`;
    }

    currentUser: any;

    instructor: boolean = false;
    student: boolean = false;
    userID: string = '';
    isProjectUser: boolean = false;

    constructor(
        private http: HttpClient,
        private router: Router,
        private activatedRoute: ActivatedRoute,
    ) {
        this.chart = null!;
        const tempUser = localStorage.getItem('currentUser');
        if (tempUser) {
            this.currentUser = JSON.parse(tempUser);
        }

        this.manualTimeCardEntry = JSON.parse(localStorage.getItem('manualTimeCardEntry') || 'false');  // Determine if the local storage has the value manualTimeCardEntry inside it so we know what state the form should be in.  If however the local storage doesn't have the value, it will return what is after the || for the default.

        //this.projectID = this.activatedRoute.snapshot.params["id"];
        // This will grab values from the state variable of the navigate function we defined while navigating to this page.  This solution was found here https://stackoverflow.com/a/54365098
        console.log(`State received: ${JSON.stringify(this.router.getCurrentNavigation()?.extras.state)}`);  // For debugging only
        this.projectID =
          this.router.getCurrentNavigation()?.extras.state?.projectID
          ?? history.state?.projectID; //Checks the currNav first then falls back to the browser's navigation history
        
        this.successMsg =
            this.router.getCurrentNavigation()?.extras.state?.successMsg ??
            history.state?.successMsg ??
            '';

        console.log("The current project is: " + this.projectID);
        if (this.projectID) {
            // get user type
            var userType = this.currentUser.type;
            this.userID = this.currentUser.userID;
            if (userType === 'instructor' || userType === 'admin') {
                this.instructor = true;
            } else if (userType === 'student') {
                this.student = true;
            }

            // let tempProjects = localStorage.getItem('projects');
            // if (tempProjects) {
            //     const projects = JSON.parse(tempProjects);
            //     console.log(`projects from local storage is`);
            //     console.log(projects);
            //     for (let project of projects) {
            //         console.log(`Processing the data for the project:\n` + JSON.stringify(project));
            //         console.log(`Contents of \"this.projectID\": ` + this.projectID);
            //         console.log(`Current project's ID is: ` + project.projectID);
            //         if (Number(project.projectID) === Number(this.projectID)) {
            //             console.log(`Found the project inside local storage:\n` + JSON.stringify(project));
            //             this.project = project;
            //             this.loadProjectUserTimes();
            //         }
            //     }
            // }
        }
    }

    //This function returns the next day for displaying overnight times
    get nextDateManual(): string {
      const nextDate = new Date(`${this.manualForm.controls.datecard.value}T00:00`);
      nextDate.setDate(nextDate.getDate() + 1);
      return formatDate(nextDate.valueOf(), 'MM/dd/yyyy', 'en-US');
    }

    get nextDateInstructor(): string {
      const nextDate = new Date(`${this.instructorManualForm.controls.datecard.value}T00:00`);
      nextDate.setDate(nextDate.getDate() + 1);
      return formatDate(nextDate.valueOf(), 'MM/dd/yyyy', 'en-US');
    }

    getActivities(): void {
        this.http
          .get<any>(
            `${environment.apiURL}/api/Users/${this.currentUser.userID}/${this.projectID}/activities/`,
            {
              headers: new HttpHeaders({
                'Access-Control-Allow-Headers': 'Content-Type',
              }),
            }
          )
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              console.log(
                `Data returned from API call for the function getActivites()\n` +
                  JSON.stringify(data)
              );
              function lastFive(el: any, index: any, data: any) {
                return index >= data.length - 5;
              }
              this.activities = data.filter(lastFive).slice().reverse();
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
            },
          });
    }

    ngOnInit(): void {
        this.getProjectInfo();

        this.loadProjectUserTimes();

        this.getActivities();

        // iterate through the projectUsers to check against current user ID
        this.loadProjectUsers();
      
        this.manualForm.controls.datecard.setValue(this.defaultDate);
        this.instructorManualForm.controls.datecard.setValue(this.defaultDate);

        this.restoreTimer();
    }

    //This restores the elapsed time instead of starting from zero
    restoreTimer(): void {
       const savedTimer = localStorage.getItem(this.getTimerStorageKey());

    //If no saved timer exists for current project
      if (!savedTimer) {
        this.TimerRunning = false;
        this.timerStopped = false;
        this.timerStoppedAt = null;
        return;
      }

      const timer = JSON.parse(savedTimer);

      //Restore a stopped timer
      if (timer.status === 'stopped') {
        this.TimerRunning = false;
        this.timerStopped = true;
        this.timerStoppedAt = Number(timer.timeOut);

        const elapsedSeconds = Math.floor(
          (Number(timer.timeOut) - Number(timer.timeIn)) / 1000
        );

        const hours = Math.floor(elapsedSeconds / 3600);
        const minutes = Math.floor((elapsedSeconds % 3600) / 60);
        const seconds = elapsedSeconds % 60;

        this.totalTime = [
          hours.toString().padStart(2, '0'),
          minutes.toString().padStart(2, '0'),
          seconds.toString().padStart(2, '0')
        ].join(':');

        this.description.setValue(timer.description || '');

        return;
      }

      //Restore a running timer
      if (timer.status === 'running') {
        this.timerStopped = false;
        this.timerStoppedAt = null;

        this.startTimer();
        return;
      }

      //Handle an unexpected timer status
      this.TimerRunning = false;
      this.timerStopped = false;
      this.timerStoppedAt = null;
  }


    getProjectInfo(): void {
        this.http
          .get<any>(`${environment.apiURL}/api/ProjectInfo/${this.projectID}`, {
            headers: new HttpHeaders({
              'Access-Control-Allow-Headers': 'Content-Type',
            }),
          })
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              this.project = data.project;
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
            },
          });
    }

    clockIn(): void {
        if (!this.TimerRunning) {
            const timeIn = Date.now();

            //Saves a new running snapshot, replaces previous stopped snapshot
            localStorage.setItem(this.getTimerStorageKey(), JSON.stringify({
                status: 'running',
                timeIn: timeIn,
                timeOut: null,
                description: ''
            }));

            this.timerStopped = false;
            this.timerStoppedAt = null;
            this.totalTime = '00:00:00';

            this.hours = '00';
            this.minutes = '00';
            this.seconds = '00';

            this.startTimer();
        }
    }

    toggleTimer(): void {
        if (this.TimerRunning) {
            this.stopTimer();
        } else {
            this.clockIn();
        }
    }

    calculateTotalTime(): void {
        this.totalTimeMap = new Map<number, ProjectContribution>();
        const nameCounts = new Map<string, number>();
        for (let teamMate of this.projectUserTimes) {
            const userID = Number(teamMate.userID);
            let contribution = this.totalTimeMap.get(userID);
            if (!contribution) {
                const name = `${teamMate.firstName} ${teamMate.lastName}`;
                contribution = { name, displayName: name, totalTime: 0 };
                this.totalTimeMap.set(userID, contribution);
                nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
            }
            if (teamMate.timeIn) {
                contribution.totalTime += teamMate.timeOut - teamMate.timeIn;
            }
        }

        this.totalTimeMap.forEach((contribution, userID) => {
            if (nameCounts.get(contribution.name)! > 1) {
                contribution.displayName = `${contribution.name} (ID: ${userID})`;
            }
        });
    }

    populateGraph(): void {
        this.pieChartDatasets = [{ data: [] }];
        this.pieChartLabels = [];

        const filtered = [...this.totalTimeMap.values()].filter(contribution => contribution.totalTime > 0);

        if (filtered.length == 0) {
            this.pieChartLabels.push("No time cards created");
            this.pieChartDatasets[0]["data"].push(1);
        }
        else {
            filtered.forEach(contribution => {
                this.pieChartLabels.push(contribution.displayName);
                this.pieChartDatasets[0]["data"].push(this.calculateGraphTime(contribution.totalTime));
                if (this.chart && this.chart.chart) {
                    this.chart.chart.update();
                }
            });
        }
    }

    calculateGraphTime(value: number): number {
        // Keep full precision so short entries still have a nonzero chart slice.
        return value / (1000 * 60 * 60);
    }

    loadProjectUserTimes(): void {
        this.http
          .get<any>(
            `${environment.apiURL}/api/Projects/${this.projectID}/Users/`,
            {
              headers: new HttpHeaders({
                'Access-Control-Allow-Headers': 'Content-Type',
              }),
            }
          )
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              console.log(
                `Data returned from API call for the function loadProjectUserTimes()\n` +
                  JSON.stringify(data)
              );
              this.projectUserTimes = data.reverse();
              this.calculateTotalTime();
              this.populateGraph();
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
            },
          });
    }

    loadProjectUsers(): void {
        this.http
          .get<any>(
            `${environment.apiURL}/api/AddToProject/${this.projectID}/InProject`,
            {
              headers: new HttpHeaders({
                'Access-Control-Allow-Headers': 'Content-Type',
              }),
            }
          )
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              console.log(
                `Data returned from API call for the function loadProjectUsers()\n` +
                  JSON.stringify(data)
              );
              this.projectUsers = data;
              for (let user of this.projectUsers) {
                if (Number(user.userID) === Number(this.userID)) {
                  this.isProjectUser = true;
                }
              }
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
            },
          });
    }

  changeSubmitType(): void {
      this.manualTimeCardEntry = !this.manualTimeCardEntry;
      localStorage.setItem('manualTimeCardEntry', JSON.stringify(this.manualTimeCardEntry));  // Save the new state for the local storage variable so when the user returns back to a project page, it loads the last used form used to submit a time card.
  }

  autoSubmit(): void {
    // Get the saved timer for the specfic project
    const savedTimer = localStorage.getItem(this.getTimerStorageKey());

    if (!this.autoForm.valid) {
      return;
    }

    if (!savedTimer) {
      this.errMsg = "No saved timer found for this project";
      return;
    }

    const timer = JSON.parse(savedTimer);

    // Only submits a timer that has been stopped
    if (timer.status !== 'stopped' || !timer.timeIn || !timer.timeOut) {
      this.errMsg = 'Please stop the timer before submitting';
      return;
    }

    let req = {
      isManualEntry: false,
      // the timeIn and timeOut is the number of milliseconds since midnight, January 1, 1970 UTC.
      timeIn: Number(timer.timeIn),
      timeOut: Number(timer.timeOut),
      isEdited: false,

      userID: this.currentUser.userID,
      projectID: this.projectID,
      description: this.autoForm.controls.description.value // pull the description field from the form
    };

    console.log(JSON.stringify(req));  // For debugging

    this.http
      .post<any>(`${environment.apiURL}/api/clock/`, req, {
        headers: new HttpHeaders({
          'Access-Control-Allow-Headers': 'Content-Type',
        }),
      })
      .subscribe({
        next: (data) => {
          this.errMsg = '';
          this.successMsg = 'Time entry saved.';

          //Clears the saved timer snapshot after saving
          localStorage.removeItem(this.getTimerStorageKey());


          console.log(`contents of \"req.isEdited\":` + req.isEdited);

          // Clear the input inside the form
          this.autoForm.controls.description.setValue(''); // you can also us the code "this.description.setValue("");" because the code currently being used references this variable.
          this.timerStopped = false;
          this.timerStoppedAt = null;

          this.getActivities();
          this.loadProjectUserTimes();
          this.populateGraph();

          /// populate a label to inform the user that they successfully clocked out, maybe with the time.
        },
        error: (error) => {
          this.errMsg = error['error']['message'];
        },
      });
    }

    canSubmitManualEntry(form: FormGroup): boolean {
        // timeRange is a next-day notice, not an error that should block overnight entries.
        return !form.hasError('fieldsCheck') && !form.hasError('dateCheck') &&
            !form.hasError('midnightOvershoot') &&
            Object.values(form.controls).every(control => control.valid);
    }

    manualSubmit(): void {
        // An extra check condition to prevent submission of the data if there are incomplete fields
        if (!this.canSubmitManualEntry(this.manualForm)) {
            return;
        }

        const date: string = this.manualForm.controls.datecard.value;
        const startTime: string = this.manualForm.controls.timecardStart.value;
        const endTime: string = this.manualForm.controls.timecardEnd.value;
        var dateStart = new Date(`${date}T${startTime}`);
        var dateEnd = new Date(`${date}T${endTime}`);
        if (dateEnd <= dateStart) {
            dateEnd.setDate(dateEnd.getDate() + 1);
        }

        let req = {
            isManualEntry: true,
            // We format the timeIn and timeOut like this so that it will return the number of milliseconds since midnight, January 1, 1970 UTC.  https://stackoverflow.com/questions/9756120/how-do-i-get-a-utc-timestamp-in-javascript#:~:text=new%20Date().getTime()%20is%20always%20UTC
            timeIn: dateStart.getTime(),
            timeOut: dateEnd.getTime(),
            isEdited: false,

            userID: this.currentUser.userID,
            projectID: this.projectID,
            description: this.manualForm.controls.description.value // pull the description field from the form
        };

        //console.log(JSON.stringify(req));  // For debugging

        this.http
          .post<any>(`${environment.apiURL}/api/clock/`, req, {
            headers: new HttpHeaders({
              'Access-Control-Allow-Headers': 'Content-Type',
            }),
          })
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              this.successMsg = 'Time entry saved.';
              console.log(`contents of \"req.isEdited\":` + req.isEdited);

              // Clear the inputs inside the form
              this.manualForm.controls.datecard.setValue('');
              this.manualForm.controls.timecardStart.setValue('');
              this.manualForm.controls.timecardEnd.setValue('');
              this.manualForm.controls.description.setValue(''); // You can also us the code "this.description.setValue("");" because the code currently being used references this variable.

              this.getActivities();
              this.loadProjectUserTimes();
              this.populateGraph();

              /// populate a label to inform the user that they successfully clocked out, maybe with the time.
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
              alert(error.error.message); // Alert the user to the message that the server sent back so they know they have reached their limit
            },
          });
    }

    createGroup(): void {
        let payload = {
            groupName: 'New Group',
            isActive: true,
        }
        console.log(`Payload is:` + payload);

        this.http
          .post<any>(`${environment.apiURL}/api/createGroup/`, payload, {
            headers: new HttpHeaders({
              'Access-Control-Allow-Headers': 'Content-Type',
            }),
          })
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              localStorage.setItem(
                'currentGroup',
                JSON.stringify(data['group'])
              );
              this.router.navigate(['./group']);
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
            },
          });
    }

    //Calculates the elapsed time from the start
    updateTimerDisplay(): void {
      const savedTimer = localStorage.getItem(this.getTimerStorageKey());

      if (!savedTimer) {
        return;
      }

      const timer = JSON.parse(savedTimer);

      if (timer.status !== 'running') {
        return;
      }

      const timeIn = Number(timer.timeIn);

      if (!timeIn) {
        return;
      }

      const elapsedSeconds = Math.floor((Date.now() - timeIn) / 1000);

      this.hours = Math.floor(elapsedSeconds / 3600).toString().padStart(2, '0');
      this.minutes = Math.floor((elapsedSeconds % 3600) / 60).toString().padStart(2, '0');
      this.seconds = (elapsedSeconds % 60).toString().padStart(2, '0');
    }

    //Updates the display and refreshes every second
    startTimer(): void {
        if (!this.TimerRunning) {
            this.TimerRunning = true;

            this.updateTimerDisplay();

            this.start = setInterval(() => {
                this.updateTimerDisplay();
            }, 1000);
        }
    }

  stopTimer(): void {
    clearInterval(this.start);

    const savedTimer = localStorage.getItem(this.getTimerStorageKey());

    if (!savedTimer){
      return;
    }

    const timer = JSON.parse(savedTimer);
    const timeIn = Number(timer.timeIn);

    if (timer.status !== 'running' || !timeIn) {
      return;
    }

    this.TimerRunning = false;
    this.timerStopped = true;
    this.timerStoppedAt = Date.now();


    //Saves the clock-out snapshot
    localStorage.setItem(this.getTimerStorageKey(), JSON.stringify({
        status: 'stopped',
        timeIn: timeIn,
        timeOut: this.timerStoppedAt,
        description: this.description.value || ''
    }));

    //Calcs the final duration, using the clock-out timestamp
    const elapsedSeconds = Math.floor((this.timerStoppedAt - Number(timeIn)) / 1000);

    const hours = Math.floor(elapsedSeconds / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    const seconds = elapsedSeconds % 60;

    this.hours = hours.toString().padStart(2, '0'),
    this.minutes = minutes.toString().padStart(2, '0'),
    this.seconds = seconds.toString().padStart(2, '0'),


    this.totalTime = `${this.hours}:${this.minutes}:${this.seconds}`;
    }

    AddStudents() {
        let state = {projectID: this.projectID};
        // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
        this.router.navigate(['/add-students-project'], { state });
    }

    Edit() {
        let state = {projectID: this.projectID};
        // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
        this.router.navigate(['/edit-project'], { state });
    }

    delete() {
        if(confirm("Are you sure you want to delete " + this.project.projectName + "?")){
            let req = {
                projectID: this.projectID
            };

            this.http
              .post<any>(`${environment.apiURL}/api/deleteProject/`, req, {
                headers: new HttpHeaders({
                  'Access-Control-Allow-Headers': 'Content-Type',
                }),
              })
              .subscribe({
                next: (data) => {
                  this.errMsg = '';

                  let state = {
                    courseID: this.project.courseID,
                    successMsg: 'Project deleted.',
                  };
                  // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
                  // This method of navigating is special, the "replaceUrl" will make it will prevent the user from going back to this page when they delete the project.  This is documented here https://angular.io/api/router/NavigationBehaviorOptions
                  this.router.navigate(['/course'], {
                    replaceUrl: true,
                    state,
                  });
                },
                error: (error) => {
                  this.errMsg = error['error']['message'];
                },
              });
        }
    }

    GoBackToCourse() {
        let state = {courseID: this.project.courseID};
        // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
        this.router.navigate(['/course'], { state });
    }

    deleteTimecard(timeslotID: number) {
        if(confirm("Are you sure you want to delete this time entry?")) {
            let req = {
                timeslotID: timeslotID
            };

            this.http.post<any>(`${environment.apiURL}/api/deleteTimeCard/`, req, { headers: new HttpHeaders({ "Access-Control-Allow-Headers": "Content-Type" }) }).subscribe({
                next: data => {
                    this.errMsg = "";
                    this.successMsg = 'Time entry deleted.';
                    this.p = 1;
                    this.getActivities();
                    this.loadProjectUserTimes();
                },
                error: error => {
                    this.errMsg = error['error']['message'];
                }
            });
        }
    }

    editTimeCard(projectID: number, timeslotID: number, firstName: any, lastName: any) {
        let state = {projectID: projectID, timeslotID: timeslotID, firstName: firstName, lastName: lastName};
        // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
        this.router.navigate([`/edit-timecard`], { state });
    }

    instructorManualSubmit() : void {
        // An extra check condition to prevent submission of the data unless for form is valid
        if (!this.canSubmitManualEntry(this.instructorManualForm)) {
            return;
        }

        const date: string = this.instructorManualForm.controls.datecard.value;
        const startTime: string = this.instructorManualForm.controls.timecardStart.value;
        const endTime: string = this.instructorManualForm.controls.timecardEnd.value;
        var dateStart = new Date(`${date}T${startTime}`);
        var dateEnd = new Date(`${date}T${endTime}`);
        if (dateEnd <= dateStart) {
            dateEnd.setDate(dateEnd.getDate() + 1);
        }

        let req = {
            isManualEntry: true,
            // We format the timeIn and timeOut like this so that it will return the number of milliseconds since midnight, January 1, 1970 UTC.  https://stackoverflow.com/questions/9756120/how-do-i-get-a-utc-timestamp-in-javascript#:~:text=new%20Date().getTime()%20is%20always%20UTC
            timeIn: new Date(dateStart).getTime(),
            timeOut: new Date(dateEnd).getTime(),
            isEdited: false,

            userID: this.instructorManualForm.controls.studentID.value, // pull userID from the form
            projectID: this.projectID,
            description: this.instructorManualForm.controls.description.value // pull the description field from the form
        };

        //console.log(JSON.stringify(req));  // For debugging

        this.http
          .post<any>(`${environment.apiURL}/api/clock/`, req, {
            headers: new HttpHeaders({
              'Access-Control-Allow-Headers': 'Content-Type',
            }),
          })
          .subscribe({
            next: (data) => {
              this.errMsg = '';
              this.successMsg = 'Time entry saved.';
              console.log(`contents of \"req.isEdited\":` + req.isEdited);

              // Clear the inputs inside the form
              this.instructorManualForm.controls.studentID.setValue('');
              this.instructorManualForm.controls.timecardStart.setValue('');
              this.instructorManualForm.controls.timecardEnd.setValue('');
              this.instructorManualForm.controls.description.setValue(''); // You can also us the code "this.description.setValue("");" because the code currently being used references this variable.

              this.getActivities();
              this.loadProjectUserTimes();
              this.populateGraph();

              /// populate a label to inform the user that they successfully clocked out, maybe with the time.
            },
            error: (error) => {
              this.errMsg = error['error']['message'];
              alert(error.error.message); // Alert the user to the message that the server sent back so they know they have reached their limit
            },
          });
    }
}
