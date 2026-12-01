import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { axeViolations } from '../../../../../../testing/axe';
import { fixtureText, highlightOf } from '../../../../../../testing/highlights-fixture';
import { provideHighlightsForTest } from '../../../../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { AiSettingsStore } from '../../../../ai/services/ai-settings.store';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { NOTEBOOK_TAB } from '../../models/notebook-tab.const';
import { NotebookService } from '../../services/notebook.service';
import { NotebookPanelComponent } from './notebook-panel.component';

const SOURCE = { title: 'Why links break', url: 'https://slowweb.blog/links' };

async function setup(aiOn = false) {
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsForTest({
        list: () => of({ items: [highlightOf(), highlightOf({ id: 'b' })] }),
      }),
      {
        provide: AiSettingsStore,
        useValue: {
          isOn: signal(aiOn),
          askOn: signal(aiOn),
          askAllowance: signal({ questionsLeft: 4, period: 'month', resetsOn: '2026-12-01' }),
          response: signal({ entitlements: { aiTier: 'free' } }),
          askAllowanceSeen: () => undefined,
          refresh: () => Promise.resolve(),
        },
      },
    ],
  });
  await loadEnglish();
  TestBed.inject(HighlightsStore).load('link-1', fixtureText());
  const fixture = TestBed.createComponent(NotebookPanelComponent);
  fixture.componentRef.setInput('source', SOURCE);
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  return { fixture, element, notebook: TestBed.inject(NotebookService) };
}

function tabs(element: HTMLElement): string[] {
  return [...element.querySelectorAll('[role="tab"]')].map((tab) =>
    [...tab.children].map((part) => part.textContent?.trim() ?? '').join(' '),
  );
}

describe('NotebookPanelComponent', () => {
  it('has the title, a close button and the Highlights and Digest tabs with the count', async () => {
    const { element, notebook, fixture } = await setup();
    expect(element.querySelector('h2')?.textContent).toContain('Notebook');
    expect(tabs(element)).toEqual(['Highlights 2', 'Digest']);
    notebook.open.set(true);
    element.querySelector<HTMLButtonElement>('[aria-label="Close Notebook"]')?.click();
    await fixture.whenStable();
    expect(notebook.open()).toBe(false);
    expect(await axeViolations(element)).toEqual([]);
  });

  it('shows the Ask tab only while AI is on', async () => {
    const off = await setup(false);
    expect(tabs(off.element)).not.toContain('Ask');
    TestBed.resetTestingModule();
    const on = await setup(true);
    expect(tabs(on.element)).toEqual(['Highlights 2', 'Digest', 'Ask']);
  });

  it('shows the Digest editor on its tab', async () => {
    const { element, notebook, fixture } = await setup(true);
    notebook.setTab(NOTEBOOK_TAB.Digest);
    await fixture.whenStable();
    expect(element.textContent).toContain('Draft with AI');
    expect(element.textContent).toContain('Add point');
    expect(element.textContent).toContain('Quotes from your highlights');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('shows the Ask composer with its name, the starters and the real allowance', async () => {
    const { element, notebook, fixture } = await setup(true);
    notebook.setTab(NOTEBOOK_TAB.Ask);
    await fixture.whenStable();
    expect(
      element.querySelector('textarea')?.getAttribute('aria-label') ?? element.textContent,
    ).toContain('Ask about this article');
    expect(element.textContent).toContain('Key points in 5 lines');
    expect(element.textContent).toContain('4 of 5 questions left this month');
    expect(await axeViolations(element)).toEqual([]);
  });

  it('has no head of its own inside a sheet', async () => {
    const { element, fixture } = await setup();
    fixture.componentRef.setInput('embedded', true);
    await fixture.whenStable();
    expect(element.querySelector('h2')).toBeNull();
  });
});
