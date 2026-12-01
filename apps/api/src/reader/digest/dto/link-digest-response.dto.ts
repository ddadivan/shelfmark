import { ApiProperty } from '@nestjs/swagger';
import {
  DIGEST_KIND,
  DIGEST_LIMIT,
  DIGEST_SOURCE,
  type DigestKind,
  type DigestSource,
  type LinkDigest,
} from '@shelfmark/contracts';

export class LinkDigestResponseDto implements LinkDigest {
  @ApiProperty({ enum: Object.values(DIGEST_KIND) })
  kind!: DigestKind;

  @ApiProperty({ maxLength: DIGEST_LIMIT.GoalMax })
  goal!: string;

  @ApiProperty({ type: [String], maxItems: DIGEST_LIMIT.PointsMax })
  points!: string[];

  @ApiProperty({ type: [String], description: 'Own highlights of the link that still exist' })
  quoteIds!: string[];

  @ApiProperty({ enum: Object.values(DIGEST_SOURCE) })
  source!: DigestSource;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
