import { ApiProperty } from '@nestjs/swagger';
import type { LinkHighlightsResponse } from '@shelfmark/contracts';
import { HighlightDto } from './highlight.dto';

export class LinkHighlightsResponseDto implements LinkHighlightsResponse {
  @ApiProperty({ type: [HighlightDto], description: 'Reading order, orphaned ones last' })
  items!: HighlightDto[];
}
