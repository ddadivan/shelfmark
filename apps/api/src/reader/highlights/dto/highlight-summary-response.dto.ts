import { ApiProperty } from '@nestjs/swagger';
import type { HighlightSummaryResponse } from '@shelfmark/contracts';

export class HighlightSummaryResponseDto implements HighlightSummaryResponse {
  @ApiProperty({ description: 'Highlights of live links' })
  highlights!: number;

  @ApiProperty({ description: 'Live links with at least one highlight' })
  articles!: number;
}
