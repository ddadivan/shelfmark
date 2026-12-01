import { ApiProperty } from '@nestjs/swagger';
import {
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_ORIGIN,
  type Highlight,
  type HighlightOrigin,
} from '@shelfmark/contracts';

export class HighlightDto implements Highlight {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  linkId!: string;

  @ApiProperty({ maxLength: HIGHLIGHT_LIMIT.TextMax })
  text!: string;

  @ApiProperty({ nullable: true, type: String, maxLength: HIGHLIGHT_LIMIT.NoteMax })
  note!: string | null;

  @ApiProperty({ enum: Object.values(HIGHLIGHT_ORIGIN) })
  origin!: HighlightOrigin;

  @ApiProperty({ nullable: true, type: String })
  fromName!: string | null;

  @ApiProperty({ description: '`false`: not in the current copy' })
  anchored!: boolean;

  @ApiProperty()
  startOffset!: number;

  @ApiProperty()
  endOffset!: number;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: '`blockIndex + 1`; null when orphaned',
  })
  blockNumber!: number | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
