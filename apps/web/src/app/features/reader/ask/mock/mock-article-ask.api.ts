import { HttpStatusCode } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  ARTICLE_ASK_LIMIT,
  ASK_DEPTH,
  ASK_ERROR_REASON,
  ASK_EVENT_TYPE,
  ASK_PERIOD,
  HIGHLIGHT_ERROR_MESSAGE,
  LINK_ERROR_MESSAGE,
  readerArticleText,
  type ArticleAskEvent,
  type ArticleAskRequest,
  type AskAllowance,
  type AskErrorReason,
  type ReaderArticle,
} from '@shelfmark/contracts';
import { defer, Observable, throwError } from 'rxjs';
import { mockHttpError } from '../../../../core/api/mock-http-error';
import { MockAiData } from '../../../ai/mock/mock-ai-data';
import { nextUtcDayStart } from '../../../ai/mock/mock-ask-allowance';
import { MOCK_AI_URL_MARKER } from '../../../ai/mock/models/mock-ai-url-marker.const';
import { MockLibraryData } from '../../../links/mock/mock-library-data';
import { mockReaderArticle } from '../../mock/mock-reader-article';
import type { ArticleAskApi } from '../models/article-ask-api.interface';
import { mockAnswerText, mockArticleAnswer } from './mock-article-answer';
import { MockAskLease } from './mock-ask-lease';
import { MOCK_ARTICLE_ASK } from './models/mock-article-ask.const';

/** A control character (C0 or DEL), which the API's DTO refuses (a line break or tab is fine in a quote and an answer). */
function hasControl(text: string, allowWhitespace: boolean): boolean {
  return [...text].some((char) => {
    const code = char.charCodeAt(0);
    const whitespace = code === 0x09 || code === 0x0a || code === 0x0d;
    return (code < 0x20 && !(allowWhitespace && whitespace)) || code === 0x7f;
  });
}

/** The API's `ArticleAskRequestDto` and `ArticleAskService.open` checks; the problems found. */
function problemsOf(request: ArticleAskRequest, article: ReaderArticle): string[] {
  const problems: string[] = [];
  const question = request.question;
  if (
    typeof question !== 'string' ||
    question.length < ARTICLE_ASK_LIMIT.QuestionMin ||
    question.length > ARTICLE_ASK_LIMIT.QuestionMax ||
    hasControl(question, false)
  ) {
    problems.push('question is invalid');
  }
  const { quote, history } = request;
  if (quote !== undefined) {
    if (
      quote.text.length < 1 ||
      quote.text.length > ARTICLE_ASK_LIMIT.QuoteMax ||
      hasControl(quote.text, true) ||
      !Number.isInteger(quote.blockNumber) ||
      quote.blockNumber < 1
    ) {
      problems.push('quote is invalid');
    } else if (quote.blockNumber > article.blocks.length) {
      problems.push('The quote is not in this article');
    }
  }
  if (!Array.isArray(history) || history.length > ARTICLE_ASK_LIMIT.HistoryMax) {
    problems.push('The chat history is too long');
  } else {
    const chars = history.reduce((sum, turn) => sum + turn.question.length + turn.answer.length, 0);
    if (
      chars > ARTICLE_ASK_LIMIT.HistoryCharsMax ||
      history.some(
        (turn) =>
          turn.question.length < 1 ||
          turn.question.length > ARTICLE_ASK_LIMIT.QuestionMax ||
          turn.answer.length > ARTICLE_ASK_LIMIT.AnswerMax ||
          hasControl(turn.question, false) ||
          hasControl(turn.answer, true),
      )
    ) {
      problems.push('The chat history is too long');
    }
  }
  return problems;
}

/** One timed step of a mock stream: the event, sent `afterMs` after the previous step. */
interface Step {
  readonly afterMs: number;
  readonly event: ArticleAskEvent;
}

/**
 * MOCK (Shelf): `POST /api/links/:id/ask` over the mock library, in the API's order: a missing
 * link is a 404, a link with no article text a 409, an invalid question, quote or history a 400
 * (the API's limits, `ARTICLE_ASK_LIMIT`), all before the stream; then `off`, `busy` (one question
 * at a time, shared with the Digest draft), `quota`, `meta` (the question is counted), the answer
 * word by word with its `¶N` citations, and `done` with the turn. A question with `ai-fail` ends
 * with `unavailable` after `meta` and is given back, `ai-refuse` with `rejected`, `ai-quota` is
 * the limit. Dropping the stream after `meta` keeps the question counted, like the server.
 */
@Service()
export class MockArticleAskApi implements ArticleAskApi {
  private readonly data = inject(MockAiData);
  private readonly library = inject(MockLibraryData);
  private readonly lease = inject(MockAskLease);

  ask(linkId: string, request: ArticleAskRequest): Observable<ArticleAskEvent> {
    return defer(() => this.start(linkId, request));
  }

