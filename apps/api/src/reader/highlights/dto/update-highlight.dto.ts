import { ApiProperty } from '@nestjs/swagger';
import { HIGHLIGHT_LIMIT, type UpdateHighlightRequest } from '@shelfmark/contracts';
import { IsString, MaxLength, ValidateIf } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';
import { TrimString } from '../../../folders/dto/trim-string.decorator';

export class UpdateHighlightDto implements UpdateHighlightRequest {
  @ApiProperty({
    maxLength: HIGHLIGHT_LIMIT.NoteMax,
    nullable: true,
    type: String,
    description: 'The note; `null` or blank removes it',
  })
  @ValidateIf((_, value: unknown) => value !== null)
  @TrimString()
  @IsString()
  @NoControlChars(true)
  @MaxLength(HIGHLIGHT_LIMIT.NoteMax)
  note!: string | null;
}
