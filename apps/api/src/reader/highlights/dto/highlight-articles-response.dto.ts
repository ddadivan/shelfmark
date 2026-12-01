import { ApiProperty } from '@nestjs/swagger';
import type { HighlightArticlesResponse } from '@shelfmark/contracts';
import { HighlightArticleGroupDto } from './highlight-article-group.dto';

export class HighlightArticlesResponseDto implements HighlightArticlesResponse {
  @ApiProperty({ type: [HighlightArticleGroupDto] })
  groups!: HighlightArticleGroupDto[];

  @ApiProperty({ nullable: true, type: String })
  nextCursor!: string | null;

  @ApiProperty({ description: 'Highlights matching the query across all pages' })
  total!: number;

  @ApiProperty({ description: 'Articles matching the query across all pages' })
  articles!: number;
}