  private start(linkId: string, request: ArticleAskRequest): Observable<ArticleAskEvent> {
    const link = this.library.links.find((candidate) => candidate.id === linkId);
    if (!link) {
      return throwError(() => mockHttpError(HttpStatusCode.NotFound, LINK_ERROR_MESSAGE.NotFound));
    }
    const article = mockReaderArticle(link);
    if (!article || readerArticleText(article, { hash: false }).text === '') {
      return throwError(() =>
        mockHttpError(HttpStatusCode.Conflict, HIGHLIGHT_ERROR_MESSAGE.NoCopy),
      );
    }
    // The API normalises the question (trim, white space collapsed) before it checks it.
    const normalised: ArticleAskRequest = {
      ...request,
      question:
        typeof request.question === 'string' ? request.question.replace(/\s+/gu, ' ').trim() : '',
    };
    const problems = problemsOf(normalised, article);
    if (problems.length > 0) {
      return throwError(() => mockHttpError(HttpStatusCode.BadRequest, problems));
    }
    const { settings } = this.data;
    if (!settings.enabled || !settings.ask) {
      return this.fail(ASK_ERROR_REASON.Off, null);
    }
    const release = this.lease.take();
    if (release === null) {
      return this.fail(ASK_ERROR_REASON.Busy, this.data.askAllowance());
    }
    const lower = normalised.question.toLowerCase();
    if (lower.includes(MOCK_AI_URL_MARKER.Quota) || this.data.askAllowance().questionsLeft === 0) {
      release();
      const allowance: AskAllowance = lower.includes(MOCK_AI_URL_MARKER.Quota)
        ? { questionsLeft: 0, period: ASK_PERIOD.Day, resetsOn: nextUtcDayStart(Date.now()) }
        : this.data.askAllowance();
      return this.fail(ASK_ERROR_REASON.Quota, allowance);
    }
    return this.answer(normalised, article, release);
  }

  private fail(
    reason: AskErrorReason,
    allowance: AskAllowance | null,
  ): Observable<ArticleAskEvent> {
    return this.stream(
      [
        {
          afterMs: MOCK_ARTICLE_ASK.MetaMs,
          event: { type: ASK_EVENT_TYPE.Error, reason, counted: false, allowance },
        },
      ],
      () => undefined,
    );
  }

  private answer(
    request: ArticleAskRequest,
    article: ReaderArticle,
    release: () => void,
  ): Observable<ArticleAskEvent> {
    const lower = request.question.toLowerCase();
    const failure = lower.includes(MOCK_AI_URL_MARKER.Fail)
      ? ASK_ERROR_REASON.Unavailable
      : lower.includes(MOCK_AI_URL_MARKER.Refuse)
        ? ASK_ERROR_REASON.Rejected
        : null;
    const steps: Step[] = [
      {
        afterMs: MOCK_ARTICLE_ASK.MetaMs,
        event: { type: ASK_EVENT_TYPE.Meta, allowance: this.data.askAllowance() },
      },
    ];
    if (failure !== null) {
      steps.push({
        afterMs: MOCK_ARTICLE_ASK.FailMs,
        event: {
          type: ASK_EVENT_TYPE.Error,
          reason: failure,
          counted: false,
          allowance: this.data.askAllowance(),
        },
      });
      return this.stream(steps, release, { refundOnError: true });
    }
    const parts = mockArticleAnswer(request.question, request.quote ?? null, article);
    for (const part of parts) {
      if ('cite' in part) {
        steps.push({ afterMs: 0, event: { type: ASK_EVENT_TYPE.Cite, block: part.cite } });
        continue;
      }
      for (const word of part.text.match(/\S+\s*|\s+/gu) ?? []) {
        steps.push({
          afterMs: MOCK_ARTICLE_ASK.ChunkMs,
          event: { type: ASK_EVENT_TYPE.Text, text: word },
        });
      }
    }
    steps.push({
      afterMs: MOCK_ARTICLE_ASK.ChunkMs,
      event: {
        type: ASK_EVENT_TYPE.Done,
        sources: [],
        notFound: false,
        truncated: false,
        allowance: this.data.askAllowance(),
        turn: { question: request.question, answer: mockAnswerText(parts), links: [] },
        depth: ASK_DEPTH.Quick,
        conversationId: null,
      },
    });
    return this.stream(steps, release, { counts: true });
  }

  /**
   * Sends `steps` on timers. The question is counted when `meta` goes out (`counts`) and given
   * back by an `error` after it (`refundOnError`); the allowance in `done` and `error` is read when
   * they are sent. The lease is given back when the stream ends or is dropped.
   */
  private stream(
    steps: readonly Step[],
    release: () => void,
    options: { counts?: boolean; refundOnError?: boolean } = {},
  ): Observable<ArticleAskEvent> {
    return new Observable<ArticleAskEvent>((subscriber) => {
      let index = 0;
      let counted = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const next = (): void => {
        const step = steps[index];
        if (!step) {
          release();
          subscriber.complete();
          return;
        }
        timer = setTimeout(() => {
          index++;
          let event = step.event;
          if (event.type === ASK_EVENT_TYPE.Meta && (options.counts || options.refundOnError)) {
            this.data.countQuestion(1);
            counted = true;
            event = { ...event, allowance: this.data.askAllowance() };
          } else if (event.type === ASK_EVENT_TYPE.Error && counted && options.refundOnError) {
            this.data.countQuestion(-1);
            counted = false;
            event = { ...event, allowance: this.data.askAllowance() };
          } else if (event.type === ASK_EVENT_TYPE.Done) {
            event = { ...event, allowance: this.data.askAllowance() };
          }
          subscriber.next(event);
          next();
        }, step.afterMs);
      };
      next();
      return () => {
        clearTimeout(timer);
        release();
      };
    });
  }
}
