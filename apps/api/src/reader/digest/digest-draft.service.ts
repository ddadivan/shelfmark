import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  AI_ERROR_MESSAGE,
  ARTICLE_ASK_LIMIT,
  DIGEST_DRAFT_STATUS,
  DIGEST_KIND,
  DIGEST_SOURCE,
  type AuthUser,
  type DraftDigestRequest,
  type DraftDigestResponse,
} from '@shelfmark/contracts';
import { AskUsageService } from '../../ai/ask/ask-usage.service';
import { parseDigestOutput } from '../../ai/prompt/parse-digest-output';
import { renderArticleBlocks } from '../../ai/prompt/render-article-blocks';
import { AiProviderRegistry } from '../../ai/providers/ai-provider.registry';
import { AiSettingsService } from '../../ai/settings/ai-settings.service';
import { PrismaService } from '../../prisma/prisma.service';
import { requireStoredCopy } from '../stored-copy';
import { DIGEST_ERROR_MESSAGE } from './models/digest-error-message.const';

const GOAL_REQUIRED = 'Say what you want from this article';

/**
 * `POST /api/links/:id/digest/draft` (ADR 0063 section 3): an AI draft of the Digest from the stored
 * copy. Order: the copy (404 / 409, no fetch) → AI and Ask on (else 409) → reserve one Ask question
 * (else 429) → one model call with the copy as numbered blocks → `parseDigestOutput`. A failure,
 * refusal or unusable answer refunds the question and answers `failed`. Nothing is stored until
 * the person saves it with `PUT`; the log line carries the outcome, duration and point count only.
 */
@Injectable()
export class DigestDraftService {
  private readonly logger = new Logger(DigestDraftService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: AiSettingsService,
    private readonly registry: AiProviderRegistry,
    private readonly usage: AskUsageService,
  ) {}

  async draft(
    user: AuthUser,
    linkId: string,
    request: DraftDigestRequest,
  ): Promise<DraftDigestResponse> {
    const started = Date.now();
    const userId = user.id;
    const goal = request.kind === DIGEST_KIND.Goal ? (request.goal ?? '') : '';
    if (request.kind === DIGEST_KIND.Goal && goal === '') {
      throw new BadRequestException(GOAL_REQUIRED);
    }
    const copy = await requireStoredCopy(this.prisma, userId, linkId);
    const stored = await this.settings.read(this.prisma, userId);
    if (!stored.settings.enabled || !stored.settings.ask) {
      throw new ConflictException(AI_ERROR_MESSAGE.AiOff);
    }
    const { aiTier: tier } = await this.settings.entitlements(this.prisma, userId);
    const day = await this.usage.reserve(userId, tier);
    if (day === null) {
      this.logger.log(`Digest draft: quota in ${Date.now() - started} ms`);
      throw new HttpException(DIGEST_ERROR_MESSAGE.QuotaUsed, HttpStatus.TOO_MANY_REQUESTS);
    }
    let points: string[] | null = null;
    try {
      const outcome = await this.registry.for(user).draftDigest({
        kind: request.kind,
        goal,
        article: renderArticleBlocks(copy, ARTICLE_ASK_LIMIT.ContextCharsMax).text,
      });
      points = outcome.type === 'output' ? parseDigestOutput(outcome.output) : null;
    } catch (error: unknown) {
      // The provider never throws by contract; anything else still refunds.
      this.logger.warn(`Digest draft failed (${error instanceof Error ? error.name : 'unknown'})`);
    }
    if (points === null) {
      await this.usage.refund(userId, day);
      this.logger.log(`Digest draft: failed in ${Date.now() - started} ms`);
      return { status: DIGEST_DRAFT_STATUS.Failed };
    }
    this.logger.log(`Digest draft: ready in ${Date.now() - started} ms, ${points.length} point(s)`);
    return {
      status: DIGEST_DRAFT_STATUS.Ready,
      digest: {
        kind: request.kind,
        goal,
        points,
        quoteIds: [],
        source: DIGEST_SOURCE.Ai,
        updatedAt: new Date().toISOString(),
      },
    };
  }
}
