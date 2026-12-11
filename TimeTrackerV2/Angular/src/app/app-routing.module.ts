import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { loginGuard, adminGuard, instructGuard, studentGuard } from './auth-guard.guard';
import { AdminEvalsComponent } from './admin-evals/admin-evals.component';
import { AssignEvalsComponent } from './assign-evals/assign-evals.component';
import { CourseComponent } from './course/course.component';
import { CoursesComponent } from './courses/courses.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { EvalComponent } from './eval/eval.component';
import { GroupComponent } from './group/group.component';
import { LoginComponent } from './login/login.component';
import { ManageEvalsComponent } from './manage-evals/manage-evals.component';
import { ProjectComponent } from './project/project.component';
import { RegisterComponent } from './register/register.component';
import { ResetpasswordComponent } from './resetpassword/resetpassword.component';
import { UserProfileComponent } from './user-profile/user-profile.component';
import { EditProfileComponent } from './edit-profile/edit-profile.component';
import { UserComponent } from './user/user.component';
import { UsersComponent } from './users/users.component';
import { ViewEvalComponent } from './view-eval/view-eval.component';
import { ViewEvalsComponent } from './view-evals/view-evals.component';
import { ViewReportComponent } from './view-report/view-report.component';
import { AddCoursesComponent } from './add-courses/add-courses.component';
import { CreateCourseComponent } from './create-course/create-course.component';
import { EditCourseComponent } from './edit-course/edit-course.component';
import { CreateProjectComponent } from './create-project/create-project.component';
import { EditProjectComponent } from './edit-project/edit-project.component';
import { AddStudentProjectComponent } from './add-student-project/add-student-project.component';
import { EditTimecardComponent } from './edit-timecard/edit-timecard.component';
import { InactiveCoursesComponent } from './inactive-courses/inactive-courses.component';
import { ReportIssueComponent } from './report-issue/report-issue.component'
import { ViewIssuesComponent } from './view-issues/view-issues.component'

const routes: Routes = [
  { path: '', title: 'Login | TimeTracker', component: LoginComponent },
  { path: 'admin-evals', title: 'All evaluations | TimeTracker', component: AdminEvalsComponent, canActivate: [loginGuard] },
  { path: 'assign-evals', title: 'Assign evaluations | TimeTracker', component: AssignEvalsComponent, canActivate: [instructGuard]},
  { path: 'course', title: 'Course | TimeTracker', component: CourseComponent, canActivate: [loginGuard] },
  { path: 'courses', title: 'Courses | TimeTracker', component: CoursesComponent, canActivate: [studentGuard] },
  { path: 'dashboard', title: 'Dashboard | TimeTracker', component: DashboardComponent, canActivate: [loginGuard] },
  { path: 'eval', title: 'Complete evaluation | TimeTracker', component: EvalComponent, canActivate: [loginGuard] },
  { path: 'group', title: 'Group | TimeTracker', component: GroupComponent, canActivate: [loginGuard] },
  { path: 'manage-evals', title: 'Manage evaluation forms | TimeTracker', component: ManageEvalsComponent, canActivate: [instructGuard]},
  { path: 'project', title: 'Project | TimeTracker', component: ProjectComponent, canActivate: [loginGuard]},
  { path: 'register', title: 'Register | TimeTracker', component: RegisterComponent },
  { path: 'profile', title: 'Profile | TimeTracker', component: UserProfileComponent, canActivate: [loginGuard]},
  { path: 'edit-profile', title: 'Edit profile | TimeTracker', component: EditProfileComponent, canActivate: [loginGuard]},
  { path: 'user', title: 'User | TimeTracker', component: UserComponent, canActivate: [loginGuard] },
  { path: 'users', title: 'Manage users | TimeTracker', component: UsersComponent, canActivate: [adminGuard] },
  { path: 'view-eval', title: 'Evaluation responses | TimeTracker', component: ViewEvalComponent, canActivate: [instructGuard] },
  { path: 'view-evals', title: 'Evaluation results | TimeTracker', component: ViewEvalsComponent, canActivate: [instructGuard] },
  { path: 'report', title: 'Detailed report | TimeTracker', component: ViewReportComponent, canActivate: [loginGuard] },
  { path: 'resetpassword', title: 'Reset password | TimeTracker', component: ResetpasswordComponent, canActivate: [loginGuard] },
  { path: 'add-courses', title: 'Add courses | TimeTracker', component: AddCoursesComponent, canActivate: [instructGuard] },
  { path: 'create-course', title: 'Create course | TimeTracker', component: CreateCourseComponent, canActivate: [instructGuard] },
  { path: 'edit-course', title: 'Edit course | TimeTracker', component: EditCourseComponent, canActivate: [instructGuard] },
  { path: 'create-project', title: 'Create project | TimeTracker', component: CreateProjectComponent, canActivate: [instructGuard] },
  { path: 'edit-project', title: 'Edit project | TimeTracker', component: EditProjectComponent, canActivate: [instructGuard] },
  { path: 'add-students-project', title: 'Manage project students | TimeTracker', component: AddStudentProjectComponent, canActivate: [instructGuard] },
  { path: 'edit-timecard', title: 'Edit timecard | TimeTracker', component: EditTimecardComponent, canActivate: [instructGuard] },
  { path: 'past-courses', title: 'Past courses | TimeTracker', component: InactiveCoursesComponent, canActivate: [instructGuard] },
  { path: 'report-issue', title: 'Report an issue | TimeTracker', component: ReportIssueComponent },
  { path: 'view-issues', title: 'Reported issues | TimeTracker', component: ViewIssuesComponent, canActivate: [adminGuard] }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})

export class AppRoutingModule { }
export const RoutingComponents = [
  DashboardComponent,
  AdminEvalsComponent,
  CourseComponent,
  CoursesComponent,
  EvalComponent,
  AssignEvalsComponent,
  GroupComponent,
  LoginComponent,
  ManageEvalsComponent,
  ProjectComponent,
  RegisterComponent,
  UserComponent,
  UsersComponent,
  ViewEvalComponent,
  ViewEvalsComponent,
  ResetpasswordComponent,
  AddCoursesComponent,
  CreateCourseComponent,
  CreateProjectComponent,
  AddStudentProjectComponent,
  ReportIssueComponent,
  ViewIssuesComponent
]
