import { ApiProperty } from '@nestjs/swagger';
import type { SaveSharedHighlightsResponse } from '@shelfmark/contracts';

export class SaveSharedHighlightsResponseDto implements SaveSharedHighlightsResponse {
  @ApiProperty({ format: 'uuid', description: "The recipient's link holding the copies" })
  linkId!: string;
  @ApiProperty({ description: 'true when the link was new; false when the URL was already saved' })
  created!: boolean;
  @ApiProperty({ description: 'Received highlights added (repeats are not added again)' })
  added!: number;
}
