import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';
import { ARTICLE_ASK_LIMIT, type AskAllowance } from '@shelfmark/contracts';
import { axeViolations } from '../../../../../../testing/axe';
import { provideHighlightsForTest } from '../../../../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { ArticleAskStore } from '../../../ask/services/article-ask.store';
import { NotebookAskComposerComponent } from './notebook-ask-composer.component';

async function setup(left = 4) {
  const allowance = signal<AskAllowance>({
    questionsLeft: left,
    period: 'month',
    resetsOn: '2026-12-01',
  });
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsForTest(undefined, { ask: { ask: () => NEVER } }),
      {
        provide: AiSettingsStore,
        useValue: {
          askAllowance: allowance,
          response: signal({ entitlements: { aiTier: 'free' } }),
          askAllowanceSeen: (value: AskAllowance) => allowance.set(value),
          refresh: () => Promise.resolve(),
        },
      },
    ],
  });
  await loadEnglish();
  const store = TestBed.inject(ArticleAskStore);
  store.bind('link-1');
  const fixture = TestBed.createComponent(NotebookAskComposerComponent);
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  const type = async (text: string) => {
    const area = element.querySelector('textarea') as HTMLTextAreaElement;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const send = () => element.querySelector<HTMLButtonElement>('button[type="submit"]');
  return { fixture, element, store, type, send, allowance };
}

describe('NotebookAskComposerComponent', () => {
  it('names the field, shows the real allowance and has no violations', async () => {
    const { element } = await setup();
    expect(
      element.querySelector('textarea')?.getAttribute('aria-label') ?? element.textContent,
    ).toContain('Ask about this article');
    expect(element.textContent).toContain('4 of 5 questions left this month');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('says why Send is off: too short, then too long, and sends in between', async () => {
    const { element, type, send } = await setup();
    await type('ab');
    expect(send()?.disabled).toBe(true);
    expect(element.textContent).toContain('at least 3 characters');
    await type('What is this about?');
    expect(send()?.disabled).toBe(false);
    await type('x'.repeat(ARTICLE_ASK_LIMIT.QuestionMax + 1));
    expect(send()?.disabled).toBe(true);
    expect(element.textContent).toContain(`under ${ARTICLE_ASK_LIMIT.QuestionMax} characters`);
  });

  it('keeps the field and Stop while the last answer streams, then the limit line replaces it', async () => {
    const { fixture, element, store, type, allowance } = await setup(1);
    await type('What is this about?');
    element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    expect(store.streaming()).toBe(true);
    allowance.set({ questionsLeft: 0, period: 'month', resetsOn: '2026-12-01' });
    await fixture.whenStable();
    expect(element.querySelector('textarea')).not.toBeNull();
    expect(element.textContent).toContain('Stop');
    store.stop();
    await fixture.whenStable();
    expect(element.querySelector('textarea')).toBeNull();
    expect(element.textContent).toContain('used this month');
  });
});
