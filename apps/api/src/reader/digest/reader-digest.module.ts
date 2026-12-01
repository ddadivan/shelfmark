import { Module } from '@nestjs/common';
import { AiModule } from '../../ai/ai.module';
import { DigestDraftService } from './digest-draft.service';
import { LinkDigestController } from './link-digest.controller';
import { LinkDigestService } from './link-digest.service';

/**
 * The Digest of a link (ADR 0063 section 3): CRUD plus the AI draft. Imports `AiModule` for the
 * provider registry, the settings and `AskUsageService`; `AiModule` never imports the reader.
 */
@Module({
  imports: [AiModule],
  controllers: [LinkDigestController],
  providers: [LinkDigestService, DigestDraftService],
})
export class ReaderDigestModule {}
