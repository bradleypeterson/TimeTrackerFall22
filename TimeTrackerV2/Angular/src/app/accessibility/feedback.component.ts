import { Component, Input, OnChanges, OnDestroy } from '@angular/core';

@Component({
  selector: 'app-feedback',
  standalone: true,
  template: `
    <div role="status" aria-atomic="true"
      [class.alert]="!!successText" [class.alert-success]="!!successText">{{ successText }}</div>
    <div role="status" aria-atomic="true"
      [class.alert]="!!infoText" [class.alert-info]="!!infoText">{{ infoText }}</div>
    <div role="alert" aria-atomic="true" [id]="errorId"
      [class.alert]="!!errorText" [class.alert-danger]="!!errorText">{{ errorText }}</div>
  `,
})
export class FeedbackComponent implements OnChanges, OnDestroy {
  @Input() success = '';
  @Input() error = '';
  @Input() info = '';
  @Input() errorId: string | null = null;
  successText = '';
  errorText = '';
  infoText = '';
  private update?: ReturnType<typeof setTimeout>;

  ngOnChanges(): void {
    clearTimeout(this.update);
    this.successText = '';
    this.errorText = '';
    this.infoText = '';
    if (!this.success && !this.error && !this.info) return;
    // Populate already-mounted live regions, including feedback passed through navigation.
    this.update = setTimeout(() => {
      this.successText = this.success;
      this.errorText = this.error;
      this.infoText = this.info;
    }, 0);
  }

  ngOnDestroy(): void {
    clearTimeout(this.update);
  }
}
