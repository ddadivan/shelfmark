import axe from 'axe-core';
import { firstValueFrom } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { APP_LANG } from '../../core/i18n/models/app-lang.const';
import { AppTranslocoLoader } from '../../core/i18n/app-transloco.loader';
import { translocoConfig } from '../../core/i18n/transloco.config';
import PrivacyPage from './privacy.page';
import { PRIVACY_LINKS } from './models/privacy-links.const';

async function render(): Promise<HTMLElement> {
  await TestBed.configureTestingModule({
    imports: [PrivacyPage],
    providers: [
      provideRouter([]),
      provideTransloco({ config: translocoConfig, loader: AppTranslocoLoader }),
    ],
  }).compileComponents();
  await firstValueFrom(TestBed.inject(TranslocoService).load(APP_LANG.En));
  const fixture = TestBed.createComponent(PrivacyPage);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('PrivacyPage', () => {
  it('has one h1 followed by the section headings in order', async () => {
    const element = await render();

    expect(element.querySelectorAll('h1')).toHaveLength(1);
    expect(element.querySelector('h1')?.textContent).toBe('Privacy policy');
    const headings = [...element.querySelectorAll('h2')].map((h) => h.textContent);
    expect(headings).toEqual([
      'What we store',
      'Cookies and browser storage',
      "What we don't do",
      'Link previews',
      'Browser extension',
      'Other services',
      'Where it lives',
      'AI features',
      'How long we keep it',
      'Your control',
      'Security',
      'Children',
      'Changes to this policy',
      'Contact',
    ]);
  });

  it('shows the last updated date and renders no raw translation keys', async () => {
    const element = await render();

    expect(element.textContent).toContain('Last updated 19 November 2026');
    expect(element.textContent).not.toMatch(/\bprivacy\.[a-zA-Z.]+/);
  });

  it('says where the profile photo comes from and that the shelf numbers are not stored (#352)', async () => {
    const element = await render();

    expect(element.textContent).toContain('loaded directly from Google or GitHub');
    expect(element.textContent).toContain('No referrer is sent');
    expect(element.textContent).toContain('"Your shelf" numbers');
    expect(element.textContent).toContain('They are not stored and never shared.');
  });

  it('explains the activity date and the admin usage totals (#333)', async () => {
    const element = await render();

    expect(element.textContent).toContain('we record the day you last used the app');
    expect(element.textContent).toContain('Groups of fewer than three people are not shown');
    expect(element.textContent).toContain('When you delete your account, the date goes with it.');
  });

  it('has the AI section at #ai with the processor, the data sent and the placeholders (#389)', async () => {
    const element = await render();
    const heading = element.querySelector('h2#ai');
    const points = [
      ...(heading?.nextElementSibling?.nextElementSibling?.querySelectorAll('li') ?? []),
    ];

    expect(heading?.textContent).toBe('AI features');
    expect(points.map((point) => point.querySelector('b')?.textContent)).toEqual([
      'Who processes it:',
      'What is sent:',
      'How long it is kept:',
      'Search by meaning:',
      'Ask your shelf:',
      'What we count:',
      'Turning it off:',
    ]);
    expect(element.textContent).toContain(
      'AI is on by default for accounts that never turned it off',
    );
    expect(element.textContent).toContain('turn it off at any time in Settings › AI');
    expect(element.textContent).toContain('Anthropic PBC (USA), as our processor');
    expect(element.textContent).toContain('deletes the request within 30 days');
    expect(element.textContent).toContain('sent to Voyage AI, our second processor');
    expect(element.textContent).toContain('your search text is not stored');
    expect(element.textContent).toContain(
      'each finished question and answer is stored with your account',
    );
    expect(element.textContent).toContain('each deleted 30 days after its last question');
    expect(element.textContent).toContain('to train AI models');
  });

  it('gives the repository as the contact and shows no email address', async () => {
    const element = await render();

    expect(element.textContent).toContain('open an issue in the GitHub repository');
    expect(element.textContent).not.toMatch(/\S+@\S+\.\S+/);
    expect(element.querySelector(`a[href="${PRIVACY_LINKS.Repository}"]`)).not.toBeNull();
  });

  it('links home and to the external pages', async () => {
    const element = await render();

    expect(element.querySelector('a[aria-label="Shelfmark, home"]')?.getAttribute('href')).toBe(
      '/',
    );
    for (const href of Object.values(PRIVACY_LINKS)) {
      expect(element.querySelector(`a[href="${href}"]`)?.getAttribute('rel')).toBe(
        'noopener noreferrer',
      );
    }
  });

  it('has no axe violations', async () => {
    const element = await render();
    document.body.append(element);
    const results = await axe.run(element, { rules: { 'color-contrast': { enabled: false } } });
    element.remove();

    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
