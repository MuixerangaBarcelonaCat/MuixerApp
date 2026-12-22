import { Test } from '@nestjs/testing';
import { UserRole } from '@muixer/shared';
import { ROLES_KEY } from '../auth/constants/auth.constants';
import { StatisticsPersonsQueryDto } from './dto/statistics-persons-query.dto';
import { StatisticsController } from './statistics.controller';
import { StatisticsService } from './statistics.service';

describe('StatisticsController', () => {
  let controller: StatisticsController;
  let service: Record<'getOverview' | 'getPersons' | 'getPersonDetail' | 'getFigures' | 'getFigureDetail' | 'getDirections' | 'getEvents' | 'getEventStatistics' | 'getRankings', jest.Mock>;

  beforeEach(async () => {
    service = { getOverview: jest.fn().mockResolvedValue({}), getPersons: jest.fn().mockResolvedValue({}),
      getPersonDetail: jest.fn().mockResolvedValue({}), getFigures: jest.fn().mockResolvedValue([]),
      getFigureDetail: jest.fn().mockResolvedValue({}), getDirections: jest.fn().mockResolvedValue({ persons: [], entries: [] }),
      getEvents: jest.fn().mockResolvedValue([]), getEventStatistics: jest.fn().mockResolvedValue({}),
      getRankings: jest.fn().mockResolvedValue({}),
    };
    const module = await Test.createTestingModule({
      controllers: [StatisticsController],
      providers: [{ provide: StatisticsService, useValue: service }],
    }).compile();
    controller = module.get(StatisticsController);
  });

  it('is restricted to TECHNICAL and ADMIN', () => {
    expect(Reflect.getMetadata(ROLES_KEY, StatisticsController)).toEqual([UserRole.TECHNICAL, UserRole.ADMIN]);
  });

  it('passes the persons query through to the service', async () => {
    const query = Object.assign(new StatisticsPersonsQueryDto(), { search: 'pep' });
    await controller.getPersons(query);
    expect(service.getPersons).toHaveBeenCalledWith(query);
  });

  it('passes the overview filter through to the service', async () => {
    await controller.getOverview({ seasonId: 's1' });
    expect(service.getOverview).toHaveBeenCalledWith({ seasonId: 's1' });
  });

  it('passes only the person id through to the service', async () => {
    await controller.getPersonDetail('p1');
    expect(service.getPersonDetail).toHaveBeenCalledWith('p1');
  });

  it('passes the figures filter through to the service', async () => {
    await controller.getFigures({ seasonId: 's1' });
    expect(service.getFigures).toHaveBeenCalledWith({ seasonId: 's1' });
  });

  it('passes the template id and filter through for the figure detail', async () => {
    await controller.getFigureDetail('t1', { seasonId: 's1' });
    expect(service.getFigureDetail).toHaveBeenCalledWith('t1', { seasonId: 's1' });
  });

  it('passes the directions filter through to the service', async () => {
    await controller.getDirections({ seasonId: 's1' });
    expect(service.getDirections).toHaveBeenCalledWith({ seasonId: 's1' });
  });

  it('passes the events filter through to the service', async () => {
    await controller.getEvents({ seasonId: 's1' });
    expect(service.getEvents).toHaveBeenCalledWith({ seasonId: 's1' });
  });

  it('passes the rankings filter through to the service', async () => {
    await controller.getRankings({ seasonId: 's1' });
    expect(service.getRankings).toHaveBeenCalledWith({ seasonId: 's1' });
  });

  it('passes the event id through for the event view', async () => {
    await controller.getEventStatistics('e1');
    expect(service.getEventStatistics).toHaveBeenCalledWith('e1');
  });

  it('no longer exposes the data-quality endpoint', () => {
    expect('getDataQuality' in controller).toBe(false);
  });

  it('no longer exposes the positions endpoints', () => {
    expect('getPositions' in controller).toBe(false);
    expect('getTemplatePersons' in controller).toBe(false);
  });
});
