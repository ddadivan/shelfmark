import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, effect, inject, Injector, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import {
  ARTICLE_ASK_LIMIT,
  ASK_ERROR_REASON,
  ASK_EVENT_TYPE,
  type ArticleAskEvent,
  type ArticleAskQuote,
  type ArticleAskRequest,
} from '@shelfmark/contracts';
import type { Subscription } from 'rxjs';
import { expireSession } from '../../../../core/auth/expire-session';
import { AiSettingsStore } from '../../../ai/services/ai-settings.store';
import { normalizeQuestion } from '../../../ai/services/ask.store';
import { NotebookService } from '../../notebook/services/notebook.service';
import { ARTICLE_ASK_API } from '../models/article-ask-api.const';
import { ARTICLE_ASK_CLIENT_REASON } from '../models/article-ask-client-reason.const';
import { ARTICLE_ASK_ENTRY_STATE } from '../models/article-ask-entry-state.const';
import type { ArticleAskEntry } from '../models/article-ask-entry.interface';
import type { ArticleAskState } from '../models/article-ask-state.interface';
import {
  applyArticleAskEvent,
  endArticleAskEntry,
  refuseArticleAskEntry,
  stopArticleAskEntry,
} from '../utils/apply-article-ask-event';
import { articleAskHistory, articleAskTurns } from '../utils/article-ask-history';

const initialState: ArticleAskState = { linkId: null, entries: [], quote: null };

/**
 * "Ask about this article" in the Notebook (ADR 0063 section 5; page-scoped through
 * `provideLibraryPage()`): the chat about the link on the page, one question in flight. The turns
 * are held here and go back as `history` (at most `ARTICLE_ASK_LIMIT.HistoryMax` turns and
 * `HistoryCharsMax` characters, the newest that fit); nothing is stored by the server or here
 * beyond the open page. `bind` starts a fresh chat when the link changes and stops a running
 * answer; closing the Notebook stops it too (the request is aborted, which stops the model; what
 * arrived stays as a cut answer). Allowances from the stream go to `AiSettingsStore`, so every
 * "questions left" line follows; an `off` error reloads the AI settings; a 429 shows the
 * rate-limit line, a 409 says there is no saved text to answer from, a 401 ends the session.
 */
