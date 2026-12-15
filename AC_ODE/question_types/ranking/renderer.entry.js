/**
 * Ranking Custom Question Type - OMO parity for ODE Formplayer
 * Source of truth for bundling into question_types/ranking/renderer.js
 */

import {
  PLACEHOLDER_PHOTO_DATA_URI as PLACEHOLDER_PHOTO,
  resolvePersonPhotoSrc,
  personPhotoFilenameBasename,
} from '../person-photo-resolve.js';

const HARD_LIMIT = 15;
const RANK_PAIR_PHOTO_PAD_BOTTOM = (4 / 3) * 100 + '%';
const RANK_PAIR_CARD_INSET = 12;
/** OMO exact: MUI light theme success.light / warning.light */
const COLOR_PROGRESS_GREEN = '#4caf50';
const COLOR_PROGRESS_ORANGE = '#ff9800';
const COLOR_PRIMARY_TEXT = '#1976d2';
const COLOR_FEMALE = '#d32f2f';

/** MUI theme from Formplayer (same global as select-person). */
function rankingUseTheme() {
  const MU = typeof globalThis !== 'undefined' ? globalThis.MaterialUI : null;
  return MU && typeof MU.useTheme === 'function' ? MU.useTheme() : null;
}

function getPairSurfaceColors(muiTheme, isDark) {
  if (!isDark || !muiTheme || !muiTheme.palette) {
    return {
      cardBg: '#fff',
      defaultBorder: '1px solid #e0e0e0',
      hoverBorder: '3px solid ' + COLOR_PROGRESS_GREEN,
      cardShadow: '0 2px 8px rgba(0,0,0,0.08)',
      cardShadowHover: '0 8px 24px rgba(0,0,0,0.12)',
      photoBg: '#eee',
      photoShadow: '0 1px 4px rgba(0,0,0,0.12)',
      nameColor: 'rgba(0,0,0,0.87)',
      chipBorder: '1px solid rgba(0,0,0,0.23)',
      chipColor: 'rgba(0,0,0,0.87)',
      ageColor: 'rgba(0,0,0,0.6)',
      skipBorder: COLOR_PRIMARY_TEXT,
      skipColor: COLOR_PRIMARY_TEXT,
      skipBg: 'transparent',
      excludeBg: '#fff',
      excludeColor: '#5f6368',
      excludeShadow: '0 1px 4px rgba(0,0,0,0.2)',
      sexFemale: COLOR_FEMALE,
      sexMale: COLOR_PRIMARY_TEXT,
    };
  }
  const p = muiTheme.palette;
  return {
    cardBg: p.background.paper,
    defaultBorder: '1px solid ' + p.divider,
    hoverBorder: '3px solid ' + p.primary.main,
    cardShadow: muiTheme.shadows[1],
    cardShadowHover: muiTheme.shadows[4],
    photoBg: p.action.hover,
    photoShadow: 'none',
    nameColor: p.text.primary,
    chipBorder: '1px solid ' + p.divider,
    chipColor: p.text.primary,
    ageColor: p.text.secondary,
    skipBorder: p.primary.main,
    skipColor: p.primary.main,
    skipBg: 'transparent',
    excludeBg: p.background.paper,
    excludeColor: p.text.secondary,
    excludeShadow: muiTheme.shadows[2],
    sexFemale: p.error.main,
    sexMale: p.primary.main,
  };
}

function getFooterSurfaceColors(muiTheme, isDark) {
  if (!isDark || !muiTheme || !muiTheme.palette) {
    return {
      progressGreen: COLOR_PROGRESS_GREEN,
      progressOrange: COLOR_PROGRESS_ORANGE,
      completeLabelColor: 'rgba(0,0,0,0.87)',
      statLabel: 'rgba(0,0,0,0.6)',
      statDivider: 'rgba(0,0,0,0.12)',
      statTotal: '#1976d2',
      statRankings: '#f57c00',
      statCompletion: '#2e7d32',
      checkBg: '#000',
      checkFg: '#fff',
      errColor: '#c62828',
    };
  }
  const p = muiTheme.palette;
  return {
    progressGreen: p.success.main,
    progressOrange: p.warning.main,
    completeLabelColor: p.text.primary,
    statLabel: p.text.secondary,
    statDivider: p.divider,
    statTotal: p.primary.main,
    statRankings: p.warning.main,
    statCompletion: p.success.main,
    checkBg: p.text.primary,
    checkFg: p.background.paper,
    errColor: p.error.main,
  };
}

/** Material Icons-style visibility_off (24×24), matches OMO / MUI VisibilityOff */
function createVisibilityOffIcon() {
  return React.createElement(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: '0 0 24 24',
      width: 20,
      height: 20,
      fill: 'currentColor',
      'aria-hidden': 'true',
    },
    React.createElement('path', {
      d:
        'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.8-.31l3.43 3.43c-.08.31-.14.64-.14.98 0 2.76-2.24 5-5 5-.34 0-.67-.06-.98-.14L9.3 16.2c.79.38 1.65.6 2.6.6 3.86 0 7-3.14 7-7 0-.95-.22-1.81-.6-2.6l-2.17-2.17z',
    }),
  );
}

