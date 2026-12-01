import { TestBed } from '@angular/core/testing';
import { axeViolations } from '../../../../../../testing/axe';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import type { ArticleAskEntry } from '../../../ask/models/article-ask-entry.interface';
import { NotebookAskEntryComponent } from './notebook-ask-entry.component';

const base: ArticleAskEntry = {
  id: 1,
  question: 'What is link rot?',
  quote: null,
  state: 'done',
  segments: [{ text: 'The page is gone ' }, { cite: 2 }, { text: '.' }],
  turn: { question: 'What is link rot?', answer: 'The page is gone [¶2].' },
  truncated: false,
  reason: null,
  allowance: null,
  counted: false,
};

async function setup(patch: Partial<ArticleAskEntry> = {}) {
  TestBed.configureTestingModule({ providers: [provideTranslocoForTest()] });
  await loadEnglish();
  const fixture = TestBed.createComponent(NotebookAskEntryComponent);
  fixture.componentRef.setInput('entry', { ...base, ...patch });
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  const emitted = { cited: [] as number[], retry: 0, copy: 0, add: 0, note: 0 };
  fixture.componentInstance.cited.subscribe((block) => emitted.cited.push(block));
  fixture.componentInstance.retry.subscribe(() => emitted.retry++);
  fixture.componentInstance.copyRequested.subscribe(() => emitted.copy++);
  fixture.componentInstance.digestRequested.subscribe(() => emitted.add++);
  fixture.componentInstance.noteRequested.subscribe(() => emitted.note++);
  return { element, emitted };
}

function button(element: HTMLElement, name: string | RegExp): HTMLButtonElement {
  const found = [...element.querySelectorAll('button')].find((b) =>
    name instanceof RegExp
      ? name.test(b.getAttribute('aria-label') ?? b.textContent ?? '')
      : (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(name),
  );
  if (!found) throw new Error(`No button ${String(name)}`);
  return found;
}

describe('NotebookAskEntryComponent', () => {
  it('shows the answer, a citation that names its paragraph and the three actions', async () => {
    const { element, emitted } = await setup();
    expect(element.textContent).toContain('The page is gone');
    button(element, 'Go to paragraph 2').click();
    button(element, 'Copy').click();
    button(element, 'Add to digest').click();
    button(element, 'Save as note').click();
    expect(emitted).toMatchObject({ cited: [2], copy: 1, add: 1, note: 1 });
    expect(await axeViolations(element)).toEqual([]);
  });

  it('has no actions while the answer streams', async () => {
    const { element } = await setup({ state: 'streaming', turn: null });
    expect(element.textContent).not.toContain('Save as note');
  });

  it('shows the "About" line of a selected passage', async () => {
    const { element } = await setup({ quote: { text: 'a few years', blockNumber: 1 } });
    expect(element.textContent).toContain('About: “a few years”');
  });

  it('words a failure without blame and offers Try again when it was not counted', async () => {
    const { element, emitted } = await setup({
      state: 'error',
      reason: 'unavailable',
      segments: [],
      turn: null,
    });
    expect(element.textContent).toContain('didn’t count toward your limit');
    button(element, 'Try again').click();
    expect(emitted.retry).toBe(1);
  });

  it('offers no retry for a counted error or a missing copy', async () => {
    const counted = await setup({
      state: 'error',
      reason: 'unavailable',
      counted: true,
      segments: [],
      turn: null,
    });
    expect(counted.element.textContent).toContain('Couldn’t get an answer right now.');
    expect(counted.element.textContent).not.toContain('Try again');
    TestBed.resetTestingModule();
    const noCopy = await setup({ state: 'error', reason: 'no-copy', segments: [], turn: null });
    expect(noCopy.element.textContent).toContain('no saved text');
    expect(noCopy.element.textContent).not.toContain('Try again');
  });

  it('shows the limit line with the reset date', async () => {
    const { element } = await setup({
      state: 'limit',
      reason: 'quota',
      segments: [],
      turn: null,
      allowance: { questionsLeft: 0, period: 'month', resetsOn: '2026-12-01' },
    });
    expect(element.textContent).toContain('used this month’s questions');
  });
});
