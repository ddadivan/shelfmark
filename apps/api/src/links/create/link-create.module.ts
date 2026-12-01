import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { FetcherModule } from '../../fetcher/fetcher.module';
import { FoldersModule } from '../../folders/folders.module';
import { PreviewModule } from '../../preview/preview.module';
import { RulesModule } from '../../rules/rules.module';
import { TagsModule } from '../../tags/tags.module';
import { LinkImageCaptureService } from '../images/link-image-capture.service';
import { LinkPreviewService } from '../link-preview.service';
import { LinkCreateService } from './link-create.service';

/**
 * The create path of a link (`LinkCreateService`) with the page preview and image capture it needs,
 * shared by `LinksModule` and `McpModule` so the MCP `save_link` tool never imports `LinksModule`.
 */
@Module({
  imports: [FetcherModule, PreviewModule, FoldersModule, TagsModule, RulesModule, AiModule],
  providers: [LinkCreateService, LinkPreviewService, LinkImageCaptureService],
  exports: [LinkCreateService, LinkPreviewService, LinkImageCaptureService],
})
export class LinkCreateModule {}
