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
import { StatisticsPersonsQueryDto } from './dto/statistics-persons-query.dto';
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
      "Persones: totes les que han assistit en el període, per nombre d'assistències (respecta tots els filtres; les inactives hi són). Figures: totes les figures fetes en assaig, en actuació i entre tots dos tipus (ignora el filtre de tipus), i cada llista també tallada a 3, 4 i 5 pisos de tronc. Una vegada és una instància amb algun lloc de tronc o pinya ocupat per algú que va vindre. Amb un filtre d'etiquetes només compten els llocs de les persones amb l'etiqueta. Llistes completes, limitades per les figures de la colla i no pels anys.",
  })
  @ApiResponse({
    status: 200,
    description:
      'persons i figures per tipus (ASSAIG, ACTUACIO, ALL), cada un amb all i byHeight (3, 4, 5)',
  })
  getRankings(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getRankings(filter);
  }

  @Get('persons')
  @ApiOperation({
    summary:
      'Persones: assistències del període, últimes assistències, ratxa i resum de la colla',
    description:
      "Cada fila porta els assistits i el % d'assistència del període, i les últimes 10 assistències (tots dos tipus d'event, ignorant el filtre de tipus). L'última assistència i la ratxa es calculen sobre tot l'historial; la ratxa es compara amb els llindars de la colla. El resum no depèn de la cerca ni de la pàgina: les persones diferents (adults/xicalla) i el recompte per gènere (sense gènere = «unknown») compten qui ha assistit en el període. Les inactives només ixen amb includeInactive (i si han participat en el període). summary.overStreakCount compta les possibles baixes: persones actives i no provisionals que passen el llindar de ratxa, siga quina siga la temporada, el tipus o les etiquetes; amb onlyOverStreak les files són eixes persones (la cerca, l'ordre i la paginació s'hi apliquen).",
  })
  @ApiResponse({
    status: 200,
    description: 'Llista paginada de files per persona, més el resum',
  })
  getPersons(@Query() query: StatisticsPersonsQueryDto) {
    return this.statisticsService.getPersons(query);
  }

  @Get('persons/:personId')
  @ApiOperation({
    summary: "Detall d'una persona: ratxa i tot l'historial d'events",
    description:
      "Sense filtres: tot l'historial i tots dos tipus d'event. Una estrena («debut») és la primera actuació registrada i assistida en una posició d'una figura.",
  })
  @ApiResponse({
    status: 200,
    description:
      'Ratxa i llindars de la colla, si és una possible baixa, i els events (més antic primer) amb el resultat i els llocs de tronc i pinya ocupats; les direccions no hi són',
  })
  @ApiResponse({ status: 404, description: 'Persona no trobada' })
  getPersonDetail(@Param('personId', ParseUUIDPipe) personId: string) {
    return this.statisticsService.getPersonDetail(personId);
  }

  @Get('figures')
  @ApiOperation({
    summary:
      'Figures fetes en el període, ordenades per vegades, amb el resum de figures per event',
    description:
      "Una figura és una plantilla amb algun lloc de tronc o pinya ocupat per algú que va vindre; les instàncies d'una mateixa plantilla en un event compten una sola vegada en el resum. «summary»: mitjana de figures per assaig i per actuació del període (els events sense figures compten 0; null si no n'hi ha del tipus) i figures diferents fetes. Amb un filtre d'etiquetes només compten els llocs ocupats per persones amb l'etiqueta, i per això les mitjanes queden esbiaixades a la baixa.",
  })
  @ApiResponse({
    status: 200,
    description:
      'Llista sencera (una sola pàgina) més el resum: per figura, vegades en assaig i en actuació (una per instància), última vegada i persones diferents',
  })
  getFigures(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getFigures(filter);
  }

  @Get('figures/:templateId')
  @ApiOperation({
    summary:
      "Detall d'una figura: cronologia per event, amb qui va fer cada lloc",
    description:
      'Les ocurrències van del més recent al més antic, una per event, amb una entrada per instància (segment i etiqueta). Cada instància té els llocs: posicions de pinya (Mans, Laterals, Vents…), pisos del tronc (Base, Pis {z}) i direccions (Figura, Pinya, Xicalla). Només compten les persones que van vindre; les inactives hi són, marcades.',
  })
  @ApiResponse({
    status: 200,
    description: 'Xifres de la figura i ocurrències per event',
  })
  @ApiResponse({
    status: 404,
    description: 'La figura no té cap participació en el període',
  })
  getFigureDetail(
    @Param('templateId', ParseUUIDPipe) templateId: string,
    @Query() filter: StatisticsFilterDto,
  ) {
    return this.statisticsService.getFigureDetail(templateId, filter);
  }

  @Get('directions')
  @ApiOperation({
    summary: 'Direccions: qui ha dirigit cada figura i, en xicalla, quins infants',
    description:
      "Només direccions de xicalla, figura i pinya de persones que van assistir. Una entrada per figura dirigida i tipus de direcció (les més antigues primer), amb els directors i, en xicalla, qui ocupava el pis més alt del tronc; «persons» llista totes les persones citades, les inactives també. Només compta el període (seasonId o allHistory): el tipus d'event i les etiquetes s'ignoren.",
  })
  @ApiResponse({
    status: 200,
    description: 'Entrades i persones (llistes buides si no hi ha direccions)',
  })
  getDirections(@Query() filter: StatisticsFilterDto) {
    return this.statisticsService.getDirections(filter);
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
