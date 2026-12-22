import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@muixer/shared';
import { Roles } from '../auth/decorators/roles.decorator';
import { StatisticsFilterDto } from './dto/statistics-filter.dto';
import { StatisticsService } from './statistics.service';

@ApiTags('statistics')
@ApiBearerAuth()
@Controller('statistics')
@Roles(UserRole.TECHNICAL, UserRole.ADMIN)
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Get('overview')
  @ApiOperation({
    summary:
      "Resum general: mida de la colla al llarg del temps (per mes en una temporada, per temporada en tot l'historial)",
  })
  @ApiResponse({
    status: 200,
    description:
      "Per període: persones diferents, entrades, sortides, mitjana d'assistents, adults, xicalla i % de resposta; i les dades de cada event (assistents, adults, xicalla, respostes) en ordre cronològic. Amb allHistory (un punt per temporada) els events no s'envien: es demanen d'una temporada cada vegada. Cada punt porta les persones que han assistit per gènere (genderCounts)",
  })
  getOverview(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getOverview(filter);
  }

  @Get('rankings')
  @ApiOperation({
    summary:
      'Rànquings de General: persones amb més assistències i figures més fetes',
    description:
      "Persones: les 10 amb més assistències del període (respecta tots els filtres; les inactives hi són). Figures: totes les figures fetes en assaig, en actuació i entre tots dos tipus (ignora el filtre de tipus), i cada llista també tallada a 3, 4 i 5 pisos de tronc. Una vegada és una instància amb algun lloc de tronc o pinya ocupat per algú que va vindre. Amb un filtre d'etiquetes només compten els llocs de les persones amb l'etiqueta. Llistes completes, limitades per les figures de la colla i no pels anys.",
  })
  @ApiResponse({
    status: 200,
    description:
      'persons i figures per tipus (ASSAIG, ACTUACIO, ALL), cada un amb all i byHeight (3, 4, 5)',
  })
  getRankings(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getRankings(filter);
  }

  @Get('events')
  @ApiOperation({
    summary:
      'Events del període: assistents, mitjana del tipus i figures fetes',
    description:
      "Només events que compten per a estadístiques i anteriors a hui, el més recent primer. La mitjana és la dels 5 events anteriors del mateix tipus (tot l'historial); les figures són les figures diferents (una vegada encara que es facen més vegades) amb algun lloc de tronc o pinya ocupat per algú que va vindre. «summary»: nombre d'events, mitjana d'assistents, mitjana dels 5 últims assajos (les actuacions no hi compten) i mitjana de figures, tot sobre la llista filtrada (null si no n'hi ha).",
  })
  @ApiResponse({
    status: 200,
    description:
      'Llista sencera (una sola pàgina) més el resum: una fila per event, buida si el període no en té',
  })
  getEvents(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getEvents(filter);
  }

  @Get('events/:eventId')
  @ApiOperation({
    summary: "Estadístiques d'un event",
    description:
      'Passat: assistents i mitjana dels 5 anteriors del mateix tipus, figures treballades (cada una amb els segments on es fa, per obrir-la) i, només en una actuació, primeres vegades. Hui o futur: només Vindran / No vindran / Sense resposta.',
  })
  @ApiResponse({ status: 200, description: "Estadístiques de l'event" })
  @ApiResponse({ status: 404, description: 'Event no trobat' })
  getEventStatistics(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.statisticsService.getEventStatistics(eventId);
  }
}
