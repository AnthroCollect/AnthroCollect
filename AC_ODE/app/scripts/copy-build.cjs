/**
 * Copy build output from dist to app-bundles/app
 * This ensures the build output is in the expected location for the zip script
 */

const fs = require('fs');
const path = require('path');

const distDir = path.resolve(__dirname, '../dist');
const appBundlesDir = path.resolve(__dirname, '../../app-bundles');
const appOutDir = path.join(appBundlesDir, 'app');

function copyBuild() {
  // Check if dist directory exists
  if (!fs.existsSync(distDir)) {
    console.error(`Build output directory not found: ${distDir}`);
    console.error('Make sure vite build completed successfully');
    process.exit(1);
  }

  // Create app-bundles directory if it doesn't exist
  if (!fs.existsSync(appBundlesDir)) {
    fs.mkdirSync(appBundlesDir, { recursive: true });
  }

  // Remove existing app directory if it exists
  if (fs.existsSync(appOutDir)) {
    fs.rmSync(appOutDir, { recursive: true, force: true });
  }

  // Create app directory
  fs.mkdirSync(appOutDir, { recursive: true });

  // Files/directories to exclude from production bundle
  // These are only needed for development (mock APIs, test files, etc.)
  const excludePatterns = [
    'sqljs',           // SQL.js WASM files - only used by mockOdkData in dev
    'testbed.html',    // Test file
    'sample_records.json', // Mock data file
    'vite.svg',        // Unused Vite logo
    '.map',            // Source maps (already disabled, but exclude if any exist)
  ];

  // Check if a path should be excluded
  function shouldExclude(filePath) {
    const normalizedPath = filePath.replace(/\\/g, '/');
    return excludePatterns.some(pattern => 
      normalizedPath.includes(pattern) || 
      normalizedPath.endsWith(pattern)
    );
  }

  // Copy all files from dist to app-bundles/app, excluding development-only files
  function copyRecursive(src, dest) {
    const entries = fs.readdirSync(src, { withFileTypes: true });
    
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      
      // Skip excluded files/directories
      if (shouldExclude(srcPath)) {
        console.log(`  Skipping (dev-only): ${entry.name}`);
        continue;
      }
      
      if (entry.isDirectory()) {
        fs.mkdirSync(destPath, { recursive: true });
        copyRecursive(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  copyRecursive(distDir, appOutDir);
  console.log(`✓ Build output copied from ${distDir} to ${appOutDir}`);
}

copyBuild();


