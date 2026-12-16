/**
 * Copy forms from root /forms directory to app/public/forms
 * This script is run before dev/build to ensure forms are available
 */

const fs = require('fs');
const path = require('path');
const { writeResolvedFormSchema } = require('./shared-choice-schema.cjs');

const formsSrcDir = path.resolve(__dirname, '../../forms');
const formsDestDir = path.resolve(__dirname, '../public/forms');

// Directories to skip when copying
const SKIP_DIRS = ['venv', '__pycache__', '.git', 'node_modules'];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  
  if (stat.isDirectory()) {
    // Create destination directory
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    
    // Copy contents recursively
    fs.readdirSync(src).forEach((item) => {
      const srcPath = path.join(src, item);
      const destPath = path.join(dest, item);
      
      // Skip certain directories
      if (fs.statSync(srcPath).isDirectory() && SKIP_DIRS.includes(item)) {
        return;
      }
      
      copyRecursive(srcPath, destPath);
    });
  } else {
    // Copy file
    fs.copyFileSync(src, dest);
  }
}

function copyForms() {
  // Create destination directory if it doesn't exist
  if (!fs.existsSync(formsDestDir)) {
    fs.mkdirSync(formsDestDir, { recursive: true });
  }

  // Clear existing forms (to handle deletions)
  if (fs.existsSync(formsDestDir)) {
    fs.readdirSync(formsDestDir).forEach((item) => {
      const itemPath = path.join(formsDestDir, item);
      if (fs.statSync(itemPath).isDirectory()) {
        fs.rmSync(itemPath, { recursive: true, force: true });
      } else {
        fs.unlinkSync(itemPath);
      }
    });
  }

  // Copy forms
  if (!fs.existsSync(formsSrcDir)) {
    console.warn(`⚠️  Forms source directory not found: ${formsSrcDir}`);
    return;
  }

  fs.readdirSync(formsSrcDir).forEach((item) => {
    const srcPath = path.join(formsSrcDir, item);
    const destPath = path.join(formsDestDir, item);

    // Skip if in the skip list
    if (SKIP_DIRS.includes(item)) {
      return;
    }

    if (fs.statSync(srcPath).isDirectory()) {
      // Only copy directories that look like forms (contain schema.json and ui.json)
      const hasSchema = fs.existsSync(path.join(srcPath, 'schema.json'));
      const hasUI = fs.existsSync(path.join(srcPath, 'ui.json'));
      
      if (hasSchema && hasUI) {
        fs.mkdirSync(destPath, { recursive: true });
        fs.readdirSync(srcPath).forEach((file) => {
          const srcFile = path.join(srcPath, file);
          const destFile = path.join(destPath, file);
          if (file === 'schema.json') {
            writeResolvedFormSchema(srcFile, destFile, formsSrcDir);
          } else {
            fs.copyFileSync(srcFile, destFile);
          }
        });
        // Also check for ext.json in form directory
        const extJsonPath = path.join(srcPath, 'ext.json');
        if (fs.existsSync(extJsonPath)) {
          console.log(`  ✓ Form includes ext.json`);
        }
        console.log(`✓ Copied form: ${item} (resolved shared-choice refs in schema.json)`);
      } else {
        console.log(`⊘ Skipped: ${item} (not a form directory)`);
      }
    } else {
      // Copy root-level bundle files (ext.json, shared choice defs)
      if (item === 'ext.json' || item === 'shared-choice-defs.schema.json') {
        fs.copyFileSync(srcPath, destPath);
        console.log(`✓ Copied: ${item}`);
      }
    }
  });

  // Do NOT copy extension JS/JSX files into public/forms/extensions.
  // The server bundle validation only allows app/forms/{formName}/schema.json and
  // app/forms/{formName}/ui.json under app/forms/. Extension modules are bundled
  // into the app's JS by Vite; putting them under forms/ would cause upload
  // failure: "invalid form file path: app/forms/extensions/...".

  console.log(`\n✓ Forms copied to ${formsDestDir}`);
}

copyForms();


