import { CommonModule } from '@angular/common';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { ResetpasswordComponent } from './resetpassword.component';
import { FeedbackComponent } from '../accessibility/feedback.component';
import { environment } from '../../environments/environment';

describe('ResetpasswordComponent accessible submission', () => {
  let fixture: ComponentFixture<ResetpasswordComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ResetpasswordComponent],
      imports: [CommonModule, ReactiveFormsModule, HttpClientTestingModule, RouterTestingModule, FeedbackComponent],
    }).compileComponents();
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
    fixture = TestBed.createComponent(ResetpasswordComponent);
    fixture.componentInstance.userID = 3;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
  });

  it('focuses and describes the missing password without submitting', fakeAsync(() => {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('exampleInputPassword1');
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#reset-password-errors').textContent).toContain('not been supplied');
    http.expectNone(`${environment.apiURL}/api/resetPassword/3`);
  }));

  it('focuses a mismatched confirmation and submits a corrected password', fakeAsync(() => {
    const component = fixture.componentInstance;
    component.resetForm.setValue({ newPswd: 'Example-password-123', confirm: 'Does-not-match' });
    component.onSubmit();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('exampleInputPassword2');
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
    component.resetForm.controls.confirm.setValue('Example-password-123');
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne(`${environment.apiURL}/api/resetPassword/3`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.password).not.toBe('Example-password-123');
    spyOn(window, 'alert');
    request.flush({ message: 'Password updated.' });
    expect(navigate).toHaveBeenCalledWith(['/profile'], { state: { userID: 3 } });
    tick();
  }));

  it('does not submit when Cancel is clicked', () => {
    fixture.componentInstance.resetForm.setValue({ newPswd: 'Example-password-123', confirm: 'Example-password-123' });
    fixture.nativeElement.querySelector('button.btn-danger').click();
    expect(navigate).toHaveBeenCalledWith(['/profile'], { state: { userID: 3 } });
    http.expectNone(`${environment.apiURL}/api/resetPassword/3`);
  });
});
