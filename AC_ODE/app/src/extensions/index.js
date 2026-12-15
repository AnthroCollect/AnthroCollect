/**
 * Extension Registry
 *
 * Statically import and export all extension functions so they can be bundled
 * with the app instead of being dynamically loaded.
 */

// Import all extension functions
import {
  validateDateNotFuture,
  validateAgeRange,
  validateFullName,
  calculateAge,
} from './helpers/validationHelpers.js';

import { getDynamicChoiceList, resolveTemplateParams } from './helpers/queryHelpers.js';

// Export all functions in a registry
export const extensionFunctions = {
  validateDateNotFuture,
  validateAgeRange,
  validateFullName,
  calculateAge,
  getDynamicChoiceList,
  resolveTemplateParams,
};

// Make functions available globally for the extension system
// This allows the dynamic extension loader to find them even if dynamic imports fail
if (typeof window !== 'undefined') {
  window.__extensionFunctions = extensionFunctions;

  // Also create mock ES modules for the extension system
  // This works around the dynamic import issue in the WebView
  if (!window.__extensionModules) {
    window.__extensionModules = {};
  }

  window.__extensionModules['extensions/helpers/validationHelpers.js'] = {
    validateDateNotFuture,
    validateAgeRange,
    validateFullName,
    calculateAge,
  };

  window.__extensionModules['extensions/helpers/queryHelpers.js'] = {
    getDynamicChoiceList,
    resolveTemplateParams,
  };

  // Make functions available through a well-known global that the formplayer can access
  // This bypasses the dynamic import issue entirely
  window.__getExtensionFunction = function (name) {
    console.log('[Extension Registry] Requested function:', name);
    const func = extensionFunctions[name];
    if (func) {
      console.log('[Extension Registry] Found function:', name);
      return func;
    }
    console.warn('[Extension Registry] Function not found:', name);
    return null;
  };

  console.log(
    '[Extension Registry] Registered',
    Object.keys(extensionFunctions).length,
    'extension functions'
  );
  console.log('[Extension Registry] Available functions:', Object.keys(extensionFunctions));
  console.log('[Extension Registry] Available modules:', Object.keys(window.__extensionModules));
}

export default extensionFunctions;
