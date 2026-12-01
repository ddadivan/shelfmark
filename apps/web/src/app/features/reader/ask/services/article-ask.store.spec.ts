import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ARTICLE_ASK_LIMIT,
  type ArticleAskEvent,
  type ArticleAskRequest,
  type AskAllowance,
} from '@shelfmark/contracts';
import { Subject } from 'rxjs';
import { AiSettingsStore } from '../../../ai/services/ai-settings.store';
import { NotebookService } from '../../notebook/services/notebook.service';
import { ARTICLE_ASK_API } from '../models/article-ask-api.const';
import { ArticleAskStore } from './article-ask.store';

const allowance: AskAllowance = { questionsLeft: 4, period: 'month', resetsOn: '2026-12-01' };

function doneEvent(question: string, answer: string): ArticleAskEvent {
  return {
    type: 'done',
    sources: [],
    notFound: false,
    truncated: false,
    allowance,
    turn: { question, answer, links: [] },
    depth: 'quick',
    conversationId: null,
  };
}

function setup() {
  const streams: Subject<ArticleAskEvent>[] = [];
  const requests: { linkId: string; request: ArticleAskRequest }[] = [];
  const unsubscribed: boolean[] = [];
  const api = {
    ask: vi.fn((linkId: string, request: ArticleAskRequest) => {
      requests.push({ linkId, request });
      const subject = new Subject<ArticleAskEvent>();
      streams.push(subject);
      return new (class {
        subscribe(observer: Parameters<Subject<ArticleAskEvent>['subscribe']>[0]) {
          const subscription = subject.subscribe(observer);
          return {
            unsubscribe: () => {
              unsubscribed.push(true);
              subscription.unsubscribe();
            },
          };
        }
      })() as never;
    }),
  };
  const settings = {
    askAllowanceSeen: vi.fn(),
    refresh: vi.fn(() => Promise.resolve()),
    askAllowance: signal(allowance),
  };
  TestBed.configureTestingModule({
    providers: [
      ArticleAskStore,
      NotebookService,
      { provide: ARTICLE_ASK_API, useValue: api },
      { provide: AiSettingsStore, useValue: settings },
    ],
  });
  const store = TestBed.inject(ArticleAskStore);
  store.bind('link-1');
  return {
    store,
    api,
    streams,
    requests,
    unsubscribed,
    settings,
    notebook: TestBed.inject(NotebookService),
  };
}

