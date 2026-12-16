/**
 * ODK-X to Formulus Form Converter
 *
 * Converts ODK-X Excel form definitions to Formulus-compatible JSON Schema, UI Schema,
 * and shared extension metadata. The workbook (.xlsx) is the source of truth; use
 * formDef.json in the ODK-X repo only as a human reference for conditions and list names.
 *
 * Pipeline overview (see main()):
 * 1. First pass: convert each selected table, merge all choice lists + function refs into
 *    an in-memory aggregate (sharedExt).
 * 2. Second pass: re-run convertForm(..., sharedExt.choiceDefs) so the UI builder can
 *    count options (radio vs autocomplete) using the final merged choice defs map.
 *
 * Choice lists — "Option A" (runtime + validate-forms.cjs compatible):
 * - Pass 1: embeds local $defs (catalog not complete yet).
 * - Pass 2: $ref: "forms/shared-choice-defs.schema.json#/$defs/<name>" (no duplicate $defs).
 * - forms/shared-choice-defs.schema.json holds merged choice lists across forms.
 *   (canonical registry for reviewers; external-only $ref was attempted but Formulus
 *   and AJV do not resolve it without pre-registering that schema — future "Option B").
 *
 * forms/ext.json: functions only (calculations, assign rows, calculates sheet, queries sheet).
 * Choice data is never written to ext.json. Structured conversion issues go to
 * forms/conversion-warnings.json when any warnings were collected.
 *
 * Excel sheet roles:
 * - settings: form_id, form_version, survey title
 * - survey: main flow, "do section", questions, if/else
 * - choices: choice_list_name, data_value, display titles
 * - model: backfill types for fields referenced only in conditions
 * - prompt_types: maps to schema "format" only (no x-promptType in output)
 * - calculates, queries: merged into ext.json functions
 *
 * CLI / env (run from AnthroCollect/app: npm run convert:odkx -- <args>):
 *   npm run convert:odkx
 *   npm run convert:odkx -- --form <tableId>
 *   npm run convert:odkx -- --source <path-to-tables> [--clear]
 *   ODKX_TABLES_DIR, ODKX_FORMS=comma-list
 *
 * Exports: convertForm, SchemaBuilder, UISchemaBuilder, etc. for tests or reuse.
 */

import fs from 'fs';
import path from 'path';
import XLSX from 'xlsx';
import { fileURLToPath } from 'url';

// ============================================================================
// Configuration (paths relative to AnthroCollect repo root = parent of app/)
// ============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');
const defaultOdkxTablesDir = path.resolve(repoRoot, '../../omo/app-designer/app/config/tables');
const formsOutDir = path.resolve(repoRoot, 'forms');
const sharedChoiceDefsFile = path.join(formsOutDir, 'shared-choice-defs.schema.json');
const SHARED_CHOICE_SCHEMA_ID = 'forms/shared-choice-defs.schema.json';

// ============================================================================
// Utility Functions
// ============================================================================

function parseArgs() {
  const args = process.argv.slice(2);
  const sourceIndex = args.findIndex((arg) => arg === '--source' || arg === '-s');
  const formIndex = args.findIndex((arg) => arg === '--form' || arg === '-f');

  return {
    showHelp: args.includes('--help') || args.includes('-h'),
    shouldClear: args.includes('--clear') || args.includes('-c'),
    sourcePath:
      sourceIndex >= 0 && args[sourceIndex + 1]
        ? path.resolve(args[sourceIndex + 1])
        : null,
    singleForm:
      formIndex >= 0 && args[formIndex + 1]
        ? String(args[formIndex + 1]).trim()
        : null,
  };
}

function getOdkxTablesDir(parsedArgs) {
  if (parsedArgs.sourcePath) {
    return parsedArgs.sourcePath;
  }
  if (process.env.ODKX_TABLES_DIR) {
    return path.resolve(process.env.ODKX_TABLES_DIR);
  }
  return defaultOdkxTablesDir;
}

function writeJson(filePath, obj) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function safeParseJson(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function pickFirst(obj, keys) {
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return '';
}

function parseMaybeNumber(str) {
  const s = String(str).trim();
  if (s === '') return s;
  if (/^-?\d+$/.test(s)) return Number(s);
  if (/^-?\d+\.\d+$/.test(s)) return Number(s);
  return s;
}

function isTruthy(value) {
  const v = String(value || '').trim().toLowerCase();
  return v === 'yes' || v === 'true' || v === '1' || v === 'required';
}

function toChoiceKey(listName) {
  return String(listName || '').trim();
}

/** Convert a choice title to a slug string value: "Yes" → "yes", "I don't know" → "i_dont_know", "NA" → "na" */
function slugifyChoiceTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/['']/g, '')           // remove apostrophes
    .replace(/[^a-z0-9]+/g, '_')   // non-alphanumeric → underscore
    .replace(/^_|_$/g, '');         // trim leading/trailing underscores
}

/** Convert a field name to a human-readable title: "hh_village_name" → "Village Name" */
function humanizeFieldName(name) {
  return String(name || '')
    .replace(/^(hh|hoh|p|de)_/, '')   // strip common prefixes
    .replace(/_/g, ' ')                // underscores → spaces
    .replace(/\b\w/g, c => c.toUpperCase()) // capitalize words
    .trim() || name;
}

function dedupeChoices(options) {
  const seen = new Set();
  const out = [];
  for (const opt of options) {
    const key = JSON.stringify(opt.const);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(opt);
    }
  }
  return out;
}

function normalizeClause(clause) {
  return String(clause || '').trim().toLowerCase();
}

function startsWithClause(clause, token) {
  return normalizeClause(clause).startsWith(token);
}

function makeWarning(formType, category, message, detail = null) {
  return {
    formType,
    category,
    message,
    detail: detail || undefined,
  };
}

