import { ApiProperty } from '@nestjs/swagger';
import type { HighlightListResponse } from '@shelfmark/contracts';
import { HighlightListItemDto } from './highlight-list-item.dto';

export class HighlightListResponseDto implements HighlightListResponse {
  @ApiProperty({ type: [HighlightListItemDto] })
  items!: HighlightListItemDto[];

  @ApiProperty({ nullable: true, type: String })
  nextCursor!: string | null;
}
