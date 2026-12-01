import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DIGEST_DRAFT_STATUS,
  type DigestDraftStatus,
  type DraftDigestResponse,
} from '@shelfmark/contracts';
import { LinkDigestResponseDto } from './link-digest-response.dto';

export class DraftDigestResponseDto implements DraftDigestResponse {
  @ApiProperty({ enum: Object.values(DIGEST_DRAFT_STATUS) })
  status!: DigestDraftStatus;

  @ApiPropertyOptional({ type: LinkDigestResponseDto, description: 'With `ready`; not stored' })
  digest?: LinkDigestResponseDto;
}
