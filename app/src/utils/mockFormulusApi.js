/**
 * Mock Formulus API for local development
 *
 * This provides a simulated Formulus API that uses SQLite (via sql.js)
 * stored in localStorage to persist mock observations, providing a more
 * realistic database experience closer to the actual Formulus implementation.
 */

import initSqlJs from 'sql.js';
import formsManifest from '../../../forms/forms-manifest.json';
import { matchesFilter } from './observationFilterUtils';

const STORAGE_KEY = 'formulus_mock_db';
const MOCK_API_VERSION = '1.0.0-mock-sqlite';
const LEGACY_STORAGE_KEY = 'formulus_mock_observations';

let db = null;
let sqlJs = null;

/**
 * Initialize SQLite database
 */
async function initDatabase() {
  if (db) return db;

  try {
    // Initialize sql.js
    if (!sqlJs) {
      sqlJs = await initSqlJs({
        locateFile: (file) => `https://sql.js.org/dist/${file}`,
      });
    }

    // Try to load existing database from localStorage
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const uint8Array = new Uint8Array(JSON.parse(stored));
      db = new sqlJs.Database(uint8Array);
    } else {
      // Create new database
      db = new sqlJs.Database();
      createTables();
      // Migrate legacy JSON data if it exists
      await migrateLegacyData();
    }

    return db;
  } catch (error) {
    console.error('Error initializing SQLite database:', error);
    // Fallback: create in-memory database
    if (!sqlJs) {
      sqlJs = await initSqlJs({
        locateFile: (file) => `https://sql.js.org/dist/${file}`,
      });
    }
    db = new sqlJs.Database();
    createTables();
    return db;
  }
}

/**
 * Create database tables
 */
function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS observations (
      observationId TEXT PRIMARY KEY,
      formType TEXT NOT NULL,
      formVersion TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      syncedAt TEXT NOT NULL,
      isDraft INTEGER NOT NULL DEFAULT 0,
      deleted INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL
    )
  `);

  // Create index for faster queries
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_formType ON observations(formType)
  `);
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_isDraft ON observations(isDraft)
  `);
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_deleted ON observations(deleted)
  `);

  saveDatabase();
}

/**
 * Save database to localStorage
 */
function saveDatabase() {
  if (!db) return;
  try {
    const data = db.export();
    const buffer = Array.from(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(buffer));
  } catch (e) {
    console.error('Error saving database to localStorage:', e);
    // If localStorage is full, warn but continue
    if (e.name === 'QuotaExceededError') {
      console.warn('⚠️ localStorage quota exceeded. Database changes will not persist.');
    }
  }
}

/**
 * Migrate legacy JSON data to SQLite
 */
