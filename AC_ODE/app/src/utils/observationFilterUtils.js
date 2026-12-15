/**
 * Structured ObservationFilter helpers (mirrors @ode/observation-query filterBuilder).
 */

export function dataEq(path, value) {
  const field = path.startsWith('data.') ? path : `data.${path}`;
  return { field, op: 'eq', value };
}

export function orFilter(...conditions) {
  const flat = conditions.filter(Boolean);
  if (flat.length === 0) return { op: 'or', conditions: [] };
  if (flat.length === 1) return flat[0];
  return { op: 'or', conditions: flat };
}

export function andFilter(...conditions) {
  const flat = conditions.filter(Boolean);
  if (flat.length === 0) return { op: 'and', conditions: [] };
  if (flat.length === 1) return flat[0];
  return { op: 'and', conditions: flat };
}

const DATA_EQ_RE =
  /(?:json_extract\s*\(\s*data\s*,\s*'\$\.(\w+)'\s*\)|data\.(\w+))\s*(=|!=|<>)\s*'((?:[^'\\]|\\.)*)'/gi;

export function parseLegacyWhereClause(where) {
  if (!where?.trim()) return undefined;
  if (/age_from_dob\s*\(/i.test(where)) {
    const stripped = where
      .replace(/(NOT\s+)?age_from_dob\([^)]+\)\s*(>=|<=|>|<|=|!=)\s*\d+/gi, '')
      .replace(/\s+(AND|OR)\s+/gi, ' ')
      .trim();
    if (!stripped || stripped === 'AND' || stripped === 'OR') return undefined;
    return parseLegacyWhereClause(stripped);
  }

  const conditions = [];
  let match;
  DATA_EQ_RE.lastIndex = 0;
  while ((match = DATA_EQ_RE.exec(where)) !== null) {
    const field = match[1] || match[2];
    const value = (match[4] || '').replace(/\\'/g, "'");
    if (field) conditions.push(dataEq(field, value));
  }
  if (conditions.length === 0) return undefined;
  if (/\bOR\b/i.test(where)) return orFilter(...conditions);
  if (conditions.length === 1) return conditions[0];
  return andFilter(...conditions);
}

export function paramsToAndFilter(params) {
  const conditions = [];
  for (const [key, value] of Object.entries(params || {})) {
    if (key === '_config' || key.startsWith('_')) continue;
    if (value === null || value === undefined || value === '') continue;
    conditions.push(dataEq(key, String(value)));
  }
  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions[0];
  return andFilter(...conditions);
}

export function buildQueryFilter(params, whereClause) {
  const fromParams = paramsToAndFilter(params);
  const fromWhere = whereClause ? parseLegacyWhereClause(whereClause) : undefined;
  if (fromParams && fromWhere) return andFilter(fromParams, fromWhere);
  return fromParams ?? fromWhere;
}

/** Apply a simple filter in-memory (mock / fallback). */
export function matchesFilter(obs, filter) {
  if (!filter) return true;
  if ('field' in filter && filter.op) {
    const path = filter.field.startsWith('data.') ? filter.field.slice(5) : filter.field;
    const got = path === 'observation_id' ? obs.observationId : (obs.data || {})[path];
    if (filter.op === 'eq') return String(got ?? '') === String(filter.value ?? '');
    if (filter.op === 'neq') return String(got ?? '') !== String(filter.value ?? '');
    if (filter.op === 'in' && Array.isArray(filter.value)) {
      return filter.value.map(String).includes(String(got ?? ''));
    }
    return true;
  }
  if (filter.op === 'and' || filter.op === 'or') {
    const list = filter.conditions || [];
    return filter.op === 'and'
      ? list.every((c) => matchesFilter(obs, c))
      : list.some((c) => matchesFilter(obs, c));
  }
  return true;
}
