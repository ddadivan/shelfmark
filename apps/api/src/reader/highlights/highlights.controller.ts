import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { HIGHLIGHT_SORT, type AuthUser } from '@shelfmark/contracts';
import { CurrentUser } from '../../common/auth/current-user.decorator';
import { RATE_LIMIT } from '../../common/rate-limit/models/rate-limit.const';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { HighlightArticlesResponseDto } from './dto/highlight-articles-response.dto';
import { HighlightListQueryDto } from './dto/highlight-list-query.dto';
import { HighlightListResponseDto } from './dto/highlight-list-response.dto';
import { HighlightRevisitQueryDto } from './dto/highlight-revisit-query.dto';
import { HighlightRevisitResponseDto } from './dto/highlight-revisit-response.dto';
import { HighlightSummaryResponseDto } from './dto/highlight-summary-response.dto';
import { HighlightDto } from './dto/highlight.dto';
import { UpdateHighlightDto } from './dto/update-highlight.dto';
import { HighlightsService } from './highlights.service';

/** `HIGHLIGHT_ENDPOINT.Highlight`, `List`, `Summary` and `Revisit`. Thin. */
@ApiTags('highlights')
@Controller('highlights')
export class HighlightsController {
  constructor(private readonly highlights: HighlightsService) {}

  @Get()
  @RateLimit(RATE_LIMIT.HighlightRead)
  @ApiExtraModels(HighlightListResponseDto, HighlightArticlesResponseDto)
  @ApiOkResponse({
    description: '`sort=article` answers the grouped shape, otherwise the flat one',
    schema: {
      oneOf: [
        { $ref: getSchemaPath(HighlightListResponseDto) },
        { $ref: getSchemaPath(HighlightArticlesResponseDto) },
      ],
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid query or cursor' })
  @ApiOperation({
    summary: 'Highlights across links',
    description:
      "The session user's highlights of live links, newest first or grouped by article, optionally filtered by words in the passage or note. Keyset pages.",
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: HighlightListQueryDto,
  ): Promise<HighlightListResponseDto | HighlightArticlesResponseDto> {
    return query.sort === HIGHLIGHT_SORT.Article
      ? this.highlights.listByArticle(user.id, query)
      : this.highlights.listNewest(user.id, query);
  }

  // `summary` and `revisit` are declared before `:id`; the verbs differ, but keep the order obvious.
  @Get('summary')
  @RateLimit(RATE_LIMIT.HighlightRead)
  @ApiOkResponse({ type: HighlightSummaryResponseDto })
  @ApiOperation({ summary: 'Highlight counts for the sidebar (live links only)' })
  summary(@CurrentUser() user: AuthUser): Promise<HighlightSummaryResponseDto> {
    return this.highlights.summary(user.id);
  }

  @Get('revisit')
  @RateLimit(RATE_LIMIT.HighlightRead)
  @ApiOkResponse({ type: HighlightRevisitResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid exclude list' })
  @ApiOperation({
    summary: 'Highlights to revisit',
    description:
      'Three random own highlights older than 30 days of live links; `exclude` lists the ids already shown.',
  })
  revisit(
    @CurrentUser() user: AuthUser,
    @Query() query: HighlightRevisitQueryDto,
  ): Promise<HighlightRevisitResponseDto> {
    return this.highlights.revisit(user.id, query.exclude ?? []);
  }

  @Patch(':id')
  @RateLimit(RATE_LIMIT.HighlightWrite)
  @ApiOkResponse({ type: HighlightDto })
  @ApiNotFoundResponse({ description: 'Unknown, foreign or received highlight' })
  @ApiBadRequestResponse({ description: 'Invalid id or note' })
  @ApiOperation({ summary: 'Set or clear the note of an own highlight' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateHighlightDto,
  ): Promise<HighlightDto> {
    return this.highlights.updateNote(user.id, id, body.note);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(RATE_LIMIT.HighlightWrite)
  @ApiNoContentResponse({ description: 'Removed' })
  @ApiNotFoundResponse({ description: 'Unknown or foreign highlight' })
  @ApiOperation({ summary: 'Remove a highlight (own or received)' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.highlights.remove(user.id, id);
  }
}
