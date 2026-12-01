import { ApiProperty } from '@nestjs/swagger';
import { SHARE_LIMIT, type LinkShareResponse } from '@shelfmark/contracts';

export class LinkShareResponseDto implements LinkShareResponse {
  @ApiProperty({ description: 'The article has a public link' }) enabled!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    minLength: SHARE_LIMIT.TokenLength,
    maxLength: SHARE_LIMIT.TokenLength,
    description: 'The token of the public page; never changes while the share lives',
  })
  token!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Web path /s/{token}' })
  path!: string | null;
  @ApiProperty({ type: [String], format: 'uuid' }) highlightIds!: string[];
  @ApiProperty() showNotes!: boolean;
  @ApiProperty() showName!: boolean;
  @ApiProperty() showDigest!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) updatedAt!: string | null;
}
