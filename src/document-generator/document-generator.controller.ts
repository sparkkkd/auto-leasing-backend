import { Controller } from '@nestjs/common';
import { DocumentGeneratorService } from './document-generator.service';

@Controller('document-generator')
export class DocumentGeneratorController {
  constructor(
    private readonly documentGeneratorService: DocumentGeneratorService,
  ) {}
}
