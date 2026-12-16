/**
 * Shared Fuse options for hh_person search (Search screen + tests + docs parity with select-person renderer).
 */
export const SELECT_PERSON_FORM_TYPE = 'hh_person';

export const MIN_AUTO_SEARCH_CHARS = 3;

export const DEFAULT_PERSON_FUSE_KEYS = ['names', 'name_mother', 'name_father'];

export function getDefaultPersonFuseOptions(overrides = {}) {
  return {
    includeScore: true,
    keys: DEFAULT_PERSON_FUSE_KEYS,
    distance: 100,
    ...overrides,
  };
}
