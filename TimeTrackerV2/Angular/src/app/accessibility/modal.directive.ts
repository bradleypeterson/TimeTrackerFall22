import { AfterViewInit, Directive, ElementRef, Input, OnChanges, OnDestroy } from '@angular/core';

@Directive({
  selector: 'dialog[appModal]',
  standalone: true,
})
export class ModalDirective implements AfterViewInit, OnChanges, OnDestroy {
  @Input() appModal = '';
  private trigger: HTMLElement | null = null;
  private ready = false;
  private destroyed = false;
  private focusTask?: ReturnType<typeof setTimeout>;

  constructor(private element: ElementRef<HTMLDialogElement>) {}

  ngAfterViewInit(): void {
    this.trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.element.nativeElement.showModal();
    this.ready = true;
    this.focusContent();
  }

  ngOnChanges(): void {
    if (this.ready) this.focusContent();
  }

  private focusContent(): void {
    clearTimeout(this.focusTask);
    this.focusTask = setTimeout(() => {
      if (this.destroyed) return;
      const dialog = this.element.nativeElement;
      const target = dialog.querySelector<HTMLElement>('[autofocus]:not(:disabled)')
        || dialog.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)');
      (target || dialog).focus();
    }, 0);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.focusTask);
    this.element.nativeElement.close();
    if (this.trigger?.isConnected && !this.trigger.matches(':disabled')) {
      this.trigger.focus();
    } else {
      document.getElementById('main-content')?.focus();
    }
  }
}
