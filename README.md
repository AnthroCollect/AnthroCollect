# AnthroCollect

AnthroCollect is an ODE (Open Data Ensemble) custom application for anthropological research teams. Originally developed for the Omo Valley Research project, it provides a React-based interface for managing and collecting research data through structured forms.

This project is a React app scaffolded with Vite, designed for seamless data collection workflows. It includes a build process to package the app and forms into a versioned zip file for deployment or distribution.

## Forms

This repository contains forms converted from ODK-X format to Formulus-compatible JSON Schema. Each form consists of:

- `schema.json` - JSON Schema (draft-07) defining the data structure
- `ui.json` - Formulus UI Schema defining the form layout and flow

Forms are organized in the `forms/` directory and include:
- **Household forms**: `household`, `hh_person`, `hh_hut`, `hh_wealth`, etc.
- **Person forms**: `p_health`, `p_kinship`, `p_consent`, etc.
- **Tracking forms**: `track_bond_*`, `track_kin_*`, `track_mrh_*`, etc.
- **Demographic event forms**: `de_p_death`, `de_p_movein`, `de_p_moveout`

## Folder Structure

- `app/` - React app source code
  - `src/`
    - `views/` - View components
    - `components/` - Reusable components
    - `queries/` - Observation query registry and `getObservationsByQuery` client
    - `utils/` - Utility functions including mock Formulus API and filter AST helpers
    - `extensions/helpers/queryHelpers.js` - Dynamic choice list loader for `x-dynamicEnum`
  - `scripts/` - Build and validation scripts
    - `build-zip.cjs` - Creates versioned zip bundles
    - `copy-forms.cjs` - Copies forms from root `/forms` to `app/public/forms` for dev/build
    - `validate-forms.cjs` - Validates form schemas
  - `public/forms/` - **Auto-generated** - Forms copied here automatically during dev/build (gitignored)
- `forms/` - **Source of truth** for form schemas and UI definitions
  - Each form has `schema.json` (JSON Schema draft-07) and `ui.json` (Formulus UI schema)
  - [`forms/CHOICE_LISTS_GUIDE.md`](forms/CHOICE_LISTS_GUIDE.md) — **form author guide** for shared and dynamic choice lists
  - [`forms/shared-choice-defs.schema.json`](forms/shared-choice-defs.schema.json) — catalog of shared static dropdowns (`$ref` from schemas)
  - Forms are automatically copied to `app/public/forms/` during development and build
- `app-bundles/` - Output folder for built app and versioned zip files
- `.github/workflows/` - CI/CD workflows

## Setup

Use **Node.js 22** (`nvm use` from the repository root) and the pnpm version pinned in `app/package.json`. Enable the bundled Corepack shim with `corepack enable` before using pnpm. Run package commands from `app/`; commit `pnpm-lock.yaml` when dependencies change.

1. Install dependencies:
   ```powershell
   cd app
    pnpm install --frozen-lockfile
   ```

