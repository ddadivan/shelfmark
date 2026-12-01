import { ApiPropertyOptional } from '@nestjs/swagger';
import { HIGHLIGHT_LIMIT } from '@shelfmark/contracts';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';

/** One value, a repeated parameter or a comma list all become a list of ids. */
function toIds(value: unknown): unknown {
  const parts = Array.isArray(value) ? value : [value];
  if (!parts.every((part) => typeof part === 'string')) return value;
  return parts
    .flatMap((part: string) => part.split(','))
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

export class HighlightRevisitQueryDto {
  @ApiPropertyOptional({
    type: [String],
    maxItems: HIGHLIGHT_LIMIT.RevisitExcludeMax,
    description: 'Ids already shown ("Show others"); repeat the parameter or separate by commas',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toIds(value))
  @IsArray()
  @ArrayMaxSize(HIGHLIGHT_LIMIT.RevisitExcludeMax)
  @IsUUID('all', { each: true })
  exclude?: string[];
}
