/**
 * Dynamic choice lists for x-dynamicEnum in form schemas.
 *
 * getDynamicChoiceList resolves template params, builds filters via
 * buildDynamicChoiceFilter (observationQueryRegistry), and calls getObservationsByQuery.
 * See AnthroCollect/AGENTS.md for indexed param keys and index governance.
 */
import { buildDynamicChoiceFilter } from '../../queries/observationQueryRegistry';
import { queryFormType, requireObservationQueryApi } from '../../queries/observationQueryClient';

/**
 * Get nested value from object using dot notation path
 * @param {Object} obj - Object to get value from
 * @param {string} path - Dot notation path (e.g., "data.name" or "observationId")
 * @returns {any} The value at the path, or undefined if not found
 */
function getNestedValue(obj, path) {
  if (!obj || !path) return undefined;

  const parts = path.split('.');
  let value = obj;

  for (const part of parts) {
    if (value && typeof value === 'object' && part in value) {
      value = value[part];
    } else {
      return undefined;
    }
  }

  return value;
}

/**
 * Build SQL WHERE clause from parameters
 * Safely constructs WHERE clause using json_extract for JSON fields
 * @param {Object} params - Query parameters (e.g., {village: "kopria", sex: "male"})
 * @returns {string} SQL WHERE clause
 */
function _buildWhereClause(params) {
  if (!params || Object.keys(params).length === 0) {
    return '1=1'; // Always true, no filtering
  }

  const conditions = [];

  for (const [key, value] of Object.entries(params)) {
    // Skip _config and other internal parameters
    if (key === '_config' || key.startsWith('_')) {
      continue;
    }

    if (value === null || value === undefined || value === '') {
      continue; // Skip null/undefined/empty values
    }

    // Escape single quotes in value to prevent SQL injection
    const escapedValue = String(value).replace(/'/g, "''");

    // Use json_extract for nested paths (data.field), direct field access for top-level
    if (key.startsWith('data.')) {
      // Nested JSON path
      const jsonPath = key.replace(/^data\./, '');
      conditions.push(`json_extract(data, '$.${jsonPath}') = '${escapedValue}'`);
    } else if (key === 'observationId' || key === 'formType' || key === 'formVersion') {
      // Direct column access for metadata fields
      conditions.push(`${key} = '${escapedValue}'`);
    } else {
      // Assume it's a data field, use json_extract
      conditions.push(`json_extract(data, '$.${key}') = '${escapedValue}'`);
    }
  }

  return conditions.length > 0 ? conditions.join(' AND ') : '1=1';
}

/**
 * Transform observation to choice list item
 * @param {Object} observation - FormObservation object
 * @param {string} valueField - Field path for value (e.g., "observationId" or "data.field")
 * @param {string} labelField - Field path for label (e.g., "data.name")
 * @returns {{const: any, title: string}} Choice list item
 */
function transformToChoiceItem(
  observation,
  valueField = 'observationId',
  labelField = 'data.names'
) {
  const value = getNestedValue(observation, valueField);
  const label = getNestedValue(observation, labelField);

  return {
    const: value !== undefined ? value : observation.observationId,
    title: label !== undefined ? String(label) : String(value || observation.observationId),
  };
}

/**
 * Get distinct values from observations
 * @param {Array} observations - Array of observations
 * @param {string} fieldPath - Field path to extract distinct values from
 * @returns {Array} Array of distinct values
 */
function getDistinctValues(observations, fieldPath) {
  const values = new Set();

  for (const obs of observations) {
    const value = getNestedValue(obs, fieldPath);
    if (value !== undefined && value !== null && value !== '') {
      values.add(value);
    }
  }

  return Array.from(values);
}

/**
 * Resolve template variables in parameters
 * Supports {{data.field}} syntax (leveraging PR 259 handlebars support)
 * This is a utility function that can be used by renderers if needed
 *
 * @param {Object} params - Parameters with potential template variables
 * @param {Object} formData - Current form data
 * @returns {Object} Parameters with templates resolved
 */
export function resolveTemplateParams(params, formData) {
  const resolved = {};

  console.log('[resolveTemplateParams] Input formData:', JSON.stringify(formData, null, 2));

  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && value.startsWith('{{') && value.endsWith('}}')) {
      // Extract path: {{data.village}} -> data.village
      const path = value.slice(2, -2).trim();

      console.log('[resolveTemplateParams] Template detected:', value, '-> path:', path);

      // Remove "data." prefix if present (form data is already the data object)
      const dataPath = path.startsWith('data.') ? path.slice(5) : path;

      console.log('[resolveTemplateParams] Looking for:', dataPath, 'in formData');

      // Get nested value
      const resolvedValue = getNestedValue(formData, dataPath);

      console.log('[resolveTemplateParams] Resolved value:', resolvedValue);

      // Only include the resolved value if it exists
      // If value is null/undefined, skip this filter entirely
      if (resolvedValue !== null && resolvedValue !== undefined && resolvedValue !== '') {
        resolved[key] = resolvedValue;
        console.log('[resolveTemplateParams] Successfully resolved to:', resolvedValue);
      } else {
        console.log('[resolveTemplateParams] Value not found or empty, skipping this filter');
        // Don't include this key in resolved params - skip the filter
      }
    } else {
      resolved[key] = value;
    }
  }

  console.log('[resolveTemplateParams] Final resolved params:', resolved);
  return resolved;
}

