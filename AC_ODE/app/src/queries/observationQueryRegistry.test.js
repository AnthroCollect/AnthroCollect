import { describe, expect, it } from 'vitest';
import {
  byDataFieldEq,
  byDataFieldOr,
  byHouseholdId,
  byObservationIds,
  byObservationId,
  byPersonIds,
  byPersonRefs,
  byPersonIdentity,
  byHhVillageName,
  byPersonVillage,
  byPersonResValidationVillage,
  byPersonInVillage,
  buildDynamicChoiceFilter,
} from './observationQueryRegistry.js';

describe('observationQueryRegistry', () => {
  it('builds observation id filter', () => {
    expect(byObservationId('obs-1')).toEqual({
      field: 'observation_id',
      op: 'eq',
      value: 'obs-1',
    });
  });

  it('builds household id filter', () => {
    expect(byHouseholdId('hh-1')).toEqual({
      field: 'data.hh_id',
      op: 'eq',
      value: 'hh-1',
    });
  });

  it('builds person id OR filter with dedupe', () => {
    expect(byPersonIds(['p-1', 'p-1', ' ', 'p-2'])).toEqual({
      op: 'or',
      conditions: [
        { field: 'data.p_id', op: 'eq', value: 'p-1' },
        { field: 'data.p_id', op: 'eq', value: 'p-2' },
      ],
    });
  });

  it('builds observation id OR filter with dedupe', () => {
    expect(byObservationIds(['obs-1', '', 'obs-1', 'obs-2'])).toEqual({
      op: 'or',
      conditions: [
        { field: 'observation_id', op: 'eq', value: 'obs-1' },
        { field: 'observation_id', op: 'eq', value: 'obs-2' },
      ],
    });
  });

  it('builds person ref filter across p_id and observation_id', () => {
    expect(byPersonRefs(['p-1', 'p-2'])).toEqual({
      op: 'or',
      conditions: [
        { field: 'data.p_id', op: 'eq', value: 'p-1' },
        { field: 'data.p_id', op: 'eq', value: 'p-2' },
        { field: 'observation_id', op: 'eq', value: 'p-1' },
        { field: 'observation_id', op: 'eq', value: 'p-2' },
      ],
    });
  });

  it('builds person identity filter on canonical p_id', () => {
    expect(byPersonIdentity('p-1')).toEqual({
      field: 'data.p_id',
      op: 'eq',
      value: 'p-1',
    });
  });

  it('builds OR filter for data field tuples', () => {
    expect(
      byDataFieldOr([
        { field: 'hh_id', value: '1' },
        { field: 'hh_number', value: 2 },
      ])
    ).toEqual({
      op: 'or',
      conditions: [
        { field: 'data.hh_id', op: 'eq', value: '1' },
        { field: 'data.hh_number', op: 'eq', value: 2 },
      ],
    });
  });

  it('builds single-field helpers', () => {
    expect(byDataFieldEq('p_id', 'p-2')).toEqual({
      field: 'data.p_id',
      op: 'eq',
      value: 'p-2',
    });
  });

  it('builds household village filter on hh_village_name', () => {
    expect(byHhVillageName('kopria')).toEqual({
      field: 'data.hh_village_name',
      op: 'eq',
      value: 'kopria',
    });
  });

  it('builds person village filter on village', () => {
    expect(byPersonVillage('kopria')).toEqual({
      field: 'data.village',
      op: 'eq',
      value: 'kopria',
    });
  });

  it('builds person residential validation village filter', () => {
    expect(byPersonResValidationVillage('kopria')).toEqual({
      field: 'data.p_hh_res_validation',
      op: 'eq',
      value: 'kopria',
    });
  });

  it('builds person village filter across village and p_hh_res_validation', () => {
    expect(byPersonInVillage('kopria')).toEqual({
      op: 'or',
      conditions: [
        { field: 'data.village', op: 'eq', value: 'kopria' },
        { field: 'data.p_hh_res_validation', op: 'eq', value: 'kopria' },
      ],
    });
  });

  describe('buildDynamicChoiceFilter', () => {
    it('uses indexed hh_id and p_id builders for hh_person', () => {
      expect(buildDynamicChoiceFilter({ hh_id: 'hh-1', p_id: 'p-1' }, 'hh_person')).toEqual({
        op: 'and',
        conditions: [
          { field: 'data.hh_id', op: 'eq', value: 'hh-1' },
          { field: 'data.p_id', op: 'eq', value: 'p-1' },
        ],
      });
    });

    it('maps hh_village_name on household queries', () => {
      expect(buildDynamicChoiceFilter({ hh_village_name: 'kopria' }, 'household')).toEqual({
        field: 'data.hh_village_name',
        op: 'eq',
        value: 'kopria',
      });
    });

    it('maps hh_village_name on hh_person to p_hh_res_validation', () => {
      expect(buildDynamicChoiceFilter({ hh_village_name: 'kopria' }, 'hh_person')).toEqual({
        field: 'data.p_hh_res_validation',
        op: 'eq',
        value: 'kopria',
      });
    });

    it('combines multiple indexed params', () => {
      expect(
        buildDynamicChoiceFilter({ sex: 'male', p_hh_res_validation: 'kopria' }, 'hh_person')
      ).toEqual({
        op: 'and',
        conditions: [
          { field: 'data.sex', op: 'eq', value: 'male' },
          { field: 'data.p_hh_res_validation', op: 'eq', value: 'kopria' },
        ],
      });
    });

    it('aliases village to hh_village_name on household', () => {
      expect(buildDynamicChoiceFilter({ village: 'kopria' }, 'household')).toEqual({
        field: 'data.hh_village_name',
        op: 'eq',
        value: 'kopria',
      });
    });
  });
});
