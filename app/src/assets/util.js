/* exported util */
'use strict';

/**
 * Simplified utility functions for AnthroCollect ODE integration
 * Replaces complex adapter system with simple utilities
 */

const LOG_ENABLED = false;
const STORAGE_USER_KEY = 'anthrocollect_user';
const STORAGE_VILLAGE_KEY = 'anthrocollect_location';
var util = {
  version: '2025.01.12-ode-integration',
  _eventHandlers: {},
  debugMode: true,
  user: '',

  log: LOG_ENABLED
    ? (...args) => {
        args.length == 1 ? console.log(args[0]) : console.log(args);
      }
    : () => {},

  error: LOG_ENABLED
    ? (...args) => {
        console.error(args);
      }
    : () => {},

  isWebKit: function () {
    if (globalThis.isMobile) return true;
    const userAgent = navigator.userAgent.toLowerCase();
    const isMobile = /mobile|android|iphone|ipad|ipod/i.test(userAgent);
    globalThis.isMobile = isMobile;
    return isMobile;
  },

  /**
   * Generate UUID - simplified implementation
   */
  genUUID: function () {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  },

  /**
   * Check dependencies - simplified for ODE
   */
  checkDependencies: function () {
    const hasLocalStorage = typeof Storage !== 'undefined';
    const hasConsole = typeof console !== 'undefined';

    util.log(`localStorage: ${hasLocalStorage ? 'OK' : 'MISSING'}`);
    util.log(`console: ${hasConsole ? 'OK' : 'MISSING'}`);

    return hasLocalStorage && hasConsole;
  },
  getStoredUserVillage: function () {
    return {
      username: window.localStorage.getItem(STORAGE_USER_KEY) || '',
      village: window.localStorage.getItem(STORAGE_VILLAGE_KEY) || '',
    };
  },
  storeUserVillage: function (username, village) {
    if (username !== undefined) {
      window.localStorage.setItem(STORAGE_USER_KEY, username || '');
    }
    if (village !== undefined) {
      window.localStorage.setItem(STORAGE_VILLAGE_KEY, village || '');
    }
  },
  checkAuth: function (state, fnUpdateState, fnSetVillage, _fnNavigate) {
    const village = state.village;
    if (!village) {
      util.log('No village selected - trying cache ...');
      const cached = util.getStoredUserVillage();
      util.log(`Got cached village: ${cached.village}`);
      fnUpdateState({ village: cached.village });
      if (cached.village) {
        fnSetVillage(cached.village);
        return true;
      }
      return false;
    }
    fnSetVillage(village);
    return true;
  },

  /**
   * Legacy form opening - now uses direct Formulus API
   * @deprecated Use formulusApi.openFormplayer() directly
   */
  addNewForm: function (formId, _jsonMap) {
    console.warn('util.addNewForm is deprecated. Use formulusApi.openFormplayer() directly.');
    console.log("Form '" + formId + "' requested with data:", _jsonMap);
    return false;
  },

  /**
   * Legacy form editing - now uses direct Formulus API
   * @deprecated Use formulusApi.openFormplayer() directly
   */
  editFormInstance: function (formId, rowId, _jsonMap) {
    console.warn('util.editFormInstance is deprecated. Use formulusApi.openFormplayer() directly.');
    console.log("EDIT form '" + formId + "' with observationId:" + rowId);
    return false;
  },
};

window._log = util.log;

window.odkData = null;
window.odkCommon = null;
window.odkTables = null;

export default util;
