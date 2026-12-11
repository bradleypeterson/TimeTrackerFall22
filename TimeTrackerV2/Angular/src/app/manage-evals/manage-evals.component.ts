// manage-evals.compnents.ts
import { Component, ElementRef, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { environment } from '../../environments/environment';

interface EvalTemplate {
  templateID: string;
  templateName: string;
  isArchived: boolean | number;
}

interface Question {
  questionText: string;
  questionType: string;
  questionID: string;
  response: string | number;
}

interface UpdateQuestionPayload {
  questionText?: string;
  questionType?: string;
}

interface CreateTemplateResponse {
  templateId: string | number;
}

type NewFormStep = 'name' | 'questions';
type FormStatusFilter = 'all' | 'active' | 'archived';

@Component({
    selector: 'app-manage-evals',
    templateUrl: './manage-evals.component.html',
    styleUrls: ['./manage-evals.component.css'],
    standalone: false
})
export class ManageEvalsComponent implements OnInit {
  showModal: boolean = false;
  questionTypes: string[] = [];
  templates: EvalTemplate[] = [];
  selectedTemplateQuestions: Question[] = [];
  selectedTemplateId: string | null = null;
  selectedTemplateName = '';
  newTemplateName: string = '';
  renameTemplateName: string = '';
  templateToRename: EvalTemplate | null = null;
  showQuestionModal = false;
  showRenameModal = false;
  newQuestionText = '';
  newQuestionType = '';
  initialQuestionsState: Record<string, Question> = {};
  currentUser: any;
  evaluatorID: string = '';
  saveSuccessful: boolean = false;
  statusMessage = '';
  errorMessage = '';
  newFormStep: NewFormStep = 'name';
  newFormQuestionCount = 0;
  formSearch = '';
  formStatusFilter: FormStatusFilter = 'all';
  loadingTemplates = true;
  templateLoadError = '';
  isSaving = false;
  loadingQuestions = false;
  validationAttempted = false;
  private questionsRequest = 0;

  constructor(private http: HttpClient, private element: ElementRef<HTMLElement>) {}

  private focusInvalidField(): void {
    Promise.resolve().then(() => {
      this.element.nativeElement.querySelector<HTMLElement>(
        'dialog input[aria-invalid="true"], dialog select[aria-invalid="true"]'
      )?.focus();
    });
  }

  ngOnInit() {
    this.getCurrentUser();
    this.loadTemplates();
    // this.loadDefaultTemplate();
    this.LoadQuestionTypes();
  }

  private getCurrentUser() {
    const currentUserData = localStorage.getItem('currentUser');
    if (currentUserData) {
      this.currentUser = JSON.parse(currentUserData);
      this.evaluatorID = this.currentUser.userID;
      console.log('Current UserID:', this.evaluatorID);
    } else {
      console.log('No current user found in local storage.');
    }
  }

  loadTemplates() {
    this.loadingTemplates = true;
    this.templateLoadError = '';
    this.http
      .get<EvalTemplate[]>(
        `${environment.apiURL}/api/templates/${this.evaluatorID}`
        + '?includeArchived=true'
      )
      .subscribe(
        (data) => {
          this.templates = data.map((template) => ({
            ...template,
            templateID: String(template.templateID),
          }));
          this.loadingTemplates = false;
          console.log('Fetched Templates:', data);
        },
        (error) => {
          this.loadingTemplates = false;
          this.templateLoadError = error.error?.message || 'Unable to load evaluation forms.';
          console.error('Error fetching templates:', error);
        }
      );
  }

  get activeTemplates(): EvalTemplate[] {
    return this.templates.filter((template) => !template.isArchived);
  }

  get archivedTemplates(): EvalTemplate[] {
    return this.templates.filter((template) => !!template.isArchived);
  }

  get filteredTemplates(): EvalTemplate[] {
    const search = this.formSearch.trim().toLowerCase();
    return this.templates.filter((template) =>
      template.templateName.toLowerCase().includes(search) &&
      (this.formStatusFilter === 'all' ||
        (this.formStatusFilter === 'archived' ? !!template.isArchived : !template.isArchived))
    );
  }

  get filteredActiveTemplates(): EvalTemplate[] {
    return this.filteredTemplates.filter((template) => !template.isArchived);
  }

  get filteredArchivedTemplates(): EvalTemplate[] {
    return this.filteredTemplates.filter((template) => !!template.isArchived);
  }

  clearFormFilters(): void {
    this.formSearch = '';
    this.formStatusFilter = 'all';
  }

  LoadQuestionTypes() {
    this.http
      .get<string[]>(`${environment.apiURL}/api/questionTypes`)
      .subscribe(
        (data) => {
          this.questionTypes = data;
          console.log('Fetched question types:', data);
        },
        (error) => {
          this.errorMessage = error.error?.message || 'Unable to load question types.';
          console.error('Error fetching question types:', error);
        }
      );
  }

  selectTemplate(template: EvalTemplate) {
    if (this.isSaving || template.isArchived) return;
    this.selectedTemplateId = template.templateID;
    this.selectedTemplateName = template.templateName;
    this.selectedTemplateQuestions = [];
    this.initialQuestionsState = {};
    this.statusMessage = '';
    this.errorMessage = '';
    this.reloadQuestions();
  }

  storeInitialState(questions: Question[]) {
    this.initialQuestionsState = {};
    questions.forEach((question) => {
      this.initialQuestionsState[question.questionID] = { ...question };
    });
  }
  reloadQuestions() {
    const templateID = this.selectedTemplateId;
    if (templateID) {
      const request = ++this.questionsRequest;
      this.loadingQuestions = true;
      this.http
        .get<Question[]>(
          `${environment.apiURL}/api/questions/${templateID}`
        )
        .subscribe(
          (data) => {
            if (request !== this.questionsRequest || templateID !== this.selectedTemplateId) return;
            // Adding or deleting a question must not discard edits to the other questions.
            this.selectedTemplateQuestions = data.map((question) => {
              const edited = this.selectedTemplateQuestions.find((item) => item.questionID === question.questionID);
              const original = this.initialQuestionsState[question.questionID];
              return {
                ...question,
                questionText: edited && original && edited.questionText !== original.questionText
                  ? edited.questionText : question.questionText,
                questionType: edited && original && edited.questionType !== original.questionType
                  ? edited.questionType : question.questionType,
              };
            });
            this.storeInitialState(data);
            this.loadingQuestions = false;
            console.log('Fetched Questions:', data);
          },
          (error) => {
            if (request !== this.questionsRequest || templateID !== this.selectedTemplateId) return;
            this.loadingQuestions = false;
            this.errorMessage = error.error?.message || 'Unable to load evaluation questions.';
            console.error('Error fetching questions:', error);
          }
        );
    }
  }

  createTemplate() {
    if (this.isSaving) return;
    this.validationAttempted = true;
    if (!this.newTemplateName.trim()) {
      this.statusMessage = '';
      this.errorMessage = 'Evaluation form name is required.';
      this.focusInvalidField();
      return;
    }

    const newTemplate = { templateName: this.newTemplateName.trim() };
    this.isSaving = true;
    this.http
      .post<CreateTemplateResponse>(
        `${environment.apiURL}/api/addTemplate/${this.evaluatorID}`,
        newTemplate
      )
      .pipe(finalize(() => this.isSaving = false))
      .subscribe(
        (data) => {
          this.selectedTemplateId = String(data.templateId);
          this.selectedTemplateName = newTemplate.templateName;
          this.selectedTemplateQuestions = [];
          this.initialQuestionsState = {};
          this.loadingQuestions = false;
          this.newFormQuestionCount = 0;
          this.newFormStep = 'questions';
          this.validationAttempted = false;
          this.loadTemplates();
          this.errorMessage = '';
        },
        (error) => {
          this.statusMessage = '';
          this.errorMessage =
            error.error?.message || 'Unable to create the evaluation form. Please try again.';
          console.error('Error creating template:', error);
        }
      );
  }

  openNewFormWizard() {
    this.validationAttempted = false;
    this.newTemplateName = '';
    this.newQuestionText = '';
    this.newQuestionType = '';
    this.newFormQuestionCount = 0;
    this.newFormStep = 'name';
    this.statusMessage = '';
    this.errorMessage = '';
    this.showModal = true;
  }

  cancelNewFormWizard() {
    if (this.isSaving) return;
    if (this.newFormStep === 'questions') {
      if (!confirm('Close this form? The form and any added questions are already saved. Unsaved question text will be discarded. You can continue editing from Active Forms.')) return;
      this.statusMessage = 'The form and added questions remain in Active Forms.'
        + (this.newFormQuestionCount === 0 ? ' Add a question before assigning it.' : '');
    }
    this.showModal = false;
    this.errorMessage = '';
    this.newFormStep = 'name';
  }

  closeRenameModal(): void {
    if (this.isSaving) return;
    this.showRenameModal = false;
    this.errorMessage = '';
  }

  openQuestionModal(): void {
    this.validationAttempted = false;
    this.statusMessage = '';
    this.newQuestionText = '';
    this.newQuestionType = '';
    this.errorMessage = '';
    this.showQuestionModal = true;
  }

  closeQuestionModal(): void {
    if (this.isSaving) return;
    this.showQuestionModal = false;
    this.errorMessage = '';
  }

  finishNewForm() {
    if (this.isSaving) return;
    if (this.newFormQuestionCount === 0) {
      this.errorMessage = 'Add at least one question before saving the form.';
      return;
    }
    if (this.newQuestionText.trim() || this.newQuestionType) {
      this.errorMessage = 'This question has not been added. Choose Add Another Question, or clear its text and response type before saving the form.';
      this.element.nativeElement.querySelector<HTMLElement>('#new-form-question-text')?.focus();
      return;
    }

    this.showModal = false;
    this.newTemplateName = '';
    this.newQuestionText = '';
    this.newQuestionType = '';
    this.newFormStep = 'name';
    this.statusMessage =
      'Evaluation form saved. Open an active course and choose Assign Evals to assign it to students.';
    this.errorMessage = '';
  }

  openRenameModal(template: EvalTemplate) {
    this.validationAttempted = false;
    this.statusMessage = '';
    this.errorMessage = '';
    this.templateToRename = template;
    this.renameTemplateName = template.templateName;
    this.showRenameModal = true;
  }

  renameTemplate() {
    if (this.isSaving) return;
    this.validationAttempted = true;
    if (!this.templateToRename || !this.renameTemplateName.trim()) {
      this.statusMessage = '';
      this.errorMessage = 'Evaluation form name is required.';
      this.focusInvalidField();
      return;
    }

    this.isSaving = true;
    const renamedTemplateID = this.templateToRename.templateID;
    const renamedTemplateName = this.renameTemplateName.trim();
    this.http
      .put(
        `${environment.apiURL}/api/templates/${this.templateToRename.templateID}`,
        {
          evaluatorID: this.evaluatorID,
          templateName: renamedTemplateName,
        }
      )
      .pipe(finalize(() => this.isSaving = false))
      .subscribe(
        () => {
          if (this.selectedTemplateId === renamedTemplateID) this.selectedTemplateName = renamedTemplateName;
          this.loadTemplates();
          this.statusMessage = 'Evaluation form renamed.';
          this.errorMessage = '';
          this.showRenameModal = false;
          this.templateToRename = null;
          this.renameTemplateName = '';
        },
        (error) => {
          this.statusMessage = '';
          this.errorMessage =
            error.error?.message || 'Unable to rename the evaluation form.';
        }
      );
  }

  archiveTemplate(template: EvalTemplate) {
      if (this.isSaving) return;
      if (!confirm(`Archive "${template.templateName}"? It will remain available for history but cannot be assigned again.`)) {
        return;
      }

      this.isSaving = true;
      this.http
        .post(
          `${environment.apiURL}/api/templates/${template.templateID}/archive`,
          { evaluatorID: this.evaluatorID }
        )
        .pipe(finalize(() => this.isSaving = false)).subscribe(
          () => {
            if (this.selectedTemplateId === template.templateID) {
              this.selectedTemplateId = null;
              this.selectedTemplateName = '';
              this.selectedTemplateQuestions = [];
              this.initialQuestionsState = {};
              this.loadingQuestions = false;
            }
            this.loadTemplates();
            this.statusMessage = 'Evaluation form archived.';
          },
          (error) => {
            alert(error.error?.message || 'Unable to archive the evaluation form.');
          }
        );
  }

  addQuestion() {
    if (this.isSaving || this.loadingQuestions) return;
    this.validationAttempted = true;
    if (!this.selectedTemplateId) {
      alert('Please select a template first.');
      return;
    }

    const questionText = this.newQuestionText.trim();
    if (!questionText || !this.newQuestionType) {
      this.errorMessage = 'Both question text and type are required.';
      this.focusInvalidField();
      return;
    }

    const payload = {
      questionText,
      questionType: this.newQuestionType,
      templateID: this.selectedTemplateId,
    };

    this.statusMessage = '';
    this.errorMessage = '';
    this.isSaving = true;
    this.http.post(`${environment.apiURL}/api/AddQuestion`, payload)
      .pipe(finalize(() => this.isSaving = false)).subscribe(
      () => {
        this.validationAttempted = false;
        this.reloadQuestions();
        this.showQuestionModal = false;
        this.newQuestionText = '';
        this.newQuestionType = '';
        if (this.newFormStep === 'questions') {
          this.newFormQuestionCount++;
          this.statusMessage =
            'Question added. Add another question or save the form.';
        } else {
          this.statusMessage = '1 question added successfully.';
        }
        this.errorMessage = '';
      },
      (error) => {
        this.errorMessage = error.error?.message || 'Unable to add the question. Please try again.';
        this.statusMessage = '';
        console.error('Error adding question:', error);
      }
    );
  }

  deleteQuestion(questionID: string) {
    if (this.isSaving || this.loadingQuestions) return;
    this.statusMessage = '';
    this.errorMessage = '';
    console.log('questionID', questionID);

    this.isSaving = true;
    this.http
      .delete(`${environment.apiURL}/api/deleteQuestion/${questionID}`)
      .pipe(finalize(() => this.isSaving = false)).subscribe(
        () => {
          this.reloadQuestions();
          this.statusMessage = '1 question deleted successfully.';
          this.errorMessage = '';
        },
        (error) => {
          this.errorMessage = error.error?.message || 'Unable to delete the question. Please try again.';
          this.statusMessage = '';
          console.error('Error deleting question:', error);
        }
      );
  }

  submitAllUpdates() {
    if (this.isSaving || this.loadingQuestions) return;
    const updates = this.selectedTemplateQuestions
      .map((question) => {
        const originalQuestion =
          this.initialQuestionsState[question.questionID];
        const payload: UpdateQuestionPayload = {
          questionText: question.questionText,
          questionType: question.questionType,
        };

        if (
          originalQuestion.questionText !== payload.questionText ||
          originalQuestion.questionType !== payload.questionType
        ) {
          return { id: question.questionID, payload };
        }
        return null;
      })
      .filter(Boolean);

    if (updates.length === 0) {
      this.statusMessage = 'There are no question changes to save.';
      this.errorMessage = '';
      return;
    }
    const updateRequests = updates.map((update) =>
      this.http.put(
        `${environment.apiURL}/api/updateQuestion/${update?.id}`,
        update?.payload
      )
    );

    this.statusMessage = '';
    this.errorMessage = '';
    this.isSaving = true;
    forkJoin(updateRequests).pipe(finalize(() => this.isSaving = false)).subscribe(
      () => {
        this.reloadQuestions();
        this.statusMessage = 'Question changes saved successfully.';
        this.errorMessage = '';
        this.saveSuccessful = true; // Show success message
        setTimeout(() => {
          this.saveSuccessful = false;
        }, 3000);
      },
      (error) => {
        this.errorMessage = error.error?.message || 'Unable to save question changes. Please try again.';
        this.statusMessage = '';
        console.error('Error updating questions:', error);
      }
    );
  }
}
