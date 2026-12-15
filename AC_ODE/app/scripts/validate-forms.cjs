const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const {
  SHARED_CHOICE_SCHEMA_ID,
  loadSharedChoiceDefs,
  compileFormSchemaWithSharedChoices,
} = require('./shared-choice-schema.cjs');

const formsDir = path.resolve(__dirname, '../../forms');
const errors = [];
const warnings = [];

const ajv = new Ajv({ strict: false, allErrors: true });

addFormats(ajv);

let sharedChoiceDoc = null;
try {
  sharedChoiceDoc = loadSharedChoiceDefs(formsDir);
} catch (err) {
  console.error(`Failed to load shared-choice-defs.schema.json: ${err.message}`);
  process.exit(1);
}
if (!sharedChoiceDoc) {
  console.error('Missing forms/shared-choice-defs.schema.json');
  process.exit(1);
}
ajv.addSchema(sharedChoiceDoc, SHARED_CHOICE_SCHEMA_ID);

// Register Formplayer custom formats to prevent "unknown format" warnings
// These formats are supported by Formplayer at runtime via custom renderers
ajv.addFormat('photo', () => true);
ajv.addFormat('gps', () => true);
ajv.addFormat('signature', () => true);
ajv.addFormat('qrcode', () => true);
ajv.addFormat('audio', () => true);
ajv.addFormat('video', () => true);
ajv.addFormat('select_file', () => true);
ajv.addFormat('adate', () => true);
ajv.addFormat('test-simple', () => true);
ajv.addFormat('ranking', () => true);
ajv.addFormat('select-person', () => true);
ajv.addFormat('sub-observation', () => true);

/**
 * Validates JSON Schema syntax (draft-07)
 */
function validateJsonSchema(schemaPath, schema) {
  const issues = [];

  // Check schema version
  if (!schema.$schema) {
    issues.push('Missing $schema field');
  } else if (schema.$schema !== 'http://json-schema.org/draft-07/schema#') {
    issues.push(
      `Invalid schema version: ${schema.$schema}. Expected: http://json-schema.org/draft-07/schema#`
    );
  }

  // Validate JSON Schema syntax using Ajv (resolve external shared-choice $ref)
  try {
    compileFormSchemaWithSharedChoices(ajv, sharedChoiceDoc, schema);
  } catch (err) {
    issues.push(`Schema compilation error: ${err.message}`);
  }

  // Check required structure
  if (schema.type !== 'object') {
    issues.push(`Schema type must be "object", got: ${schema.type}`);
  }

  if (!schema.properties || typeof schema.properties !== 'object') {
    issues.push('Schema must have a "properties" object');
  }

  return issues;
}

/**
 * Validates Formulus UI schema format
 */
function validateFormulusUI(uiPath, ui) {
  const issues = [];

  // Check root type
  const validRootTypes = ['SwipeLayout', 'VerticalLayout', 'HorizontalLayout'];
  if (!ui.type || !validRootTypes.includes(ui.type)) {
    issues.push(
      `Invalid root type: ${ui.type}. Must be one of: ${validRootTypes.join(', ')}`
    );
  }

  // Recursively validate UI elements
  function validateElement(element, path = 'root') {
    const elementIssues = [];

    if (!element.type) {
      elementIssues.push(`Element at ${path} missing "type" field`);
      return elementIssues;
    }

    const validTypes = [
      'Control',
      'Label',
      'VerticalLayout',
      'HorizontalLayout',
      'SwipeLayout',
      'Group',
    ];
    if (!validTypes.includes(element.type)) {
      elementIssues.push(
        `Invalid element type "${element.type}" at ${path}. Must be one of: ${validTypes.join(', ')}`
      );
    }

    // Validate Control elements
    if (element.type === 'Control') {
      if (!element.scope) {
        elementIssues.push(`Control at ${path} missing "scope" field`);
      } else if (!element.scope.startsWith('#/properties/')) {
        elementIssues.push(
          `Control scope at ${path} must start with "#/properties/", got: ${element.scope}`
        );
      }
    }

    // Validate rules
    if (element.rule) {
      if (!element.rule.effect) {
        elementIssues.push(`Rule at ${path} missing "effect" field`);
      } else if (!['SHOW', 'HIDE', 'ENABLE', 'DISABLE'].includes(element.rule.effect)) {
        elementIssues.push(
          `Invalid rule effect "${element.rule.effect}" at ${path}. Must be one of: SHOW, HIDE, ENABLE, DISABLE`
        );
      }

      if (element.rule.condition) {
        if (element.rule.condition.scope) {
          if (!element.rule.condition.scope.startsWith('#/properties/')) {
            elementIssues.push(
              `Rule condition scope at ${path} must start with "#/properties/", got: ${element.rule.condition.scope}`
            );
          }
        }
      }
    }

    // Recursively validate nested elements
    if (element.elements && Array.isArray(element.elements)) {
      element.elements.forEach((child, index) => {
        const childPath = `${path}.elements[${index}]`;
        elementIssues.push(...validateElement(child, childPath));
      });
    }

    return elementIssues;
  }

  if (ui.elements && Array.isArray(ui.elements)) {
    ui.elements.forEach((element, index) => {
      issues.push(...validateElement(element, `root.elements[${index}]`));
    });
  } else if (ui.type !== 'Label') {
    // Labels don't need elements, but layouts do
    if (['VerticalLayout', 'HorizontalLayout', 'SwipeLayout'].includes(ui.type)) {
      issues.push(`Layout type "${ui.type}" missing "elements" array`);
    }
  }

  return issues;
}

