import { Component, ElementRef, OnInit } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { FormGroup, FormBuilder, FormControl } from '@angular/forms';
import { environment } from '../../environments/environment';
import { Router } from '@angular/router';

interface Question{
  questionID: number;
  questionText: string;
  questionType: string;
  templateID: number;
  evaluatorID: number;
  evalID: number;
  projectName: string;
}

interface PendingEvaluation {
  id: number;
  templateID: number;
  questions: Question[];
}

function containsMultipleForms(data: Question[] | Question[][]): data is Question[][] {
  return Array.isArray(data[0]);
}

@Component({
    selector: 'app-evals', templateUrl: './eval.component.html',
    styleUrls: ['./eval.component.css'],
    standalone: false
})

export class EvalComponent implements OnInit {
  eval: Question[] = [];
  evalForm: FormGroup;
  evalID : number = 0;
  public projectID: number;
  currentUser: any;
  evaluateeID: any;
  userName: string | undefined;
  // courseName: string | undefined;
  projectName: string | undefined;
  numQuestions: number = 0;
  pendingEvaluations: PendingEvaluation[] = [];
  selectedEvaluationID = 0;
  errorMessage = '';
  submitted = false;
  isSubmitting = false;

  constructor(private http: HttpClient, private formBuilder: FormBuilder, private router: Router,
    private element: ElementRef<HTMLElement>) {
    this.evalForm = this.formBuilder.group({});

    //console.log(`State received: ${JSON.stringify(this.router.getCurrentNavigation()?.extras.state)}`);
    this.projectID = this.router.getCurrentNavigation()?.extras.state?.projectID;
  }

  ngOnInit() {
    this.getCurrentUser();
    this.fetchEval(this.projectID);
    // this.evalForm = this.formBuilder.group({});
  }

  public pageTitle = 'TimeTrackerV2 | Eval'

  private getCurrentUser() {
    const currentUserData = localStorage.getItem('currentUser');
    if (currentUserData) {
      this.currentUser = JSON.parse(currentUserData);
      this.userName = this.currentUser.firstName + " " + this.currentUser.lastName;
      this.evaluateeID = this.currentUser.userID;

      console.log('Current UserID:', this.evaluateeID);
    } else {
      console.log('No current user found in local storage.');
    }
  }

  sortEval(data: Question[]) {
    this.numQuestions = data.length;
    const formControls: { [key: string]: FormControl } = {};

    this.projectName = data[0].projectName;
    this.evalID = data[0].evalID;
    this.eval = data.map((question: Question) => {
      // Use question IDs so these controls match the HTML fields
      formControls['response_' + question.questionID] = new FormControl('');
      return question;
    });
    this.evalForm = new FormGroup(formControls);
    this.errorMessage = '';
    this.submitted = false;
  }

  selectEvaluation(id: number): void {
    const evaluation = this.pendingEvaluations.find((item) => item.id === Number(id));
    if (!evaluation || this.isSubmitting) return;
    this.selectedEvaluationID = evaluation.id;
    this.sortEval(evaluation.questions);
  }

  fetchEval(projectID: number) {
    this.http
    .get<Question[] | Question[][]>(
      `${environment.apiURL}/api/getAssignedEvals/${this.evaluateeID}/${this.projectID}`,
      {
        headers: new HttpHeaders({
          'Access-Control-Allow-Headers': 'Content-Type',
        }),
      }
    )
    .subscribe({
      next: (data) => {
        if (data && Object.keys(data).length === 0) {
          // if there is not data go home
          this.router.navigate(['/dashboard']);
        } else {
          const groups = containsMultipleForms(data) ? data : [data];
          this.pendingEvaluations = groups.filter((questions) => questions.length > 0).map((questions) => ({
            id: questions[0].evalID,
            templateID: questions[0].templateID,
            questions,
          }));
          if (this.pendingEvaluations.length > 0) {
            this.selectEvaluation(this.pendingEvaluations[0].id);
          }
        }
      },
      error: (err) => {
        // Show a helpful message when the server provides no details
        this.ShowMessage(err.error?.message || 'Unable to load this evaluation.');
      },
    });
  }

  async evalCompleted(): Promise<void> {
    let completed = {
      evalID: this.evalID
    }

    await this.http.post(`${environment.apiURL}/api/evalCompleted`, completed, {
      headers: new HttpHeaders({
        'Access-Control-Allow-Headers': 'Content-Type',
      }),
    }).toPromise();
    await this.router.navigate(['/dashboard'], {
          state: { successMsg: 'Evaluation submitted.' },
        });
  }

  async SubmitResponses() {
    if (this.isSubmitting || !this.eval.length) return;
    this.submitted = true;
    this.errorMessage = '';
    // Do not save the evaluation until every question has an answer
    const unansweredQuestions = this.eval
      .map((question, index) => ({
        question,
        index,
        value: this.evalForm.get('response_' + question.questionID)?.value,
      }))
      .filter((entry) => entry.value === null || entry.value === '');

    if (unansweredQuestions.length > 0) {
      this.errorMessage = `Please answer question${unansweredQuestions.length === 1 ? '' : 's'} ${unansweredQuestions.map((entry) => entry.index + 1).join(', ')}.`;
      const question = unansweredQuestions[0].question;
      this.element.nativeElement.querySelector<HTMLElement>(
        question.questionType === '1-5 Rating' ? `#rating-${question.questionID}-1` : `#response-${question.questionID}`
      )?.focus();
      return;
    }

    this.isSubmitting = true;
    try {
      // Save every response before marking the evaluation as complete
      for (const question of this.eval) {
        const value = this.evalForm.get('response_' + question.questionID)?.value;
        await this.http.post<any>(`${environment.apiURL}/api/submitResponses`, {
          evalID: this.evalID,
          userID: this.currentUser.userID,
          questionID: question.questionID,
          rating: question.questionType === '1-5 Rating' ? Number(value) : null,
          response: question.questionType === 'Text Response' ? value : null,
        }).toPromise();
      }
      await this.evalCompleted();
    } catch (err: unknown) {
      this.ShowMessage(err instanceof HttpErrorResponse && err.error?.message
        ? err.error.message : 'Unable to save or complete the evaluation. Please try again.');
    } finally {
      this.isSubmitting = false;
    }
  }

  ShowMessage(message: string) {
    this.errorMessage = message;
  }
}
