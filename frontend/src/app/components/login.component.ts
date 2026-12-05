import { Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import QRCode from 'qrcode';
import { LogoComponent } from '../ui/logo.component';
import { FormsModule } from '@angular/forms';
import type { Credentials, MfaChallenge } from '../models/prime';

@Component({
  selector: 'prime-login',
  standalone: true,
  imports: [FormsModule, LogoComponent],
  templateUrl: './login.component.html',
})
export class LoginComponent implements OnChanges {
  @Input() mfa: MfaChallenge | null = null;
  @Input() error = '';
  @Input() busy = false;
  @Output() loginSubmitted = new EventEmitter<Credentials>();
  @Output() codeSubmitted = new EventEmitter<string>();

  email = '';
  password = '';
  code = '';
  readonly qr = signal('');

  ngOnChanges(): void {
    this.qr.set('');
    const uri = this.mfa?.enrollment ? this.mfa.otpauth : undefined;
    if (uri) {
      QRCode.toDataURL(uri, { width: 192, margin: 1 }).then((url) => this.qr.set(url));
    }
  }

  submitLogin(): void {
    this.loginSubmitted.emit({ email: this.email, password: this.password });
    this.password = '';
  }

  submitCode(): void {
    this.codeSubmitted.emit(this.code);
    this.code = '';
  }
}
