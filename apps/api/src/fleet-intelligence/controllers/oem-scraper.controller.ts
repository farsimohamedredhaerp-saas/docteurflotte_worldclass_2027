import { Controller, Post, Body, HttpException, HttpStatus, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { UserRole } from '@docteurflotte/contracts';
import {
  OemScraperService,
  OEMIngestDto,
  OEMTemplateResult,
  BulkCatalogImportDto,
  BulkCrawlResult,
} from '../services/oem-scraper.service';

@Controller('api/v1/oem-scraper')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OemScraperController {
  constructor(private readonly oemScraperService: OemScraperService) {}

  @Post('resolve-and-ingest')
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.TENANT_ADMIN, UserRole.FLEET_MANAGER, UserRole.MAINTENANCE_SUPERVISOR)
  async resolveAndIngest(@Body() body: OEMIngestDto): Promise<OEMTemplateResult> {
    if (!body.vin && (!body.make || !body.model)) {
      throw new HttpException(
        'Fournissez soit un VIN de 17 caractères, soit au minimum la marque et le modèle.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.oemScraperService.resolveAndIngest(body);
  }

  @Post('bulk-crawl-catalog')
  @Roles(UserRole.PLATFORM_ADMIN)
  async bulkCrawlCatalog(@Body() body: BulkCatalogImportDto): Promise<BulkCrawlResult> {
    return this.oemScraperService.bulkCrawlCatalog(body);
  }
}

