import { ApiProperty } from '@nestjs/swagger';
import type { HighlightListItem } from '@shelfmark/contracts';
import { HighlightLinkRefDto } from './highlight-link-ref.dto';
import { HighlightDto } from './highlight.dto';

export class HighlightListItemDto extends HighlightDto implements HighlightListItem {
  @ApiProperty({ type: HighlightLinkRefDto })
  link!: HighlightLinkRefDto;
}
