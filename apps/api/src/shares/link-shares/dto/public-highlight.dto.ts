import { ApiProperty } from '@nestjs/swagger';
import type { PublicHighlight } from '@shelfmark/contracts';

export class PublicHighlightDto implements PublicHighlight {
  @ApiProperty() text!: string;
  @ApiProperty({ type: String, nullable: true, description: 'null unless notes are shown' })
  note!: string | null;
}