describe('ArticleAskStore', () => {
  it('streams text and citations into the entry, then keeps the turn of done', () => {
    const { store, streams, settings } = setup();
    expect(store.ask('  What is link rot?  ')).toBe(true);
    expect(store.streaming()).toBe(true);
    streams[0]?.next({ type: 'meta', allowance });
    streams[0]?.next({ type: 'text', text: 'It is ' });
    streams[0]?.next({ type: 'cite', block: 2 });
    streams[0]?.next(doneEvent('What is link rot?', 'It is [¶2]'));
    streams[0]?.complete();
    const [entry] = store.entries();
    expect(entry).toMatchObject({
      question: 'What is link rot?',
      state: 'done',
      segments: [{ text: 'It is ' }, { cite: 2 }],
      turn: { question: 'What is link rot?', answer: 'It is [¶2]' },
    });
    expect(store.streaming()).toBe(false);
    expect(store.answered()).toBe(true);
    expect(settings.askAllowanceSeen).toHaveBeenCalledWith(allowance);
  });

  it('refuses a short or long question, a second one in flight, or no link', () => {
    const { store } = setup();
    expect(store.ask('ab')).toBe(false);
    expect(store.ask('x'.repeat(ARTICLE_ASK_LIMIT.QuestionMax + 1))).toBe(false);
    expect(store.ask('A real question')).toBe(true);
    expect(store.ask('Another question')).toBe(false);
    store.bind(null);
    expect(store.ask('A real question')).toBe(false);
  });

  it('sends the earlier turns as history and the quote once', () => {
    const { store, streams, requests } = setup();
    store.setQuote({ text: 'a few years', blockNumber: 1 });
    store.ask('First question');
    streams[0]?.next(doneEvent('First question', 'First answer'));
    streams[0]?.complete();
    store.ask('Second question');
    expect(requests[0]?.request).toEqual({
      question: 'First question',
      quote: { text: 'a few years', blockNumber: 1 },
      history: [],
    });
    expect(requests[1]?.request).toEqual({
      question: 'Second question',
      history: [{ question: 'First question', answer: 'First answer' }],
    });
    expect(store.quote()).toBeNull();
  });

  it('keeps the history inside the API limits, newest turns first to stay', () => {
    const { store, streams, requests } = setup();
    for (let i = 1; i <= 12; i++) {
      store.ask(`Question ${i}`);
      streams[i - 1]?.next(doneEvent(`Question ${i}`, `Answer ${i}`));
      streams[i - 1]?.complete();
    }
    expect(store.historyTrimmed()).toBe(true);
    store.ask('Question 13');
    const history = requests.at(-1)?.request.history ?? [];
    expect(history).toHaveLength(ARTICLE_ASK_LIMIT.HistoryMax);
    expect(history.at(-1)?.question).toBe('Question 12');
  });

  it('aborts the request when the Notebook closes and keeps what arrived', async () => {
    const { store, streams, unsubscribed, notebook } = setup();
    notebook.open.set(true);
    TestBed.tick();
    store.ask('A real question');
    streams[0]?.next({ type: 'text', text: 'Half an answ' });
    notebook.close();
    TestBed.tick();
    expect(unsubscribed).toHaveLength(1);
    expect(store.entries()[0]).toMatchObject({
      state: 'done',
      truncated: true,
      turn: null,
      segments: [{ text: 'Half an answ' }],
    });
    // A cut answer is not a turn of the chat.
    expect(store.answered()).toBe(false);
  });

  it('aborts and forgets the chat when the link changes', () => {
    const { store, streams, unsubscribed } = setup();
    store.ask('A real question');
    streams[0]?.next({ type: 'text', text: 'Hi' });
    store.bind('link-2');
    expect(unsubscribed).toHaveLength(1);
    expect(store.entries()).toEqual([]);
    store.bind('link-2');
    expect(store.linkId()).toBe('link-2');
  });

  it('ends a quota error as the limit and an unavailable one with Try again', () => {
    const { store, streams, requests } = setup();
    store.ask('First question');
    streams[0]?.next({
      type: 'error',
      reason: 'quota',
      counted: false,
      allowance: { ...allowance, questionsLeft: 0 },
    });
    expect(store.entries()[0]).toMatchObject({ state: 'limit', reason: 'quota' });
    store.ask('Second question');
    streams[1]?.next({ type: 'error', reason: 'unavailable', counted: false, allowance });
    const id = store.entries()[1]!.id;
    expect(store.entries()[1]).toMatchObject({ state: 'error', reason: 'unavailable' });
    store.retry(id);
    expect(store.entries()[1]).toMatchObject({ state: 'streaming', segments: [] });
    expect(requests.at(-1)?.request.question).toBe('Second question');
  });

  it('retries with only the turns before the failed question', () => {
    const { store, streams, requests } = setup();
    store.ask('First question');
    streams[0]?.next(doneEvent('First question', 'First answer'));
    streams[0]?.complete();
    store.ask('Second question');
    streams[1]?.next({ type: 'error', reason: 'unavailable', counted: false, allowance });
    store.retry(store.entries()[1]!.id);
    expect(requests.at(-1)?.request.history).toEqual([
      { question: 'First question', answer: 'First answer' },
    ]);
    // A later turn never goes back with an earlier question.
    streams[2]?.next(doneEvent('Second question', 'Second answer'));
    streams[2]?.complete();
    store.ask('Third question');
    streams[3]?.next({ type: 'error', reason: 'unavailable', counted: false, allowance });
    store.retry(store.entries()[2]!.id);
    expect(requests.at(-1)?.request.history).toHaveLength(2);
  });

  it('stops reading an answer that passes its cap and keeps it cut short', () => {
    const { store, streams, unsubscribed } = setup();
    store.ask('A real question');
    streams[0]?.next({ type: 'text', text: 'x'.repeat(ARTICLE_ASK_LIMIT.AnswerMax - 2) });
    streams[0]?.next({ type: 'text', text: 'abcdef' });
    const [entry] = store.entries();
    expect(unsubscribed).toHaveLength(1);
    expect(entry).toMatchObject({ state: 'done', truncated: true, turn: null });
    const text = entry?.segments.map((segment) => ('text' in segment ? segment.text : '')).join('');
    expect(text).toHaveLength(ARTICLE_ASK_LIMIT.AnswerMax);
  });

  it('reloads the AI settings when Ask is off', () => {
    const { store, streams, settings } = setup();
    store.ask('A real question');
    streams[0]?.next({ type: 'error', reason: 'off', counted: false, allowance: null });
    expect(settings.refresh).toHaveBeenCalled();
  });

  it('words a 429 as rate-limited and a 409 as no saved text, not counted', () => {
    const { store, streams } = setup();
    store.ask('First question');
    streams[0]?.error(new HttpErrorResponse({ status: 429 }));
    expect(store.entries()[0]).toMatchObject({ state: 'error', reason: 'rate-limited' });
    store.ask('Second question');
    streams[1]?.error(new HttpErrorResponse({ status: 409 }));
    expect(store.entries()[1]).toMatchObject({ state: 'error', reason: 'no-copy' });
  });

  it('turns a broken stream with no text into an error to try again', () => {
    const { store, streams } = setup();
    store.ask('A real question');
    streams[0]?.error(new Error('network'));
    expect(store.entries()[0]).toMatchObject({ state: 'error', reason: 'unavailable' });
  });
});
