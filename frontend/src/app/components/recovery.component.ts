import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  type OnDestroy,
} from '@angular/core';
import { PrimeApiService } from '../services/prime-api.service';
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
  loading = false;
  /** Códigos generados en esta pantalla cuando los del enrolamiento ya no están en memoria. */
  generated: string[] = [];
  private readonly api = inject(PrimeApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private copyTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  /** Los del enrolamiento si siguen en memoria; si no, los generados aquí. */
  get codes(): string[] {
    return this.recovery.length ? this.recovery : this.generated;
  }

  toggle(): void {
    if (this.open) {
      this.open = false;
      this.revealed = false;
    } else {
      this.confirming = true;
    }
  }

  async confirmReveal(): Promise<void> {
    this.confirming = false;
    this.open = true;
    this.revealed = true;
    this.notice = '';
    if (this.codes.length) return;
    this.loading = true;
    try {
      this.generated = (await this.api.regenerateRecovery()).recovery_codes;
    } catch (error) {
      this.notice =
        error instanceof Error ? error.message : 'No se pudieron generar los códigos.';
    } finally {
      this.loading = false;
      if (!this.destroyed) this.cdr.markForCheck();
    }
  }

  dismiss(): void {
    this.generated = [];
    this.open = false;
    this.revealed = false;
    this.dismissed.emit();
  }

  async copyRecovery(): Promise<void> {
    try {
      await copyText(this.codes.join('\n'));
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
    const text = this.codes.map((code, index) => `${index + 1}. ${code}`).join('\n') + '\n';
    downloadText(text, 'prime-codigos-recuperacion.txt');
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.copyTimer);
  }
}
