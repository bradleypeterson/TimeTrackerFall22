import { Component, ElementRef, NgZone, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, switchMap, take, takeUntil, tap } from 'rxjs/operators';
import { Subject } from 'rxjs';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit, OnDestroy {
  userType!: string;
  instructor: boolean = false;
  student: boolean = false;
  admin: boolean = false;
  nullType: boolean = false;
  name: string = '';
  userID: string = '';
  isNavbarExpanded = false;
  openMenu: 'account' | 'course' | null = null;
  private destroyed = new Subject<void>();

  constructor (
    private router: Router,
    private zone: NgZone,
    private element: ElementRef<HTMLElement>,
  ) { }

  ngOnInit(): void {
    this.loadCurrentUser();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        tap(() => {
          this.loadCurrentUser();
          this.openMenu = null;
          this.isNavbarExpanded = false;
        }),
        switchMap(() => this.zone.onStable.pipe(take(1))),
        takeUntil(this.destroyed)
      )
      .subscribe(() => this.focusMain());
  }

  focusMain(): void {
    const main = this.element.nativeElement.querySelector<HTMLElement>('#main-content');
    const heading = main?.querySelector<HTMLElement>('h1, h2, h3');
    if (heading) heading.setAttribute('tabindex', '-1');
    (heading || main)?.focus();
  }

  closeNavigation(event: Event): void {
    if (!this.openMenu && !this.isNavbarExpanded) return;
    const menu = event.target instanceof Element ? event.target.closest('.nav-menu') : null;
    this.openMenu = null;
    if (menu) menu.querySelector<HTMLElement>('button')?.focus();
    else {
      this.isNavbarExpanded = false;
      this.element.nativeElement.querySelector<HTMLElement>('.navbar-toggler')?.focus();
    }
    event.preventDefault();
    event.stopPropagation();
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  loadCurrentUser(): void {
    const currentUser = localStorage.getItem('currentUser');
    const userData = currentUser ? JSON.parse(currentUser) : null;

    this.userType = userData?.type;
    this.userID = userData?.userID;
    this.instructor = false;
    this.student = false;
    this.admin = false;
    this.nullType = false;
    this.name = '';

    if (this.userType === 'admin') {
      this.admin = true;
      this.name = userData.firstName + ' ' + userData.lastName;
    }
    else if (this.userType === 'instructor') {
      this.instructor = true;
      this.name = userData.firstName + ' ' + userData.lastName;
    } else if (this.userType === 'student') {
      this.student = true;
      this.name = userData.firstName + ' ' + userData.lastName;
    } else {
      this.nullType = true;
    }
  }
  title = 'TimeTrackerV2';

  toggleMenu(menu: 'account' | 'course'): void {
    this.openMenu = this.openMenu === menu ? null : menu;
  }

  // Used for dropdown for View Profile and Logout
  onUserOptionChange(selectedOption: 'viewProfile' | '#') {
    this.openMenu = null;

    if (selectedOption === 'viewProfile') {
      this.ViewProfile();
    } else if (selectedOption === '#') {
      localStorage.removeItem('currentUser');
      this.router.navigate(['/']);
    }
  }
  
  ViewProfile() {
    let state = {userID: this.userID};
    // navigate to the component that is attached to the url inside the [] and pass some information to that page by using the code described here https://stackoverflow.com/a/54365098
    // this navigation method allows you to view someone else's profile and then instantly navigate to your profile by pressing the "Profile" link in the navigation bar.
    // however, the only issue with this implementation is that it replaces the other user profile from this history.  I.E. if you go back a page from viewing your profile, you are taken to the page that you were at before viewing the other user’s profile.
    this.router.navigateByUrl('/', {skipLocationChange: true}).then(() => this.router.navigate(['/profile'], { state }));
  }
}
