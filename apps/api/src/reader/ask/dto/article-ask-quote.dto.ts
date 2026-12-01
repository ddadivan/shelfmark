import { ApiProperty } from '@nestjs/swagger';
import { ARTICLE_ASK_LIMIT, type ArticleAskQuote } from '@shelfmark/contracts';
import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';

/** Largest block number a request may name before the service bounds it by the copy's blocks. */
const BLOCK_NUMBER_MAX = 100_000;

/** The passage the person selected before asking. */
export class ArticleAskQuoteDto implements ArticleAskQuote {
  @ApiProperty({ minLength: 1, maxLength: ARTICLE_ASK_LIMIT.QuoteMax })
  @IsString()
  @NoControlChars(true)
  @MinLength(1)
  @MaxLength(ARTICLE_ASK_LIMIT.QuoteMax)
  text!: string;

  @ApiProperty({
    minimum: 1,
    description: '`blockIndex + 1` of the passage; 400 when the copy has fewer blocks',
  })
  @IsInt()
  @Min(1)
  @Max(BLOCK_NUMBER_MAX)
  blockNumber!: number;
}
