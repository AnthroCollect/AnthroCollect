/**
 * Copy bundled custom question type renderers into app/public/question_types
 * so Vite serves them at dist/question_types/ (ODE Desktop dev mirror + Synk bundle).
 *
 * Only ships renderer.js / index.js per type — not *.entry.js sources.
 */

const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '../../question_types');
const destDir = path.resolve(__dirname, '../public/question_types');

const SKIP_DIRS = new Set(['node_modules', '.git']);
const SHIP_FILES = new Set(['renderer.js', 'index.js']);

function copyQuestionTypes() {
  if (!fs.existsSync(srcDir)) {
    console.warn(`⚠️  question_types source not found: ${srcDir}`);
    return;
  }

  if (fs.existsSync(destDir)) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  fs.mkdirSync(destDir, { recursive: true });

  let copied = 0;
  for (const item of fs.readdirSync(srcDir)) {
    const srcPath = path.join(srcDir, item);
    if (!fs.statSync(srcPath).isDirectory() || SKIP_DIRS.has(item)) {
      continue;
    }

    const destPath = path.join(destDir, item);
    fs.mkdirSync(destPath, { recursive: true });

    let hasRenderer = false;
    for (const file of fs.readdirSync(srcPath)) {
      if (!SHIP_FILES.has(file)) {
        continue;
      }
      fs.copyFileSync(path.join(srcPath, file), path.join(destPath, file));
      hasRenderer = true;
      copied += 1;
    }

    if (!hasRenderer) {
      console.warn(`⚠️  Skipping question type "${item}": no renderer.js or index.js`);
    } else {
      console.log(`✓ Copied question type: ${item}`);
    }
  }

  if (copied === 0) {
    console.warn('⚠️  No question type renderers copied');
  } else {
    console.log(`✓ Question types copied to ${destDir}`);
  }
}

copyQuestionTypes();
