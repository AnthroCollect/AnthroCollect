/**
 * Shared choice list JSON Schema helpers.
 * Single source: forms/shared-choice-defs.schema.json ($defs).
 */

const fs = require('fs');
const path = require('path');

const SHARED_CHOICE_SCHEMA_ID = 'forms/shared-choice-defs.schema.json';
const SHARED_CHOICE_REF_PREFIX = `${SHARED_CHOICE_SCHEMA_ID}#/$defs/`;

const SHARED_REF_RE = new RegExp(
  `^${SHARED_CHOICE_SCHEMA_ID.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}#\\/\\$defs\\/(.+)$`
);

function sharedChoiceRef(defName) {
  return `${SHARED_CHOICE_REF_PREFIX}${defName}`;
}

function extractSharedChoiceDefName(ref) {
  const s = String(ref || '').trim();
  const m = s.match(SHARED_REF_RE);
  return m ? m[1] : null;
}

function loadSharedChoiceDefs(formsDir) {
  const filePath = path.join(formsDir, 'shared-choice-defs.schema.json');
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!doc.$defs || typeof doc.$defs !== 'object') {
    throw new Error('shared-choice-defs.schema.json must contain a $defs object');
  }
  if (!doc.$id) {
    doc.$id = SHARED_CHOICE_SCHEMA_ID;
  }
  return doc;
}

function getSharedDefNames(sharedDoc) {
  return sharedDoc && sharedDoc.$defs ? Object.keys(sharedDoc.$defs) : [];
}

/**
 * Resolves external shared-choice $ref for AJV / JSON Forms.
 * - Copies referenced defs into schema.$defs
 * - Rewrites refs to #/$defs/<name> (in-memory; on-disk schemas keep external URIs)
 */
function resolveSharedChoiceRefs(formSchema, sharedDoc) {
  if (!formSchema || typeof formSchema !== 'object' || !sharedDoc?.$defs) {
    return formSchema;
  }

  const resolved = JSON.parse(JSON.stringify(formSchema));
  if (!resolved.$defs || typeof resolved.$defs !== 'object') {
    resolved.$defs = {};
  }

  const needed = new Set();

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node.$ref === 'string') {
      const name = extractSharedChoiceDefName(node.$ref);
      if (name) {
        needed.add(name);
        node.$ref = `#/$defs/${name}`;
      }
    }
    Object.values(node).forEach(walk);
  }

  walk(resolved);

  for (const name of needed) {
    const def = sharedDoc.$defs[name];
    if (!def) {
      throw new Error(
        `Missing shared choice def "${name}" in shared-choice-defs.schema.json (referenced by form schema)`
      );
    }
    resolved.$defs[name] = JSON.parse(JSON.stringify(def));
  }

  return resolved;
}

/**
 * Compile form schema after resolving shared-choice $ref (shared doc must be addSchema'd once).
 */
function compileFormSchemaWithSharedChoices(ajv, sharedDoc, formSchema) {
  const resolved = sharedDoc ? resolveSharedChoiceRefs(formSchema, sharedDoc) : formSchema;
  ajv.compile(resolved);
  return resolved;
}

/**
 * Read a form schema and inline shared-choice $ref for runtime (Formplayer AJV).
 * Source forms keep external URIs; built/copied schemas use local #/$defs.
 */
function readResolvedFormSchema(schemaPath, formsDir) {
  const sharedDoc = loadSharedChoiceDefs(formsDir);
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  return sharedDoc ? resolveSharedChoiceRefs(schema, sharedDoc) : schema;
}

function writeResolvedFormSchema(srcSchemaPath, destSchemaPath, formsDir) {
  const resolved = readResolvedFormSchema(srcSchemaPath, formsDir);
  fs.writeFileSync(destSchemaPath, `${JSON.stringify(resolved, null, 2)}\n`);
}

module.exports = {
  SHARED_CHOICE_SCHEMA_ID,
  SHARED_CHOICE_REF_PREFIX,
  sharedChoiceRef,
  extractSharedChoiceDefName,
  loadSharedChoiceDefs,
  getSharedDefNames,
  resolveSharedChoiceRefs,
  readResolvedFormSchema,
  writeResolvedFormSchema,
  compileFormSchemaWithSharedChoices,
};
