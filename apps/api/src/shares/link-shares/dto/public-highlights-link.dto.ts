import { ApiProperty } from '@nestjs/swagger';
import type { PublicHighlightsLink } from '@shelfmark/contracts';

export class PublicHighlightsLinkDto implements PublicHighlightsLink {
  @ApiProperty() title!: string;
  @ApiProperty({ description: 'The original address as saved' }) url!: string;
  @ApiProperty() host!: string;
  @ApiProperty({ type: Number, nullable: true, description: 'Reading minutes when a copy exists' })
  minutes!: number | null;
  @ApiProperty({ type: String, nullable: true, description: 'Same-origin path or null' })
  faviconPath!: string | null;
}
