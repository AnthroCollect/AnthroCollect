# Choice lists guide (form authors)

This guide explains how to **use**, **add**, **update**, and **remove** choice lists in AnthroCollect forms. There are two mechanisms:

| Mechanism | When to use | Where you edit |
|-----------|-------------|----------------|
| **Shared choice lists** | Fixed options (yes/no, villages, researcher names) shared across many forms | `forms/shared-choice-defs.schema.json` + your form `schema.json` |
| **Dynamic choice lists** | Options loaded from **existing observations** on the device (person picker, households in a village, etc.) | Your form `schema.json` only (`x-dynamicEnum`) |

**Published docs (ODE site):** [Choice lists](https://opendataensemble.org/docs/guides/choice-lists) on [opendataensemble.org](https://opendataensemble.org/docs/guides/choice-lists) — same content for implementers browsing the documentation site.

**Related docs in this repo (developers):** `AGENTS.md` (query indexes, registry), `TESTING_INSTRUCTIONS.md` (testing dynamic enums on device).

---

## Part 1 — Shared choice lists

### What they are

All reusable static dropdown options live in one file:

**`forms/shared-choice-defs.schema.json`**

Each list is a JSON Schema `$defs` entry named with `oneOf` + `const` (stored value) + `title` (label shown in the UI).

### Available lists (current)

| List name (`$defs` key) | Purpose |
|-------------------------|---------|
| `yesno` | Yes / No |
| `researcher_list` | Field researcher names |
| `assistant_list` | Field assistant names |
| `villages` | Main study villages (includes `other`) |
| `kopria_village` | Kopria sub-villages (includes `other`) |

Open `shared-choice-defs.schema.json` for the full set of `const` values and display titles.

### How to use a shared list in a form

In your form’s `schema.json`, set the field’s `$ref` to the list (keep `type: "string"` and your `title` / `description` as needed):

```json
"p_hh_res_validation": {
  "type": "string",
  "title": "Household residential validation village",
  "$ref": "forms/shared-choice-defs.schema.json#/$defs/villages"
}
```

**Reference URI (must match exactly):**

```
forms/shared-choice-defs.schema.json#/$defs/<list_name>
```

**Real examples in this repo:**

- `forms/hh_person/schema.json` — `researcher_list`, `assistant_list`, `villages`, `kopria_village`
- `forms/p_payment/schema.json` — `researcher_list`, `assistant_list`
- `forms/track_kin_mother/schema.json` — `yesno`, `villages`

Pair with a free-text “other” field when the list includes `other`:

```json
"p_hh_res_validation_other": {
  "type": "string",
  "title": "Other village (specify)",
  "maxLength": 200
}
```

### Add a new shared list

1. Edit **`forms/shared-choice-defs.schema.json`**.
2. Add a new key under `$defs`, for example `my_new_list`:

```json
"my_new_list": {
  "oneOf": [
    { "const": "option_a", "title": "Option A" },
    { "const": "option_b", "title": "Option B" }
  ]
}
```

3. Use a **snake_case** name; `const` values are what get saved in observation data (usually lowercase, stable over time).
4. Reference it from any form `schema.json` with `$ref` as above.
5. Validate:

```powershell
cd app
pnpm run validate:forms
```

### Update options in an existing list

- **Change label only:** edit `title` for that `const` — safe for display; stored values unchanged.
- **Add option:** add another `{ "const": "...", "title": "..." }` object to the `oneOf` array.
- **Rename stored value:** change `const` only if you are prepared to migrate or accept old data showing as invalid; existing observations keep the old string.

Always run `pnpm run validate:forms` after edits.

### Remove an option or a whole list

1. **Remove one option:** delete its entry from the `oneOf` array. Search the repo for that `const` in case forms or exports still expect it:

   ```powershell
   # from AnthroCollect repo root
   rg "old_const_value" forms/
   ```

2. **Remove a list:** delete the `$defs` entry, then remove every `$ref` to that list from form schemas (search for `#/$defs/<list_name>`).

3. Run `pnpm run validate:forms` — validation fails if any form still references a missing `$defs` name.

### Shared lists — deployment

Authoring schemas under `forms/` keep external `$ref` URIs (`forms/shared-choice-defs.schema.json#/$defs/...`) for a single source of truth. **Formplayer cannot resolve those URIs at runtime** (Formulus, ODE Desktop form preview, etc.).

The `copy-forms` and `build-zip` scripts **inline** referenced `$defs` into each bundled `schema.json` (rewritten to local `#/$defs/...`). After editing shared lists or form schemas:

1. Run `pnpm run copy-forms` (dev) or `pnpm run build` (production bundle).
2. Re-sync / refresh the app bundle on device or ODE Desktop developer mirror.

`shared-choice-defs.schema.json` is still copied at the bundle root for reference; per-form `schema.json` files in the built output are self-contained.

---

## Part 2 — Dynamic choice lists

### What they are

Dynamic lists load choices from the **local observation database** at form runtime (offline). They are configured on a field with **`x-dynamicEnum`** in `schema.json`. The formplayer calls **`getDynamicChoiceList`** (implemented in `app/src/extensions/helpers/queryHelpers.js`).

Use dynamic lists when options depend on collected data, for example:

- All persons in a village
- Households where `hh_village_name` = selected village
- Distinct village names from household records

Use **shared** lists when options are fixed by the study protocol.

### Prerequisites

- Field must be `type: "string"` (saved value is usually `observationId` or a `data.*` field).
- AnthroCollect app bundle must include form extensions (`DynamicEnumControl`, `getDynamicChoiceList`) — shipped with the custom app, not in `forms/` JSON.
- Observations of the `query` form type must exist on the device for choices to appear.

### `x-dynamicEnum` shape

```json
"my_field": {
  "type": "string",
  "title": "Select person",
  "x-dynamicEnum": {
    "function": "getDynamicChoiceList",
    "query": "hh_person",
    "params": {
      "sex": "male",
      "p_hh_res_validation": "{{data.section_1.test_village}}"
    },
    "valueField": "observationId",
    "labelField": "data.names",
    "distinct": false
  }
}
```

| Property | Required | Description |
|----------|----------|-------------|
| `function` | No (default `getDynamicChoiceList`) | Must match a function exposed on `window.formulus.functions` |
| `query` | **Yes** | Form type to query (`household`, `hh_person`, etc.) — same name as the form folder |
| `params` | No | Equality filters on observation `data.*` fields (see below) |
| `valueField` | No (default `observationId`) | Path for saved value (`observationId` or `data.field`) |
| `labelField` | No (default `data.names`) | Path for dropdown label |
| `distinct` | No (default `false`) | If `true`, unique values of `valueField` only (no full rows) |

`function` can be omitted; the renderer defaults to `getDynamicChoiceList`.

### Filter `params` (equality filters)

Each key in `params` is a **field name on observation JSON** (not prefixed with `data.` in the schema — the runtime adds `data.` internally).

**Template values** pull from the current form answers:

```json
"hh_village_name": "{{data.section_1_cascading.test_village}}"
```

- Syntax: `{{data.<path>}}` where path matches your form structure (nested objects use dots).
- If the template resolves empty, that filter is skipped (wider result set).

**Indexed params (fast on device)** — use these keys when possible; they are optimized in `app/public/app.config.json`:

| `params` key | Use with `query` | Meaning |
|--------------|------------------|---------|
| `hh_id` | any | Household ID |
| `p_id` | any | Person ID |
| `hh_village_name` | `household` | Household village name |
| `village` | `hh_person` | Person `village` field |
| `p_hh_res_validation` | `hh_person` | Person residential validation village |
| `sex` | `hh_person` | `male` / `female` |

**Aliases:**

- On `household`, param `village` is treated like `hh_village_name`.
- On `hh_person`, param `hh_village_name` is treated like `p_hh_res_validation` (household village name filtering persons).

Other keys still work but may be slower until an index is added (platform team — see `AGENTS.md`).

### `whereClause` (extra filters)

Put a legacy SQL-style fragment inside `params`:

```json
"params": {
  "sex": "female",
  "whereClause": "data.p_age_participant_estimate >= 18"
}
```

- Equality pieces like `data.field = 'value'` are parsed into the query filter.
- **Numeric comparisons** (`>=`, `<=`, etc.) may not run in SQL; behavior depends on the parser — prefer stored age fields in `params` when possible.
- **`age_from_dob(...)`** is evaluated in JavaScript after the query, not in the database index.

### `distinct: true`

Use when you only need unique values of one field (e.g. all village names from households):

```json
"x-dynamicEnum": {
  "query": "household",
  "params": {},
  "valueField": "data.hh_village_name",
  "labelField": "data.hh_village_name",
  "distinct": true
}
```

### Examples (copy-paste patterns)

**1. Distinct villages from households**

```json
"test_village": {
  "type": "string",
  "title": "Select village",
  "x-dynamicEnum": {
    "query": "household",
    "params": {},
    "valueField": "data.hh_village_name",
    "labelField": "data.hh_village_name",
    "distinct": true
  }
}
```

**2. Subvillages filtered by selected village**

```json
"test_subvillage": {
  "type": "string",
  "title": "Select subvillage",
  "x-dynamicEnum": {
    "query": "household",
    "params": {
      "hh_village_name": "{{data.test_village}}"
    },
    "valueField": "data.hh_subvillage",
    "labelField": "data.hh_subvillage",
    "distinct": true
  }
}
```

**3. All persons (no filter)**

```json
"test_person": {
  "type": "string",
  "title": "Select person",
  "x-dynamicEnum": {
    "query": "hh_person",
    "params": {},
    "valueField": "observationId",
    "labelField": "data.names",
    "distinct": false
  }
}
```

**4. Males in a village**

```json
"test_male_in_village": {
  "type": "string",
  "title": "Select male in village",
  "x-dynamicEnum": {
    "query": "hh_person",
    "params": {
      "sex": "male",
      "p_hh_res_validation": "{{data.test_village}}"
    },
    "valueField": "observationId",
    "labelField": "data.names",
    "distinct": false
  }
}
```

**5. Adults only (age via whereClause)**

```json
"test_adult": {
  "type": "string",
  "title": "Select adult (18+)",
  "x-dynamicEnum": {
    "query": "hh_person",
    "params": {
      "whereClause": "data.p_age_participant_estimate >= 18"
    },
    "valueField": "observationId",
    "labelField": "data.names",
    "distinct": false
  }
}
```

A full test form with many patterns exists in the repo’s `test_dynamic` form (see `temp_bundle_check/forms/test_dynamic/schema.json` if present, or ask the team to add `forms/test_dynamic/` to the main `forms/` tree).

### UI schema (`ui.json`)

No special control type is required. Use a normal control with `scope` pointing at the field; the renderer is selected automatically when `x-dynamicEnum` is present on the schema property.

Example:

```json
{
  "type": "Control",
  "scope": "#/properties/my_field"
}
```

### Add a dynamic choice field to a form

1. Add the property with `x-dynamicEnum` in `schema.json` (see examples).
2. Add a `Control` in `ui.json` with the correct `scope`.
3. Ensure `query` matches an existing form type folder name under `forms/`.
4. Validate schema JSON: `cd app && pnpm run validate:forms` (checks JSON Schema syntax; does not run the dynamic query on desktop mock unless observations exist).
5. Test on device/emulator with real synced data.

### Update or remove a dynamic field

- **Update filters:** change `params`, `query`, or `valueField` / `labelField` in `schema.json`.
- **Remove field:** delete the property from `schema.json` and the control from `ui.json`.
- **New filter key used heavily:** ask platform developers to add an `observationIndexes` entry in `app/public/app.config.json` (see `AGENTS.md`).

### Dynamic lists — troubleshooting

| Problem | What to check |
|---------|----------------|
| Empty dropdown | Observations exist for `query`? Filters too strict? Template path correct? |
| Dropdown never updates | Parent field in `{{data....}}` must be filled first; path must match form nesting |
| Slow loading | Use indexed `params` keys; avoid unfiltered `query` on large tables |
| Function not found | App bundle includes extensions; rebuild custom app |
| Wrong label | `labelField` path (e.g. `data.names` vs `data.hoh_male`) |

---

## Quick decision guide

```
Need fixed study-wide options (yes/no, village list, staff names)?
  → Shared choice list in shared-choice-defs.schema.json + $ref

Need options from data already collected on the tablet?
  → x-dynamicEnum + getDynamicChoiceList
```

---

## Checklist before opening a PR

- [ ] `pnpm run validate:forms` passes (`cd app`)
- [ ] Shared: new/changed `const` values documented for data team if exports depend on them
- [ ] Dynamic: `query` form type exists; `params` keys match real `data.*` field names
- [ ] Tested on device with representative observations (for dynamic fields)
