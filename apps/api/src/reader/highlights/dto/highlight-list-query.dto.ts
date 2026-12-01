import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  HIGHLIGHT_LIMIT,
  HIGHLIGHT_SORT,
  LINK_LIMIT,
  PAGE_LIMIT,
  type HighlightListQuery,
  type HighlightSort,
} from '@shelfmark/contracts';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';
import { TrimString } from '../../../folders/dto/trim-string.decorator';

export class HighlightListQueryDto implements HighlightListQuery {
  @ApiPropertyOptional({
    maxLength: LINK_LIMIT.QueryMax,
    description: `Words (at most ${LINK_LIMIT.QueryTermsMax} are used) matched against the passage and the note`,
  })
  @IsOptional()
  @TrimString()
  @IsString()
  @NoControlChars()
  @MaxLength(LINK_LIMIT.QueryMax)
  q?: string;

  @ApiPropertyOptional({ enum: Object.values(HIGHLIGHT_SORT), default: HIGHLIGHT_SORT.Newest })
  @IsOptional()
  @IsIn(Object.values(HIGHLIGHT_SORT))
  sort?: HighlightSort;

  @ApiPropertyOptional({ maxLength: PAGE_LIMIT.CursorMax })
  @IsOptional()
  @IsString()
  @MaxLength(PAGE_LIMIT.CursorMax)
  cursor?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: HIGHLIGHT_LIMIT.ListPageMax,
    default: HIGHLIGHT_LIMIT.ListPageMax,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(HIGHLIGHT_LIMIT.ListPageMax)
  limit?: number;
}
