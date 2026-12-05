import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  type OnDestroy,
} from '@angular/core';
import { copyText, downloadText } from '../utils/clipboard';
import { HlmButton } from '../ui/button';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';

@Component({
  selector: 'prime-recovery',
  standalone: true,
  imports: [HlmButton, ConfirmDialogComponent],
  templateUrl: './recovery.component.html',
})
export class RecoveryComponent implements OnDestroy {
  @Input() recovery: string[] = [];
  @Output() dismissed = new EventEmitter<void>();
  copied = false;
  notice = '';
  open = false;
  confirming = false;
  revealed = false;
  private readonly cdr = inject(ChangeDetectorRef);
  private copyTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  toggle(): void {
    if (this.open) {
      this.open = false;
      this.revealed = false;
    } else {
      this.confirming = true;
    }
  }

  confirmReveal(): void {
    this.confirming = false;
    this.open = true;
    this.revealed = true;
  }

  async copyRecovery(): Promise<void> {
    try {
      await copyText(this.recovery.join('\n'));
      if (this.destroyed) return;
      this.copied = true;
      this.notice = '';
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => {
        this.copied = false;
        this.cdr.markForCheck();
      }, 2000);
    } catch {
      this.notice = 'No se pudo copiar. Descarga el archivo o copia los códigos a mano.';
    } finally {
      if (!this.destroyed) this.cdr.markForCheck();
    }
  }

  downloadRecovery(): void {
    const text = this.recovery.map((code, index) => `${index + 1}. ${code}`).join('\n') + '\n';
    downloadText(text, 'prime-codigos-recuperacion.txt');
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.copyTimer);
  }
}
