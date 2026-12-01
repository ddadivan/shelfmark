import { Module } from '@nestjs/common';
import { FetcherModule } from '../fetcher/fetcher.module';
import { HighlightsController } from './highlights/highlights.controller';
import { HighlightsService } from './highlights/highlights.service';
import { LinkHighlightsController } from './highlights/link-highlights.controller';
import { ReaderArticleController } from './reader-article.controller';
import { ReaderArticleService } from './reader-article.service';
import { ReaderProgressController } from './reader-progress.controller';
import { ReaderProgressService } from './reader-progress.service';

/**
 * Reader (Shelf Link page): the article text of a link (`GET /api/links/:id/reader`), the
 * reading progress (`/api/reader/progress`) and the highlights of the stored copy (ADR 0063;
 * `HighlightsService` is exported and `ReaderArticleService` re-anchors through it). Imports only
 * `FetcherModule`; `LinksModule` deletes the stored rows on a URL change with its own statements.
 */
@Module({
  imports: [FetcherModule],
  controllers: [
    ReaderArticleController,
    ReaderProgressController,
    LinkHighlightsController,
    HighlightsController,
  ],
  providers: [ReaderArticleService, ReaderProgressService, HighlightsService],
  exports: [HighlightsService],
})
export class ReaderModule {}
