/**
 * Regenerate placeholder-photo-data-uri.js from app/public/placeholder_photo.png
 * Run: node question_types/gen-placeholder-uri.mjs (from repo root)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const pngPath = path.join(repoRoot, 'app/public/placeholder_photo.png');
const b64 = fs.readFileSync(pngPath).toString('base64');
const out =
  '/**\n' +
  ' * OMO placeholder as data URI — works in Formplayer custom renderers (no host-relative paths).\n' +
  ' * Regenerate: node question_types/gen-placeholder-uri.mjs\n' +
  ' */\n' +
  "export const PLACEHOLDER_PHOTO_DATA_URI = 'data:image/png;base64,' + " +
  JSON.stringify(b64) +
  ';\n';
fs.writeFileSync(path.join(__dirname, 'placeholder-photo-data-uri.js'), out);
console.log('wrote placeholder-photo-data-uri.js from', pngPath);
