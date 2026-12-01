import { ApiProperty } from '@nestjs/swagger';
import { HIGHLIGHT_LIMIT, type LinkHighlightSummary } from '@shelfmark/contracts';

export class LinkHighlightSummaryDto implements LinkHighlightSummary {
  @ApiProperty({ minimum: 1 }) count!: number;
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: HIGHLIGHT_LIMIT.SummaryFirstMax,
    description: 'The first passage in reading order',
  })
  first!: string | null;
}
