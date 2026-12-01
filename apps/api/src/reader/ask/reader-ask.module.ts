import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { ASK_LIMIT } from '@shelfmark/contracts';
import { ArticleAskController } from './article-ask.controller';
import { ArticleAskService } from './article-ask.service';
import type { ArticleAskDeadlines } from './models/article-ask-deadlines.interface';
import { ARTICLE_ASK_DEADLINES } from './models/article-ask-deadlines.token';

/**
 * Ask about this article (ADR 0063 section 5). Imports `AiModule` for the provider registry, the
 * settings and `AskUsageService`; `AiModule` never imports the reader, so there is no cycle.
 */
@Module({
  imports: [AiModule],
  controllers: [ArticleAskController],
  providers: [
    ArticleAskService,
    {
      provide: ARTICLE_ASK_DEADLINES,
      useValue: {
        streamMaxMs: ASK_LIMIT.StreamMaxMs,
        firstOutputMs: ASK_LIMIT.RoundFirstOutputMs,
      } satisfies ArticleAskDeadlines,
    },
  ],
})
export class ReaderAskModule {}
