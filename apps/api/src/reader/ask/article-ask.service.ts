import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  ARTICLE_ASK_LIMIT,
  ASK_DEPTH,
  ASK_ERROR_REASON,
  ASK_EVENT_TYPE,
  type ArticleAskRequest,
  type AskAllowance,
  type AiTier,
  type AskErrorReason,
  type AuthUser,
} from '@shelfmark/contracts';
import { AskUsageService } from '../../ai/ask/ask-usage.service';
import { ASK_STOP_REASON } from '../../ai/models/ask-stop-reason.const';
import type { AskStopReason } from '../../ai/models/ask-stop-reason.type';
import { renderArticleBlocks } from '../../ai/prompt/render-article-blocks';
import { AiProviderRegistry } from '../../ai/providers/ai-provider.registry';
import { AiSettingsService } from '../../ai/settings/ai-settings.service';
import { PrismaService } from '../../prisma/prisma.service';
import { requireStoredCopy } from '../stored-copy';
import { ArticleCitationStream } from './article-citation-stream';
import type { ArticleAskDeadlines } from './models/article-ask-deadlines.interface';
import { ARTICLE_ASK_DEADLINES } from './models/article-ask-deadlines.token';
import type { ArticleAskState } from './models/article-ask-state.interface';
import type { ArticleAskLog } from './models/article-ask-log.interface';
import type { ArticleAskPlan } from './models/article-ask-plan.interface';
import type { ArticleAskProgress } from './models/article-ask-progress.interface';
import type { ArticleAskSink } from '../../ai/models/article-ask-sink.interface';

const HISTORY_TOO_LONG = 'The chat history is too long';
const QUOTE_OUT_OF_RANGE = 'The quote is not in this article';

/** `sink`, noting whether text and a closing `done` or `error` went out through it. */
function track(sink: ArticleAskSink, progress: ArticleAskProgress): ArticleAskSink {
  return {
    get closed() {
      return sink.closed;
    },
    send(event) {
      if (event.type === ASK_EVENT_TYPE.Text) progress.text = true;
      if (event.type === ASK_EVENT_TYPE.Done || event.type === ASK_EVENT_TYPE.Error) {
        progress.ended = true;
      }
      sink.send(event);
    },
    onAbort(listener) {
      sink.onAbort(listener);
    },
  };
}

/**
 * `POST /api/links/:id/ask` (ADR 0063 section 5): one question about the stored copy of one own link,
 * streamed as events. `open` runs before the stream starts (a foreign, missing or trashed link is a
 * 404, a link without a stored copy a 409, an invalid history or quote a 400; nothing is fetched).
 * `ask` then follows the order of Ask your shelf: AI and Ask on (else `off`) → the lease (else
 * `busy`) → reserve one question with `AskUsageService` (else `quota`) → `meta` → the model call
 * with the copy as numbered blocks → `done`. The client's history is untrusted data (limits checked
 * in `open`, fenced in the prompt, never stored); citations `[¶N]` outside the copy's blocks are
 * dropped. The question counts once the model call has started; it is refunded only when the call
 * never started or the provider failed, refused or hit a deadline before any text (a client that
 * drops the connection after the call started is counted). Any exception after the stream began
 * ends it with an `error` event. Nothing is stored; the log line carries counts, never
 * the question, history, quote, article or answer.
 */
@Injectable()
export class ArticleAskService {
  private readonly logger = new Logger(ArticleAskService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: AiSettingsService,
    private readonly registry: AiProviderRegistry,
    private readonly usage: AskUsageService,
    @Inject(ARTICLE_ASK_DEADLINES) private readonly deadlines: ArticleAskDeadlines,
  ) {}

  /** Checks the question against the session user's stored copy; throws before any stream starts. */
  async open(userId: string, linkId: string, request: ArticleAskRequest): Promise<ArticleAskPlan> {
    const copy = await requireStoredCopy(this.prisma, userId, linkId);
    const article = renderArticleBlocks(copy, ARTICLE_ASK_LIMIT.ContextCharsMax);
    const { quote, history } = request;
    if (quote !== undefined && quote.blockNumber > article.blockCount) {
      throw new BadRequestException(QUOTE_OUT_OF_RANGE);
    }
    const chars = history.reduce((sum, turn) => sum + turn.question.length + turn.answer.length, 0);
    if (
      history.length > ARTICLE_ASK_LIMIT.HistoryMax ||
      chars > ARTICLE_ASK_LIMIT.HistoryCharsMax ||
      history.some((turn) => turn.answer.length > ARTICLE_ASK_LIMIT.AnswerMax)
    ) {
      throw new BadRequestException(HISTORY_TOO_LONG);
    }
    return {
      question: request.question,
      quote: quote === undefined ? null : { text: quote.text, blockNumber: quote.blockNumber },
      history: history.map((turn) => ({ question: turn.question, answer: turn.answer })),
      article,
    };
  }

