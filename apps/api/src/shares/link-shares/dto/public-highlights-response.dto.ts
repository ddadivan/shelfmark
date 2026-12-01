import { ApiProperty } from '@nestjs/swagger';
import type { PublicHighlightsResponse } from '@shelfmark/contracts';
import { PublicDigestDto } from './public-digest.dto';
import { PublicHighlightDto } from './public-highlight.dto';
import { PublicHighlightsLinkDto } from './public-highlights-link.dto';

export class PublicHighlightsResponseDto implements PublicHighlightsResponse {
  @ApiProperty({
    type: String,
    nullable: true,
    description: "The owner's first name only, while Show my name is on",
  })
  sharedBy!: string | null;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: PublicHighlightsLinkDto }) link!: PublicHighlightsLinkDto;
  @ApiProperty({ type: [PublicHighlightDto], description: 'Picked passages in reading order' })
  items!: PublicHighlightDto[];
  @ApiProperty({
    type: PublicDigestDto,
    nullable: true,
    description: 'Only while Show my digest is on and the article has one',
  })
  digest!: PublicDigestDto | null;
}