async function resolveFormulusApi() {
  try {
    const gf =
      (typeof getFormulus === 'function' && getFormulus) ||
      (typeof globalThis !== 'undefined' &&
        globalThis.getFormulus &&
        typeof globalThis.getFormulus === 'function' &&
        globalThis.getFormulus) ||
      (typeof window !== 'undefined' &&
        window.getFormulus &&
        typeof window.getFormulus === 'function' &&
        window.getFormulus);
    if (gf) return await gf();
  } catch (e) {
    console.error('[ranking] getFormulus failed', e);
  }
  return null;
}

function getVillageFromData(data) {
  if (!data) return '';
  return (
    data.village ||
    data.hh_village_name ||
    data.p_hh_res_validation ||
    data.village_name ||
    data.p_village ||
    data.p_hh_village ||
    data.residence_village ||
    data.hh_village ||
    ''
  );
}

/** Village line for ranking cards (same sources as select-person corpus). */
function getPersonVillageLabel(person) {
  if (!person) return 'N/A';
  const raw =
    person.village ||
    getVillageFromData(person) ||
    person.p_hh_res_validation ||
    person.hh_village_name ||
    '';
  const s = raw != null ? String(raw).trim() : '';
  return s || 'N/A';
}

function detectFormTypeName(config, jsonFormsContext) {
  return (
    config?.formType ||
    jsonFormsContext?.core?.formType ||
    jsonFormsContext?.rootSchema?.$id ||
    jsonFormsContext?.schema?.$id ||
    ''
  );
}

function detectSexFilter(schema, config, jsonFormsContext) {
  // CustomQuestionTypeAdapter merges field schema + uischema.options into `config`.
  // `props.schema` is often empty in the WebView contract, so prefer `config.sex`.
  if (config?.sex && config.sex !== 'all') {
    return String(config.sex).toLowerCase().trim();
  }
  if (schema?.sex && schema.sex !== 'all') {
    return String(schema.sex).toLowerCase().trim();
  }
  const formTypeName = String(detectFormTypeName(config, jsonFormsContext)).toLowerCase();
  if (formTypeName.includes('female')) return 'female';
  if (formTypeName.includes('male')) return 'male';
  return 'all';
}

/** Normalize observation sex codes to `male` | `female` | '' for filtering and display. */
function normalizeCanonicalSex(raw) {
  if (raw == null) return '';
  const s = String(raw).trim().toLowerCase();
  if (!s) return '';
  if (s === 'male' || s === 'm' || s === '1' || s === 'man' || s === 'masculino') return 'male';
  if (s === 'female' || s === 'f' || s === '2' || s === 'woman' || s === 'femenino') return 'female';
  if (s === 'other' || s === 'o' || s === 'unknown' || s === 'na') return '';
  return s;
}

function adateToStorageFormat(val) {
  if (val == null || val === '') return '';
  const raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.substring(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    const parts = raw.split('/');
    return parts[2] + '-' + parts[1] + '-' + parts[0];
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function ageInYears(dob) {
  const iso = adateToStorageFormat(dob);
  if (!iso) return '?';
  const parts = iso.split('-');
  const birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const now = new Date();
  let age = now.getFullYear() - birthDate.getFullYear();
  const m = now.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birthDate.getDate())) age--;
  return age >= 0 ? String(age) : '?';
}

