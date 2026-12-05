import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrimeApp } from '../src/app/app.component';

const user = { name: 'Analista', email: 'analista@prime.test', role: 'analista' };
const finding = {
  id: 1,
  reference: 'TEST-01',
  cve: null,
  asset: 'HOST-DEMO',
  zone: 'Laboratorio',
  product: 'Servicio sintético',
  product_version: '1.0',
  status: 'abierto',
  treatment: null,
  input: {
    cvss: 5,
    cvss_version: '4.0',
    justification: 'Caso de prueba',
    cvss_vector: 'CVSS:4.0',
    damage: 5,
    exploitability: 5,
    reproducibility: 5,
    affected_users: 5,
    discoverability: 5,
  },
  calculation: {
    version: 'PRIME-1.0',
    display_score: '5.00',
    dread: 5,
    base: 5,
    priority: 'Medio',
    severity: 'Medio',
    provisional: false,
    kev_urgent: false,
  },
  cti: {
    queried_at: '2026-10-03T12:00:00Z',
    epss: { status: 'not_applicable', value: null },
    kev: { status: 'not_applicable', value: null },
  },
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

function startApp() {
  const fixture = TestBed.createComponent(PrimeApp);
  fixture.detectChanges();
  return fixture;
}

async function settle(fixture: ComponentFixture<PrimeApp>): Promise<void> {
  await vi.waitFor(() => expect(fixture.componentInstance.busy).toBe(false));
  await fixture.whenStable();
}

beforeEach(() => {
  TestBed.configureTestingModule({
    imports: [PrimeApp],
    providers: [provideZonelessChangeDetection()],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Component integration', () => {
  it('renders login and enrollment, submits credentials and enters the workspace after MFA', async () => {
    const fetch = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/session') return json({ csrf: 'initial', user: null });
      if (path === '/api/auth/login')
        return json({ csrf: 'challenge', enrollment: true, secret: 'TEST-SECRET' });
      if (path === '/api/auth/mfa')
        return json({ csrf: 'verified', user, recovery_codes: ['recovery-one', 'recovery-two'] });
      if (path === '/api/findings') return json({ findings: [], policy: 'test-policy' });
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetch);
    const fixture = startApp();
    await settle(fixture);
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Bienvenido a PRIME');

    function fill(name: string, value: string) {
      const field = root.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    fill('email', user.email);
    fill('password', 'test-password');
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle(fixture);
    expect(root.textContent).toContain('TEST-SECRET');
    expect(
      JSON.parse(fetch.mock.calls.find(([path]) => path === '/api/auth/login')![1]!.body as string),
    ).toEqual({ email: user.email, password: 'test-password' });
    fill('code', '123456');
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle(fixture);
    expect(root.textContent).toContain('Hallazgos y prioridades');
    expect(root.textContent).not.toContain('recovery-one');
    const button = (label: string, scope: ParentNode = root) =>
      [...scope.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!;
    button('Mostrar códigos').click();
    await settle(fixture);
    await vi.waitFor(() => expect(document.body.textContent).toContain('¿Mostrar los códigos'));
    expect(root.textContent).not.toContain('recovery-one');
    button('Sí, mostrar', document.body).click();
    await settle(fixture);
    expect(root.textContent).toContain('recovery-one');
    button('Ya los guardé').click();
    await settle(fixture);
    expect(root.textContent).not.toContain('recovery-one');
    expect(fixture.componentInstance.recovery).toEqual([]);
  });

  it('filters findings, opens the detail and sends a treatment proposal through component outputs', async () => {
    const fetch = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/session') return json({ csrf: 'session', user });
      if (path === '/api/findings') return json({ findings: [finding], policy: 'test-policy' });
      if (path === '/api/findings/1/history') return json({ revisions: [], evidence: [] });
      if (path === '/api/findings/1/propose') {
        expect(JSON.parse(options?.body as string)).toEqual({ treatment: 'Propuesta de prueba' });
        return json({ status: 'propuesto' });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetch);
    const fixture = startApp();
    await settle(fixture);
    const root: HTMLElement = fixture.nativeElement;
    const search = root.querySelector<HTMLInputElement>('[aria-label="Buscar hallazgo"]')!;
    search.value = 'no-match';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(fixture);
    expect(root.textContent).toContain('Sin coincidencias');
    search.value = 'host-demo';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(fixture);
    root.querySelector<HTMLButtonElement>('.detail-button')!.click();
    await settle(fixture);
    expect(root.textContent).toContain('Contexto y fundamento');
    expect(root.textContent).toContain('PRIME-1.0');
    expect(root.textContent).toContain('EPSS no modifica el IRC.');
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = 'Propuesta de prueba';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    await settle(fixture);
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Registrar propuesta'))!
      .click();
    await settle(fixture);
    expect(fetch.mock.calls.some(([path]) => path === '/api/findings/1/propose')).toBe(true);
    expect(root.textContent).toContain('Propuesta registrada.');
  });

  it('clears private state and returns to login when a request reports an expired session', async () => {
    const fetch = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/session') return json({ csrf: 'session', user });
      if (path === '/api/findings') return json({ findings: [finding], policy: 'test-policy' });
      return json({ message: 'Inicie sesión y valide MFA.' }, 401);
    });
    vi.stubGlobal('fetch', fetch);
    const fixture = startApp();
    await settle(fixture);
    fixture.nativeElement.querySelector('.detail-button').click();
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Bienvenido a PRIME');
    expect(fixture.componentInstance.findings).toEqual([]);
    expect(fixture.componentInstance.selected).toBeNull();
  });

  it('renders administrator activity with the existing audit payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, options?: RequestInit) => {
        if (path === '/api/session')
          return json({ csrf: 'session', user: { ...user, role: 'administrador' } });
        if (path === '/api/findings') return json({ findings: [], policy: 'test-policy' });
        if (path === '/api/audit')
          return json({
            events: [
              {
                id: 1,
                user_id: 1,
                event: 'csv_imported',
                details: '{"count":1}',
                created_at: '2026-10-03T12:00:00Z',
              },
            ],
          });
        throw new Error(`Unexpected request: ${path}`);
      }),
    );
    const fixture = startApp();
    await settle(fixture);
    fixture.nativeElement.querySelector('[aria-label="Actividad"]').click();
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('csv_imported');
    expect(fixture.nativeElement.textContent).toContain('Registro de actividad');
  });

  it('shows a QR code for TOTP enrollment next to the manual key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/session') return json({ csrf: 'initial', user: null });
        if (path === '/api/auth/login')
          return json({
            csrf: 'challenge',
            enrollment: true,
            secret: 'TEST-SECRET',
            otpauth: 'otpauth://totp/PRIME:a%40prime.test?secret=TEST-SECRET&issuer=PRIME',
          });
        throw new Error(`Unexpected request: ${path}`);
      }),
    );
    const fixture = startApp();
    await settle(fixture);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLInputElement>('input[name="email"]')!.value = user.email;
    root.querySelector<HTMLInputElement>('input[name="email"]')!.dispatchEvent(new Event('input'));
    root.querySelector<HTMLInputElement>('input[name="password"]')!.value = 'x';
    root
      .querySelector<HTMLInputElement>('input[name="password"]')!
      .dispatchEvent(new Event('input'));
    root
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle(fixture);
    await vi.waitFor(() => {
      expect(root.querySelector<HTMLImageElement>('.enrollment img')?.src).toMatch(
        /^data:image\/png/,
      );
    });
    expect(root.querySelector('.enrollment details')!.textContent).toContain('TEST-SECRET');
  });

  it('collapses the sidebar to icons, remembers it and expands again', async () => {
    localStorage.removeItem('prime.sidebar');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/session') return json({ csrf: 'session', user });
        if (path === '/api/findings') return json({ findings: [], policy: 'test-policy' });
        throw new Error(`Unexpected request: ${path}`);
      }),
    );
    const fixture = startApp();
    await settle(fixture);
    const host: HTMLElement = fixture.nativeElement;
    const toggle = () => host.querySelector<HTMLButtonElement>('.rail-toggle')!;
    expect(host.classList.contains('rail')).toBe(false);
    expect(toggle().getAttribute('aria-label')).toBe('Contraer menú lateral');
    toggle().click();
    fixture.detectChanges();
    expect(host.classList.contains('rail')).toBe(true);
    expect(toggle().getAttribute('aria-label')).toBe('Expandir menú lateral');
    expect(localStorage.getItem('prime.sidebar')).toBe('1');
    toggle().click();
    fixture.detectChanges();
    expect(host.classList.contains('rail')).toBe(false);
    expect(localStorage.getItem('prime.sidebar')).toBe('0');
  });

  it('asks for confirmation before logging out', async () => {
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/session') return json({ csrf: 'session', user });
      if (path === '/api/findings') return json({ findings: [], policy: 'test-policy' });
      if (path === '/api/auth/logout') return json({});
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetch);
    const fixture = startApp();
    await settle(fixture);
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button.logout')!.click();
    await settle(fixture);
    await vi.waitFor(() => expect(document.body.textContent).toContain('¿Cerrar sesión?'));
    expect(fetch.mock.calls.some(([path]) => path === '/api/auth/logout')).toBe(false);
    const confirm = [...document.body.querySelectorAll('[role="alertdialog"] button')].find((b) =>
      b.textContent?.includes('Cerrar sesión'),
    ) as HTMLButtonElement;
    confirm.click();
    await settle(fixture);
    expect(fetch.mock.calls.some(([path]) => path === '/api/auth/logout')).toBe(true);
    expect(root.textContent).toContain('Bienvenido a PRIME');
  });
});
