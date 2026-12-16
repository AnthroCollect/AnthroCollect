/**
 * Build ZIP bundle with correct structure for Synkronus
 * Structure: app/forms/, app/question_types/, app/index.html, etc.
 */

const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');
const { writeResolvedFormSchema } = require('./shared-choice-schema.cjs');

const appBundleDir = path.resolve(__dirname, '../../app-bundles');
const appOutDir = path.resolve(__dirname, '../..', 'app-bundles', 'app');
const formsSrcDir = path.resolve(__dirname, '../../forms');
// Question types should be at root level, not in forms/
const questionTypesSrcDir = path.resolve(__dirname, '../../question_types');
const version = require('../package.json').version;
const zipName = `bundle-v${version}.zip`;
const zipPath = path.join(appBundleDir, zipName);

/**
 * Transforms ext.json to ensure server-compatible format
 * 
 * The server expects v1 format: renderer as an object with path and export fields
 * (ExtensionModuleReference: { path: string, export: string })
 * 
 * This function validates and preserves the correct format, ensuring all required fields are present.
 */
function transformExtJsonForServer(extJsonPath) {
  try {
    const content = fs.readFileSync(extJsonPath, 'utf8');
    const ext = JSON.parse(content);
    
    // Validate and preserve renderer structure for server validation
    if (ext.renderers && typeof ext.renderers === 'object') {
      const transformedRenderers = {};
      Object.entries(ext.renderers).forEach(([rendererName, rendererDef]) => {
        if (rendererDef.renderer) {
          if (typeof rendererDef.renderer === 'object' && rendererDef.renderer !== null) {
            // v1 format: preserve object structure (path and export)
            // Server expects ExtensionModuleReference with path and export fields
            transformedRenderers[rendererName] = {
              renderer: {
                path: rendererDef.renderer.path,
                export: rendererDef.renderer.export
              }
            };
            // Include tester if present (also as object with path and export)
            if (rendererDef.tester && typeof rendererDef.tester === 'object' && rendererDef.tester !== null) {
              transformedRenderers[rendererName].tester = {
                path: rendererDef.tester.path,
                export: rendererDef.tester.export
              };
            }
          } else if (typeof rendererDef.renderer === 'string') {
            // Legacy format: keep as-is (module string format)
            transformedRenderers[rendererName] = rendererDef;
          }
        } else {
          // No renderer field, keep as-is (might be legacy format with module field)
          transformedRenderers[rendererName] = rendererDef;
        }
      });
      ext.renderers = transformedRenderers;
    }
    
    return JSON.stringify(ext, null, 2);
  } catch (err) {
    console.warn(`Warning: Could not transform ext.json at ${extJsonPath}: ${err.message}`);
    // Return original content if transformation fails
    return fs.readFileSync(extJsonPath, 'utf8');
  }
}

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) {
    return;
  }
  
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach(item => {
      const srcPath = path.join(src, item);
      const destPath = path.join(dest, item);
      copyRecursive(srcPath, destPath);
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

function copyFormsToApp(tempAppDir) {
  // Copy forms to app/forms/ (excluding question_types which is handled separately)
  const formsDest = path.join(tempAppDir, 'forms');
  fs.mkdirSync(formsDest, { recursive: true });

  // Handle root-level ext.json from source forms directory:
  // - We need a transformed version so we can copy it to app/forms/ext.json
  //   for the server (done in copyBuildToApp).
  // - BUT we will remove it from the final forms/ folder before zipping,
  //   because the server does not expect forms/ext.json in the bundle.
  const rootExtJsonPath = path.join(formsSrcDir, 'ext.json');
  if (fs.existsSync(rootExtJsonPath)) {
    const transformedContent = transformExtJsonForServer(rootExtJsonPath);
    fs.writeFileSync(path.join(formsDest, 'ext.json'), transformedContent);
    console.log('  ✓ Prepared transformed root ext.json for app/forms/');
  }

  // NOTE:
  // The Synkronus server validates the bundle structure and only allows
  // specific files under the `forms/` directory (schemas, ui.json, ext.json, etc).
  // Client-side extension JS files (e.g. helpers/queryHelpers.js) are intended
  // for the Formulus app only and MUST NOT be shipped under `forms/` in the
  // server bundle, otherwise validation fails with:
  //   "invalid form structure: invalid form file path: forms/extensions/helpers/queryHelpers.js"
  //
  // The actual extension JS is included separately in the Formulus app bundle
  // (forms/extensions/...), so we deliberately do NOT copy it into the
  // server-facing `forms/` directory here.
  //
  // If we ever need server-side JS extensions, they must follow a different
  // convention and be explicitly supported by the server.
  
  fs.readdirSync(formsSrcDir).forEach(item => {
    const srcPath = path.join(formsSrcDir, item);
    const destPath = path.join(formsDest, item);
    
    // Skip question_types (handled separately)
    if (item === 'question_types') {
      return;
    }
    
    if (fs.statSync(srcPath).isDirectory()) {
      // Only copy if it looks like a form (has schema.json or ui.json)
      const hasSchema = fs.existsSync(path.join(srcPath, 'schema.json'));
      const hasUI = fs.existsSync(path.join(srcPath, 'ui.json'));
      if (hasSchema || hasUI) {
        fs.mkdirSync(destPath, { recursive: true });
        fs.readdirSync(srcPath).forEach(file => {
          const srcFile = path.join(srcPath, file);
          if (file === 'ext.json') {
            // Transform ext.json files for server compatibility
            const transformedContent = transformExtJsonForServer(srcFile);
            fs.writeFileSync(path.join(destPath, file), transformedContent);
            console.log(`  ✓ Transformed ext.json in ${item} for server compatibility`);
          } else if (file === 'schema.json') {
            writeResolvedFormSchema(srcFile, path.join(destPath, file), formsSrcDir);
          } else {
            // Only include JSON form files in server bundle (schema, ui, etc.)
            // Exclude README, JS helpers, and any other non-JSON artifacts
            if (path.extname(file) === '.json') {
              fs.copyFileSync(srcFile, path.join(destPath, file));
            }
          }
        });
      }
    } else {
      // Copy root-level files (forms-manifest.json, etc.)
      if (path.extname(item) === '.json') {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  });
  
  console.log('✓ Forms copied to app/forms/');
}

function copyQuestionTypesToApp(tempAppDir) {
  // Copy question_types to app/question_types/
  if (!fs.existsSync(questionTypesSrcDir)) {
    console.log('⊘ No question_types directory found');
    return;
  }
  
  const questionTypesDest = path.join(tempAppDir, 'question_types');
  copyRecursive(questionTypesSrcDir, questionTypesDest);
  console.log('✓ Question types copied to app/question_types/');
}

function copyBuildToApp(tempAppDir) {
  // Copy built files from app-bundles/app to tempAppDir
  if (!fs.existsSync(appOutDir)) {
    console.error(`Build output directory not found: ${appOutDir}`);
    console.error('Make sure "pnpm run build" completed successfully');
    process.exit(1);
  }
  
  // Copy all files from app-bundles/app to tempAppDir
  // This includes index.html, assets/, formulus-load.js, etc.
  fs.readdirSync(appOutDir).forEach(item => {
    const srcPath = path.join(appOutDir, item);
    const destPath = path.join(tempAppDir, item);
    
    // Skip forms directory (we'll copy from source)
    if (item === 'forms') {
      return;
    }
    
    copyRecursive(srcPath, destPath);
  });
  
  // Server expects ext.json at app/forms/ext.json
  // Copy transformed ext.json from temp forms directory to app/forms/
  const formsExtJson = path.join(tempAppDir, 'forms', 'ext.json');
  if (fs.existsSync(formsExtJson)) {
    // ext.json is already in app/forms/ from copyFormsToApp
    console.log('  ✓ ext.json is in app/forms/ for server validation');
  }
  
  console.log('✓ Build output copied to app/');
}

function buildZip() {
  console.log('Building app bundle ZIP...\n');
  
  const tempDir = fs.mkdtempSync(path.join(appBundleDir, 'tmp-'));
  const tempAppDir = path.join(tempDir, 'app');
  fs.mkdirSync(tempAppDir, { recursive: true });
  
  try {
    // IMPORTANT: copyFormsToApp must run BEFORE copyBuildToApp
    // because copyBuildToApp needs the transformed ext.json from forms directory
    // 1. Copy forms to app/forms/
    copyFormsToApp(tempAppDir);
    
    // 2. Copy question_types to app/question_types/
    copyQuestionTypesToApp(tempAppDir);
    
    // 3. Copy build output (index.html, assets, etc.)
    copyBuildToApp(tempAppDir);

    // The transformed root ext.json was only needed as a staging file
    // for app/forms/ext.json. Remove it from forms/ so it is NOT included
    // in the bundle (the server rejects forms/ext.json).
    const stagedFormsExt = path.join(tempAppDir, 'forms', 'ext.json');
    if (fs.existsSync(stagedFormsExt)) {
      // Actually, we need to keep it for server validation
      // The server expects app/forms/ext.json, so we keep it
    }
    
    // 4. Create ZIP with app/ prefix
    // Use AdmZip but ensure proper path handling for cross-platform compatibility
    const zip = new AdmZip();
    
    // Add files manually to ensure proper path handling (forward slashes, no absolute paths)
    function addDirectoryToZip(dirPath, zipPathPrefix) {
      const items = fs.readdirSync(dirPath);
      for (const item of items) {
        const fullPath = path.join(dirPath, item);
        const stat = fs.statSync(fullPath);
        const zipEntryPath = path.join(zipPathPrefix, item).replace(/\\/g, '/');
        
        if (stat.isDirectory()) {
          addDirectoryToZip(fullPath, zipEntryPath);
        } else {
          // Add file with explicit path normalization
          zip.addFile(zipEntryPath, fs.readFileSync(fullPath));
        }
      }
    }
    
    // Add all files from tempAppDir with 'app/' prefix
    addDirectoryToZip(tempAppDir, 'app');
    
    // Write ZIP file
    zip.writeZip(zipPath);
    
    const stats = fs.statSync(zipPath);
    console.log(`\n✓ Bundle created: ${zipPath}`);
    console.log(`  Size: ${(stats.size / 1024).toFixed(2)} KB`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

buildZip();
