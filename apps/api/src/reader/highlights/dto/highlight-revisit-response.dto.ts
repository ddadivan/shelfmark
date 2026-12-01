import { ApiProperty } from '@nestjs/swagger';
import type { HighlightRevisitResponse } from '@shelfmark/contracts';
import { HighlightListItemDto } from './highlight-list-item.dto';

export class HighlightRevisitResponseDto implements HighlightRevisitResponse {
  @ApiProperty({ type: [HighlightListItemDto] })
  items!: HighlightListItemDto[];
}
