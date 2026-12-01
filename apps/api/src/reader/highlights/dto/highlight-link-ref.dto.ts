import { ApiProperty } from '@nestjs/swagger';
import type { HighlightLinkRef } from '@shelfmark/contracts';

export class HighlightLinkRefDto implements HighlightLinkRef {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  host!: string;

  @ApiProperty({ nullable: true, type: String })
  faviconUrl!: string | null;
}
