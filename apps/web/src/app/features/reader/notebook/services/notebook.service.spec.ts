import { TestBed } from '@angular/core/testing';
import { NOTEBOOK_TAB } from '../models/notebook-tab.const';
import { NotebookService } from './notebook.service';

describe('NotebookService', () => {
  function create(): NotebookService {
    TestBed.configureTestingModule({ providers: [NotebookService] });
    return TestBed.inject(NotebookService);
  }

  it('opens the Ask tab with focus in the question field, and closes it again', () => {
    const notebook = create();
    expect(notebook.askActive()).toBe(false);

    notebook.toggleAsk();
    expect(notebook.open()).toBe(true);
    expect(notebook.tab()).toBe(NOTEBOOK_TAB.Ask);
    expect(notebook.focusTarget()).toBe('composer');
    expect(notebook.askActive()).toBe(true);

    notebook.toggleAsk();
    expect(notebook.open()).toBe(false);
    expect(notebook.askActive()).toBe(false);
    expect(notebook.focusTarget()).toBe('button');
  });

  it('is not Ask while the Notebook shows another tab', () => {
    const notebook = create();
    notebook.show(NOTEBOOK_TAB.Highlights);
    expect(notebook.askActive()).toBe(false);
    notebook.toggleAsk();
    expect(notebook.tab()).toBe(NOTEBOOK_TAB.Ask);
  });
});
