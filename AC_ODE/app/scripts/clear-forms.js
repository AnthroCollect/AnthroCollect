/**
 * Clear all converted forms from the forms/ directory
 * This allows for a fresh conversion from ODK-X source
 */

const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '../..');
const formsDir = path.resolve(repoRoot, 'forms');

function clearForms() {
  if (!fs.existsSync(formsDir)) {
    console.log('✓ Forms directory does not exist (already clear)');
    return;
  }

  const entries = fs.readdirSync(formsDir);
  let cleared = 0;

  for (const entry of entries) {
    const entryPath = path.join(formsDir, entry);
    
    if (fs.statSync(entryPath).isDirectory()) {
      // Remove form directory
      fs.rmSync(entryPath, { recursive: true, force: true });
      console.log(`  Cleared form: ${entry}`);
      cleared++;
    } else if (entry === 'forms-manifest.json') {
      // Remove manifest file
      fs.unlinkSync(entryPath);
      console.log(`  Cleared: forms-manifest.json`);
      cleared++;
    }
  }

  if (cleared === 0) {
    console.log('✓ Forms directory is already empty');
  } else {
    console.log(`\n✓ Cleared ${cleared} form${cleared > 1 ? 's' : ''}`);
  }
}

clearForms();




