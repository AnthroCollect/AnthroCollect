# AnthroCollect — AI and developer guide

This file documents project-specific implementation rules for AnthroCollect.

**Form authors (choice lists):** see [`forms/CHOICE_LISTS_GUIDE.md`](forms/CHOICE_LISTS_GUIDE.md) for how to add, reference, update, and remove **shared** (`shared-choice-defs.schema.json`) and **dynamic** (`x-dynamicEnum`) choice lists.

## Observation query architecture (reference standard)

- Use `getObservationsByQuery` for runtime observation lookups (via `app/src/queries/observationQueryClient.js`).
- Do not add legacy fallback query paths that switch to full `getObservations` and then filter in JavaScript, except where business logic cannot be expressed by the query AST.
- Keep query predicates centralized in `app/src/queries/observationQueryRegistry.js`. Runtime callsites should import named builders (`byHouseholdId`, `byPersonVillage`, etc.) or `buildDynamicChoiceFilter`, not construct ad-hoc AST objects inline.
- Keep JavaScript-side processing focused on non-query concerns (UI shaping, sorting, display transforms, and business rules that cannot be expressed in AST).

### Key modules

| Module | Role |
|--------|------|
| `app/src/queries/observationQueryRegistry.js` | Named predicates + `buildDynamicChoiceFilter` for `x-dynamicEnum` |
| `app/src/queries/observationQueryClient.js` | Thin wrapper around `formulus.getObservationsByQuery` |
| `app/src/utils/observationFilterUtils.js` | AST helpers (`dataEq`, `andFilter`, `parseLegacyWhereClause`) |
| `app/src/extensions/helpers/queryHelpers.js` | `getDynamicChoiceList` — resolves templates, calls registry, post-filters age |
| `app/src/utils/anthroData.js` | App screens; uses registry builders for household/person lists |

### Dynamic choice lists (`x-dynamicEnum`)

Form schemas declare `x-dynamicEnum` with a `query` (form type), `params` (filters), and optional `whereClause`. The formplayer calls `getDynamicChoiceList(query, params, formData)`, which:

1. Resolves `{{data.field}}` templates in `params` from current form data.
2. Builds an `ObservationFilter` via **`buildDynamicChoiceFilter(resolvedParams, query, whereClause)`** in the registry.
3. Fetches rows with `getObservationsByQuery`.
4. Post-filters in JS when needed (e.g. `age_from_dob(...)` in `whereClause`).

**Indexed param keys** (mapped to registry builders; must stay aligned with `observationIndexes` in `app.config.json`):

| Param key | Typical form type | Registry helper |
|-----------|-------------------|-----------------|
| `hh_id` | any | `byHouseholdId` |
| `p_id` | any | `byPersonIdentity` |
| `hh_village_name` | `household` | `byHhVillageName` |
| `village` | `hh_person` | `byPersonVillage` |
| `p_hh_res_validation` | `hh_person` | `byPersonResValidationVillage` |
| `sex` | `hh_person` | `byDataFieldEq('sex', …)` |

**Form-type aliases** (when schemas reuse household field names on person queries):

- `household` + param `village` → `byHhVillageName`
- `hh_person` + param `hh_village_name` → `byPersonResValidationVillage`

Unknown param keys still work via generic `dataEq` but use Formulus `json_extract` unless you add a matching index.

**Not indexed in SQL today:** `age_from_dob(...)`, numeric comparisons in legacy `whereClause` (e.g. `data.p_age_participant_estimate >= 18`), and params without a corresponding `observationIndexes` entry (e.g. `hh_subvillage`).

`fromDynamicParams(params, whereClause, formType)` remains for backward compatibility; prefer `buildDynamicChoiceFilter` when `formType` is known.

## Index governance

- **`app/public/app.config.json`** is the source of truth for `observationIndexes` (bundled into the app zip for Formulus).
- Formulus maintains a local `observation_index` table from these definitions; `getObservationsByQuery` uses it when filters reference `data.<key>` and the key is declared.
- Add an index entry for every frequently queried `data.*` key used by centralized query definitions or hot `x-dynamicEnum` params.
- Keep **index `key`** identical to the JSON field name used in filters (`dataEq('village', …)` → key `village`).
- Set `formTypes` appropriately (`["*"]`, `["household"]`, `["hh_person"]`, etc.) so indexes are only built where the field exists.

**Current indexes (as of this guide):**

- `p_id`, `hh_id` — all form types
- `hh_village_name` — `household`
- `village`, `p_hh_res_validation`, `sex` — `hh_person`

After adding or changing indexes, **re-sync the app bundle** on device so Formulus rebuilds `observation_index`. Until rebuild completes, queries still work but may log `Undeclared index for data.<field>; using json_extract fallback`.

## Enforcement policy

- Enforce the query architecture by convention and code review.
- During review, reject changes that:
  - introduce new inline AST query definitions in runtime callsites,
  - reintroduce compatibility fallback query branches,
  - duplicate centralized query predicates in local filtering code,
  - add hot-path filters on `data.*` fields without a matching `observationIndexes` entry and registry builder.

## Tests

```powershell
cd app
npm test -- --run src/queries/
```

Registry behavior (including `buildDynamicChoiceFilter` and form-type aliases) is covered in `observationQueryRegistry.test.js`.
