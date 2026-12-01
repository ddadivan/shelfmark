import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { fixtureText, highlightOf } from '../../../../../../testing/highlights-fixture';
import { provideHighlightsForTest } from '../../../../../../testing/highlights-providers';
import { loadEnglish, provideTranslocoForTest } from '../../../../../testing/transloco-testing';
import { HighlightsStore } from '../../../highlights/services/highlights.store';
import { NotebookService } from '../../services/notebook.service';
import { NotebookButtonComponent } from './notebook-button.component';

async function setup(count: number) {
  const items = Array.from({ length: count }, (_, index) => highlightOf({ id: `h${index}` }));
  TestBed.configureTestingModule({
    providers: [
      provideTranslocoForTest(),
      ...provideHighlightsForTest({ list: () => of({ items }) }),
    ],
  });
  await loadEnglish();
  TestBed.inject(HighlightsStore).load('link-1', fixtureText());
  const fixture = TestBed.createComponent(NotebookButtonComponent);
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  return { fixture, button: element.querySelector('button')!, element };
}

describe('NotebookButtonComponent', () => {
  it('is named Notebook without a count when there are no highlights', async () => {
    const { button, element } = await setup(0);
    expect(button.getAttribute('aria-label')).toBe('Notebook');
    expect(element.querySelector('.notebook-button__count')).toBeNull();
  });

  it('shows the count and names it in full', async () => {
    const { button, element } = await setup(3);
    expect(element.querySelector('.notebook-button__count')?.textContent).toBe('3');
    expect(button.getAttribute('aria-label')).toBe('Notebook, 3 highlights');
    TestBed.resetTestingModule();
    const one = await setup(1);
    expect(one.button.getAttribute('aria-label')).toBe('Notebook, 1 highlight');
  });

  it('toggles the Notebook', async () => {
    const { button, fixture } = await setup(1);
    const notebook = TestBed.inject(NotebookService);
    button.click();
    await fixture.whenStable();
    expect(notebook.open()).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(notebook.open()).toBe(false);
  });

  it('takes focus back when the Notebook was closed with its × button', async () => {
    const { button, fixture } = await setup(1);
    const notebook = TestBed.inject(NotebookService);
    notebook.show();
    notebook.close(true);
    await fixture.whenStable();
    expect(document.activeElement).toBe(button);
    expect(notebook.focusTarget()).toBeNull();
  });
});
