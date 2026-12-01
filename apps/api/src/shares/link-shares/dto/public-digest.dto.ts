import { ApiProperty } from '@nestjs/swagger';
import { DIGEST_KIND, type DigestKind, type PublicDigest } from '@shelfmark/contracts';

export class PublicDigestDto implements PublicDigest {
  @ApiProperty({ enum: Object.values(DIGEST_KIND) }) kind!: DigestKind;
  @ApiProperty() goal!: string;
  @ApiProperty({ type: [String] }) points!: string[];
}
