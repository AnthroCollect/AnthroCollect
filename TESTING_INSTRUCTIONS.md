# Testing Dynamic Choice Lists Feature

## Prerequisites

1. **ODE Formulus / formplayer** built and compatible with `getObservationsByQuery` and observation indexes.
2. **Extension files present** in the bundle:
   ```powershell
   cd AnthroCollect/app
   npm run copy-forms
   ```
3. **`app/public/app.config.json`** included in the zip (contains `observationIndexes` for Formulus).

## Architecture (quick reference)

- **`x-dynamicEnum`** in form schemas → **`getDynamicChoiceList`** (`app/src/extensions/helpers/queryHelpers.js`)
- Filters built by **`buildDynamicChoiceFilter`** (`app/src/queries/observationQueryRegistry.js`) using indexed param keys
- Data fetched via **`formulus.getObservationsByQuery`**
- Indexes declared in **`app/public/app.config.json`**; rebuilt when the bundle is installed/updated on device

See **`forms/CHOICE_LISTS_GUIDE.md`** (author usage) and **`AGENTS.md`** (query/index implementation).

## Testing Steps

### 1. Build and Run the App

1. Build the React Native app (Android/iOS) or use ODE Desktop / formplayer as appropriate.
2. Install or sync the AnthroCollect app bundle (includes `app.config.json` and `forms/extensions/`).
3. After index changes, allow Formulus to **rebuild observation indexes** (bundle update); otherwise filters fall back to slower `json_extract`.

### 2. Test the Dynamic Form

If `test_dynamic` is included in your bundle:

1. Open the app and navigate to the forms list.
2. Open the `test_dynamic` form.

#### Test 1: Basic Dynamic Enum

- **Field**: `test_village`
- **Expected**:
  - Loading indicator appears briefly
  - Dropdown populates with distinct village names from `household` observations (`hh_village_name`, indexed)
  - You can select a village

#### Test 2: Template-Based Filtering

- **Field**: `test_filtered_subvillage`
- **Steps**:
  1. Select a village in `test_village`
  2. Open `test_filtered_subvillage`
- **Expected**:
  - Dropdown updates when village is selected
  - Only subvillages from the selected village (param `hh_village_name`; may use `json_extract` if `hh_subvillage` is not indexed)
  - Loading indicator during update

#### Test 3: Person filters by village / sex

- **Fields**: e.g. `test_person_from_village`, `test_males_only`
- **Expected**:
  - Person lists filtered by `p_hh_res_validation` or `sex` use indexed queries when indexes are built
  - Choices load without loading the full `hh_person` table into JS for equality filters

### 3. Check Console Logs

Look for:

- `FormplayerModal: Extensions loaded successfully`
- `[getDynamicChoiceList]` / `[DynamicEnumControl]` loading messages
- `[queryObservations]` warnings: `Undeclared index for data.<field>` — means add index + registry entry or fix param key
- Any error messages

### 4. Test Error Scenarios

1. **Missing function**: Temporarily remove `getDynamicChoiceList` from the extensions manifest (`ext.json` in bundle).
   - Expected: Error message with retry option.

2. **Empty results**: Use a form type with no observations.
   - Expected: "No options available" message.

3. **Invalid query**: Use a non-existent form type in `x-dynamicEnum.query`.
   - Expected: Error or empty list with logged error.

## Troubleshooting

### Extension files not loading

**Issue**: `Function "getDynamicChoiceList" not found`

**Solutions**:

1. Verify extension manifest and `queryHelpers.js` are in the bundle under `forms/extensions/`.
2. Check console logs for file loading errors.
3. Verify `basePath` in the formplayer points to the correct bundle location.

### Choices not loading

**Issue**: Choices do not appear

**Solutions**:

1. Check console logs for errors.
2. Verify observations exist for the target `query` form type.
3. Verify `formulus.getObservationsByQuery` is available (requires current Formulus build).
4. Inspect the compiled filter in logs; confirm params match **indexed keys** in `app.config.json` (see `AGENTS.md`).
5. Re-sync the bundle if indexes were recently added.

### Slow dropdowns on large datasets

**Issue**: Village or person pickers are slow

**Solutions**:

1. Confirm `observationIndexes` in `app.config.json` includes the fields used in `x-dynamicEnum` params.
2. Reinstall/sync bundle so indexes rebuild.
3. Avoid relying on unindexed params or full-table `params: {}` when a scoped filter is possible.
4. Remember: `age_from_dob` and numeric `whereClause` comparisons are still filtered in JavaScript after the query.

### Template resolution not working

**Issue**: Filtered field does not update

**Solutions**:

1. Verify template syntax: `{{data.field_name}}`
2. Check that the referenced field value is set
3. Verify field names match exactly (including nested paths under `data.`)

## Expected console output

When working correctly, you should see logs similar to:

```
FormplayerModal: Extensions loaded successfully { functionsCount: ..., renderersCount: ..., basePath: 'file://...' }
[getDynamicChoiceList] Called with: { query: 'household', params: {...}, formData: {...} }
[getDynamicChoiceList] Calling getObservationsByQuery with filter: { ... }
[getDynamicChoiceList] Returning choices: 12
```

## Unit tests (local)

```powershell
cd app
npm test -- --run src/queries/observationQueryRegistry.test.js
```

## Next steps after testing

1. If tests pass: merge and deploy bundle with updated `app.config.json`.
2. If issues found: check logs, align param keys with `AGENTS.md`, add indexes as needed.
3. Update `AGENTS.md` when adding new indexed fields or registry builders.