  async ask(user: AuthUser, plan: ArticleAskPlan, rawSink: ArticleAskSink): Promise<void> {
    const started = Date.now();
    const log: ArticleAskLog = {
      outcome: 'off',
      history: plan.history.length,
      blocks: plan.article.blockCount,
      sent: plan.article.sent,
      cited: 0,
      tokens: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    };
    const progress: ArticleAskProgress = { text: false, ended: false };
    const sink = track(rawSink, progress);
    const state: ArticleAskState = {
      tier: null,
      day: null,
      refunded: false,
      providerStarted: false,
    };
    try {
      await this.run(user, plan, sink, started, log, state);
    } catch (error: unknown) {
      // The stream has started: never let Nest answer with JSON now. End it with an error event.
      await this.recover(user.id, sink, progress, log, state, error);
    } finally {
      const { input, cacheRead, cacheWrite, output } = log.tokens;
      this.logger.log(
        `Article ask: ${log.outcome} in ${Date.now() - started} ms, ${log.history} turn(s) of history, ${log.sent} of ${log.blocks} block(s) sent, ${log.cited} cited, tokens in ${input} cache read ${cacheRead} cache write ${cacheWrite} out ${output}`,
      );
    }
  }

  /**
   * After any exception once the stream started. The question is given back unless text reached
   * the client or the model call had started and the client is gone (a dropped connection never
   * earns a free call); an open stream ends with `error` `unavailable`. Every step here tolerates a
   * failing database.
   */
  private async recover(
    userId: string,
    sink: ArticleAskSink,
    progress: ArticleAskProgress,
    log: ArticleAskLog,
    state: ArticleAskState,
    error: unknown,
  ): Promise<void> {
    log.outcome = 'error';
    this.logger.warn(
      `Article ask failed: ${error instanceof Error ? error.name : 'unknown error'}`,
    );
    if (!progress.text && !(state.providerStarted && sink.closed)) {
      await this.refund(userId, state).catch(() => undefined);
    }
    if (sink.closed || progress.ended) return;
    sink.send({
      type: ASK_EVENT_TYPE.Error,
      reason: ASK_ERROR_REASON.Unavailable,
      counted: state.day !== null && !state.refunded,
      allowance: await this.allowance(userId, state.tier),
    });
  }

  private async refund(userId: string, state: ArticleAskState): Promise<void> {
    if (state.day === null || state.refunded) return;
    state.refunded = true;
    await this.usage.refund(userId, state.day);
  }

  /** The allowance, `null` when it cannot be read (a fail path must still end the stream). */
  private async allowance(userId: string, tier: AiTier | null): Promise<AskAllowance | null> {
    if (tier === null) return null;
    return this.usage.allowance(userId, tier).catch(() => null);
  }

  private async run(
    user: AuthUser,
    plan: ArticleAskPlan,
    sink: ArticleAskSink,
    started: number,
    log: ArticleAskLog,
    state: ArticleAskState,
  ): Promise<void> {
    const userId = user.id;
    const { aiTier: tier } = await this.settings.entitlements(this.prisma, userId);
    state.tier = tier;
    const stored = await this.settings.read(this.prisma, userId);
    if (!stored.settings.enabled || !stored.settings.ask) {
      this.fail(sink, ASK_ERROR_REASON.Off, null);
      return;
    }
    const lease = await this.usage.takeLease(userId);
    if (lease === null) {
      log.outcome = 'busy';
      this.fail(sink, ASK_ERROR_REASON.Busy, await this.allowance(userId, tier));
      return;
    }
    try {
      if (sink.closed) {
        log.outcome = 'client';
        return;
      }
      state.day = await this.usage.reserve(userId, tier);
      if (state.day === null) {
        log.outcome = 'quota';
        this.fail(sink, ASK_ERROR_REASON.Quota, await this.allowance(userId, tier));
        return;
      }
      sink.send({
        type: ASK_EVENT_TYPE.Meta,
        allowance: await this.usage.allowance(userId, tier),
      });
      await this.answer(user, tier, plan, sink, started, log, state);
    } finally {
      await this.usage.releaseLease(userId, lease).catch(() => undefined);
    }
  }