async function migrateLegacyData() {
  try {
    const legacyData = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyData) return;

    const observations = JSON.parse(legacyData);
    let migrated = 0;

    for (const [formType, formObservations] of Object.entries(observations)) {
      for (const obs of formObservations) {
        db.run(
          `INSERT OR REPLACE INTO observations 
           (observationId, formType, formVersion, createdAt, updatedAt, syncedAt, isDraft, deleted, data)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            obs.observationId,
            obs.formType || formType,
            obs.formVersion || '1.0',
            obs.createdAt || new Date().toISOString(),
            obs.updatedAt || new Date().toISOString(),
            obs.syncedAt || new Date().toISOString(),
            obs.isDraft ? 1 : 0,
            obs.deleted ? 1 : 0,
            JSON.stringify(obs.data || {}),
          ]
        );
        migrated++;
      }
    }

    if (migrated > 0) {
      console.log(`✓ Migrated ${migrated} observations from legacy JSON storage to SQLite`);
      saveDatabase();
      // Optionally remove legacy data after migration
      // localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch (e) {
    console.error('Error migrating legacy data:', e);
  }
}

/**
 * Generate a unique observation ID
 */
function generateObservationId() {
  return `obs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a mock Formulus API
 */
export async function createMockFormulusApi() {
  // Initialize database
  await initDatabase();

  return {
    /**
     * Get the API version
     */
    async getVersion() {
      return MOCK_API_VERSION;
    },

    /**
     * Get the current logged-in user
     */
    async getCurrentUser() {
      // Return mock user for local development
      return {
        username: 'MockUser',
        displayName: 'MockUser',
      };
    },

    /**
     * Get current theme mode for sync with Formulus host (System / Dark / Light).
     * Mock returns 'system' so browser preview follows prefers-color-scheme.
     * Override via localStorage key 'anthrocollect_theme': 'light' | 'dark' | 'system'
     */
    async getThemeMode() {
      const stored =
        typeof localStorage !== 'undefined' && localStorage.getItem('anthrocollect_theme');
      if (stored === 'dark' || stored === 'light' || stored === 'system') return stored;
      return 'system';
    },

    /**
     * Get observations for a specific form type
     */
    async getObservations(formType, isDraft = false, includeDeleted = false) {
      return this.getObservationsByQuery({
        formType,
        isDraft,
        includeDeleted,
        whereClause: null,
      });
    },

    /**
     * Query observations with optional json_extract filters on the data column.
     */
    async getObservationsByQuery({
      formType,
      isDraft = false,
      includeDeleted = false,
      filter = null,
      whereClause = null,
    } = {}) {
      await initDatabase();

      let query = `SELECT * FROM observations WHERE formType = $formType`;
      const params = { $formType: formType };

      if (!includeDeleted) {
        query += ` AND deleted = 0`;
      }

      if (!isDraft) {
        query += ` AND isDraft = 0`;
      }

      query += ` ORDER BY createdAt DESC`;

      const stmt = db.prepare(query);
      stmt.bind(params);
      const results = [];

      while (stmt.step()) {
        const row = stmt.getAsObject();
        results.push(row);
      }
      stmt.free();

      if (results.length === 0) return [];

      let rows = results.map((row) => {
        row.data = JSON.parse(row.data || '{}');
        row.createdAt = new Date(row.createdAt);
        row.updatedAt = new Date(row.updatedAt);
        row.syncedAt = new Date(row.syncedAt);
        row.isDraft = row.isDraft === 1;
        row.deleted = row.deleted === 1;
        return row;
      });

      if (filter) {
        rows = rows.filter((row) => matchesFilter(row, filter));
      } else if (whereClause?.trim()) {
        const { parseLegacyWhereClause } = await import('./observationFilterUtils');
        const legacyFilter = parseLegacyWhereClause(whereClause);
        if (legacyFilter) {
          rows = rows.filter((row) => matchesFilter(row, legacyFilter));
        }
      }

      return rows;
    },

    /**
     * Open Formplayer (mock implementation)
     * @param {string} formType - The form type to open
     * @param {object} params - Initial form parameters
     * @param {object} savedData - Existing form data for editing
     * @param {object} options - Options like { subObservationMode: boolean } (legacy: returnOnly)
     */
    async openFormplayer(formType, params = {}, savedData = {}, options = {}) {
      await initDatabase();

      // Dynamically import the form player manager only when needed
      const { openFormPlayer } = await import('./mockFormPlayerManager');
      // Open the form player dialog
      const result = await openFormPlayer(formType, params, savedData, options);

      // If form was submitted or updated, save the observation (unless sub-observation session)
      if (result.status === 'form_submitted' || result.status === 'form_updated') {
        const isEdit = result.status === 'form_updated';
        const observationId =
          isEdit && savedData.observationId
            ? savedData.observationId
            : result.observationId || generateObservationId();

        const skipTopLevelSave =
          Boolean(options?.subObservationMode) || Boolean(options?.returnOnly);
        if (!skipTopLevelSave) {
          const now = new Date().toISOString();
          const formData = {
            ...result.formData,
            observationId,
          };

          if (isEdit && savedData.observationId) {
            // Update existing observation
            db.run(
              `UPDATE observations 
               SET formType = ?, formVersion = ?, updatedAt = ?, syncedAt = ?, isDraft = ?, deleted = ?, data = ?
               WHERE observationId = ?`,
              [
                formType,
                '1.0',
                now,
                now,
                0, // isDraft
                0, // deleted
                JSON.stringify(formData),
                observationId,
              ]
            );
          } else {
            // Insert new observation
            db.run(
              `INSERT INTO observations 
               (observationId, formType, formVersion, createdAt, updatedAt, syncedAt, isDraft, deleted, data)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                observationId,
                formType,
                '1.0',
                now,
                now,
                now,
                0, // isDraft
                0, // deleted
                JSON.stringify(formData),
              ]
            );
          }

          saveDatabase();

          // Log to console for development visibility
          console.log(
            `[Mock Formulus API] ${isEdit ? 'Updated' : 'Submitted'} ${formType} form:`,
            observationId
          );
        } else {
          console.log(
            `[Mock Formulus API] ${formType} form returned (sub-observation session, not saved):`,
            observationId
          );
        }

        return {
          ...result,
          observationId,
        };
      }

      // Return result as-is for cancelled or error cases
      return result;
    },

    /**
     * Get available forms (mock implementation)
     */
    async getAvailableForms() {
      const fromManifest = (Array.isArray(formsManifest) ? formsManifest : []).map((f) => ({
        formType: f.formType,
        name: f.title || f.formType,
      }));
      return [
        { formType: 'registration', name: 'Registration Form' },
        { formType: 'visit', name: 'Visit Form' },
        { formType: 'result', name: 'Result Form' },
        ...fromManifest,
      ];
    },

    /**
     * Save partial form data (mock implementation - stores in SQLite)
     */
    async savePartial(formType, data) {
      await initDatabase();

      const draftId = data.observationId || `draft_${Date.now()}`;
      const now = new Date().toISOString();
      const formData = {
        ...data,
        observationId: draftId,
      };

      // Use INSERT OR REPLACE to handle both new and existing drafts
      db.run(
        `INSERT OR REPLACE INTO observations 
         (observationId, formType, formVersion, createdAt, updatedAt, syncedAt, isDraft, deleted, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          draftId,
          formType,
          '1.0',
          data.createdAt || now,
          now,
          now,
          1, // isDraft
          0, // deleted
          JSON.stringify(formData),
        ]
      );

      saveDatabase();
    },

    /**
     * Submit a completed form (additional method for direct submission)
     */
    async submitObservation(formType, finalData) {
      await initDatabase();

      const observationId = finalData.observationId || generateObservationId();
      const now = new Date().toISOString();

      db.run(
        `INSERT OR REPLACE INTO observations 
         (observationId, formType, formVersion, createdAt, updatedAt, syncedAt, isDraft, deleted, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          observationId,
          formType,
          '1.0',
          now,
          now,
          now,
          0, // isDraft
          0, // deleted
          JSON.stringify(finalData),
        ]
      );

      saveDatabase();
      return observationId;
    },

    /**
     * Update an existing form
     */
    async updateObservation(observationId, formType, finalData) {
      await initDatabase();

      const now = new Date().toISOString();

      db.run(
        `UPDATE observations 
         SET formType = ?, formVersion = ?, updatedAt = ?, syncedAt = ?, isDraft = ?, deleted = ?, data = ?
         WHERE observationId = ?`,
        [
          formType,
          '1.0',
          now,
          now,
          0, // isDraft
          0, // deleted
          JSON.stringify(finalData),
          observationId,
        ]
      );

      saveDatabase();
      return observationId;
    },
  };
}