/** Parses $ref tail to ODK-X choice_list_name; supports legacy external ref prefix for resilience. */
function extractChoiceListNameFromRef(ref) {
  const s = String(ref || '').trim();
  const m = s.match(/^(?:forms\/shared-choice-defs\.schema\.json)?#\/\$defs\/(.+)$/);
  return m ? m[1] : null;
}

/**
 * Fields omitted from schema and from swipe UI. Geopoint is handled in addField with a warning;
 * p_gps is dropped entirely (platform GPS; do not duplicate as a form control).
 */
function shouldSkipField(fieldName, fieldType = '') {
  const name = String(fieldName || '').trim();
  return name === 'p_gps';
}

// ============================================================================
// Excel Reading
// ============================================================================

class ExcelFormReader {
  constructor(excelPath) {
    this.wb = XLSX.readFile(excelPath);
    this.sheetNames = this.wb.SheetNames || [];
  }

  readSheet(sheetName) {
    const ws = this.wb.Sheets[sheetName];
    if (!ws) return [];
    return XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
  }

  hasSheet(sheetName) {
    return this.sheetNames.includes(sheetName);
  }

  getSettings() {
    const rows = this.readSheet('settings');
    const settings = {};
    for (const row of rows) {
      const name = String(row.setting_name || '').trim();
      const value = row.value;
      if (name) settings[name] = value;
    }
    return settings;
  }

  getFormId() {
    const settings = this.getSettings();
    return String(settings.form_id || '').trim();
  }

  getFormTitle() {
    const settings = this.getSettings();
    const surveyRow = this.readSheet('settings').find(
      r => String(r.setting_name).trim() === 'survey'
    );
    return String(pickFirst(surveyRow || {}, ['display.title.text', 'value']) || '').trim() ||
           this.getFormId();
  }

  getChoices() {
    const rows = this.readSheet('choices');
    const byList = new Map(); // listName -> [{const, title}]

    for (const row of rows) {
      const listName = toChoiceKey(pickFirst(row, ['choice_list_name', 'list_name']));
      if (!listName) continue;

      const rawValue = pickFirst(row, ['data_value', 'name', 'value']);
      const title = String(pickFirst(row, ['display.title.text', 'label', 'title'])).trim();

      // Determine value type: number for select_one_integer, string otherwise
      let value;
      if (typeof rawValue === 'number') {
        value = rawValue;
      } else {
        const str = String(rawValue || '').trim();
        value = /^-?\d+$/.test(str) ? Number(str) : str;
      }

      if (value === '' && value !== 0) continue;

      if (!byList.has(listName)) {
        byList.set(listName, []);
      }

      byList.get(listName).push({
        const: value,
        title: title || String(value),
      });
    }

    // Deduplicate by const value
    for (const [listName, opts] of byList.entries()) {
      byList.set(listName, dedupeChoices(opts));
    }

    return byList;
  }

  getSurveyRows() {
    if (!this.hasSheet('survey')) {
      throw new Error('Missing required sheet: survey');
    }

    const surveyRows = this.readSheet('survey');

    // Pre-load section sheets on demand from do section clauses
    const sectionMap = new Map();

    // Expand "do section" clauses
    const allRows = [];
    for (const row of surveyRows) {
      const clause = String(row.clause || '').trim();

      if (startsWithClause(clause, 'do section ')) {
        const sectionName = clause.replace('do section ', '').trim();
        allRows.push(row); // Keep the "do section" marker
        if (!sectionMap.has(sectionName) && this.hasSheet(sectionName)) {
          sectionMap.set(sectionName, this.readSheet(sectionName));
        }
        if (sectionMap.has(sectionName)) {
          allRows.push(...sectionMap.get(sectionName));
        }
      } else {
        allRows.push(row);
      }
    }

    return allRows;
  }

  getModelFields() {
    if (!this.hasSheet('model')) {
      return new Map();
    }
    const rows = this.readSheet('model');
    const fields = new Map();
    for (const row of rows) {
      const name = String(row.name || '').trim();
      const type = String(row.type || '').trim();
      if (name && type) {
        fields.set(name, type);
      }
    }
    return fields;
  }

  getPromptTypes() {
    if (!this.hasSheet('prompt_types')) {
      return new Map();
    }
    const rows = this.readSheet('prompt_types');
    const types = new Map();
    for (const row of rows) {
      const name = String(row.prompt_type_name || '').trim();
      if (name) {
        types.set(name, {
          type: String(row.type || '').trim(),
          elementType: String(row.elementType || '').trim(),
          comment: String(row.comment || '').trim(),
        });
      }
    }
    return types;
  }

  getCalculates() {
    if (!this.hasSheet('calculates')) {
      return [];
    }
    return this.readSheet('calculates');
  }

  getQueries() {
    if (!this.hasSheet('queries')) {
      return [];
    }
    return this.readSheet('queries');
  }

  validateRequiredSheets() {
    const required = ['settings', 'survey'];
    const missing = required.filter((sheet) => !this.hasSheet(sheet));
    if (missing.length > 0) {
      throw new Error(`Missing required sheet(s): ${missing.join(', ')}`);
    }
  }
}

// ============================================================================
// Survey Row Normalization
// ============================================================================

function normalizeSurveyRow(row) {
  return {
    name: String(pickFirst(row, ['name', '_name'])).trim(),
    type: String(pickFirst(row, ['type', '_type'])).trim(),
    label: String(pickFirst(row, ['display.prompt.text', 'label', 'display.text', 'prompt'])).trim(),
    hint: String(pickFirst(row, ['display.hint.text', 'hint'])).trim(),
    required: String(pickFirst(row, ['required', 'bind.required'])).trim(),
    calculation: String(pickFirst(row, ['calculation'])).trim(),
    valuesList: String(pickFirst(row, ['values_list', 'values list', 'valuesList'])).trim(),
    clause: String(pickFirst(row, ['clause'])).trim(),
    condition: String(pickFirst(row, ['condition'])).trim(),
    appearance: String(pickFirst(row, ['appearance'])).trim(),
    readOnly: String(pickFirst(row, ['read_only', 'readonly'])).trim(),
    raw: row,
  };
}

// ============================================================================
// Schema Building
//
// Draft-07 object schemas: properties, required, embedded $defs per referenced
// choice_list_name. Prompt types only set JSON Schema "format" (e.g. select-person).
// ============================================================================

class SchemaBuilder {
  constructor(choices, modelFields, promptTypes, warnings, formType, sharedChoiceDefs) {
    this.choices = choices;
    this.modelFields = modelFields;
    this.promptTypes = promptTypes;
    this.warnings = warnings;
    this.formType = formType;
    this.sharedChoiceDefs = sharedChoiceDefs || {};
    this.properties = {};
    this.required = [];
    this.choiceListRefs = new Map(); // fieldName -> choice_list_name
    this.functionRefs = new Map(); // fieldName -> calculation/query metadata
    this.intToStringMaps = new Map(); // fieldName -> Map(intValue -> stringValue) for converted select_one_integer
    this.convertedIntLists = new Map(); // listName -> Map(intValue -> stringValue) — prevents double-conversion
  }

  isReadOnlyField(name, row, schemaType) {
    if (isTruthy(row.readOnly)) return true;
    if (row.type === 'assign') return true;
    if (name === 'obsdate') return true;
    if (name.endsWith('_id') && schemaType === 'string') return true;
    if (name === 'village' || name === 'hh_id') return true;
    return false;
  }

  getVillageFieldCandidate() {
    const candidates = ['hh_village_name', 'p_hh_res_validation', 'village', 'village_name'];
    for (const key of candidates) {
      if (this.properties[key] || this.modelFields.has(key)) return key;
    }
    return null;
  }

  inferSelectPersonSexFilter(name, row) {
    const bag = `${name || ''} ${row.label || ''} ${row.hint || ''}`
      .toLowerCase()
      .replace(/[_\-./]/g, ' ');
    if (/\b(male|man|men|husband|father|brother|son)\b/.test(bag)) return 'male';
    if (/\b(female|woman|women|wife|mother|sister|daughter)\b/.test(bag)) return 'female';
    return null;
  }

  buildSelectPersonSchema(name, row) {
    const schema = {
      type: 'string',
      format: 'select-person',
      title: humanizeFieldName(name),
      description: row.hint || 'Select a person',
      // Keep interactive even if model/read-only heuristics would otherwise disable *_id fields.
      readOnly: false,
      formType: 'hh_person',
    };

    const villageField = this.getVillageFieldCandidate();
    if (villageField) schema.villageField = villageField;

    const sex = this.inferSelectPersonSexFilter(name, row);
    if (sex) schema.filterSex = sex;

    return schema;
  }

  addChoiceListMeta(name, valuesList) {
    const key = toChoiceKey(valuesList);
    if (key) {
      this.choiceListRefs.set(name, key);
    }
  }

  makeChoiceRef(valuesList) {
    const key = toChoiceKey(valuesList);
    if (!key) return null;
    if (Object.keys(this.sharedChoiceDefs).length > 0) {
      return `${SHARED_CHOICE_SCHEMA_ID}#/$defs/${key}`;
    }
    return `#/$defs/${key}`;
  }

  /** Augments base schema with JSON Schema "format" when appearance or type matches prompt_types sheet. */
  applyPromptType(name, row, baseSchema) {
    const promptTypeName = row.appearance || (this.promptTypes.has(row.type) ? row.type : null);
    if (!promptTypeName || !this.promptTypes.has(promptTypeName)) {
      return baseSchema;
    }

    const format =
      promptTypeName === 'select_person'
        ? 'select-person'
        : promptTypeName === 'custom_date'
          ? 'custom_date'
          : promptTypeName;

    return {
      ...baseSchema,
      format,
    };
  }

  addField(row) {
    const name = row.name;
    if (!name) return;
    if (shouldSkipField(name, row.type)) return;

    const type = row.type;
    const label = row.label || name;
    const hint = row.hint;
    const calculation = row.calculation;
    const valuesList = row.valuesList;

    // Skip note fields (handled in UI only)
    if (type === 'note') return;

    // Skip geopoint conversion: GPS capture is handled natively in ODE runtime.
    if (type === 'geopoint') {
      this.warnings.push(
        makeWarning(
          this.formType,
          'type-skip',
          'Skipped geopoint field during conversion',
          { field: name, type }
        )
      );
      return;
    }

    // Handle calculations (e.g., obsdate = new Date())
    if (type === 'assign' && calculation) {
      this.functionRefs.set(name, {
        type: 'calculation',
        expression: calculation,
      });

      // obsdate: Auto-capture date-time when form opens
      if (name === 'obsdate' && calculation.includes('new Date()')) {
        const schema = {
          type: 'string',
          format: 'date-time',
          title: humanizeFieldName(name),
          description: hint || 'Date and time when this form was started',
          readOnly: true,
        };
        this.properties[name] = this.applyPromptType(name, row, schema);
        return;
      }

      // Date of birth calculations (dob, p_dob_min, p_dob_max)
      if (name.includes('dob') || name.includes('_dob')) {
        const schema = {
          type: 'string',
          format: 'date',
          title: humanizeFieldName(name),
          description: hint,
          readOnly: true,
        };
        this.properties[name] = this.applyPromptType(name, row, schema);
        return;
      }

      // Other calculations: preserve as string with metadata
      const schema = {
        type: 'string',
        title: humanizeFieldName(name),
        description: hint,
        readOnly: true,
      };
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle image (photo) - per FormPlayer contract
    if (type === 'image') {
      const schema = {
        type: 'object',
        format: 'photo',
        title: humanizeFieldName(name),
        description: hint || 'Take or select a photo',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle video - per FormPlayer contract
    if (type === 'video') {
      const schema = {
        type: 'object',
        format: 'video',
        title: humanizeFieldName(name),
        description: hint || 'Record or select a video',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle audio - per FormPlayer contract
    if (type === 'audio') {
      const schema = {
        type: 'object',
        format: 'audio',
        title: humanizeFieldName(name),
        description: hint || 'Record or select audio',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle signature - per FormPlayer contract
    if (type === 'signature' || type === 'draw') {
      const schema = {
        type: 'object',
        format: 'signature',
        title: humanizeFieldName(name),
        description: hint || 'Please sign below',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle file attachment - per FormPlayer contract
    if (type === 'file' || type === 'select_file') {
      const schema = {
        type: 'object',
        format: 'select_file',
        title: humanizeFieldName(name),
        description: hint || 'Attach a document',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle barcode/QR code - per FormPlayer contract
    if (type === 'barcode' || type === 'qrcode') {
      const schema = {
        type: 'object',
        format: 'qrcode',
        title: humanizeFieldName(name),
        description: hint || 'Scan a barcode or QR code',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle select_person via schema format contract
    if (type === 'select_person') {
      const schema = this.buildSelectPersonSchema(name, row);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle date/time types explicitly
    if (type === 'date') {
      const schema = {
        type: 'string',
        format: 'date',
        title: humanizeFieldName(name),
        description: hint || 'Select a date',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    if (type === 'time') {
      const schema = {
        type: 'string',
        format: 'time',
        title: humanizeFieldName(name),
        description: hint || 'Select a time',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    if (type === 'dateTime' || type === 'datetime') {
      const schema = {
        type: 'string',
        format: 'date-time',
        title: humanizeFieldName(name),
        description: hint || 'Select date and time',
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle select fields
    if (type === 'select_one' || type === 'select_one_integer') {
      this.addChoiceListMeta(name, valuesList);
      const choiceList = valuesList ? this.choices.get(valuesList) : null;
      const choiceRef = this.makeChoiceRef(valuesList);
      if (!choiceList || choiceList.length === 0) {
        // Keep schema valid even when list is unresolved; explicit warning is emitted.
        const schema = {
          type: 'string',
          title: humanizeFieldName(name),
          description: hint,
        };
        this.warnings.push(
          makeWarning(
            this.formType,
            'choice-list',
            'Missing or empty choice list for select_one/select_one_integer',
            { field: name, choiceListName: toChoiceKey(valuesList) }
          )
        );
        schema.readOnly = this.isReadOnlyField(name, row, schema.type);
        this.properties[name] = this.applyPromptType(name, row, schema);
        return;
      }

      // Convert select_one_integer: replace integer consts with human-readable string slugs
      if (type === 'select_one_integer') {
        let intMap;
        if (valuesList && this.convertedIntLists.has(valuesList)) {
          // List already converted by a previous field; reuse the original int→string mapping
          intMap = this.convertedIntLists.get(valuesList);
        } else {
          intMap = new Map();
          const convertedOptions = choiceList.map(opt => {
            const strValue = slugifyChoiceTitle(opt.title);
            intMap.set(opt.const, strValue);
            return { const: strValue, title: opt.title };
          });
          // Replace choice list in-memory so $defs pick up string values
          if (valuesList) {
            this.choices.set(valuesList, convertedOptions);
            this.convertedIntLists.set(valuesList, intMap);
          }
        }
        this.intToStringMaps.set(name, intMap);
      }

      const schema = {
        type: 'string',
        title: humanizeFieldName(name),
        description: hint,
      };
      if (choiceRef) {
        schema.$ref = choiceRef;
      }
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);

      // Auto-mark consent_read fields as required
      if (name.includes('consent') && name.includes('_read')) {
        if (!this.required.includes(name)) {
          this.required.push(name);
        }
      }
      // consent_yes will be handled via conditional validation

      return;
    }

    // Handle multi-select fields
    if (
      type === 'select_multiple' ||
      type === 'select_multiple_integer' ||
      type === 'select_many'
    ) {
      this.addChoiceListMeta(name, valuesList);
      const choiceList = valuesList ? this.choices.get(valuesList) : null;
      const itemType = type === 'select_multiple_integer' ? 'integer' : 'string';
      const choiceRef = this.makeChoiceRef(valuesList);
      const itemSchema = {
        type: itemType,
      };
      if (choiceRef && choiceList && choiceList.length > 0) {
        itemSchema.$ref = choiceRef;
      } else if (!choiceList || choiceList.length === 0) {
        this.warnings.push(
          makeWarning(
            this.formType,
            'choice-list',
            'Missing or empty choice list for select_multiple/select_many',
            { field: name, choiceListName: toChoiceKey(valuesList) }
          )
        );
      }
      const schema = {
        type: 'array',
        title: humanizeFieldName(name),
        description: hint,
        items: itemSchema,
        uniqueItems: true,
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle textarea (multi-line text)
    if (type === 'textarea') {
      const schema = {
        type: 'string',
        title: humanizeFieldName(name),
        description: hint,
        maxLength: 2000,
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle boolean
    if (type === 'boolean') {
      const schema = {
        type: 'boolean',
        title: humanizeFieldName(name),
        description: hint,
      };
      schema.readOnly = this.isReadOnlyField(name, row, schema.type);
      this.properties[name] = this.applyPromptType(name, row, schema);
      return;
    }

    // Handle other types
    let jsonType = 'string';
    if (type === 'integer') jsonType = 'integer';
    else if (type === 'decimal' || type === 'number') jsonType = 'number';

    const schema = {
      type: jsonType,
      title: humanizeFieldName(name),
      description: hint,
    };
    // Default validation constraints
    if (jsonType === 'string' && !schema.$ref && !schema.format) {
      schema.maxLength = 200;
    }
    if (jsonType === 'integer') {
      schema.minimum = 0;
    }
    if (jsonType === 'number') {
      schema.minimum = 0;
    }
    schema.readOnly = this.isReadOnlyField(name, row, schema.type);
    this.properties[name] = this.applyPromptType(name, row, schema);

    // Mark required fields
    if (isTruthy(row.required)) {
      if (!this.required.includes(name)) {
        this.required.push(name);
      }
    }
  }

  build() {
    // Backfill model-only fields so UI rule scopes validate and Formulus does not reference missing keys.
    for (const [name, modelType] of this.modelFields.entries()) {
      if (shouldSkipField(name, modelType)) continue;
      if (this.properties[name]) continue;
      let jsonType = 'string';
      if (modelType === 'integer') jsonType = 'integer';
      else if (modelType === 'decimal' || modelType === 'number') jsonType = 'number';
      this.properties[name] = {
        type: jsonType,
        title: humanizeFieldName(name),
        description: '',
        readOnly: true,
      };
    }

    // Pass 1: embed oneOf defs in-form. Pass 2: shared catalog exists — only embed lists not in shared file.
    const defs = {};
    const usedLists = new Set(this.choiceListRefs.values());
    const sharedKeys = new Set(Object.keys(this.sharedChoiceDefs));
    for (const listName of usedLists) {
      if (sharedKeys.has(listName)) continue;
      const options = this.choices.get(listName) || [];
      if (options.length === 0) continue;
      defs[listName] = {
        oneOf: options.map((opt) => ({ const: opt.const, title: opt.title })),
      };
    }

    const schema = {
      $schema: 'http://json-schema.org/draft-07/schema#',
      type: 'object',
      properties: this.properties,
      required: Array.from(new Set(this.required)).filter(k => this.properties[k]),
      title: '', // Will be set by caller
    };
    if (Object.keys(defs).length > 0) {
      schema.$defs = defs;
    }

    // Add conditional validation for consent_yes fields
    // Only require consent_yes if consent_read is "yes"
    const consentReadField = Object.keys(this.properties).find(name => 
      name.includes('consent') && name.includes('_read')
    );
    const consentYesField = Object.keys(this.properties).find(name => 
      name.includes('consent') && name.includes('_yes')
    );

    if (consentReadField && consentYesField) {
      schema.if = {
        properties: {
          [consentReadField]: { const: "yes" }
        },
        required: [consentReadField]
      };
      schema.then = {
        required: [...(schema.required || []), consentYesField]
      };
      // Remove consent_yes from base required since it's now conditional
      schema.required = (schema.required || []).filter(k => k !== consentYesField);
    }

    return schema;
  }
}

// ============================================================================
// UI Schema Building
// ============================================================================

/**
 * Lexes ODK-X condition strings into tokens. Unknown identifiers become UNSUPPORTED
 * (parser error). data('field') becomes FIELD; literals become LIT.
 */
function tokenizeCondition(expr) {
  const tokens = [];
  let i = 0;
  const input = String(expr || '').trim();
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (input.slice(i, i + 2) === '&&') {
      tokens.push({ type: 'AND' });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === '||') {
      tokens.push({ type: 'OR' });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === '==') {
      tokens.push({ type: 'EQ' });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === '!=') {
      tokens.push({ type: 'NEQ' });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === '>=') {
      tokens.push({ type: 'GTE' });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === '<=') {
      tokens.push({ type: 'LTE' });
      i += 2;
      continue;
    }
    if (ch === '>') {
      tokens.push({ type: 'GT' });
      i += 1;
      continue;
    }
    if (ch === '<') {
      tokens.push({ type: 'LT' });
      i += 1;
      continue;
    }
    if (ch === '!') {
      tokens.push({ type: 'NOT' });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN' });
      i += 1;
      continue;
    }
    if (input.slice(i).toUpperCase().startsWith('AND')) {
      tokens.push({ type: 'AND' });
      i += 3;
      continue;
    }
    if (input.slice(i).toUpperCase().startsWith('OR')) {
      tokens.push({ type: 'OR' });
      i += 2;
      continue;
    }
    if (input.slice(i).toUpperCase().startsWith('NOT')) {
      tokens.push({ type: 'NOT' });
      i += 3;
      continue;
    }
    const dataMatch = input.slice(i).match(/^data\(\s*['"]([^'"]+)['"]\s*\)/);
    if (dataMatch) {
      tokens.push({ type: 'FIELD', value: dataMatch[1].trim() });
      i += dataMatch[0].length;
      continue;
    }
    const strMatch = input.slice(i).match(/^'([^']*)'|^"([^"]*)"/);
    if (strMatch) {
      const val = strMatch[1] !== undefined ? strMatch[1] : strMatch[2];
      tokens.push({ type: 'LIT', value: val });
      i += strMatch[0].length;
      continue;
    }
    const numMatch = input.slice(i).match(/^-?\d+(\.\d+)?/);
    if (numMatch) {
      tokens.push({ type: 'LIT', value: parseMaybeNumber(numMatch[0]) });
      i += numMatch[0].length;
      continue;
    }
    const identMatch = input.slice(i).match(/^[A-Za-z_][A-Za-z0-9_\.]*/);
    if (identMatch) {
      const ident = identMatch[0];
      if (ident === 'true' || ident === 'false') {
        tokens.push({ type: 'LIT', value: ident === 'true' });
      } else if (ident === 'null') {
        tokens.push({ type: 'LIT', value: null });
      } else {
        tokens.push({ type: 'UNSUPPORTED', value: ident });
      }
      i += identMatch[0].length;
      continue;
    }
    tokens.push({ type: 'UNSUPPORTED', value: ch });
    i += 1;
  }
  return tokens;
}

/**
 * Parses a condition expression into an AST (cmp / and / or / not).
 * Returns { ast: null, error } on unrecoverable input; callers emit conversion warnings.
 */
function parseConditionAst(condition) {
  const c = String(condition || '').trim();
  if (!c) return { ast: null, error: null };
  // ODK-X runtime calls cannot be evaluated at convert time; force explicit fallback path.
  if (c.includes('opendatakit.')) {
    return { ast: null, error: 'runtime function condition is unsupported' };
  }

  const tokens = tokenizeCondition(c);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = (type) => {
    if (peek() && peek().type === type) {
      pos += 1;
      return true;
    }
    return false;
  };

  function parsePrimary() {
    if (consume('LPAREN')) {
      const expr = parseOr();
      if (!consume('RPAREN')) throw new Error('unmatched parenthesis');
      return expr;
    }
    if (consume('NOT')) {
      return { type: 'not', value: parsePrimary() };
    }
    const left = peek();
    if (!left) throw new Error('unexpected end');
    pos += 1;
    if (left.type === 'UNSUPPORTED') throw new Error(`unsupported token: ${left.value}`);
    const op = peek();
    if (op && (op.type === 'EQ' || op.type === 'NEQ' || op.type === 'GT' || op.type === 'GTE' || op.type === 'LT' || op.type === 'LTE')) {
      pos += 1;
      const right = peek();
      if (!right) throw new Error('missing right side');
      pos += 1;
      if (right.type === 'UNSUPPORTED') throw new Error(`unsupported token: ${right.value}`);
      return {
        type: 'cmp',
        op: op.type,
        left,
        right,
      };
    }
    // Bare FIELD/LIT without comparison operator → truthiness check (e.g. data('field') or !data('field'))
    if (left.type === 'FIELD') {
      return { type: 'truthy', field: left.value };
    }
    throw new Error('expected comparison operator');
  }

  function parseAnd() {
    let node = parsePrimary();
    while (peek() && peek().type === 'AND') {
      pos += 1;
      node = { type: 'and', left: node, right: parsePrimary() };
    }
    return node;
  }

  function parseOr() {
    let node = parseAnd();
    while (peek() && peek().type === 'OR') {
      pos += 1;
      node = { type: 'or', left: node, right: parseAnd() };
    }
    return node;
  }

  try {
    const ast = parseOr();
    if (pos !== tokens.length) {
      return { ast: null, error: 'trailing tokens' };
    }
    return { ast, error: null };
  } catch (error) {
    return { ast: null, error: error.message };
  }
}

/**
 * Maps AST to JSON Forms SHOW rules with a single condition.scope (one field).
 * Supports: field==lit, field!=lit, numeric compares, NOT of a single compiled rule,
 * and pure OR of field==lit on the same field (enum). AND / multi-field OR → null.
 * elseRule in the UI stack uses { not: ifSchema } and only matches simple schema shapes.
 */
function compileAstToRule(ast, intToStringMaps) {
  if (!ast) return null;
  const intMaps = intToStringMaps || new Map();

  /** Translate a literal value if the field was a converted select_one_integer */
  const mapLit = (field, value) => {
    const fieldMap = intMaps.get(field);
    if (fieldMap && fieldMap.has(value)) return fieldMap.get(value);
    return value;
  };

  const makeRule = (field, schema) => ({
    effect: 'SHOW',
    condition: {
      scope: `#/properties/${field}`,
      schema,
    },
  });

  const invertRule = (rule) => {
    if (!rule?.condition?.schema || !rule?.condition?.scope) return null;
    return {
      effect: 'SHOW',
      condition: {
        scope: rule.condition.scope,
        schema: { not: rule.condition.schema },
      },
    };
  };

  const cmpToRule = (field, op, lit) => {
    const mapped = mapLit(field, lit);
    if (op === 'EQ') return makeRule(field, { const: mapped });
    if (op === 'NEQ') return makeRule(field, { not: { const: mapped } });
    if (typeof mapped !== 'number') return null;
    if (op === 'GT') return makeRule(field, { exclusiveMinimum: mapped });
    if (op === 'GTE') return makeRule(field, { minimum: mapped });
    if (op === 'LT') return makeRule(field, { exclusiveMaximum: mapped });
    if (op === 'LTE') return makeRule(field, { maximum: mapped });
    return null;
  };

  const tryEnumFromOr = (node) => {
    const values = [];
    let field = null;
    const stack = [node];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current) return null;
      if (current.type === 'or') {
        stack.push(current.left, current.right);
        continue;
      }
      if (current.type !== 'cmp' || current.op !== 'EQ') return null;
      const leftIsField = current.left.type === 'FIELD';
      const rightIsField = current.right.type === 'FIELD';
      const leftIsLit = current.left.type === 'LIT';
      const rightIsLit = current.right.type === 'LIT';
      if (leftIsField && rightIsLit) {
        if (field && field !== current.left.value) return null;
        field = current.left.value;
        values.push(mapLit(field, current.right.value));
        continue;
      }
      if (rightIsField && leftIsLit) {
        if (field && field !== current.right.value) return null;
        field = current.right.value;
        values.push(mapLit(field, current.left.value));
        continue;
      }
      return null;
    }
    if (!field || values.length === 0) return null;
    return makeRule(field, { enum: Array.from(new Set(values.map((v) => JSON.stringify(v)))).map((k) => JSON.parse(k)) });
  };

  const compileNode = (node) => {
    if (!node) return null;
    if (node.type === 'truthy') {
      return makeRule(node.field, { minLength: 1 });
    }
    if (node.type === 'not') {
      const inner = compileNode(node.value);
      return invertRule(inner);
    }
    if (node.type === 'or') {
      return tryEnumFromOr(node);
    }
    if (node.type === 'cmp') {
      const leftIsField = node.left.type === 'FIELD';
      const rightIsField = node.right.type === 'FIELD';
      const leftIsLit = node.left.type === 'LIT';
      const rightIsLit = node.right.type === 'LIT';
      if (leftIsField && rightIsLit) {
        return cmpToRule(node.left.value, node.op, node.right.value);
      }
      if (rightIsField && leftIsLit) {
        const swappedOp =
          node.op === 'GT' ? 'LT' :
          node.op === 'GTE' ? 'LTE' :
          node.op === 'LT' ? 'GT' :
          node.op === 'LTE' ? 'GTE' :
          node.op;
        return cmpToRule(node.right.value, swappedOp, node.left.value);
      }
      return null;
    }
    return null;
  };

  // JSON Forms rule.condition is scope-bound; multi-field boolean composition is intentionally limited.
  return compileNode(ast);
}

/**
 * Walks survey rows in order: SwipeLayout pages, one main Control per interactive field,
 * Labels for notes, read-only pages first, headerFields from first plausible id/number fields.
 * sharedChoiceDefs: merged choice defs from pass 2 (for option counts on $ref fields).
 */
class UISchemaBuilder {
  constructor(schema, formTitle, warnings, sharedChoiceDefs, intToStringMaps) {
    this.schema = schema;
    this.formTitle = formTitle;
    this.warnings = warnings;
    this.sharedChoiceDefs = sharedChoiceDefs || {};
    this.intToStringMaps = intToStringMaps || new Map();
    this.pages = [];
    this.pendingLabels = [];
    this.inScreen = false;
    this.ifStack = []; // { ifRule, elseRule, inElse, raw }
    this.headerFields = [];
  }

  addPage(elements) {
    if (!elements || elements.length === 0) return;
    this.pages.push({
      type: 'VerticalLayout',
      elements,
    });
  }

  pushLabel(labelText) {
    const hasHtml = labelText.includes('<') || labelText.includes('&lt;');
    this.pendingLabels.push({
      type: 'Label',
      text: labelText,
      html: hasHtml,
      options: hasHtml ? { html: true, format: 'html' } : undefined,
    });
  }

  consumePendingLabels() {
    const labels = this.pendingLabels;
    this.pendingLabels = [];
    return labels;
  }

  getActiveRule() {
    if (this.ifStack.length === 0) return null;
    const top = this.ifStack[this.ifStack.length - 1];
    return top.inElse ? top.elseRule : top.ifRule;
  }

  maybeTrackHeaderField(name, property) {
    if (property?.readOnly) return;
    if (this.headerFields.length > 0) return;
    if (/(^|_)(number|id)$/.test(name)) {
      this.headerFields.push(name);
      return;
    }
    if (name.includes('number') || name.endsWith('_id')) {
      this.headerFields.push(name);
    }
  }

  /** Radio vs autocomplete from deduped option count; arrays use checkbox; long text may set multi. */
  optionsForControl(name, property) {
    const opts = {};
    if (property?.readOnly) {
      opts.readOnly = true;
    }
    if (property?.type === 'array') {
      opts.format = 'checkbox';
      return opts;
    }
    const choiceName = extractChoiceListNameFromRef(property?.$ref);
    const sharedOneOf = choiceName ? this.sharedChoiceDefs[choiceName]?.oneOf : null;
    if (Array.isArray(sharedOneOf)) {
      const choiceCount = dedupeChoices(sharedOneOf).length;
      if (choiceCount <= 10) {
        opts.format = 'radio';
      } else {
        opts.autocomplete = true;
      }
    }
    if (property?.type === 'string' && property?.maxLength && property.maxLength > 500) {
      opts.multi = true;
    }
    return Object.keys(opts).length > 0 ? opts : undefined;
  }

  ensureRuleScopeFieldExists(rule) {
    const scope = rule?.condition?.scope;
    if (!scope || !scope.startsWith('#/properties/')) return;
    const field = scope.replace('#/properties/', '');
    if (!field) return;
    if (shouldSkipField(field)) return;
    if (!this.schema.properties[field]) {
      this.schema.properties[field] = {
        type: 'string',
        title: humanizeFieldName(field),
        description: '',
        readOnly: true,
      };
      this.warnings.push(
        makeWarning(
          this.formTitle,
          'schema-backfill',
          'Added missing schema property referenced by rule scope',
          { field, scope }
        )
      );
    }
  }

  processRow(row) {
    const clause = row.clause;
    const name = row.name;
    const type = row.type;
    if (shouldSkipField(name, type)) return;

    // Skip non-interactive types from UI (background calculations, platform-handled)
    if (type === 'assign' || type === 'geopoint') return;

    // Handle control flow
    if (startsWithClause(clause, 'begin screen')) {
      this.inScreen = true;
      return;
    }

    if (startsWithClause(clause, 'end screen')) {
      // Flush any pending labels from notes AFTER the last control in this screen
      if (this.pendingLabels.length > 0 && this.pages.length > 0) {
        const lastPage = this.pages[this.pages.length - 1];
        lastPage.elements.push(...this.consumePendingLabels());
      }
      this.inScreen = false;
      return;
    }

    if (startsWithClause(clause, 'if')) {
      const parsed = parseConditionAst(row.condition);
      const ifRule = compileAstToRule(parsed.ast, this.intToStringMaps);
      let elseRule = null;
      if (ifRule?.condition?.schema) {
        elseRule = {
          effect: 'SHOW',
          condition: {
            scope: ifRule.condition.scope,
            schema: { not: ifRule.condition.schema },
          },
        };
      }
      if (!ifRule) {
        this.warnings.push(
          makeWarning(
            this.formTitle,
            'condition',
            'Condition could not be fully compiled to JSON Forms rule',
            { condition: row.condition, reason: parsed.error || 'unsupported expression' }
          )
        );
      }
      this.ifStack.push({
        raw: row.condition,
        ifRule,
        elseRule,
        inElse: false,
      });
      return;
    }

    if (startsWithClause(clause, 'else')) {
      if (this.ifStack.length > 0) {
        this.ifStack[this.ifStack.length - 1].inElse = true;
      }
      return;
    }

    if (startsWithClause(clause, 'end if')) {
      this.ifStack.pop();
      return;
    }

    if (clause && startsWithClause(clause, 'do section ')) {
      return;
    }

    // Handle note fields (Labels) — apply active rule so they respect skip logic
    if (type === 'note' && name) {
      const labelText = row.label || '';
      const hasHtml = labelText.includes('<') || labelText.includes('&lt;');
      const labelElement = {
        type: 'Label',
        text: labelText,
        html: hasHtml,
      };
      if (hasHtml) {
        labelElement.options = { html: true, format: 'html' };
      }
      const activeRule = this.getActiveRule();
      if (activeRule) {
        this.ensureRuleScopeFieldExists(activeRule);
        labelElement.rule = activeRule;
      }
      this.pendingLabels.push(labelElement);
      return;
    }

    // Handle regular fields
    if (!name || !type || !this.schema.properties[name]) return;

    const property = this.schema.properties[name];
    this.maybeTrackHeaderField(name, property);

    // Build question Label element (created inline, not via pushLabel, so it
    // can receive the same visibility rule as the Control)
    let questionLabel = null;
    if (row.label) {
      const hasHtml = row.label.includes('<') || row.label.includes('&lt;');
      questionLabel = {
        type: 'Label',
        text: row.label,
        html: hasHtml,
      };
      if (hasHtml) {
        questionLabel.options = { html: true, format: 'html' };
      }
    }

    const element = {
      type: 'Control',
      scope: `#/properties/${name}`,
    };
    const opts = this.optionsForControl(name, property);
    if (opts) {
      element.options = opts;
    }

    // "_other" follow-ups: show when parent select has const/title "other" unless survey already branches on parent.
    let needsOtherCondition = false;
    let otherCondition = null;

    if (name.endsWith('_other')) {
      const parentField = name.replace(/_other$/, '');
      const parentProperty = this.schema.properties[parentField];
      const parentChoiceName = extractChoiceListNameFromRef(parentProperty?.$ref);
      const parentOneOf = parentChoiceName ? this.sharedChoiceDefs[parentChoiceName]?.oneOf : null;

      if (Array.isArray(parentOneOf)) {
        const hasOtherOption = parentOneOf.some(
          opt => opt.const === 'other' || opt.title === 'Other'
        );
        
        if (hasOtherOption) {
          const hasExplicitCondition = this.ifStack.some((c) => c.raw && c.raw.includes(parentField));
          
          if (!hasExplicitCondition) {
            otherCondition = {
              effect: 'SHOW',
              condition: {
                scope: `#/properties/${parentField}`,
                schema: { const: 'other' },
              },
            };
            needsOtherCondition = true;
          }
        }
      }
    }

    // Apply conditional logic using standard JSONForms rules
    const activeRule = this.getActiveRule();
    let rule = null;
    if (activeRule) {
      this.ensureRuleScopeFieldExists(activeRule);
      if (needsOtherCondition && otherCondition) {
        rule = otherCondition;
      } else {
        rule = activeRule;
      }
    } else if (needsOtherCondition && otherCondition) {
      rule = otherCondition;
    }

    // Apply the same rule to both Label and Control so they hide/show together
    if (rule) {
      element.rule = rule;
      if (questionLabel) {
        questionLabel.rule = rule;
      }
    }

    const labels = this.consumePendingLabels();
    const pageElements = [...labels];
    if (questionLabel) {
      pageElements.push(questionLabel);
    }
    pageElements.push(element);
    this.addPage(pageElements);
  }

  build() {
    const leftoverLabels = this.consumePendingLabels();
    if (leftoverLabels.length > 0) {
      this.addPage(leftoverLabels);
    }

    const pages = this.pages;
    const headerTitle = this.formTitle;

    return {
      type: 'SwipeLayout',
      options: {
        headerTitle,
        headerFields: this.headerFields,
      },
      elements: pages,
    };
  }
}

// ============================================================================
// Form Conversion
// ============================================================================

/**
 * @param {object} sharedChoiceDefs - Merged $defs map from all forms in this run (pass 2).
 *   Pass {} on first pass; UI uses it only for option counts, not for resolving $ref text.
 */
function convertForm(excelPath, formType, warnings, sharedChoiceDefs) {
  const reader = new ExcelFormReader(excelPath);
  reader.validateRequiredSheets();

  // Extract data from Excel
  const formId = reader.getFormId();
  const formTitle = reader.getFormTitle();
  const choices = reader.getChoices();
  const modelFields = reader.getModelFields();
  const promptTypes = reader.getPromptTypes();
  const calculates = reader.getCalculates();
  const queries = reader.getQueries();
  const surveyRows = reader.getSurveyRows();

  // Build schema
  const schemaBuilder = new SchemaBuilder(
    choices,
    modelFields,
    promptTypes,
    warnings,
    formType,
    sharedChoiceDefs,
  );
  for (const rawRow of surveyRows) {
    const row = normalizeSurveyRow(rawRow);
    schemaBuilder.addField(row);
  }
  const schema = schemaBuilder.build();
  schema.title = formTitle;

  // Build UI schema (pass int→string maps so conditions like ==1 become =="yes")
  const intToStringMaps = schemaBuilder.intToStringMaps;
  const uiBuilder = new UISchemaBuilder(schema, formTitle, warnings, sharedChoiceDefs, intToStringMaps);
  for (const rawRow of surveyRows) {
    const row = normalizeSurveyRow(rawRow);
    uiBuilder.processRow(row);
  }
  const uiSchema = uiBuilder.build();

  // Capture expression/function metadata for shared ext.json
  const functionRefs = [];
  for (const [fieldName, meta] of schemaBuilder.functionRefs.entries()) {
    functionRefs.push({
      name: fieldName,
      ...meta,
    });
  }
  for (const row of calculates) {
    const fname = String(pickFirst(row, ['name', 'calculation_name', 'function_name'])).trim();
    const expr = String(pickFirst(row, ['calculation', 'expression', 'formula'])).trim();
    if (!fname && !expr) continue;
    functionRefs.push({
      name: fname || 'unnamed_calculate',
      type: 'calculate_sheet',
      expression: expr,
    });
  }
  for (const row of queries) {
    const qname = String(pickFirst(row, ['name', 'query_name'])).trim();
    const whereClause = String(pickFirst(row, ['where', 'whereClause', 'selection'])).trim();
    if (!qname && !whereClause) continue;
    functionRefs.push({
      name: qname || 'unnamed_query',
      type: 'query',
      whereClause,
    });
  }

  return {
    formId,
    formTitle,
    schema,
    uiSchema,
    choices,
    functionRefs,
    choiceListRefs: Array.from(schemaBuilder.choiceListRefs.entries()).map(([field, list]) => ({
      field,
      choiceListName: list,
    })),
  };
}

// ============================================================================
// Main
// ============================================================================

function discoverTables(odkxTablesDir) {
  if (!fs.existsSync(odkxTablesDir)) return [];
  
  const tables = [];
  const entries = fs.readdirSync(odkxTablesDir, { withFileTypes: true });
  
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    
    const tableDir = path.join(odkxTablesDir, entry.name);
    const formsDir = path.join(tableDir, 'forms', entry.name);
    
    if (fs.existsSync(formsDir)) {
      const xlsxFiles = fs.readdirSync(formsDir).filter(f => f.toLowerCase().endsWith('.xlsx'));
      if (xlsxFiles.length > 0) {
        tables.push(entry.name);
      }
    }
  }
  
  return tables.sort();
}

function findFormXlsx(tableDir, tableId) {
  const formsDir = path.join(tableDir, 'forms', tableId);
  if (!fs.existsSync(formsDir)) return null;
  
  const files = fs.readdirSync(formsDir).filter(f => f.toLowerCase().endsWith('.xlsx'));
  const exact = files.find(f => f.toLowerCase() === `${tableId.toLowerCase()}.xlsx`);
  return exact 
    ? path.join(formsDir, exact)
    : files[0] 
      ? path.join(formsDir, files[0])
      : null;
}

function convertOneForm(formType, odkxTablesDir, warnings) {
  const tableDir = path.join(odkxTablesDir, formType);
  const excelPath = findFormXlsx(tableDir, formType);

  if (!excelPath || !fs.existsSync(excelPath)) {
    throw new Error(`Excel file not found for ${formType}`);
  }

  const result = convertForm(excelPath, formType, warnings, {});
  const formOutDir = path.join(formsOutDir, formType);

  writeJson(path.join(formOutDir, 'schema.json'), result.schema);
  writeJson(path.join(formOutDir, 'ui.json'), result.uiSchema);

  return {
    formType: result.formId,
    title: result.formTitle,
    choiceLists: result.choices,
    functionRefs: result.functionRefs,
    choiceListRefs: result.choiceListRefs,
  };
}

/** Merges one form's choices/functions into aggregate; choice consts deduped per list key; first function name wins. */
function mergeSharedExtInfo(aggregate, info) {
  for (const [listName, options] of info.choiceLists.entries()) {
    const key = toChoiceKey(listName);
    if (!key) continue;
    if (!aggregate.choiceDefs[key]) {
      aggregate.choiceDefs[key] = { oneOf: [] };
    }
    const merged = [
      ...aggregate.choiceDefs[key].oneOf,
      ...options.map((o) => ({ const: o.const, title: o.title })),
    ];
    const deduped = [];
    const seen = new Set();
    for (const item of merged) {
      const uniq = JSON.stringify(item.const);
      if (!seen.has(uniq)) {
        seen.add(uniq);
        deduped.push(item);
      }
    }
    // Strip integer const entries when a string entry with the same title exists
    // (select_one_integer lists get converted to strings per-form, but raw integers
    // can leak in from forms that use plain "integer" type with a values_list).
    // Title comparison is case-insensitive ("yes" vs "Yes").
    const stringTitles = new Set(
      deduped.filter((i) => typeof i.const === 'string').map((i) => String(i.title).toLowerCase())
    );
    aggregate.choiceDefs[key].oneOf = deduped.filter(
      (i) => typeof i.const !== 'number' || !stringTitles.has(String(i.title).toLowerCase())
    );
  }

  for (const fn of info.functionRefs) {
    const key = String(fn.name || '').trim();
    if (!key) continue;
    if (!aggregate.functions[key]) {
      aggregate.functions[key] = {
        source: fn.type || 'calculation',
        expression: fn.expression || undefined,
        whereClause: fn.whereClause || undefined,
        name: key,
      };
    }
  }

  for (const ref of info.choiceListRefs || []) {
    aggregate.choiceListUsage.push({
      formType: info.formType,
      field: ref.field,
      choiceListName: ref.choiceListName,
    });
  }
}

function parseSpecificForms(parsedArgs) {
  if (parsedArgs.singleForm) {
    return [parsedArgs.singleForm];
  }
  if (process.env.ODKX_FORMS) {
    return process.env.ODKX_FORMS
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return null;
}

/**
 * Entry: resolve tables dir, select forms (--form > ODKX_FORMS > all), optional --clear
 * (removes only subdirs of forms/, not shared-choice-defs.json — those are overwritten).
 * Two conversion loops + write manifest, shared defs, ext, warnings.
 */
function main() {
  const parsedArgs = parseArgs();

  if (parsedArgs.showHelp) {
    console.log(`
Usage: node scripts/convert-odkx.js [options]

Options:
  --form, -f <name>      Convert a single form by table/form name
  --source, -s <path>    Path to ODK-X tables directory
  --clear, -c            Clear existing forms before conversion
  --help, -h             Show this help

Environment Variables:
  ODKX_TABLES_DIR        Path to ODK-X tables directory
  ODKX_FORMS             Comma-separated list of specific forms to convert

Examples:
  npm run convert:odkx
  node scripts/convert-odkx.js --clear
  node scripts/convert-odkx.js --form household
  node scripts/convert-odkx.js --source /path/to/tables
    `);
    process.exit(0);
  }

  const odkxTablesDir = getOdkxTablesDir(parsedArgs);
  const shouldClear = parsedArgs.shouldClear;
  const specificForms = parseSpecificForms(parsedArgs);

  console.log('ODK-X tables dir:', odkxTablesDir);
  console.log('Forms out dir:', formsOutDir);

  if (!fs.existsSync(odkxTablesDir)) {
    console.error('\n❌ ODK-X tables directory does not exist:', odkxTablesDir);
    console.error('\nOptions:');
    console.error('  1. Use --source to specify path');
    console.error('  2. Set ODKX_TABLES_DIR environment variable');
    console.error('  3. Ensure omo repo is in sibling directory');
    process.exit(1);
  }

  // Discover tables
  const allTables = discoverTables(odkxTablesDir);
  if (allTables.length === 0) {
    console.error('\n❌ No ODK-X forms discovered in tables directory.');
    process.exit(1);
  }

  const tablesToConvert = specificForms || allTables;
  const missingRequested = tablesToConvert.filter((t) => !allTables.includes(t));
  if (missingRequested.length > 0) {
    console.error('\n❌ Requested form(s) not found:', missingRequested.join(', '));
    process.exit(1);
  }

  console.log(`\nFound ${allTables.length} tables`);
  if (parsedArgs.singleForm) {
    console.log(`Converting single form: ${parsedArgs.singleForm}`);
  } else if (specificForms) {
    console.log(`Converting: ${specificForms.join(', ')}`);
  } else {
    console.log(`Converting all ${tablesToConvert.length} tables`);
  }

  // Clear if requested
  if (shouldClear) {
    console.log('\n== Clearing existing forms ==');
    if (fs.existsSync(formsOutDir)) {
      const existing = fs.readdirSync(formsOutDir)
        .filter(item => {
          const itemPath = path.join(formsOutDir, item);
          return fs.statSync(itemPath).isDirectory();
        });
      for (const formType of existing) {
        const formDir = path.join(formsOutDir, formType);
        fs.rmSync(formDir, { recursive: true, force: true });
        console.log(`  Cleared ${formType}`);
      }
    }
    const manifestPath = path.join(formsOutDir, 'forms-manifest.json');
    if (fs.existsSync(manifestPath)) {
      fs.unlinkSync(manifestPath);
    }
  }

  // Convert forms
  const manifest = [];
  const errors = [];
  const warnings = [];
  const sharedExt = {
    choiceDefs: {},
    functions: {},
    choiceListUsage: [],
  };

  for (const formType of tablesToConvert) {
    try {
      console.log(`\n== Converting ${formType} ==`);
      const info = convertOneForm(formType, odkxTablesDir, warnings);
      manifest.push(info);
      mergeSharedExtInfo(sharedExt, info);
      console.log(`✓ Wrote forms/${formType}/schema.json + ui.json`);
    } catch (error) {
      console.error(`❌ Error converting ${formType}:`, error.message);
      errors.push({ formType, error: error.message });
    }
  }

  // Write manifest
  writeJson(
    path.join(formsOutDir, 'forms-manifest.json'),
    manifest.map((m) => ({ formType: m.formType, title: m.title }))
  );
  console.log(`\n✓ Wrote forms/forms-manifest.json (${manifest.length} forms)`);

  // Second pass: same disk files as pass 1 but UISchemaBuilder receives full merged choiceDefs for thresholds.
  for (const formType of tablesToConvert) {
    try {
      const tableDir = path.join(odkxTablesDir, formType);
      const excelPath = findFormXlsx(tableDir, formType);
      if (!excelPath || !fs.existsSync(excelPath)) continue;
      const result = convertForm(excelPath, formType, warnings, sharedExt.choiceDefs);
      const formOutDir = path.join(formsOutDir, formType);
      writeJson(path.join(formOutDir, 'schema.json'), result.schema);
      writeJson(path.join(formOutDir, 'ui.json'), result.uiSchema);
    } catch (error) {
      errors.push({ formType, error: error.message });
    }
  }

  // Write shared choice defs schema
  writeJson(sharedChoiceDefsFile, {
    $id: 'forms/shared-choice-defs.schema.json',
    $schema: 'http://json-schema.org/draft-07/schema#',
    $defs: sharedExt.choiceDefs,
  });
  console.log(`✓ Wrote forms/shared-choice-defs.schema.json (${Object.keys(sharedExt.choiceDefs).length} defs)`);

  // Write shared ext.json (non-choice metadata only)
  writeJson(path.join(formsOutDir, 'ext.json'), {
    functions: sharedExt.functions,
  });
  console.log(`✓ Wrote forms/ext.json (${Object.keys(sharedExt.functions).length} functions)`);

  if (warnings.length > 0) {
    writeJson(path.join(formsOutDir, 'conversion-warnings.json'), warnings);
    console.log(`⚠️  Wrote forms/conversion-warnings.json (${warnings.length} warnings)`);
  }

  if (errors.length > 0) {
    console.log(`\n⚠️  ${errors.length} form(s) had errors:`);
    errors.forEach(({ formType, error }) => {
      console.log(`   ${formType}: ${error}`);
    });
  }

  console.log('\nNext: npm run validate:forms');
  console.log('      npm run copy-forms (or npm run dev)');
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])) {
  main();
}

// Exported for unit tests or programmatic conversion without duplicating this file's logic.
export {
  convertForm,
  ExcelFormReader,
  SchemaBuilder,
  UISchemaBuilder,
  parseConditionAst,
  compileAstToRule,
};