/**
 * Calculate age from date of birth (matches calculateAge function logic)
 * @param {string} dateOfBirth - ISO date string
 * @returns {number|null} Age in years, or null if invalid
 */
function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;

  const birthDate = new Date(dateOfBirth);
  if (isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/**
 * Get dynamic choice list from database observations
 * This is the main function used by x-dynamicEnum in JSON schemas
 *
 * Function signature matches DynamicEnumControl.tsx expectations:
 * @param {string} query - Form type to query (e.g., "household", "hh_person")
 * @param {Object} params - Parameters including filters and _config object
 * @param {Object} formData - Current form data for context
 * @returns {Promise<Array>} Array of choice items {const, title}
 */
export async function getDynamicChoiceList(query, params = {}, formData = {}) {
  try {
    console.log('[getDynamicChoiceList] Called with:', { query, params, formData });

    // Validate required parameters
    if (!query) {
      console.error('[getDynamicChoiceList] Missing required query parameter');
      return [];
    }

    // Extract configuration from _config parameter
    const config = params._config || {};
    const { valueField = 'observationId', labelField = 'data.names', distinct = false } = config;

    // Remove _config from params before filtering
    const { _config, whereClause, where, ...filterParams } = params;

    // Check for WHERE clause (support both 'where' and 'whereClause')
    const hasWhereClause = whereClause || where;
    const usesAgeFromDob = hasWhereClause && /age_from_dob\(/i.test(hasWhereClause);

    // Resolve template parameters using form data (but skip whereClause/where)
    const resolvedParams = resolveTemplateParams(filterParams, formData);

    console.log('[getDynamicChoiceList] Filter params (before resolution):', filterParams);
    console.log('[getDynamicChoiceList] Filter params (after resolution):', resolvedParams);
    console.log('[getDynamicChoiceList] WHERE clause:', hasWhereClause);
    console.log('[getDynamicChoiceList] Uses age_from_dob:', usesAgeFromDob);
    console.log('[getDynamicChoiceList] Config:', { valueField, labelField, distinct });

    // Check if we have the formulus API
    if (!window.formulus) {
      console.error('[getDynamicChoiceList] Formulus API not available');
      return [];
    }

    requireObservationQueryApi(window.formulus, `dynamic choice list ${query}`);

    let observations = [];

    const queryFilter = buildDynamicChoiceFilter(
      resolvedParams,
      query,
      hasWhereClause && !usesAgeFromDob ? hasWhereClause : null
    );

    console.log('[getDynamicChoiceList] Calling getObservationsByQuery with filter:', queryFilter);
    observations = await queryFormType(window.formulus, query, {
      isDraft: false,
      includeDeleted: false,
      filter: queryFilter,
      context: `dynamic choice list ${query}`,
    });

    console.log('[getDynamicChoiceList] Fetched observations:', observations.length);

    // If age_from_dob() was used, filter by calculated age in JavaScript
    // Use hasWhereClause (the original string) instead of originalWhereClause (which might be null)
    if (usesAgeFromDob && hasWhereClause) {
      // Parse the WHERE clause to extract age conditions
      const ageConditionPattern = /(NOT\s+)?age_from_dob\(([^)]+)\)\s*(>=|<=|>|<|=|!=)\s*(\d+)/gi;
      const ageConditions = [];

      let match;
      while ((match = ageConditionPattern.exec(hasWhereClause)) !== null) {
        const hasNot = !!(match[1] && match[1].trim().toUpperCase() === 'NOT');
        ageConditions.push({
          dobField: match[2].trim(),
          operator: match[3],
          threshold: parseInt(match[4], 10),
          negated: hasNot,
          position: match.index,
        });
      }

      if (ageConditions.length > 0) {
        console.log(
          '[getDynamicChoiceList] Filtering by calculated age in JavaScript:',
          ageConditions
        );
        console.log('[getDynamicChoiceList] Observations before age filter:', observations.length);

        // Log sample observations for debugging (before filtering)
        const observationsBeforeFilter = observations.length;
        const shouldLogDetails = observationsBeforeFilter <= 10;

        if (shouldLogDetails && observations.length > 0) {
          observations.slice(0, 5).forEach((obs, idx) => {
            const dobField = ageConditions[0].dobField;
            const dob = getNestedValue(obs, dobField);
            const age = calculateAge(dob);
            console.log(
              `[getDynamicChoiceList] Obs ${idx} before filter: dob=${dob}, age=${age}, names=${getNestedValue(obs, 'data.names')}, sex=${getNestedValue(obs, 'data.sex')}`
            );
          });
        }

        // Helper to evaluate a single age condition
        const evaluateCondition = (condition, age) => {
          let result;
          switch (condition.operator) {
            case '>=':
              result = age >= condition.threshold;
              break;
            case '<=':
              result = age <= condition.threshold;
              break;
            case '>':
              result = age > condition.threshold;
              break;
            case '<':
              result = age < condition.threshold;
              break;
            case '=':
              result = age === condition.threshold;
              break;
            case '!=':
              result = age !== condition.threshold;
              break;
            default:
              result = true;
          }
          return condition.negated ? !result : result;
        };

        // Filter observations by age
        observations = observations.filter((obs, obsIndex) => {
          const dobField = ageConditions[0].dobField;
          const dob = getNestedValue(obs, dobField);
          const age = calculateAge(dob);

          if (age === null) {
            if (shouldLogDetails && obsIndex < 5) {
              console.log(
                `[getDynamicChoiceList] Obs ${obsIndex} excluded: age is null (dob=${dob})`
              );
            }
            return false;
          }

          // Evaluate age conditions based on logic operators
          let filterResult;
          if (ageConditions.length === 1) {
            filterResult = evaluateCondition(ageConditions[0], age);
            if (shouldLogDetails && obsIndex < 5) {
              console.log(
                `[getDynamicChoiceList] Obs ${obsIndex}: age=${age}, condition=${ageConditions[0].operator}${ageConditions[0].threshold}, result=${filterResult}`
              );
            }
          } else {
            // Multiple conditions - check if they're ANDed or ORed
            const results = ageConditions.map((cond) => evaluateCondition(cond, age));

            // Check text between conditions to determine AND/OR logic
            const logics = [];
            for (let i = 0; i < ageConditions.length - 1; i++) {
              const condition = ageConditions[i];
              const nextCondition = ageConditions[i + 1];
              const conditionEnd =
                condition.position +
                (hasWhereClause
                  .substring(condition.position)
                  .match(/age_from_dob\([^)]+\)\s*(>=|<=|>|<|=|!=)\s*\d+/i)?.[0]?.length || 0);
              const betweenText = hasWhereClause.substring(conditionEnd, nextCondition.position);

              if (/\bOR\b/i.test(betweenText)) {
                logics.push('OR');
              } else {
                logics.push('AND');
              }
            }

            // Evaluate results based on logic operators
            if (logics.every((l) => l === 'AND')) {
              filterResult = results.every((r) => r);
            } else if (logics.every((l) => l === 'OR')) {
              filterResult = results.some((r) => r);
            } else {
              // Mixed AND/OR - evaluate sequentially
              filterResult = results[0];
              for (let i = 0; i < logics.length; i++) {
                if (logics[i] === 'OR') {
                  filterResult = filterResult || results[i + 1];
                } else {
                  filterResult = filterResult && results[i + 1];
                }
              }
            }

            if (shouldLogDetails && obsIndex < 5) {
              console.log(
                `[getDynamicChoiceList] Obs ${obsIndex}: age=${age}, conditions=${JSON.stringify(results)}, logics=${JSON.stringify(logics)}, final=${filterResult}`
              );
            }
          }

          return filterResult;
        });

        console.log('[getDynamicChoiceList] After age filtering:', observations.length);
      }
    }

    // Handle distinct values
    if (distinct) {
      const distinctValues = getDistinctValues(observations, valueField);
      console.log('[getDynamicChoiceList] Distinct values:', distinctValues.length);

      return distinctValues.map((value) => ({
        const: value,
        title: String(value),
      }));
    }

    // Transform observations to choice items
    const choices = observations.map((obs) => transformToChoiceItem(obs, valueField, labelField));

    console.log('[getDynamicChoiceList] Returning choices:', choices.length);
    return choices;
  } catch (error) {
    console.error('[getDynamicChoiceList] Error:', error);
    console.error('[getDynamicChoiceList] Error details:', {
      message: error?.message,
      stack: error?.stack,
      name: error?.name,
      toString: String(error),
    });
    return [];
  }
}
