import { Component, OnInit } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { environment } from '../../environments/environment';

interface Student {
  userID: number;
  firstName: string;
  lastName: string;
}

interface CourseProject {
  projectID: number;
  projectName: string;
  isActive: number | boolean;
}

interface ProjectSelection {
  id: number;
  name: string;
  isSelected: boolean;
  students: Student[];
  rosterError: string;
}

interface EvaluationTemplate {
  templateID: number;
  templateName: string;
  evaluatorID: number;
  isArchived: number | boolean;
}

interface AssignmentResult {
  studentID: number;
  studentName: string;
  projectName: string;
  outcome: 'assigned' | 'duplicate' | 'failed';
  message: string;
}

interface AssignmentSummary {
  formName: string;
  projectNames: string[];
  studentCount: number;
  results: AssignmentResult[];
  assigned: number;
  duplicates: number;
  failed: number;
}

@Component({
  selector: 'app-assign-evals',
  templateUrl: './assign-evals.component.html',
  styleUrls: ['./assign-evals.component.css'],
  standalone: false
})
export class AssignEvalsComponent implements OnInit {
  public pageTitle = 'TimeTrackerV2 | Assign Evals';
  public courseID: number | undefined;
  public courseName = '';
  public courseProjects: ProjectSelection[] = [];
  public evalTemplates: EvaluationTemplate[] = [];
  public evalSelected: EvaluationTemplate | undefined;
  public loading = true;
  public isAssigning = false;
  public errorMessage = '';
  public completedAssignments = 0;
  public totalAssignments = 0;
  public summary: AssignmentSummary | undefined;
  private evaluatorID: number | undefined;

  constructor(private http: HttpClient, private router: Router) {
    const storedUser = localStorage.getItem('currentUser');
    const currentUser: { userID: number } | null = storedUser ? JSON.parse(storedUser) : null;
    this.evaluatorID = currentUser?.userID;
    this.courseID = this.router.getCurrentNavigation()?.extras.state?.courseID ?? history.state?.courseID;
  }

  ngOnInit(): void {
    this.loadAssignmentOptions();
  }

  async loadAssignmentOptions(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    this.courseProjects = [];
    this.evalTemplates = [];
    this.evalSelected = undefined;

    if (!this.courseID || !this.evaluatorID) {
      this.errorMessage = 'Open an active course and choose Assign Evals to select recipients.';
      this.loading = false;
      return;
    }

    try {
      const options = await forkJoin({
        course: this.http.get<{ courseName: string; isActive: number | boolean }>(
          `${environment.apiURL}/api/CourseInfo/${this.courseID}`
        ),
        projects: this.http.get<CourseProject[]>(`${environment.apiURL}/api/Projects/${this.courseID}`),
        templates: this.http.get<EvaluationTemplate[]>(`${environment.apiURL}/api/templates/${this.evaluatorID}`),
      }).toPromise();

      this.courseName = options.course.courseName;
      if (!options.course.isActive) {
        this.errorMessage = 'This course is inactive. Reactivate it before assigning evaluations.';
        return;
      }

      this.evalTemplates = options.templates.filter(
        (template) => template.isArchived === 0 || template.isArchived === false
      );
      this.courseProjects = await Promise.all(
        options.projects
          .filter((project) => project.isActive === 1 || project.isActive === true)
          .map(async (project): Promise<ProjectSelection> => {
            const selection: ProjectSelection = {
              id: project.projectID,
              name: project.projectName,
              isSelected: false,
              students: [],
              rosterError: '',
            };
            try {
              const students = await this.http.get<Student[]>(
                `${environment.apiURL}/api/AddToProject/${project.projectID}/InProject`
              ).toPromise();
              selection.students = Array.from(new Map(students.map((student) => [student.userID, student])).values());
            } catch (error) {
              selection.rosterError = this.requestError(error, 'Unable to load students for this project.');
            }
            return selection;
          })
      );
    } catch (error) {
      this.errorMessage = this.requestError(error, 'Unable to load assignment options. Reload the page to try again.');
    } finally {
      this.loading = false;
    }
  }

  get selectedProjects(): ProjectSelection[] {
    return this.courseProjects.filter(
      (project) => project.isSelected && !project.rosterError && project.students.length > 0
    );
  }

  get selectedStudentCount(): number {
    const students = new Set<number>();
    this.selectedProjects.forEach((project) => {
      project.students.forEach((student) => students.add(student.userID));
    });
    return students.size;
  }

  get canAssign(): boolean {
    return !this.loading && !this.isAssigning && !this.errorMessage &&
      !!this.evalSelected &&
      (this.evalSelected.isArchived === 0 || this.evalSelected.isArchived === false) &&
      this.selectedStudentCount > 0;
  }

  get allProjectsSelected(): boolean {
    const available = this.courseProjects.filter((project) => !project.rosterError && project.students.length > 0);
    return available.length > 0 && available.every((project) => project.isSelected);
  }

  toggleSelectAll(checked: boolean): void {
    this.courseProjects.forEach((project) => {
      project.isSelected = checked && !project.rosterError && project.students.length > 0;
    });
  }

  async AssignEvals(): Promise<void> {
    const template = this.evalSelected;
    if (!this.canAssign || !template) return;

    const projects = this.selectedProjects;
    const studentCount = this.selectedStudentCount;
    const results: AssignmentResult[] = [];
    this.summary = undefined;
    this.isAssigning = true;
    this.completedAssignments = 0;
    this.totalAssignments = projects.reduce((total, project) => total + project.students.length, 0);

    // Collect every outcome before presenting the final summary; one failure must not stop the remaining students.
    for (const project of projects) {
      for (const student of project.students) {
        const result: AssignmentResult = {
          studentID: student.userID,
          studentName: `${student.firstName} ${student.lastName}`,
          projectName: project.name,
          outcome: 'assigned',
          message: 'Assigned successfully.',
        };
        try {
          await this.http.post<{ message: string }>(`${environment.apiURL}/api/assignEvalToProjects`, {
            evaluatorID: this.evaluatorID,
            evaluateeID: student.userID,
            templateID: template.templateID,
            projectID: project.id,
            evalCompleted: 0,
          }).toPromise();
        } catch (error) {
          if (error instanceof HttpErrorResponse && error.status === 409) {
            result.outcome = 'duplicate';
            result.message = 'Already assigned; no duplicate was created.';
          } else {
            result.outcome = 'failed';
            result.message = this.requestError(error, 'Unable to assign this evaluation.');
          }
        }
        results.push(result);
        this.completedAssignments++;
      }
    }

    this.summary = {
      formName: template.templateName,
      projectNames: projects.map((project) => project.name),
      studentCount,
      results,
      assigned: results.filter((result) => result.outcome === 'assigned').length,
      duplicates: results.filter((result) => result.outcome === 'duplicate').length,
      failed: results.filter((result) => result.outcome === 'failed').length,
    };
    this.isAssigning = false;
  }

  goBackToCoursePage(): void {
    this.router.navigate(['/course'], { state: { courseID: this.courseID } });
  }

  private requestError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Connection lost. The result could not be confirmed; check course evaluations before retrying.';
      }
      if (typeof error.error?.message === 'string') return error.error.message;
    }
    return fallback;
  }
}
