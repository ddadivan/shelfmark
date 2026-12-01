import { ApiProperty } from '@nestjs/swagger';
import {
  DIGEST_KIND,
  DIGEST_LIMIT,
  DIGEST_SOURCE,
  type DigestKind,
  type DigestSource,
  type PutLinkDigestRequest,
} from '@shelfmark/contracts';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';

/** `PUT /api/links/:id/digest`: stores or replaces the Digest. Unknown fields are refused. */
export class PutLinkDigestDto implements PutLinkDigestRequest {
  @ApiProperty({ enum: Object.values(DIGEST_KIND) })
  @IsIn(Object.values(DIGEST_KIND))
  kind!: DigestKind;

  @ApiProperty({
    maxLength: DIGEST_LIMIT.GoalMax,
    description: 'The reader goal; kept only with kind `goal`, else stored as ""',
  })
  @IsString()
  @NoControlChars()
  @MaxLength(DIGEST_LIMIT.GoalMax)
  goal!: string;

  @ApiProperty({ type: [String], maxItems: DIGEST_LIMIT.PointsMax })
  @IsArray()
  @ArrayMaxSize(DIGEST_LIMIT.PointsMax)
  @IsString({ each: true })
  @NoControlChars(true, { each: true })
  @MaxLength(DIGEST_LIMIT.PointMax, { each: true })
  points!: string[];

  @ApiProperty({
    type: [String],
    maxItems: DIGEST_LIMIT.QuotesMax,
    description: 'Ids of own highlights of this link; others are dropped',
  })
  @IsArray()
  @ArrayMaxSize(DIGEST_LIMIT.QuotesMax)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  quoteIds!: string[];

  @ApiProperty({ enum: Object.values(DIGEST_SOURCE) })
  @IsIn(Object.values(DIGEST_SOURCE))
  source!: DigestSource;
}