  /**
   * The model call, then `done` or `error`. Counting rule (security): the question counts once the
   * call has started; it is refunded only when the call never started, or the provider failed or
   * refused before any text. A client that leaves after the call started is counted.
   */
  private async answer(
    user: AuthUser,
    tier: AiTier,
    plan: ArticleAskPlan,
    sink: ArticleAskSink,
    started: number,
    log: ArticleAskLog,
    state: ArticleAskState,
  ): Promise<void> {
    const userId = user.id;
    if (sink.closed) {
      // The client left after `meta`, before any model call: not counted.
      await this.refund(userId, state);
      log.outcome = 'client-before-call';
      return;
    }
    const controller = new AbortController();
    const hardStop = setTimeout(
      () => controller.abort(),
      Math.max(0, this.deadlines.streamMaxMs - (Date.now() - started)),
    );
    const firstOutput = setTimeout(() => controller.abort(), this.deadlines.firstOutputMs);
    sink.onAbort(() => controller.abort());
    if (sink.closed) controller.abort();
    const citations = new ArticleCitationStream(plan.article.blockCount);
    let stopReason: AskStopReason | null = null;
    // The provider failed or refused while the client was still there.
    let providerFailed = false;
    try {
      state.providerStarted = true;
      const chunks = this.registry.for(user).askArticle(
        {
          article: plan.article.text,
          quote: plan.quote,
          history: plan.history,
          question: plan.question,
          timeoutMs: Math.max(0, this.deadlines.streamMaxMs - (Date.now() - started)),
        },
        controller.signal,
      );
      for await (const chunk of chunks) {
        if (chunk.type === 'text') {
          clearTimeout(firstOutput);
          for (const event of citations.push(chunk.text)) sink.send(event);
        } else if (chunk.type === 'end') {
          stopReason = chunk.stopReason;
          if (chunk.stopReason === ASK_STOP_REASON.Refusal && !sink.closed) providerFailed = true;
          log.tokens.input += chunk.usage.input;
          log.tokens.cacheRead += chunk.usage.cacheRead;
          log.tokens.cacheWrite += chunk.usage.cacheWrite;
          log.tokens.output += chunk.usage.output;
        } else if (!sink.closed) {
          providerFailed = true;
        }
        if (sink.closed || citations.truncated) break;
      }
    } catch (error: unknown) {
      // The provider never throws by contract; a throw is a failure like an error chunk.
      this.logger.warn(
        `Article ask provider threw: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      if (!sink.closed) providerFailed = true;
    } finally {
      clearTimeout(hardStop);
      clearTimeout(firstOutput);
    }
    const aborted = controller.signal.aborted;
    const failed = providerFailed;
    if (!citations.hasText) {
      if (sink.closed && !providerFailed) {
        // The call had started and the client dropped: counted.
        log.outcome = 'client';
        return;
      }
      await this.refund(userId, state);
      const refused = stopReason === ASK_STOP_REASON.Refusal;
      log.outcome = refused ? 'rejected' : failed || aborted ? 'unavailable' : 'empty';
      this.fail(
        sink,
        refused ? ASK_ERROR_REASON.Rejected : ASK_ERROR_REASON.Unavailable,
        await this.allowance(userId, tier),
      );
      return;
    }
    for (const event of citations.flush()) sink.send(event);
    const truncated =
      citations.truncated || failed || aborted || stopReason === ASK_STOP_REASON.MaxTokens;
    log.cited = citations.cited.length;
    log.outcome = truncated ? 'truncated' : 'done';
    sink.send({
      type: ASK_EVENT_TYPE.Done,
      sources: [],
      notFound: false,
      truncated,
      allowance: await this.usage.allowance(userId, tier),
      turn: { question: plan.question, answer: citations.answer, links: [] },
      depth: ASK_DEPTH.Quick,
      conversationId: null,
    });
  }

  private fail(sink: ArticleAskSink, reason: AskErrorReason, allowance: AskAllowance | null): void {
    sink.send({ type: ASK_EVENT_TYPE.Error, reason, counted: false, allowance });
  }
}
