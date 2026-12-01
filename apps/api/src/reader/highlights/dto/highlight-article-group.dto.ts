import { ApiProperty } from '@nestjs/swagger';
import type { HighlightArticleGroup } from '@shelfmark/contracts';
import { HighlightLinkRefDto } from './highlight-link-ref.dto';
import { HighlightDto } from './highlight.dto';

export class HighlightArticleGroupDto implements HighlightArticleGroup {
  @ApiProperty({ type: HighlightLinkRefDto })
  link!: HighlightLinkRefDto;

  @ApiProperty({ description: 'All highlights of the link that match the query' })
  count!: number;

  @ApiProperty({ type: [HighlightDto], description: 'The first two in reading order' })
  items!: HighlightDto[];
}
