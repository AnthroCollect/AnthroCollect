export function requireObservationQueryApi(formulusApi, context = 'query') {
  if (!formulusApi || typeof formulusApi.getObservationsByQuery !== 'function') {
    throw new Error(
      `Formulus getObservationsByQuery is required for ${context}. ` +
        'This app intentionally does not support legacy query fallbacks.'
    );
  }
  return formulusApi;
}

export async function queryObservations(
  formulusApi,
  { formType, filter, includeDeleted = false, isDraft = false, context = 'query' }
) {
  const api = requireObservationQueryApi(formulusApi, context);
  if (!formType) {
    throw new Error(`Missing formType for ${context}.`);
  }
  const options = {
    formType,
    includeDeleted,
    isDraft,
  };
  if (filter) options.filter = filter;
  return api.getObservationsByQuery(options);
}

export function queryFormType(formulusApi, formType, options = {}) {
  return queryObservations(formulusApi, {
    ...options,
    formType,
    context: options.context || `query ${formType}`,
  });
}
