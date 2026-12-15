import { describe, expect, it, vi } from 'vitest';
import {
  queryFormType,
  queryObservations,
  requireObservationQueryApi,
} from './observationQueryClient.js';

describe('observationQueryClient', () => {
  it('throws when getObservationsByQuery is unavailable', () => {
    expect(() => requireObservationQueryApi({}, 'missing api')).toThrow(
      /getObservationsByQuery is required/
    );
  });

  it('calls getObservationsByQuery with normalized options', async () => {
    const getObservationsByQuery = vi.fn().mockResolvedValue([{ observationId: '1' }]);
    const api = { getObservationsByQuery };
    const filter = { field: 'data.hh_id', op: 'eq', value: 'hh-1' };

    const rows = await queryObservations(api, {
      formType: 'hh_person',
      includeDeleted: false,
      isDraft: false,
      filter,
      context: 'unit-test',
    });

    expect(rows).toHaveLength(1);
    expect(getObservationsByQuery).toHaveBeenCalledWith({
      formType: 'hh_person',
      includeDeleted: false,
      isDraft: false,
      filter,
    });
  });

  it('queryFormType delegates with defaults', async () => {
    const getObservationsByQuery = vi.fn().mockResolvedValue([]);
    const api = { getObservationsByQuery };

    await queryFormType(api, 'de_p_death', { context: 'death check' });

    expect(getObservationsByQuery).toHaveBeenCalledWith({
      formType: 'de_p_death',
      includeDeleted: false,
      isDraft: false,
    });
  });
});