function personAgeYears(person) {
  const dob = person.dob || person.p_dob;
  if (dob) {
    const fromDob = ageInYears(dob);
    if (fromDob !== '?') {
      const n = parseInt(fromDob, 10);
      if (!Number.isNaN(n)) return n;
    }
  }
  const stored =
    person.age_years ?? person.age ?? person.p_age_years ?? person.p_age_participant_estimate;
  if (stored != null && stored !== '') {
    const n = parseInt(stored, 10);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

class EloRanking {
  constructor(items, kFactor = 30, stabilityThreshold = 5, storageKey = null) {
    this.kFactor = kFactor;
    this.stabilityThreshold = stabilityThreshold;
    this.storageKey = storageKey ?? 'ranking_state_' + Math.round(Math.random() * 1000);
    this.pairCounts = new Map();
    this.skippedPairKeys = new Set();
    const savedState = this.loadState();
    if (savedState) {
      this.items = savedState.items;
      this.history = EloRanking.restoreHistory(savedState.history);
      this.skippedPairs = savedState.skippedPairs || [];
    } else {
      this.items = items.map((item) => ({ ...item, rating: 1000 }));
      this.history = [];
      this.skippedPairs = [];
    }
    this.rebuildPairCaches();
  }

  static #historyMagicPrefixV2 = 'ELOH2|';
  static #tokenAlphabetV2 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  static #toTokenV2(n) {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return 'A';
    if (n === 0) return 'A';
    const alphabet = EloRanking.#tokenAlphabetV2;
    let out = '';
    while (n > 0) {
      out = alphabet[n % 62] + out;
      n = Math.floor(n / 62);
    }
    return out;
  }

  pairKey(aId, bId) {
    const a = String(aId);
    const b = String(bId);
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  rebuildPairCaches() {
    this.pairCounts = new Map();
    for (const h of this.history || []) {
      if (!h || typeof h !== 'object') continue;
      const key = this.pairKey(h.winner, h.loser);
      this.pairCounts.set(key, (this.pairCounts.get(key) || 0) + 1);
    }
    this.skippedPairKeys = new Set();
    for (const pair of this.skippedPairs || []) {
      const a = pair?.[0]?.id;
      const b = pair?.[1]?.id;
      if (!a || !b) continue;
      this.skippedPairKeys.add(this.pairKey(a, b));
    }
  }

  static compressHistory(history) {
    if (!Array.isArray(history) || history.length === 0) return history;
    const normalized = history
      .map((h) => {
        if (h && typeof h === 'object' && 'winner' in h && 'loser' in h) {
          return { winner: String(h.winner), loser: String(h.loser) };
        }
        if (typeof h === 'string' && h.includes('>')) {
          const [winner, loser] = h.split('>');
          if (winner && loser) return { winner: String(winner), loser: String(loser) };
        }
        return null;
      })
      .filter(Boolean);
    if (normalized.length === 0) return history;
    const dict = [];
    const dictIndex = new Map();
    const intern = (id) => {
      const existing = dictIndex.get(id);
      if (existing !== undefined) return existing;
      const idx = dict.length;
      dict.push(id);
      dictIndex.set(id, idx);
      return idx;
    };
    const encodedPairs = normalized.map(({ winner, loser }) => {
      const wi = intern(winner);
      const li = intern(loser);
      return `${EloRanking.#toTokenV2(wi)}>${EloRanking.#toTokenV2(li)}`;
    });
    const dictEntries = dict.map((id, idx) => `${EloRanking.#toTokenV2(idx)}=${id}`);
    const compressed = `${EloRanking.#historyMagicPrefixV2}${dictEntries.join(',')}|${encodedPairs.join(',')}`;
    if (history.length >= 200) return compressed;
    const uncompressed = JSON.stringify(history);
    return compressed.length < uncompressed.length ? compressed : history;
  }

  static restoreHistory(savedHistory) {
    if (!savedHistory) return [];
    if (Array.isArray(savedHistory)) {
      return savedHistory
        .map((h) => {
          if (h && typeof h === 'object' && 'winner' in h && 'loser' in h) {
            return { winner: h.winner, loser: h.loser };
          }
          if (typeof h === 'string' && h.includes('>')) {
            const [winner, loser] = h.split('>');
            if (winner && loser) return { winner, loser };
          }
          return null;
        })
        .filter(Boolean);
    }
    if (
      typeof savedHistory === 'string' &&
      savedHistory.startsWith(EloRanking.#historyMagicPrefixV2)
    ) {
      const rest = savedHistory.slice(EloRanking.#historyMagicPrefixV2.length);
      const sepIdx = rest.indexOf('|');
      if (sepIdx < 0) return [];
      const dictCsv = rest.slice(0, sepIdx);
      const pairsCsv = rest.slice(sepIdx + 1);
      if (!pairsCsv.length) return [];
      const tokenToId = new Map();
      if (dictCsv.length) {
        for (const entry of dictCsv.split(',')) {
          const eq = entry.indexOf('=');
          if (eq < 0) continue;
          const token = entry.slice(0, eq);
          const id = entry.slice(eq + 1);
          if (!token || !id) continue;
          tokenToId.set(token, id);
        }
      }
      const out = [];
      for (const p of pairsCsv.split(',')) {
        const gt = p.indexOf('>');
        if (gt < 0) continue;
        const winner = tokenToId.get(p.slice(0, gt));
        const loser = tokenToId.get(p.slice(gt + 1));
        if (winner && loser) out.push({ winner, loser });
      }
      return out;
    }
    return [];
  }

  saveState() {
    const historyToStore = EloRanking.compressHistory(this.history);
    const state = { items: this.items, history: historyToStore, skippedPairs: this.skippedPairs };
    localStorage.setItem(this.storageKey, JSON.stringify(state));
  }

  loadState() {
    const savedState = localStorage.getItem(this.storageKey);
    return savedState ? JSON.parse(savedState) : null;
  }

  clearState() {
    this.items = this.items.map((item) => ({ ...item, rating: 1000 }));
    this.history = [];
    this.skippedPairs = [];
    this.rebuildPairCaches();
    localStorage.removeItem(this.storageKey);
  }

  getSimplifiedHistory() {
    return this.history.map((h) => `${h.winner}>${h.loser}`);
  }

  replayHistory(simplifiedHistoryArray) {
    const historyToReplay = simplifiedHistoryArray.map((entry) => {
      const [winner, loser] = entry.split('>');
      return { winner, loser };
    });
    historyToReplay.forEach(({ winner, loser }) => {
      const winnerItem = this.items.find((item) => item.id === winner);
      const loserItem = this.items.find((item) => item.id === loser);
      if (winnerItem && loserItem) this.updateRatings(winnerItem, loserItem, false);
    });
    this.saveState();
  }

  expectedScore(ratingA, ratingB) {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  }

  updateRatings(winner, loser, persist = true) {
    const expectedWinner = this.expectedScore(winner.rating, loser.rating);
    const expectedLoser = 1 - expectedWinner;
    winner.rating = Math.round(winner.rating + this.kFactor * (1 - expectedWinner));
    loser.rating = Math.round(loser.rating + this.kFactor * (0 - expectedLoser));
    this.history.push({ winner: winner.id, loser: loser.id });
    const key = this.pairKey(winner.id, loser.id);
    this.pairCounts.set(key, (this.pairCounts.get(key) || 0) + 1);
    if (persist) this.saveState();
  }

  isRankingStable() {
    if (this.history.length === 0) return false;
    if (this.items.length < 2) return true;
    if (this.items.length == 2 && this.history.length > 0) return true;
    if (this.items.length == 3 && this.history.length > 2) return true;
    const ratingChanges = new Map();
    const participationCounts = new Map();
    this.history.slice(-this.stabilityThreshold * this.items.length).forEach(({ winner, loser }) => {
      const winnerItem = this.items.find((x) => x.id === winner);
      const loserItem = this.items.find((x) => x.id === loser);
      if (!winnerItem || !loserItem) return;
      if (!ratingChanges.has(winner)) ratingChanges.set(winner, winnerItem.rating);
      if (!ratingChanges.has(loser)) ratingChanges.set(loser, loserItem.rating);
      participationCounts.set(winner, (participationCounts.get(winner) || 0) + 1);
      participationCounts.set(loser, (participationCounts.get(loser) || 0) + 1);
    });
    const allItemsRanked = this.items.every(
      (item) => (participationCounts.get(item.id) || 0) >= this.stabilityThreshold,
    );
    const isStable = [...ratingChanges.keys()].every((id) => {
      const currentItem = this.items.find((x) => x.id === id);
      const pastRating = ratingChanges.get(id);
      return Math.abs(currentItem.rating - pastRating) < 2;
    });
    return allItemsRanked && isStable;
  }

  isComplete() {
    return this.isRankingStable();
  }

  getNextPair() {
    if (this.isRankingStable()) return null;
    let bestA = null;
    let bestB = null;
    let bestHistoryCount = Infinity;
    let bestExpected = Infinity;
    for (let i = 0; i < this.items.length; i++) {
      for (let j = i + 1; j < this.items.length; j++) {
        const a = this.items[i];
        const b = this.items[j];
        const key = this.pairKey(a.id, b.id);
        if (this.skippedPairKeys.has(key)) continue;
        const historyCount = this.pairCounts.get(key) || 0;
        const expected = Math.abs(this.expectedScore(a.rating, b.rating) - 0.5);
        if (
          historyCount < bestHistoryCount ||
          (historyCount === bestHistoryCount && expected < bestExpected)
        ) {
          bestA = a;
          bestB = b;
          bestHistoryCount = historyCount;
          bestExpected = expected;
        }
      }
    }
    if (!bestA && this.skippedPairs.length > 0) {
      this.skippedPairs = [];
      this.skippedPairKeys = new Set();
      return this.getNextPair();
    }
    return bestA && bestB ? [bestA, bestB] : null;
  }

  getProgress() {
    if (this.isComplete()) return 100;
    const n = this.items.length;
    if (n < 2) return 100;
    const C = n < 15 ? 1.2 : n < 30 ? 1.55 : 1.6;
    const estimatedComparisons = Math.round((n * n) / Math.log2(n) * C);
    return Math.round(Math.min((this.history.length / estimatedComparisons) * 100, 100));
  }

  addSkippedPair(pair) {
    if (!Array.isArray(pair) || pair.length !== 2) return;
    const aId = pair?.[0]?.id;
    const bId = pair?.[1]?.id;
    if (!aId || !bId) return;
    const key = this.pairKey(aId, bId);
    if (!this.skippedPairKeys.has(key)) {
      this.skippedPairs.push(pair);
      this.skippedPairKeys.add(key);
      this.saveState();
    }
  }

  hidePerson(personId) {
    if (!personId) return false;
    const idStr = String(personId);
    const initialLength = this.items.length;
    this.items = this.items.filter((item) => String(item.id) !== idStr);
    if (this.items.length < initialLength) {
      this.skippedPairs = this.skippedPairs.filter(
        (pair) => pair?.[0]?.id !== idStr && pair?.[1]?.id !== idStr,
      );
      this.rebuildPairCaches();
      this.saveState();
      return true;
    }
    return false;
  }
}

function parseDbValueToSimplifiedHistory(dbValue) {
  if (typeof dbValue !== 'string') return [];
  if (dbValue.startsWith('ELOH2|')) {
    const restored = EloRanking.restoreHistory(dbValue);
    return restored.map((h) => `${h.winner}>${h.loser}`);
  }
  try {
    const parsed = JSON.parse(dbValue);
    if (Array.isArray(parsed)) return parsed;
  } catch (_e) {}
  return [];
}

/** Match hh_person rows to the reference person's household (string hh_id / household ids or integer hh_number, including 0). */
function personRowMatchesHouseholdScope(r, ref) {
  const scopeId = ref.hh_id ?? ref.household_id ?? ref.householdId;
  const scopeNum = ref.hh_number;
  const idHit =
    scopeId != null &&
    scopeId !== '' &&
    (r.hh_id === scopeId || r.household_id === scopeId || r.householdId === scopeId);
  const numHit =
    scopeNum !== null && scopeNum !== undefined && r.hh_number === scopeNum;
  return idHit || numHit;
}
function refHasHouseholdScope(ref) {
  const scopeId = ref.hh_id ?? ref.household_id ?? ref.householdId;
  const scopeNum = ref.hh_number;
  return (
    (scopeId != null && scopeId !== '') ||
    (scopeNum !== null && scopeNum !== undefined)
  );
}

async function fetchPeople(config, jsonFormsContext, forcedSexFilter) {
  const api =
    jsonFormsContext?.core?.formulusApi ||
    (typeof window !== 'undefined' ? window.formulusApi : null) ||
    (await resolveFormulusApi());
  if (!api) return [];
  const current = jsonFormsContext?.core?.data || {};
  const currentPersonId = current.p_id || current.observationId || '';
  let rows = await api.getObservations('hh_person');
  if (!Array.isArray(rows)) return [];
  rows = rows
    .filter((obs) => !obs.deleted && !obs.isDraft)
    .map((obs) => {
      const merged = Object.assign({}, obs.data, {
        observationId: obs.observationId,
        createdAt: obs.createdAt,
        updatedAt: obs.updatedAt,
        village: getVillageFromData(obs.data),
      });
      const portrait = merged.photo && typeof merged.photo === 'object' ? merged.photo : null;
      const standing =
        merged.photo_standing && typeof merged.photo_standing === 'object'
          ? merged.photo_standing
          : null;
      const filename =
        merged.photo_filename ||
        (portrait && portrait.filename) ||
        (standing && standing.filename) ||
        '';
      if (filename) {
        merged.photo_filename = filename;
      }
      merged.photo_instance_id = merged.photo_instance_id || merged.observationId;
      return merged;
    });
  if (config?.scope === 'household' && currentPersonId) {
    const ref = rows.find((r) => r.observationId === currentPersonId || r.p_id === currentPersonId);
    if (ref && refHasHouseholdScope(ref)) {
      rows = rows.filter((r) => personRowMatchesHouseholdScope(r, ref));
    }
  } else if (config?.scope === 'village' && currentPersonId) {
    const ref = rows.find((r) => r.observationId === currentPersonId || r.p_id === currentPersonId);
    if (ref?.village) rows = rows.filter((r) => r.village === ref.village);
  }
  if (forcedSexFilter && forcedSexFilter !== 'all') {
    const want = normalizeCanonicalSex(forcedSexFilter);
    if (want === 'male' || want === 'female') {
      rows = rows.filter((r) => normalizeCanonicalSex(r.sex || r.p_sex) === want);
    }
  }
  let normalized = rows.map((p) => {
    const villageResolved = p.village || getVillageFromData(p) || '';
    const sexNorm = normalizeCanonicalSex(p.p_sex || p.sex) || String(p.p_sex || p.sex || '').toLowerCase();
    return {
      ...p,
      village: villageResolved || p.village,
      id: p.p_id || p.id || p.observationId,
      names: p.names || p.p_names || p.full_name || p.name || 'Unknown',
      clan: p.p_clan || p.clan || '',
      sex: sexNorm,
    };
  });
  const ageMinRaw = config?.age_min;
  const ageMaxRaw = config?.age_max;
  if (ageMinRaw != null || ageMaxRaw != null) {
    const min = ageMinRaw != null ? parseInt(ageMinRaw, 10) : null;
    const max = ageMaxRaw != null ? parseInt(ageMaxRaw, 10) : null;
    normalized = normalized.filter((p) => {
      const years = personAgeYears(p);
      if (years == null) return true;
      if (min != null && !Number.isNaN(min) && years < min) return false;
      if (max != null && !Number.isNaN(max) && years > max) return false;
      return true;
    });
  }
  if (normalized.length > HARD_LIMIT) {
    const availableIndices = Array.from({ length: normalized.length }, (_, i) => i);
    const sampled = [];
    for (let i = 0; i < HARD_LIMIT; i++) {
      const randomIndex = Math.floor(Math.random() * availableIndices.length);
      const itemIndex = availableIndices.splice(randomIndex, 1)[0];
      sampled.push(normalized[itemIndex]);
    }
    normalized = sampled;
  }
  return normalized;
}

function PairSelector(props) {
  const pair = props.pair || [];
  const callback = props.callback;
  const onHidePerson = props.onHidePerson;
  const enabled = props.enabled;
  const attachmentUriByFilename = props.attachmentUriByFilename || {};
  const surfaceColors = props.surfaceColors || getPairSurfaceColors(null, false);
  const hoveredState = React.useState(null);
  const hoveredIndex = hoveredState[0];
  const setHoveredIndex = hoveredState[1];
  if (!pair.length) return null;
  return React.createElement(
    'div',
    { style: { padding: '0 12px' } },
    React.createElement(
      'div',
      {
        style: {
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '16px',
          width: '100%',
        },
      },
      pair.map(function (person, i) {
        const photoBase = personPhotoFilenameBasename(person);
        const bridged = photoBase ? attachmentUriByFilename[photoBase] : null;
        const photoSrc = bridged || resolvePersonPhotoSrc(person, 'hh_person');
        const villageLabel = getPersonVillageLabel(person);
        const chipLabel = villageLabel !== 'N/A' ? villageLabel : person.clan || 'N/A';
        const isHover = hoveredIndex === i;
        const sexSym = person.sex === 'female' ? '♀' : '♂';
        const sexColor = person.sex === 'female' ? surfaceColors.sexFemale : surfaceColors.sexMale;
        return React.createElement(
          'div',
          {
            key: person.id || person.observationId || i,
            style: {
              borderRadius: '6px',
              cursor: enabled ? 'pointer' : 'default',
              border: isHover ? surfaceColors.hoverBorder : surfaceColors.defaultBorder,
              boxShadow: isHover ? surfaceColors.cardShadowHover : surfaceColors.cardShadow,
              position: 'relative',
              backgroundColor: surfaceColors.cardBg,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'visible',
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
              boxSizing: 'border-box',
              padding: RANK_PAIR_CARD_INSET + 'px',
            },
            onMouseEnter: function () {
              setHoveredIndex(i);
            },
            onMouseLeave: function () {
              setHoveredIndex(null);
            },
            onClick: function () {
              if (enabled) callback(i);
            },
          },
          enabled &&
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: function (e) {
                  e.preventDefault();
                  e.stopPropagation();
                  onHidePerson(person);
                },
                'aria-label': 'Exclude from ranking',
                style: {
                  position: 'absolute',
                  right: '8px',
                  bottom: '8px',
                  zIndex: 3,
                  borderRadius: '50%',
                  width: '36px',
                  height: '36px',
                  border: 'none',
                  boxShadow: surfaceColors.excludeShadow,
                  backgroundColor: surfaceColors.excludeBg,
                  color: surfaceColors.excludeColor,
                  cursor: 'pointer',
                  fontSize: '14px',
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                title: 'Exclude from ranking',
              },
              createVisibilityOffIcon(),
            ),
          React.createElement(
            'div',
            {
              style: {
                margin: 0,
                borderRadius: '6px',
                overflow: 'hidden',
                boxShadow: surfaceColors.photoShadow,
                backgroundColor: surfaceColors.photoBg,
                width: '100%',
                position: 'relative',
                height: 0,
                paddingBottom: RANK_PAIR_PHOTO_PAD_BOTTOM,
                boxSizing: 'border-box',
              },
            },
            React.createElement('img', {
              src: photoSrc,
              alt: person.names || 'person',
              style: {
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                objectPosition: 'center top',
                display: 'block',
              },
              onError: function (e) {
                if (e.currentTarget.dataset.fallbackTried === '1') {
                  e.currentTarget.style.display = 'none';
                  return;
                }
                e.currentTarget.dataset.fallbackTried = '1';
                e.currentTarget.src = PLACEHOLDER_PHOTO;
              },
            }),
          ),
          React.createElement(
            'div',
            {
              style: {
                padding: '12px 0 20px 0',
                textAlign: 'center',
                flexGrow: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-start',
              },
            },
            React.createElement(
              'div',
              {
                style: {
                  fontSize: '1.125rem',
                  fontWeight: 700,
                  color: surfaceColors.nameColor,
                  lineHeight: 1.3,
                  marginBottom: '8px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                },
              },
              person.names || 'Unknown',
            ),
            React.createElement(
              'div',
              {
                style: {
                  display: 'flex',
                  flexDirection: 'row',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '8px',
                  flexWrap: 'wrap',
                },
              },
              React.createElement(
                'span',
                {
                  style: {
                    border: surfaceColors.chipBorder,
                    borderRadius: '6px',
                    padding: '2px 10px',
                    fontSize: '0.75rem',
                    color: surfaceColors.chipColor,
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  },
                },
                chipLabel,
              ),
              React.createElement(
                'span',
                {
                  style: {
                    fontSize: '20px',
                    color: sexColor,
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.1))',
                    lineHeight: 1,
                  },
                },
                sexSym,
              ),
            ),
            React.createElement(
              'div',
              {
                style: {
                  fontWeight: 500,
                  fontSize: '0.9rem',
                  color: surfaceColors.ageColor,
                },
              },
              'Age: ' + ageInYears(person.dob),
            ),
          ),
        );
      }),
    ),
    React.createElement(
      'div',
      { style: { display: 'flex', justifyContent: 'center', paddingTop: '20px' } },
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: function () {
            if (enabled) callback(-1);
          },
          disabled: !enabled,
          style: {
            minWidth: '200px',
            borderRadius: '6px',
            border: '1px solid',
            borderColor: surfaceColors.skipBorder,
            padding: '12px 20px',
            fontSize: '1rem',
            fontWeight: 600,
            textTransform: 'none',
            color: surfaceColors.skipColor,
            background: surfaceColors.skipBg,
            cursor: enabled ? 'pointer' : 'not-allowed',
            opacity: enabled ? 1 : 0.6,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          },
        },
        React.createElement('span', { style: { fontSize: '20px' } }, '⏭'),
        ' Skip This Pair',
      ),
    ),
  );
}