2. Run the development server:
   ```powershell
    pnpm run dev
   ```
   This automatically copies forms from `forms/` to `app/public/forms/` before starting the dev server.
   
   **Note:** The app runs with a mock Formulus API in local development (using SQLite in localStorage). See [Local Development](#local-development) section below.

3. Build the app:
   ```powershell
    pnpm run build
   ```
   This automatically copies forms from `forms/` to `app/public/forms/` before building.
   The built files will be placed in `app-bundles/app`.

4. Validate form schemas:
   ```powershell
    pnpm run validate:forms
   ```
   This validates all form schemas in the `forms/` directory, checking:
   - JSON Schema syntax (draft-07)
   - Formulus UI schema format
   - Required files (schema.json, ui.json)
   - Field references between UI and schema
   - Schema version compatibility

5. Create a versioned zip file (includes built app and forms):
   ```powershell
    # From the app/ folder, after running `pnpm run build`
    pnpm run zip
   ```
    This runs the Node script `scripts/build-zip.cjs`, which uses `adm-zip` to create a bundle that contains:
    - `app/` (the built React app from `app-bundles/app`)
    - `app/forms/` (resolved schemas from the top-level `forms` folder)
    - `app/question_types/` (custom renderers)

## Available Scripts

- `pnpm run dev` - Start development server (automatically copies forms)
- `pnpm run build` - Build the app for production (automatically copies forms)
- `pnpm run copy-forms` - Manually copy forms from `forms/` to `app/public/forms/`
- `pnpm run validate:forms` - Validate all form schemas
- `pnpm run zip` - Create versioned zip bundle (requires build first)
- `pnpm run lint` - Run ESLint
- `pnpm run lint:fix` - Run ESLint with auto-fix
- `pnpm run format` - Format code with Prettier
- `pnpm run format:check` - Check code formatting
- `pnpm test` - Run automated tests
- `pnpm run convert:odkx` - Convert ODK-X forms to Formulus format (requires omo repo)
- `pnpm run clear:forms` - Clear all converted forms

## Converting Forms from ODK-X

If you need to re-convert forms from ODK-X source:

1. Ensure the `omo` repository is available as a sibling directory (or specify a custom path)
2. Run the conversion:
   ```bash
    pnpm run convert:odkx
   # Or with custom source path:
   node scripts/convert-odkx.js --source "/path/to/odkx/tables"
   ```
3. Validate converted forms:
   ```bash
    pnpm run validate:forms
   ```

## Form Validation

Form schemas are automatically validated during CI/CD. The validation script (`app/scripts/validate-forms.cjs`) checks:

- **JSON Schema syntax**: Validates against JSON Schema draft-07 specification
- **Formulus UI format**: Ensures UI schemas follow the correct structure (Control, Label, Layout types, rules)
- **Required files**: Verifies each form has both `schema.json` and `ui.json`
- **Field references**: Ensures all UI `scope` references point to valid schema properties
- **Schema version**: Confirms schemas use the correct draft-07 version

To validate forms locally:
```powershell
cd app
pnpm run validate:forms
```

## Choice lists (form authors)

| Type | Guide |
|------|--------|
| **Shared** (fixed options: yes/no, villages, staff) | [`forms/CHOICE_LISTS_GUIDE.md`](forms/CHOICE_LISTS_GUIDE.md) — Part 1; catalog in [`forms/shared-choice-defs.schema.json`](forms/shared-choice-defs.schema.json) |
| **Dynamic** (options from observations on device) | Same guide — Part 2; `x-dynamicEnum` in your form `schema.json` |

## Observation queries (developers)

Runtime observation lookups use **`getObservationsByQuery`** with filters in **`app/src/queries/observationQueryRegistry.js`**. Dynamic choice fields use **`getDynamicChoiceList`** → **`buildDynamicChoiceFilter`**.

Indexes for fast filters: **`app/public/app.config.json`** (`observationIndexes`). See **`AGENTS.md`** for registry and index governance.

## Local Development

When running locally with `pnpm run dev`, the app uses a **mock Formulus API** that simulates the Formulus container environment. This allows you to develop and test the app without needing the actual Formulus React Native app.

### Form Explorer (Local Testing)

To test forms locally:

1. Start the development server:
   ```bash
   cd app
    pnpm run dev
   ```

2. Open the application:
   ```
    http://localhost:5173/
   ```

3. Use the household and person screens to open forms in the mock form player. For real Formplayer and custom-renderer compatibility, test the built bundle in ODE Desktop or Formulus too.

### Mock API Features

- **SQLite Database**: Uses SQLite (via `sql.js`) stored in browser localStorage for realistic database behavior
- **Mock Form Player**: Opens forms in a dialog for testing form interactions
- **Data Persistence**: All mock data persists in browser localStorage across sessions
- **Automatic Migration**: Automatically migrates any existing JSON-based mock data to SQLite format

### Working with Forms

- Forms are stored in the root `forms/` directory (source of truth)
- Forms are automatically copied to `app/public/forms/` during `pnpm run dev` or `pnpm run build`
- The `app/public/forms/` directory is gitignored (auto-generated)
- To manually copy forms: `pnpm run copy-forms`

### Clearing Mock Data

To clear all mock data (useful for testing):
1. Open browser DevTools (F12)
2. Go to Application → Local Storage
3. Delete the `formulus_mock_db` key

## Notes

- The zip script is implemented in `app/scripts/build-zip.cjs` and uses `adm-zip` via Node.js. Make sure Node dependencies are installed in `app/` (`pnpm install --frozen-lockfile`).
- Update the version in `app/package.json` to change the zip filename produced by `pnpm run zip`.
- Form validation runs automatically in CI/CD pipelines to catch schema errors before deployment.
- Forms are automatically copied before dev/build - you don't need to manually copy them to `app/public/forms/`.

## Routing and Formulus compatibility

This app is intended to run inside the Formulus container using `file:///` URLs. For this to work correctly, **only `HashRouter` from `react-router-dom` is supported**.

- If you use the default React scaffolding (e.g. `BrowserRouter`), the app may render a blank screen when opened from `file:///.../index.html` in Formulus.
- Ensure that `App.jsx` (and any other entry that configures routing) uses:
  - `import { HashRouter as Router } from 'react-router-dom';`
  - `<Router> ... </Router>` wrapping your routes.

If you copy code from another React project or re-run a scaffolding tool, update any `BrowserRouter` usage to `HashRouter` before building for Formulus.

## CI/CD

The project includes GitHub Actions workflows (`.github/workflows/ci.yml`) that:
- Run linting and format checks
- Run automated tests
- Validate form schemas
- Build the application
- Create versioned zip bundles
- Deploy that same checked bundle on pushes to `main` and `dev` (requires demo-server secrets; see [CI_CD.md](CI_CD.md))

Form validation is integrated into the CI pipeline to prevent invalid schemas from being merged.

## Customization

- **Views & Components**: Add new views to `app/src/views` and components to `app/src/components`.
- **Forms**: Update forms in the root `forms/` folder as needed. Each form must have:
  - `schema.json` - JSON Schema (draft-07) defining the form structure
  - `ui.json` - Formulus UI schema defining the form layout
  - Forms are automatically copied to `app/public/forms/` during dev/build
- **Validation**: Run `pnpm run validate:forms` after making form changes to ensure they're valid.
- **Mock API**: The mock Formulus API (`app/src/utils/mockFormulusApi.js`) uses SQLite for realistic database behavior. You can extend it to add more mock functionality if needed.

---
Inspired by the Vite+Svelte setup in `demo_coffee_app`.
