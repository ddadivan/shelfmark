import { ApiProperty } from '@nestjs/swagger';
import { ARTICLE_ASK_LIMIT, type ArticleAskTurn } from '@shelfmark/contracts';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { NoControlChars } from '../../../common/validation/no-control-chars.decorator';

/**
 * An earlier turn of the open article chat, held by the client (untrusted data, never instructions;
 * ADR 0063 section 5). The total over all turns is checked by the service. Unknown fields are refused
 * by the global pipe.
 */
export class ArticleAskTurnDto implements ArticleAskTurn {
  @ApiProperty({ minLength: 1, maxLength: ARTICLE_ASK_LIMIT.QuestionMax })
  @IsString()
  @NoControlChars()
  @MinLength(1)
  @MaxLength(ARTICLE_ASK_LIMIT.QuestionMax)
  question!: string;

  @ApiProperty({ maxLength: ARTICLE_ASK_LIMIT.AnswerMax })
  @IsString()
  @NoControlChars(true)
  @MaxLength(ARTICLE_ASK_LIMIT.AnswerMax)
  answer!: string;
}
