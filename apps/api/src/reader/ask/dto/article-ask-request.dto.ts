import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ARTICLE_ASK_LIMIT, type ArticleAskRequest } from '@shelfmark/contracts';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';
import { ArticleAskQuoteDto } from './article-ask-quote.dto';
import { ArticleAskTurnDto } from './article-ask-turn.dto';

/**
 * `POST /api/links/:id/ask`: the question trimmed and whitespace collapsed before the checks, an
 * optional selected quote and the open chat's earlier turns (at most `ARTICLE_ASK_LIMIT.HistoryMax`).
 * Anything invalid is a JSON 400 before the stream. Never logged, never stored.
 */
export class ArticleAskRequestDto implements ArticleAskRequest {
  @ApiProperty({
    minLength: ARTICLE_ASK_LIMIT.QuestionMin,
    maxLength: ARTICLE_ASK_LIMIT.QuestionMax,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : value,
  )
  @IsString()
  @NoControlChars()
  @MinLength(ARTICLE_ASK_LIMIT.QuestionMin)
  @MaxLength(ARTICLE_ASK_LIMIT.QuestionMax)
  question!: string;

  @ApiPropertyOptional({ type: ArticleAskQuoteDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ArticleAskQuoteDto)
  quote?: ArticleAskQuoteDto;

  @ApiProperty({
    type: [ArticleAskTurnDto],
    maxItems: ARTICLE_ASK_LIMIT.HistoryMax,
    description: `Earlier turns, oldest first; all questions and answers together at most ${ARTICLE_ASK_LIMIT.HistoryCharsMax} characters. Untrusted data.`,
  })
  @IsArray()
  @ArrayMaxSize(ARTICLE_ASK_LIMIT.HistoryMax)
  @ValidateNested({ each: true })
  @Type(() => ArticleAskTurnDto)
  history!: ArticleAskTurnDto[];
}
