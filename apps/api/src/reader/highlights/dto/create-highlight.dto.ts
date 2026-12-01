import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { HIGHLIGHT_LIMIT, type CreateHighlightRequest } from '@shelfmark/contracts';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';
import { TrimString } from '../../../folders/dto/trim-string.decorator';

/** Largest offset a `integer` column holds; the canonical text is far smaller. */
const OFFSET_MAX = 2_147_483_647;

export class CreateHighlightDto implements CreateHighlightRequest {
  @ApiProperty({ minimum: 0, description: 'Offset of the first character in the canonical text' })
  @IsInt()
  @Min(0)
  @Max(OFFSET_MAX)
  startOffset!: number;

  @ApiProperty({ minimum: 1, description: 'Offset after the last character' })
  @IsInt()
  @Min(1)
  @Max(OFFSET_MAX)
  endOffset!: number;

  @ApiProperty({
    minLength: 1,
    maxLength: HIGHLIGHT_LIMIT.TextMax,
    description: 'The selected passage; must equal the stored copy at the given offsets',
  })
  @IsString()
  @NoControlChars(true)
  @MinLength(1)
  @MaxLength(HIGHLIGHT_LIMIT.TextMax)
  text!: string;

  @ApiPropertyOptional({
    maxLength: HIGHLIGHT_LIMIT.NoteMax,
    nullable: true,
    type: String,
    description: 'Plain text; trimmed, blank = none',
  })
  @IsOptional()
  @TrimString()
  @IsString()
  @NoControlChars(true)
  @MaxLength(HIGHLIGHT_LIMIT.NoteMax)
  note?: string | null;
}