export const ArticleAskStore = signalStore(
  withState(initialState),
  withComputed(({ entries }) => {
    const turns = computed(() => articleAskTurns(entries()));
    return {
      /** A question is being answered: the composer is disabled and Stop shows. */
      streaming: computed(() =>
        entries().some((entry) => entry.state === ARTICLE_ASK_ENTRY_STATE.Streaming),
      ),
      /** The chat has a finished answer: the composer asks for a follow-up. */
      answered: computed(() => turns().length > 0),
      /** What the next question sends back. */
      history: computed(() => articleAskHistory(turns())),
      /** Older turns no longer go with the next question (the quiet note). */
      historyTrimmed: computed(() => articleAskHistory(turns()).length < turns().length),
    };
  }),
  withMethods((store) => {
    const api = inject(ARTICLE_ASK_API);
    const settings = inject(AiSettingsStore);
    const injector = inject(Injector);
    let subscription: Subscription | null = null;
    let nextId = 1;

    const update = (id: number, change: (entry: ArticleAskEntry) => ArticleAskEntry): void => {
      patchState(store, {
        entries: store.entries().map((entry) => (entry.id === id ? change(entry) : entry)),
      });
    };

    const onEvent = (id: number, event: ArticleAskEvent): void => {
      if (event.type === ASK_EVENT_TYPE.Meta || event.type === ASK_EVENT_TYPE.Done) {
        settings.askAllowanceSeen(event.allowance);
      } else if (event.type === ASK_EVENT_TYPE.Error) {
        if (event.allowance) {
          settings.askAllowanceSeen(event.allowance);
        }
        if (event.reason === ASK_ERROR_REASON.Off) {
          void settings.refresh();
        }
      }
      update(id, (entry) => applyArticleAskEvent(entry, event));
      // The answer passed its cap: stop reading (the request is aborted); what arrived stays, cut short.
      const entry = store.entries().find((candidate) => candidate.id === id);
      if (entry?.state === ARTICLE_ASK_ENTRY_STATE.Streaming && entry.truncated) {
        stop();
      }
    };

    const start = (id: number, linkId: string, request: ArticleAskRequest): void => {
      subscription = api.ask(linkId, request).subscribe({
        next: (event) => onEvent(id, event),
        error: (error: unknown) => {
          subscription = null;
          const status = error instanceof HttpErrorResponse ? error.status : null;
          if (status === HttpStatusCode.TooManyRequests) {
            update(id, (entry) =>
              refuseArticleAskEntry(entry, ARTICLE_ASK_CLIENT_REASON.RateLimited),
            );
            return;
          }
          if (status === HttpStatusCode.Conflict) {
            update(id, (entry) => refuseArticleAskEntry(entry, ARTICLE_ASK_CLIENT_REASON.NoCopy));
            return;
          }
          update(id, endArticleAskEntry);
          if (status === HttpStatusCode.Unauthorized) {
            // `fetch` bypasses the error interceptor: the same session-end handling.
            expireSession(injector);
          }
        },
        complete: () => {
          subscription = null;
          update(id, endArticleAskEntry);
        },
      });
    };

    /** The request for an entry: only the turns before it go as history (a retry sends no later turn). */
    const requestOf = (entry: ArticleAskEntry): ArticleAskRequest => {
      const before = store.entries().findIndex((candidate) => candidate.id === entry.id);
      const earlier = before === -1 ? store.entries() : store.entries().slice(0, before);
      return {
        question: entry.question,
        ...(entry.quote ? { quote: entry.quote } : {}),
        history: articleAskHistory(articleAskTurns(earlier)),
      };
    };

    const stop = (): void => {
      subscription?.unsubscribe();
      subscription = null;
      if (store.streaming()) {
        patchState(store, { entries: store.entries().map(stopArticleAskEntry) });
      }
    };

    return {
      /** The chat belongs to `linkId`; another link (or none) stops and forgets the old one. */
      bind(linkId: string | null): void {
        if (store.linkId() === linkId) {
          return;
        }
        stop();
        patchState(store, { linkId, entries: [], quote: null });
      },

      /** The passage the next question is about; `null` removes it. */
      setQuote(quote: ArticleAskQuote | null): void {
        patchState(store, { quote });
      },

      /**
       * Asks `question` (normalised; ignored when too short or long, without a link, or while
       * another is in flight). Answers whether it was sent.
       */
      ask(question: string): boolean {
        const linkId = store.linkId();
        const text = normalizeQuestion(question);
        if (
          linkId === null ||
          store.streaming() ||
          text.length < ARTICLE_ASK_LIMIT.QuestionMin ||
          text.length > ARTICLE_ASK_LIMIT.QuestionMax
        ) {
          return false;
        }
        const id = nextId++;
        const entry: ArticleAskEntry = {
          id,
          question: text,
          quote: store.quote(),
          state: ARTICLE_ASK_ENTRY_STATE.Streaming,
          segments: [],
          turn: null,
          truncated: false,
          reason: null,
          allowance: null,
          counted: false,
        };
        patchState(store, { entries: [...store.entries(), entry], quote: null });
        start(id, linkId, requestOf(entry));
        return true;
      },

      /** Stop: the request is aborted; what arrived stays. */
      stop,

      /** "Try again" on an entry that was not counted: asked again in place. */
      retry(id: number): void {
        const linkId = store.linkId();
        const entry = store.entries().find((candidate) => candidate.id === id);
        if (
          linkId === null ||
          !entry ||
          entry.state !== ARTICLE_ASK_ENTRY_STATE.Error ||
          store.streaming()
        ) {
          return;
        }
        const again: ArticleAskEntry = {
          ...entry,
          state: ARTICLE_ASK_ENTRY_STATE.Streaming,
          segments: [],
          reason: null,
          allowance: null,
          counted: false,
        };
        update(id, () => again);
        start(id, linkId, requestOf(again));
      },

      /** Forgets the chat and the passage (a new conversation). */
      reset(): void {
        stop();
        patchState(store, { entries: [], quote: null });
      },
    };
  }),
  withHooks({
    onInit(store) {
      const notebook = inject(NotebookService);
      // The Notebook closed: a running answer is aborted (it stops the model).
      effect(() => {
        if (!notebook.open()) {
          untracked(() => store.stop());
        }
      });
    },
    onDestroy(store) {
      store.stop();
    },
  }),
);