function createRankingResultsFooter(
  totalItems,
  progress,
  noOfRankings,
  validation,
  interactive,
  onComplete,
  buttonEnabled,
  footerColors,
) {
  const fc = footerColors || getFooterSurfaceColors(null, false);
  const button = React.createElement(
    'button',
    {
      type: 'button',
      onClick: interactive && typeof onComplete === 'function' ? onComplete : undefined,
      disabled: !interactive || !buttonEnabled,
      'aria-disabled': !interactive || !buttonEnabled ? 'true' : undefined,
      style: {
        width: '100%',
        borderRadius: '16px',
        minHeight: '56px',
        border: 'none',
        fontWeight: 700,
        fontSize: '1.1rem',
        letterSpacing: '0.02em',
        background:
          'linear-gradient(to right, ' +
          fc.progressGreen +
          ' 0%, ' +
          fc.progressGreen +
          ' ' +
          String(progress) +
          '%, ' +
          fc.progressOrange +
          ' ' +
          String(progress) +
          '%, ' +
          fc.progressOrange +
          ' 100%)',
        cursor: interactive && buttonEnabled ? 'pointer' : 'default',
        opacity: interactive && buttonEnabled ? 1 : 0.85,
        transition: 'background 120ms linear',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
      },
    },
    React.createElement(
      'span',
      {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '26px',
          height: '26px',
          borderRadius: '50%',
          backgroundColor: fc.checkBg,
          color: fc.checkFg,
          fontSize: '14px',
          fontWeight: 700,
          lineHeight: 1,
          flexShrink: 0,
        },
        'aria-hidden': 'true',
      },
      '✓',
    ),
    React.createElement(
      'span',
      { style: { color: fc.completeLabelColor, fontWeight: 700 } },
      'Complete Ranking',
    ),
  );

  const stats = React.createElement(
    'div',
    {
      style: {
        marginTop: '16px',
        display: 'grid',
        gridTemplateColumns: '1fr 1px 1fr 1px 1fr',
        alignItems: 'stretch',
        textAlign: 'center',
        columnGap: '4px',
      },
    },
    React.createElement(
      'div',
      { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' } },
      React.createElement(
        'div',
        { style: { fontSize: '0.75rem', color: fc.statLabel, display: 'block' } },
        'Total Items',
      ),
      React.createElement(
        'div',
        { style: { fontSize: '1.25rem', fontWeight: 700, color: fc.statTotal } },
        String(totalItems),
      ),
    ),
    React.createElement('div', { style: { width: '1px', minHeight: '48px', background: fc.statDivider, alignSelf: 'center' } }),
    React.createElement(
      'div',
      { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' } },
      React.createElement(
        'div',
        { style: { fontSize: '0.75rem', color: fc.statLabel, display: 'block' } },
        'Rankings Made',
      ),
      React.createElement(
        'div',
        { style: { fontSize: '1.25rem', fontWeight: 700, color: fc.statRankings } },
        String(noOfRankings),
      ),
    ),
    React.createElement('div', { style: { width: '1px', minHeight: '48px', background: fc.statDivider, alignSelf: 'center' } }),
    React.createElement(
      'div',
      { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' } },
      React.createElement(
        'div',
        { style: { fontSize: '0.75rem', color: fc.statLabel, display: 'block' } },
        'Completion',
      ),
      React.createElement(
        'div',
        { style: { fontSize: '1.25rem', fontWeight: 700, color: fc.statCompletion } },
        String(progress) + '%',
      ),
    ),
  );

  const err =
    validation && validation.error
      ? React.createElement(
          'div',
          { style: { marginTop: '8px', color: fc.errColor, fontSize: '12px' } },
          validation.message || 'Invalid ranking value',
        )
      : null;

  return React.createElement('div', { style: { marginTop: '20px', padding: '0 8px' } }, button, stats, err);
}

function RankingRenderer(props) {
  const value = props.value;
  const config = props.config || {};
  const schema = props.schema || {};
  const onChange = props.onChange;
  const validation = props.validation;
  const enabled = props.enabled;
  const label = props.label;
  const jsonFormsContext = props.jsonFormsContext;

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [items, setItems] = React.useState([]);
  const [ranking, setRanking] = React.useState(null);
  const [currentPair, setCurrentPair] = React.useState(null);
  const [progress, setProgress] = React.useState(0);
  const [noOfRankings, setNoOfRankings] = React.useState(0);
  const [attachmentUriByFilename, setAttachmentUriByFilename] = React.useState({});
  const [isCompletedByUser, setIsCompletedByUser] = React.useState(false);

  const activeSexFilter = detectSexFilter(schema, config, jsonFormsContext);
  const activeFormTypeName = detectFormTypeName(config, jsonFormsContext);
  const activePersonId =
    jsonFormsContext?.core?.data?.p_id || jsonFormsContext?.core?.data?.observationId || '';

  React.useEffect(
    function () {
      let cancelled = false;
      setLoading(true);
      setError('');
      fetchPeople(config, jsonFormsContext, activeSexFilter)
        .then(function (people) {
          if (cancelled) return;
          if (people.length < 2) {
            setError('Not enough people to rank (need at least 2).');
            setItems([]);
            setLoading(false);
            return;
          }
          setItems(people);
          setIsCompletedByUser(false);
          setLoading(false);
        })
        .catch(function (e) {
          if (cancelled) return;
          console.error('[ranking] load failed', e);
          setError('Failed to load ranking candidates.');
          setItems([]);
          setLoading(false);
        });
      return function () {
        cancelled = true;
      };
    },
    [
      config?.scope,
      config?.sex,
      schema?.sex,
      config?.age_min,
      config?.age_max,
      activeSexFilter,
      activeFormTypeName,
      activePersonId,
    ],
  );

  React.useEffect(
    function () {
      let cancelled = false;
      if (!items.length) {
        setAttachmentUriByFilename({});
        return;
      }
      resolveFormulusApi().then(function (api) {
        if (cancelled) return;
        if (!api || typeof api.getAttachmentUri !== 'function') {
          setAttachmentUriByFilename({});
          return;
        }
        const seen = {};
        const names = [];
        items.forEach(function (row) {
          const b = personPhotoFilenameBasename(row);
          if (b && !seen[b]) {
            seen[b] = true;
            names.push(b);
          }
        });
        if (!names.length) {
          setAttachmentUriByFilename({});
          return;
        }
        Promise.all(
          names.map(function (n) {
            return api
              .getAttachmentUri(n)
              .then(function (url) {
                return { n, url };
              })
              .catch(function () {
                return { n, url: null };
              });
          }),
        ).then(function (pairs) {
          if (cancelled) return;
          const map = {};
          pairs.forEach(function (p) {
            if (p && p.url) map[p.n] = p.url;
          });
          setAttachmentUriByFilename(map);
        });
      });
      return function () {
        cancelled = true;
      };
    },
    [items],
  );

  React.useEffect(
    function () {
      if (!items.length) return;
      const ranker = new EloRanking(items);
      if (value != null && typeof value === 'string' && value.length > 5) {
        const restoredHistory = parseDbValueToSimplifiedHistory(value);
        ranker.replayHistory(restoredHistory);
        setProgress(ranker.getProgress());
        setNoOfRankings(restoredHistory.length);
      } else {
        setProgress(0);
        setNoOfRankings(0);
      }
      setRanking(ranker);
      setCurrentPair(ranker.getNextPair());
      setIsCompletedByUser(false);
    },
    [items],
  );

  const muiTheme = rankingUseTheme();
  const isDark = Boolean(muiTheme && muiTheme.palette && muiTheme.palette.mode === 'dark');
  const pairSurfaceColors = getPairSurfaceColors(muiTheme, isDark);
  const footerSurfaceColors = getFooterSurfaceColors(muiTheme, isDark);

  function dispatchResults(activeRanking, activeProgress) {
    if (!activeRanking || typeof onChange !== 'function') return;
    const maybeCompressed = EloRanking.compressHistory(activeRanking.history);
    const rankingResult =
      typeof maybeCompressed === 'string'
        ? maybeCompressed
        : JSON.stringify(activeRanking.getSimplifiedHistory());
    onChange(rankingResult);
    setProgress(activeProgress);
  }

  function rankPair(pair, winnerIndex) {
    if (!ranking || !Array.isArray(pair) || pair.length !== 2 || winnerIndex < -1 || winnerIndex > 1) {
      return;
    }
    if (winnerIndex === -1) {
      ranking.addSkippedPair(pair);
      setCurrentPair(ranking.getNextPair());
      return;
    }
    const order = winnerIndex === 0 ? pair : pair.slice().reverse();
    const winner = order[0];
    const loser = order[1];
    ranking.updateRatings(winner, loser);
    const nextProgress = ranking.getProgress();
    setNoOfRankings(ranking.history.length);
    dispatchResults(ranking, nextProgress);
    setCurrentPair(ranking.isComplete() ? null : ranking.getNextPair());
  }

  function hidePerson(person) {
    if (!ranking || !person?.id) return;
    if (!window.confirm('Please confirm that this person should be excluded from further ranking')) return;
    const wasRemoved = ranking.hidePerson(person.id);
    if (!wasRemoved) return;
    setNoOfRankings(ranking.history.length);
    dispatchResults(ranking, ranking.getProgress());
    const nextPair = ranking.getNextPair();
    setCurrentPair(nextPair);
    if (!nextPair) {
      setIsCompletedByUser(true);
    }
  }

  function completeRankingNow() {
    if (!ranking) return;
    dispatchResults(ranking, ranking.getProgress());
    setIsCompletedByUser(true);
    setCurrentPair(null);
  }

  if (loading) {
    return React.createElement(
      'div',
      { style: { padding: '12px', fontSize: '14px' } },
      'Loading people data...',
    );
  }
  if (error) {
    return React.createElement(
      'div',
      { style: { padding: '12px', color: '#c62828', fontSize: '14px' } },
      error,
    );
  }

  const totalItems = ranking ? ranking.items.length : items.length;

  const shellStyle = {
    width: '100%',
    minHeight: 'auto',
    boxSizing: 'border-box',
    backgroundColor: 'transparent',
    padding: '12px 12px 24px 12px',
    marginBottom: '0',
  };
  const mutedMessageColor =
    isDark && muiTheme && muiTheme.palette ? muiTheme.palette.text.secondary : 'rgba(0,0,0,0.7)';
  const completeMessageColor =
    isDark && muiTheme && muiTheme.palette ? muiTheme.palette.success.main : '#1b8f3a';
  const hintMessageColor =
    isDark && muiTheme && muiTheme.palette ? muiTheme.palette.text.secondary : 'rgba(0,0,0,0.55)';

  if (items.length > 0 && !ranking) {
    return React.createElement(
      'div',
      { style: shellStyle },
      React.createElement(
        'div',
        { style: { padding: '12px', fontSize: '14px', color: mutedMessageColor } },
        'Preparing ranking…',
      ),
    );
  }

  return React.createElement(
    'div',
    { style: shellStyle },
    currentPair && !isCompletedByUser
      ? React.createElement(PairSelector, {
          pair: currentPair,
          callback: function (winner) {
            rankPair(currentPair, winner);
          },
          onHidePerson: hidePerson,
          enabled: enabled,
          attachmentUriByFilename: attachmentUriByFilename,
          surfaceColors: pairSurfaceColors,
        })
      : isCompletedByUser || (ranking && ranking.isComplete())
        ? React.createElement(
            'div',
            { style: { textAlign: 'center', padding: '12px', color: completeMessageColor, fontWeight: 700 } },
            'Ranking complete!',
          )
        : React.createElement(
            'div',
            {
              style: {
                textAlign: 'center',
                padding: '12px',
                color: hintMessageColor,
                fontSize: '0.95rem',
              },
            },
            'Tap “Complete Ranking” below when you are ready to finish (you can finish before every pair is shown).',
          ),
    ranking
      ? createRankingResultsFooter(
          totalItems,
          progress,
          noOfRankings,
          validation,
          true,
          completeRankingNow,
          Boolean(enabled && ranking),
          footerSurfaceColors,
        )
      : null,
  );
}

module.exports = {
  default: RankingRenderer,
};
