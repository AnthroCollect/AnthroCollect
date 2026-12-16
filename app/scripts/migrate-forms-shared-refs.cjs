/**
 * Migrate form schema.json files to external $ref for shared choice defs.
 * Removes duplicated $defs that exist in shared-choice-defs.schema.json.
 */

const fs = require('fs');
const path = require('path');
const {
  loadSharedChoiceDefs,
  getSharedDefNames,
  sharedChoiceRef,
  extractSharedChoiceDefName,
} = require('./shared-choice-schema.cjs');

const formsDir = path.resolve(__dirname, '../../forms');

function migrateSchema(schemaPath, sharedNames, sharedDoc) {
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  let refCount = 0;
  let removedDefs = 0;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node.$ref === 'string') {
      const localMatch = node.$ref.match(/^#\/\$defs\/(.+)$/);
      if (localMatch && sharedNames.has(localMatch[1])) {
        node.$ref = sharedChoiceRef(localMatch[1]);
        refCount += 1;
      }
      const already = extractSharedChoiceDefName(node.$ref);
      if (already) refCount += 1;
    }
    Object.values(node).forEach(walk);
  }

  walk(schema);

  if (schema.$defs && typeof schema.$defs === 'object') {
    for (const name of sharedNames) {
      if (Object.prototype.hasOwnProperty.call(schema.$defs, name)) {
        delete schema.$defs[name];
        removedDefs += 1;
      }
    }
    if (Object.keys(schema.$defs).length === 0) {
      delete schema.$defs;
    }
  }

  fs.writeFileSync(schemaPath, JSON.stringify(schema, null, 2) + '\n', 'utf8');
  return { refCount, removedDefs };
}

function main() {
  const sharedDoc = loadSharedChoiceDefs(formsDir);
  if (!sharedDoc) {
    console.error('shared-choice-defs.schema.json not found');
    process.exit(1);
  }
  const sharedNames = new Set(getSharedDefNames(sharedDoc));
  let forms = 0;

  for (const entry of fs.readdirSync(formsDir)) {
    const schemaPath = path.join(formsDir, entry, 'schema.json');
    if (!fs.existsSync(schemaPath)) continue;
    const { refCount, removedDefs } = migrateSchema(schemaPath, sharedNames, sharedDoc);
    console.log(`✓ ${entry}: externalized refs (${refCount} fields), removed ${removedDefs} shared $defs`);
    forms += 1;
  }

  console.log(`\nMigrated ${forms} form schema(s).`);
}

main();
