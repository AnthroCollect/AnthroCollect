/**
 * Helpers for Formulus getObservationsByQuery (structured ObservationFilter AST).
 */
import { byDataFieldOr } from '../queries/observationQueryRegistry';
import { queryFormType } from '../queries/observationQueryClient';

/**
 * Fetch observations for a form type matching any of the field=value pairs (OR).
 * Single query via structured filter (uses local indexes when configured).
 */
export async function getObservationsByDataOr(formulusApi, formType, fieldValues) {
  const filter = byDataFieldOr(fieldValues);
  if (!filter) return [];
  return queryFormType(formulusApi, formType, {
    includeDeleted: false,
    filter,
    context: `OR data query for ${formType}`,
  });
}
