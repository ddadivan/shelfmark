import { ApiProperty } from '@nestjs/swagger';
import {
  HIGHLIGHT_LIMIT,
  LINK_SHARE_ERROR_MESSAGE,
  type UpdateLinkShareRequest,
} from '@shelfmark/contracts';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsUUID,
} from 'class-validator';

export class UpdateLinkShareDto implements UpdateLinkShareRequest {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: HIGHLIGHT_LIMIT.PerLinkMax,
    description: 'Ids of the own highlights of this article that the page shows',
  })
  @IsArray()
  @ArrayMinSize(1, { message: LINK_SHARE_ERROR_MESSAGE.NoHighlights })
  @ArrayMaxSize(HIGHLIGHT_LIMIT.PerLinkMax)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  highlightIds!: string[];

  @ApiProperty({ description: 'Guests see the notes of the picked highlights' })
  @IsBoolean()
  showNotes!: boolean;

  @ApiProperty({ description: 'Guests see the first name of the owner' })
  @IsBoolean()
  showName!: boolean;

  @ApiProperty({ description: "Guests see the article's Digest, when it has one" })
  @IsBoolean()
  showDigest!: boolean;
}
