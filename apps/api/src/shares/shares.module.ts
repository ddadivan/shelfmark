import { Module } from '@nestjs/common';
import { FoldersModule } from '../folders/folders.module';
import { FolderSharesController } from './folder-shares.controller';
import { FolderSharesService } from './folder-shares.service';
import { LinkSharesController } from './link-shares/link-shares.controller';
import { LinkSharesService } from './link-shares/link-shares.service';
import { PublicHighlightsController } from './link-shares/public-highlights.controller';
import { PublicHighlightsService } from './link-shares/public-highlights.service';
import { PublicCollectionsController } from './public-collections.controller';
import { PublicCollectionsService } from './public-collections.service';

/**
 * Public collections (#276, ADR 0040) and shared highlights (ADR 0063): the owner's share settings
 * and the anonymous page data.
 */
@Module({
  imports: [FoldersModule],
  controllers: [
    FolderSharesController,
    LinkSharesController,
    PublicCollectionsController,
    PublicHighlightsController,
  ],
  providers: [
    FolderSharesService,
    LinkSharesService,
    PublicCollectionsService,
    PublicHighlightsService,
  ],
})
export class SharesModule {}
