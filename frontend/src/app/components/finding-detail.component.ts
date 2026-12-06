import {
  Component,
  EventEmitter,
  Input,
  Output,
  type OnChanges,
  type SimpleChanges,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import {
  canWrite,
  type Evidence,
  type Finding,
  type FindingHistory,
  type User,
} from '../models/prime';
import { ctiStatus, date } from '../utils/format';

/** Extensiones de evidencia aceptadas; el backend además comprueba el contenido real del archivo. */
export const EVIDENCE_EXTENSIONS = ['txt', 'json', 'png', 'pdf'] as const;
export const EVIDENCE_MAX_BYTES = 2 * 1024 * 1024;

/** Devuelve el motivo de rechazo, o '' si el archivo puede subirse. */
export function evidenceProblem(file: File): string {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!(EVIDENCE_EXTENSIONS as readonly string[]).includes(extension)) {
    return `«${file.name}» no es válido. Solo se aceptan archivos TXT, JSON, PNG o PDF.`;
  }
  if (file.size === 0) return `«${file.name}» está vacío.`;
  if (file.size > EVIDENCE_MAX_BYTES) return `«${file.name}» supera el máximo de 2 MB.`;
  return '';
}

@Component({
  selector: 'prime-finding-detail',
  standalone: true,
  imports: [FormsModule, ConfirmDialogComponent],
  templateUrl: './finding-detail.component.html',
})
export class FindingDetailComponent implements OnChanges {
  @Input({ required: true }) finding!: Finding;
  @Input({ required: true }) user!: User;
  @Input() history: FindingHistory | null = null;
  @Input() busy = false;
  @Output() closed = new EventEmitter<void>();
  @Output() ctiRequested = new EventEmitter<void>();
  @Output() treatmentProposed = new EventEmitter<string>();
  /** true mientras el archivo de evidencia se sube y se calcula su huella. */
  @Input() uploading = false;
  @Output() evidenceAttached = new EventEmitter<File>();
  @Output() evidenceDeleted = new EventEmitter<Evidence>();
  @Output() reviewSubmitted = new EventEmitter<string>();

  treatment = '';
  reviewNote = '';
  /** Evidencia esperando confirmación para eliminarse. */
  pendingDelete: Evidence | null = null;
  dragging = false;
  evidenceError = '';
  private dragDepth = 0;
  readonly ctiStatus = ctiStatus;
  readonly date = date;

  get canWrite(): boolean {
    return canWrite(this.user);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['finding'];
    if (change && change.previousValue?.id !== this.finding.id) {
      this.treatment = this.finding.treatment ?? '';
      this.reviewNote = '';
      this.evidenceError = '';
    }
  }

  confirmDelete(): void {
    const evidence = this.pendingDelete;
    this.pendingDelete = null;
    if (evidence) this.evidenceDeleted.emit(evidence);
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.submitEvidence(input.files);
    input.value = '';
  }

  onDragEnter(event: DragEvent): void {
    event.preventDefault();
    if (this.uploading || this.busy) return;
    this.dragDepth++;
    this.dragging = true;
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = this.uploading || this.busy ? 'none' : 'copy';
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.dragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragDepth = 0;
    this.dragging = false;
    if (this.uploading || this.busy) return;
    this.submitEvidence(event.dataTransfer?.files ?? null);
  }

  private submitEvidence(files: FileList | null): void {
    if (!files?.length) return;
    if (files.length > 1) {
      this.evidenceError = 'Suelta un solo archivo a la vez.';
      return;
    }
    const file = files[0];
    const problem = evidenceProblem(file);
    if (problem) {
      this.evidenceError = problem;
      return;
    }
    this.evidenceError = '';
    this.evidenceAttached.emit(file);
  }
}
