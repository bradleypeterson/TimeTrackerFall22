import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FeedbackComponent } from './feedback.component';

describe('FeedbackComponent announcements', () => {
  it('populates existing live regions and keeps success polite and errors assertive', fakeAsync(() => {
    TestBed.configureTestingModule({ imports: [FeedbackComponent] });
    const fixture = TestBed.createComponent(FeedbackComponent);
    fixture.detectChanges();
    const alert: HTMLElement = fixture.nativeElement.querySelector('[role="alert"]');
    const success: HTMLElement = fixture.nativeElement.querySelector('[role="status"]');
    expect(alert.textContent).toBe('');
    fixture.componentRef.setInput('success', 'Saved.');
    fixture.componentRef.setInput('error', 'A student could not be assigned.');
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBe(alert);
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBe(success);
    expect(alert.textContent).toBe('A student could not be assigned.');
    expect(success.textContent).toBe('Saved.');
    fixture.componentRef.setInput('success', '');
    fixture.componentRef.setInput('error', '');
    fixture.detectChanges();
    expect(alert.textContent).toBe('');
    expect(success.textContent).toBe('');
    fixture.destroy();
  }));
});
