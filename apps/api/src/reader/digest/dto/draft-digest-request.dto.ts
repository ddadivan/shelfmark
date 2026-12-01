import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DIGEST_KIND,
  DIGEST_LIMIT,
  type DigestKind,
  type DraftDigestRequest,
} from '@shelfmark/contracts';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';

/** `POST /api/links/:id/digest/draft`. Unknown fields are refused. */
export class DraftDigestRequestDto implements DraftDigestRequest {
  @ApiProperty({ enum: Object.values(DIGEST_KIND) })
  @IsIn(Object.values(DIGEST_KIND))
  kind!: DigestKind;

  @ApiPropertyOptional({ maxLength: DIGEST_LIMIT.GoalMax })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : value,
  )
  @IsString()
  @NoControlChars()
  @MaxLength(DIGEST_LIMIT.GoalMax)
  goal?: string;
}
