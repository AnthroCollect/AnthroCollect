import {
  andFilter,
  buildQueryFilter,
  dataEq,
  orFilter,
  parseLegacyWhereClause,
} from '../utils/observationFilterUtils';

function hasValue(value) {
  return value !== undefined && value !== null && value !== '';
}

export function byObservationId(observationId) {
  if (!hasValue(observationId)) return undefined;
  return { field: 'observation_id', op: 'eq', value: String(observationId) };
}

export function byDataFieldEq(field, value) {
  if (!hasValue(field) || !hasValue(value)) return undefined;
  return dataEq(String(field), String(value));
}

/** Household form: indexed via observationIndexes hh_village_name. */
export function byHhVillageName(village) {
  if (!hasValue(village)) return undefined;
  return dataEq('hh_village_name', String(village));
}

/** hh_person: indexed via observationIndexes village. */
export function byPersonVillage(village) {
  if (!hasValue(village)) return undefined;
  return dataEq('village', String(village));
}

/** hh_person residential validation village (indexed). */
export function byPersonResValidationVillage(village) {
  if (!hasValue(village)) return undefined;
  return dataEq('p_hh_res_validation', String(village));
}

export function byPersonInVillage(village) {
  if (!hasValue(village)) return undefined;
  return orFilter(byPersonVillage(village), byPersonResValidationVillage(village));
}

export function byHouseholdId(hhId) {
  if (!hasValue(hhId)) return undefined;
  return dataEq('hh_id', String(hhId));
}

export function byPersonIds(personIds) {
  const uniqueIds = [
    ...new Set((personIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
  ];
  if (uniqueIds.length === 0) return undefined;
  return orFilter(...uniqueIds.map((id) => dataEq('p_id', id)));
}

export function byObservationIds(observationIds) {
  const uniqueIds = [
    ...new Set((observationIds || []).map((id) => String(id || '').trim()).filter(Boolean)),
  ];
  if (uniqueIds.length === 0) return undefined;
  return orFilter(
    ...uniqueIds.map((id) => ({
      field: 'observation_id',
      op: 'eq',
      value: id,
    }))
  );
}

export function byPersonRefs(personRefs) {
  const uniqueIds = [
    ...new Set((personRefs || []).map((id) => String(id || '').trim()).filter(Boolean)),
  ];
  if (uniqueIds.length === 0) return undefined;
  return orFilter(
    ...uniqueIds.map((id) => dataEq('p_id', id)),
    ...uniqueIds.map((id) => ({
      field: 'observation_id',
      op: 'eq',
      value: id,
    }))
  );
}

export function byPersonIdentity(personId) {
  if (!hasValue(personId)) return undefined;
  return dataEq('p_id', String(personId));
}

export function byDataFieldOr(fieldValues) {
  const conditions = (fieldValues || [])
    .filter(({ value }) => hasValue(value))
    .map(({ field, value }) => dataEq(field, value));
  if (conditions.length === 0) return undefined;
  return orFilter(...conditions);
}

/**
 * Maps x-dynamicEnum / query param keys to indexed registry predicates.
 * Keys must match observationIndexes in app.config.json where possible.
 */
const PARAM_FILTER_BUILDERS = {
  hh_id: (value) => byHouseholdId(value),
  p_id: (value) => byPersonIdentity(value),
  hh_village_name: (value) => byHhVillageName(value),
  village: (value) => byPersonVillage(value),
  p_hh_res_validation: (value) => byPersonResValidationVillage(value),
  sex: (value) => byDataFieldEq('sex', value),
};

/** Form-type overrides when schemas reuse field names across form types. */
function resolveParamBuilder(paramKey, formType) {
  if (formType === 'household' && paramKey === 'village') {
    return (value) => byHhVillageName(value);
  }
  if (formType === 'hh_person' && paramKey === 'hh_village_name') {
    return (value) => byPersonResValidationVillage(value);
  }
  return PARAM_FILTER_BUILDERS[paramKey] ?? null;
}

function paramsToIndexedFilter(params, formType) {
  const conditions = [];
  for (const [key, value] of Object.entries(params || {})) {
    if (key === '_config' || key.startsWith('_')) continue;
    if (!hasValue(value)) continue;

    const builder = resolveParamBuilder(key, formType);
    const cond = builder ? builder(value) : dataEq(key, String(value));
    if (cond) conditions.push(cond);
  }
  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions[0];
  return andFilter(...conditions);
}

/**
 * Build an ObservationFilter for dynamic choice lists and in-form queries.
 * Uses indexed predicates for known param keys; merges legacy WHERE when present.
 */
export function buildDynamicChoiceFilter(params, formType, whereClause) {
  const fromParams = paramsToIndexedFilter(params, formType);
  const fromWhere = whereClause ? parseLegacyWhereClause(whereClause) : undefined;
  if (fromParams && fromWhere) return andFilter(fromParams, fromWhere);
  return fromParams ?? fromWhere;
}

/** @deprecated Prefer buildDynamicChoiceFilter with formType for indexed params. */
export function fromDynamicParams(params, whereClause, formType) {
  if (formType) return buildDynamicChoiceFilter(params, formType, whereClause);
  return buildQueryFilter(params, whereClause);
}
