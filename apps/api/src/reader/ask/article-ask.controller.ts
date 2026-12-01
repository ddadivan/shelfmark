import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '@shelfmark/contracts';
import type { Response } from 'express';
import { SseWriter } from '../../ai/ask/sse-writer';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { LongRunning } from '../../common/interceptors/long-running.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { ArticleAskService } from './article-ask.service';
import { ArticleAskRequestDto } from './dto/article-ask-request.dto';

/** `ARTICLE_ASK_ENDPOINT.Ask`. Thin: `ArticleAskService` owns the rules. */
@ApiTags('reader')
@Controller('links/:id/ask')
export class ArticleAskController {
  constructor(private readonly asks: ArticleAskService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  // Streams for up to ASK_LIMIT.StreamMaxMs with its own deadlines (LONG_RUNNING_ROUTES).
  @LongRunning()
  @RateLimit(RATE_LIMIT.ArticleAsk)
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description:
      'text/event-stream: one JSON event per `data:` line (meta, text, cite with a block number, then done or error). Errors after validation (AI off, busy, quota, provider down) are error events, not HTTP statuses.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid id or body, a history over its limits, or a quote outside the article',
  })
  @ApiNotFoundResponse({ description: 'Unknown, trashed or foreign link' })
  @ApiConflictResponse({ description: 'The link has no saved copy (nothing is fetched here)' })
  @ApiOperation({
    summary: 'Ask about this article',
    description:
      "One question about the session user's stored copy of the link, streamed. Counts one Ask question (refunded when no text arrives). Nothing is stored.",
  })
  async ask(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ArticleAskRequestDto,
    @Res() res: Response,
  ): Promise<void> {
    // Ownership, copy and limits are checked before the stream starts (404, 409, 400 as JSON).
    const plan = await this.asks.open(user.id, id, body);
    const writer = new SseWriter(res);
    try {
      await this.asks.ask(user, plan, writer);
    } finally {
      writer.end();
    }
  }
}
