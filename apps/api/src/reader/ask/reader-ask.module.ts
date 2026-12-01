import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { ArticleAskController } from './article-ask.controller';
import { ArticleAskService } from './article-ask.service';

/**
 * Ask about this article (ADR 0063 section 5). Imports `AiModule` for the provider registry, the
 * settings and `AskUsageService`; `AiModule` never imports the reader, so there is no cycle.
 */
@Module({
  imports: [AiModule],
  controllers: [ArticleAskController],
  providers: [ArticleAskService],
})
export class ReaderAskModule {}