/**
 * Extracts all property references from a schema
 */
function getSchemaProperties(schema) {
  const properties = new Set();

  function extractProperties(obj, prefix = '') {
    if (!obj || typeof obj !== 'object') return;

    if (obj.properties && typeof obj.properties === 'object') {
      Object.keys(obj.properties).forEach((key) => {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        properties.add(fullPath);
        // Recursively extract nested properties
        if (obj.properties[key].properties) {
          extractProperties(obj.properties[key], fullPath);
        }
      });
    }

    // Check allOf, anyOf, oneOf for nested schemas
    ['allOf', 'anyOf', 'oneOf'].forEach((keyword) => {
      if (Array.isArray(obj[keyword])) {
        obj[keyword].forEach((subSchema) => {
          extractProperties(subSchema, prefix);
        });
      }
    });
  }

  extractProperties(schema);
  return properties;
}

/**
 * Extracts all field references from UI schema
 */
function getUIReferences(ui) {
  const references = new Set();

  function extractReferences(element) {
    if (element.scope) {
      // Extract property name from scope (e.g., "#/properties/field_name" -> "field_name")
      const match = element.scope.match(/^#\/properties\/(.+)$/);
      if (match) {
        references.add(match[1]);
      }
    }

    if (element.rule && element.rule.condition && element.rule.condition.scope) {
      const match = element.rule.condition.scope.match(/^#\/properties\/(.+)$/);
      if (match) {
        references.add(match[1]);
      }
    }

    if (element.elements && Array.isArray(element.elements)) {
      element.elements.forEach(extractReferences);
    }
  }

  extractReferences(ui);
  return references;
}

/**
 * Normalizes a JSON Pointer-style path to dot notation for comparison.
 * e.g. "section_1/properties/select_any_person" -> "section_1.select_any_person"
 */
function normalizeRefToDotNotation(ref) {
  return ref.replace(/\/properties\//g, '.');
}

/**
 * Validates field references between UI and schema
 */
function validateFieldReferences(schema, ui, formName) {
  const issues = [];
  const schemaProperties = getSchemaProperties(schema);
  const uiReferences = getUIReferences(ui);

  uiReferences.forEach((ref) => {
    const refDot = normalizeRefToDotNotation(ref);
    if (!schemaProperties.has(ref) && !schemaProperties.has(refDot)) {
      issues.push(
        `UI references field "${ref}" that doesn't exist in schema properties`
      );
    }
  });

  return issues;
}

/**
 * Main validation function for a form directory
 */
function validateForm(formDir, formName) {
  const schemaPath = path.join(formDir, 'schema.json');
  const uiPath = path.join(formDir, 'ui.json');

  // Check required files
  if (!fs.existsSync(schemaPath)) {
    errors.push(`[${formName}] Missing required file: schema.json`);
    return;
  }

  if (!fs.existsSync(uiPath)) {
    errors.push(`[${formName}] Missing required file: ui.json`);
    return;
  }

  // Parse and validate schema.json
  let schema;
  try {
    const schemaContent = fs.readFileSync(schemaPath, 'utf8');
    schema = JSON.parse(schemaContent);
  } catch (err) {
    errors.push(`[${formName}] Invalid JSON in schema.json: ${err.message}`);
    return;
  }

  const schemaIssues = validateJsonSchema(schemaPath, schema);
  schemaIssues.forEach((issue) => {
    errors.push(`[${formName}] schema.json: ${issue}`);
  });

  // Parse and validate ui.json
  let ui;
  try {
    const uiContent = fs.readFileSync(uiPath, 'utf8');
    ui = JSON.parse(uiContent);
  } catch (err) {
    errors.push(`[${formName}] Invalid JSON in ui.json: ${err.message}`);
    return;
  }

  const uiIssues = validateFormulusUI(uiPath, ui);
  uiIssues.forEach((issue) => {
    errors.push(`[${formName}] ui.json: ${issue}`);
  });

  // Validate field references
  if (schema && ui) {
    const refIssues = validateFieldReferences(schema, ui, formName);
    refIssues.forEach((issue) => {
      errors.push(`[${formName}] ${issue}`);
    });
  }
}

/**
 * Main execution
 */
function main() {
  console.log('Validating form schemas...\n');

  if (!fs.existsSync(formsDir)) {
    console.error(`Forms directory not found: ${formsDir}`);
    process.exit(1);
  }

  // Only validate directories that contain schema.json (skip e.g. question_types, shared defs)
  const formDirs = fs
    .readdirSync(formsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .filter((dirent) => fs.existsSync(path.join(formsDir, dirent.name, 'schema.json')))
    .map((dirent) => dirent.name);

  if (formDirs.length === 0) {
    console.warn('No form directories with schema.json found');
    process.exit(0);
  }

  formDirs.forEach((formName) => {
    const formDir = path.join(formsDir, formName);
    validateForm(formDir, formName);
  });

  // Print results
  if (warnings.length > 0) {
    console.log('Warnings:');
    warnings.forEach((warning) => console.warn(`  ⚠ ${warning}`));
    console.log();
  }

  if (errors.length > 0) {
    console.error('Validation errors found:');
    errors.forEach((error) => console.error(`  ✗ ${error}`));
    console.error(`\nFound ${errors.length} error(s)`);
    process.exit(1);
  }

  console.log('✓ All form schemas are valid!');
  process.exit(0);
}

main();


