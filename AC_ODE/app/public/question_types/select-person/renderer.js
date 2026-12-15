/* Generated from renderer.entry.js — edit source and run npm run build:select-person-renderer */


// node_modules/fuse.js/dist/fuse.mjs
function isArray(value) {
  return !Array.isArray ? getTag(value) === "[object Array]" : Array.isArray(value);
}
var INFINITY = 1 / 0;
function baseToString(value) {
  if (typeof value == "string") {
    return value;
  }
  let result = value + "";
  return result == "0" && 1 / value == -INFINITY ? "-0" : result;
}
function toString(value) {
  return value == null ? "" : baseToString(value);
}
function isString(value) {
  return typeof value === "string";
}
function isNumber(value) {
  return typeof value === "number";
}
function isBoolean(value) {
  return value === true || value === false || isObjectLike(value) && getTag(value) == "[object Boolean]";
}
function isObject(value) {
  return typeof value === "object";
}
function isObjectLike(value) {
  return isObject(value) && value !== null;
}
function isDefined(value) {
  return value !== void 0 && value !== null;
}
function isBlank(value) {
  return !value.trim().length;
}
function getTag(value) {
  return value == null ? value === void 0 ? "[object Undefined]" : "[object Null]" : Object.prototype.toString.call(value);
}
var INCORRECT_INDEX_TYPE = "Incorrect 'index' type";
var LOGICAL_SEARCH_INVALID_QUERY_FOR_KEY = (key) => `Invalid value for key ${key}`;
var PATTERN_LENGTH_TOO_LARGE = (max) => `Pattern length exceeds max of ${max}.`;
var MISSING_KEY_PROPERTY = (name) => `Missing ${name} property in key`;
var INVALID_KEY_WEIGHT_VALUE = (key) => `Property 'weight' in key '${key}' must be a positive integer`;
var hasOwn = Object.prototype.hasOwnProperty;
var KeyStore = class {
  constructor(keys) {
    this._keys = [];
    this._keyMap = {};
    let totalWeight = 0;
    keys.forEach((key) => {
      let obj = createKey(key);
      this._keys.push(obj);
      this._keyMap[obj.id] = obj;
      totalWeight += obj.weight;
    });
    this._keys.forEach((key) => {
      key.weight /= totalWeight;
    });
  }
  get(keyId) {
    return this._keyMap[keyId];
  }
  keys() {
    return this._keys;
  }
  toJSON() {
    return JSON.stringify(this._keys);
  }
};
function createKey(key) {
  let path = null;
  let id = null;
  let src = null;
  let weight = 1;
  let getFn = null;
  if (isString(key) || isArray(key)) {
    src = key;
    path = createKeyPath(key);
    id = createKeyId(key);
  } else {
    if (!hasOwn.call(key, "name")) {
      throw new Error(MISSING_KEY_PROPERTY("name"));
    }
    const name = key.name;
    src = name;
    if (hasOwn.call(key, "weight")) {
      weight = key.weight;
      if (weight <= 0) {
        throw new Error(INVALID_KEY_WEIGHT_VALUE(name));
      }
    }
    path = createKeyPath(name);
    id = createKeyId(name);
    getFn = key.getFn;
  }
  return { path, id, weight, src, getFn };
}
function createKeyPath(key) {
  return isArray(key) ? key : key.split(".");
}
function createKeyId(key) {
  return isArray(key) ? key.join(".") : key;
}
function get(obj, path) {
  let list = [];
  let arr = false;
  const deepGet = (obj2, path2, index) => {
    if (!isDefined(obj2)) {
      return;
    }
    if (!path2[index]) {
      list.push(obj2);
    } else {
      let key = path2[index];
      const value = obj2[key];
      if (!isDefined(value)) {
        return;
      }
      if (index === path2.length - 1 && (isString(value) || isNumber(value) || isBoolean(value))) {
        list.push(toString(value));
      } else if (isArray(value)) {
        arr = true;
        for (let i = 0, len = value.length; i < len; i += 1) {
          deepGet(value[i], path2, index + 1);
        }
      } else if (path2.length) {
        deepGet(value, path2, index + 1);
      }
    }
  };
  deepGet(obj, isString(path) ? path.split(".") : path, 0);
  return arr ? list : list[0];
}
var MatchOptions = {
  // Whether the matches should be included in the result set. When `true`, each record in the result
  // set will include the indices of the matched characters.
  // These can consequently be used for highlighting purposes.
  includeMatches: false,
  // When `true`, the matching function will continue to the end of a search pattern even if
  // a perfect match has already been located in the string.
  findAllMatches: false,
  // Minimum number of characters that must be matched before a result is considered a match
  minMatchCharLength: 1
};
var BasicOptions = {
  // When `true`, the algorithm continues searching to the end of the input even if a perfect
  // match is found before the end of the same input.
  isCaseSensitive: false,
  // When `true`, the algorithm will ignore diacritics (accents) in comparisons
  ignoreDiacritics: false,
  // When true, the matching function will continue to the end of a search pattern even if
  includeScore: false,
  // List of properties that will be searched. This also supports nested properties.
  keys: [],
  // Whether to sort the result list, by score
  shouldSort: true,
  // Default sort function: sort by ascending score, ascending index
  sortFn: (a, b) => a.score === b.score ? a.idx < b.idx ? -1 : 1 : a.score < b.score ? -1 : 1
};
var FuzzyOptions = {
  // Approximately where in the text is the pattern expected to be found?
  location: 0,
  // At what point does the match algorithm give up. A threshold of '0.0' requires a perfect match
  // (of both letters and location), a threshold of '1.0' would match anything.
  threshold: 0.6,
  // Determines how close the match must be to the fuzzy location (specified above).
  // An exact letter match which is 'distance' characters away from the fuzzy location
  // would score as a complete mismatch. A distance of '0' requires the match be at
  // the exact location specified, a threshold of '1000' would require a perfect match
  // to be within 800 characters of the fuzzy location to be found using a 0.8 threshold.
  distance: 100
};
var AdvancedOptions = {
  // When `true`, it enables the use of unix-like search commands
  useExtendedSearch: false,
  // The get function to use when fetching an object's properties.
  // The default will search nested paths *ie foo.bar.baz*
  getFn: get,
  // When `true`, search will ignore `location` and `distance`, so it won't matter
  // where in the string the pattern appears.
  // More info: https://fusejs.io/concepts/scoring-theory.html#fuzziness-score
  ignoreLocation: false,
  // When `true`, the calculation for the relevance score (used for sorting) will
  // ignore the field-length norm.
  // More info: https://fusejs.io/concepts/scoring-theory.html#field-length-norm
  ignoreFieldNorm: false,
  // The weight to determine how much field length norm effects scoring.
  fieldNormWeight: 1
};
var Config = {
  ...BasicOptions,
  ...MatchOptions,
  ...FuzzyOptions,
  ...AdvancedOptions
};
var SPACE = /[^ ]+/g;
function norm(weight = 1, mantissa = 3) {
  const cache = /* @__PURE__ */ new Map();
  const m = Math.pow(10, mantissa);
  return {
    get(value) {
      const numTokens = value.match(SPACE).length;
      if (cache.has(numTokens)) {
        return cache.get(numTokens);
      }
      const norm2 = 1 / Math.pow(numTokens, 0.5 * weight);
      const n = parseFloat(Math.round(norm2 * m) / m);
      cache.set(numTokens, n);
      return n;
    },
    clear() {
      cache.clear();
    }
  };
}
var FuseIndex = class {
  constructor({
    getFn = Config.getFn,
    fieldNormWeight = Config.fieldNormWeight
  } = {}) {
    this.norm = norm(fieldNormWeight, 3);
    this.getFn = getFn;
    this.isCreated = false;
    this.setIndexRecords();
  }
  setSources(docs = []) {
    this.docs = docs;
  }
  setIndexRecords(records = []) {
    this.records = records;
  }
  setKeys(keys = []) {
    this.keys = keys;
    this._keysMap = {};
    keys.forEach((key, idx) => {
      this._keysMap[key.id] = idx;
    });
  }
  create() {
    if (this.isCreated || !this.docs.length) {
      return;
    }
    this.isCreated = true;
    if (isString(this.docs[0])) {
      this.docs.forEach((doc, docIndex) => {
        this._addString(doc, docIndex);
      });
    } else {
      this.docs.forEach((doc, docIndex) => {
        this._addObject(doc, docIndex);
      });
    }
    this.norm.clear();
  }
  // Adds a doc to the end of the index
  add(doc) {
    const idx = this.size();
    if (isString(doc)) {
      this._addString(doc, idx);
    } else {
      this._addObject(doc, idx);
    }
  }
  // Removes the doc at the specified index of the index
  removeAt(idx) {
    this.records.splice(idx, 1);
    for (let i = idx, len = this.size(); i < len; i += 1) {
      this.records[i].i -= 1;
    }
  }
  getValueForItemAtKeyId(item, keyId) {
    return item[this._keysMap[keyId]];
  }
  size() {
    return this.records.length;
  }
  _addString(doc, docIndex) {
    if (!isDefined(doc) || isBlank(doc)) {
      return;
    }
    let record = {
      v: doc,
      i: docIndex,
      n: this.norm.get(doc)
    };
    this.records.push(record);
  }
  _addObject(doc, docIndex) {
    let record = { i: docIndex, $: {} };
    this.keys.forEach((key, keyIndex) => {
      let value = key.getFn ? key.getFn(doc) : this.getFn(doc, key.path);
      if (!isDefined(value)) {
        return;
      }
      if (isArray(value)) {
        let subRecords = [];
        const stack = [{ nestedArrIndex: -1, value }];
        while (stack.length) {
          const { nestedArrIndex, value: value2 } = stack.pop();
          if (!isDefined(value2)) {
            continue;
          }
          if (isString(value2) && !isBlank(value2)) {
            let subRecord = {
              v: value2,
              i: nestedArrIndex,
              n: this.norm.get(value2)
            };
            subRecords.push(subRecord);
          } else if (isArray(value2)) {
            value2.forEach((item, k) => {
              stack.push({
                nestedArrIndex: k,
                value: item
              });
            });
          } else ;
        }
        record.$[keyIndex] = subRecords;
      } else if (isString(value) && !isBlank(value)) {
        let subRecord = {
          v: value,
          n: this.norm.get(value)
        };
        record.$[keyIndex] = subRecord;
      }
    });
    this.records.push(record);
  }
  toJSON() {
    return {
      keys: this.keys,
      records: this.records
    };
  }
};
function createIndex(keys, docs, { getFn = Config.getFn, fieldNormWeight = Config.fieldNormWeight } = {}) {
  const myIndex = new FuseIndex({ getFn, fieldNormWeight });
  myIndex.setKeys(keys.map(createKey));
  myIndex.setSources(docs);
  myIndex.create();
  return myIndex;
}
function parseIndex(data, { getFn = Config.getFn, fieldNormWeight = Config.fieldNormWeight } = {}) {
  const { keys, records } = data;
  const myIndex = new FuseIndex({ getFn, fieldNormWeight });
  myIndex.setKeys(keys);
  myIndex.setIndexRecords(records);
  return myIndex;
}
function computeScore$1(pattern, {
  errors = 0,
  currentLocation = 0,
  expectedLocation = 0,
  distance = Config.distance,
  ignoreLocation = Config.ignoreLocation
} = {}) {
  const accuracy = errors / pattern.length;
  if (ignoreLocation) {
    return accuracy;
  }
  const proximity = Math.abs(expectedLocation - currentLocation);
  if (!distance) {
    return proximity ? 1 : accuracy;
  }
  return accuracy + proximity / distance;
}
function convertMaskToIndices(matchmask = [], minMatchCharLength = Config.minMatchCharLength) {
  let indices = [];
  let start = -1;
  let end = -1;
  let i = 0;
  for (let len = matchmask.length; i < len; i += 1) {
    let match = matchmask[i];
    if (match && start === -1) {
      start = i;
    } else if (!match && start !== -1) {
      end = i - 1;
      if (end - start + 1 >= minMatchCharLength) {
        indices.push([start, end]);
      }
      start = -1;
    }
  }
  if (matchmask[i - 1] && i - start >= minMatchCharLength) {
    indices.push([start, i - 1]);
  }
  return indices;
}
var MAX_BITS = 32;
function search(text, pattern, patternAlphabet, {
  location = Config.location,
  distance = Config.distance,
  threshold = Config.threshold,
  findAllMatches = Config.findAllMatches,
  minMatchCharLength = Config.minMatchCharLength,
  includeMatches = Config.includeMatches,
  ignoreLocation = Config.ignoreLocation
} = {}) {
  if (pattern.length > MAX_BITS) {
    throw new Error(PATTERN_LENGTH_TOO_LARGE(MAX_BITS));
  }
  const patternLen = pattern.length;
  const textLen = text.length;
  const expectedLocation = Math.max(0, Math.min(location, textLen));
  let currentThreshold = threshold;
  let bestLocation = expectedLocation;
  const computeMatches = minMatchCharLength > 1 || includeMatches;
  const matchMask = computeMatches ? Array(textLen) : [];
  let index;
  while ((index = text.indexOf(pattern, bestLocation)) > -1) {
    let score = computeScore$1(pattern, {
      currentLocation: index,
      expectedLocation,
      distance,
      ignoreLocation
    });
    currentThreshold = Math.min(score, currentThreshold);
    bestLocation = index + patternLen;
    if (computeMatches) {
      let i = 0;
      while (i < patternLen) {
        matchMask[index + i] = 1;
        i += 1;
      }
    }
  }
  bestLocation = -1;
  let lastBitArr = [];
  let finalScore = 1;
  let binMax = patternLen + textLen;
  const mask = 1 << patternLen - 1;
  for (let i = 0; i < patternLen; i += 1) {
    let binMin = 0;
    let binMid = binMax;
    while (binMin < binMid) {
      const score2 = computeScore$1(pattern, {
        errors: i,
        currentLocation: expectedLocation + binMid,
        expectedLocation,
        distance,
        ignoreLocation
      });
      if (score2 <= currentThreshold) {
        binMin = binMid;
      } else {
        binMax = binMid;
      }
      binMid = Math.floor((binMax - binMin) / 2 + binMin);
    }
    binMax = binMid;
    let start = Math.max(1, expectedLocation - binMid + 1);
    let finish = findAllMatches ? textLen : Math.min(expectedLocation + binMid, textLen) + patternLen;
    let bitArr = Array(finish + 2);
    bitArr[finish + 1] = (1 << i) - 1;
    for (let j = finish; j >= start; j -= 1) {
      let currentLocation = j - 1;
      let charMatch = patternAlphabet[text.charAt(currentLocation)];
      if (computeMatches) {
        matchMask[currentLocation] = +!!charMatch;
      }
      bitArr[j] = (bitArr[j + 1] << 1 | 1) & charMatch;
      if (i) {
        bitArr[j] |= (lastBitArr[j + 1] | lastBitArr[j]) << 1 | 1 | lastBitArr[j + 1];
      }
      if (bitArr[j] & mask) {
        finalScore = computeScore$1(pattern, {
          errors: i,
          currentLocation,
          expectedLocation,
          distance,
          ignoreLocation
        });
        if (finalScore <= currentThreshold) {
          currentThreshold = finalScore;
          bestLocation = currentLocation;
          if (bestLocation <= expectedLocation) {
            break;
          }
          start = Math.max(1, 2 * expectedLocation - bestLocation);
        }
      }
    }
    const score = computeScore$1(pattern, {
      errors: i + 1,
      currentLocation: expectedLocation,
      expectedLocation,
      distance,
      ignoreLocation
    });
    if (score > currentThreshold) {
      break;
    }
    lastBitArr = bitArr;
  }
  const result = {
    isMatch: bestLocation >= 0,
    // Count exact matches (those with a score of 0) to be "almost" exact
    score: Math.max(1e-3, finalScore)
  };
  if (computeMatches) {
    const indices = convertMaskToIndices(matchMask, minMatchCharLength);
    if (!indices.length) {
      result.isMatch = false;
    } else if (includeMatches) {
      result.indices = indices;
    }
  }
  return result;
}
function createPatternAlphabet(pattern) {
  let mask = {};
  for (let i = 0, len = pattern.length; i < len; i += 1) {
    const char = pattern.charAt(i);
    mask[char] = (mask[char] || 0) | 1 << len - i - 1;
  }
  return mask;
}
var stripDiacritics = String.prototype.normalize ? ((str) => str.normalize("NFD").replace(/[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0711\u0730-\u074A\u07A6-\u07B0\u07EB-\u07F3\u07FD\u0816-\u0819\u081B-\u0823\u0825-\u0827\u0829-\u082D\u0859-\u085B\u08D3-\u08E1\u08E3-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963\u0981-\u0983\u09BC\u09BE-\u09C4\u09C7\u09C8\u09CB-\u09CD\u09D7\u09E2\u09E3\u09FE\u0A01-\u0A03\u0A3C\u0A3E-\u0A42\u0A47\u0A48\u0A4B-\u0A4D\u0A51\u0A70\u0A71\u0A75\u0A81-\u0A83\u0ABC\u0ABE-\u0AC5\u0AC7-\u0AC9\u0ACB-\u0ACD\u0AE2\u0AE3\u0AFA-\u0AFF\u0B01-\u0B03\u0B3C\u0B3E-\u0B44\u0B47\u0B48\u0B4B-\u0B4D\u0B56\u0B57\u0B62\u0B63\u0B82\u0BBE-\u0BC2\u0BC6-\u0BC8\u0BCA-\u0BCD\u0BD7\u0C00-\u0C04\u0C3E-\u0C44\u0C46-\u0C48\u0C4A-\u0C4D\u0C55\u0C56\u0C62\u0C63\u0C81-\u0C83\u0CBC\u0CBE-\u0CC4\u0CC6-\u0CC8\u0CCA-\u0CCD\u0CD5\u0CD6\u0CE2\u0CE3\u0D00-\u0D03\u0D3B\u0D3C\u0D3E-\u0D44\u0D46-\u0D48\u0D4A-\u0D4D\u0D57\u0D62\u0D63\u0D82\u0D83\u0DCA\u0DCF-\u0DD4\u0DD6\u0DD8-\u0DDF\u0DF2\u0DF3\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EB9\u0EBB\u0EBC\u0EC8-\u0ECD\u0F18\u0F19\u0F35\u0F37\u0F39\u0F3E\u0F3F\u0F71-\u0F84\u0F86\u0F87\u0F8D-\u0F97\u0F99-\u0FBC\u0FC6\u102B-\u103E\u1056-\u1059\u105E-\u1060\u1062-\u1064\u1067-\u106D\u1071-\u1074\u1082-\u108D\u108F\u109A-\u109D\u135D-\u135F\u1712-\u1714\u1732-\u1734\u1752\u1753\u1772\u1773\u17B4-\u17D3\u17DD\u180B-\u180D\u1885\u1886\u18A9\u1920-\u192B\u1930-\u193B\u1A17-\u1A1B\u1A55-\u1A5E\u1A60-\u1A7C\u1A7F\u1AB0-\u1ABE\u1B00-\u1B04\u1B34-\u1B44\u1B6B-\u1B73\u1B80-\u1B82\u1BA1-\u1BAD\u1BE6-\u1BF3\u1C24-\u1C37\u1CD0-\u1CD2\u1CD4-\u1CE8\u1CED\u1CF2-\u1CF4\u1CF7-\u1CF9\u1DC0-\u1DF9\u1DFB-\u1DFF\u20D0-\u20F0\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\u302A-\u302F\u3099\u309A\uA66F-\uA672\uA674-\uA67D\uA69E\uA69F\uA6F0\uA6F1\uA802\uA806\uA80B\uA823-\uA827\uA880\uA881\uA8B4-\uA8C5\uA8E0-\uA8F1\uA8FF\uA926-\uA92D\uA947-\uA953\uA980-\uA983\uA9B3-\uA9C0\uA9E5\uAA29-\uAA36\uAA43\uAA4C\uAA4D\uAA7B-\uAA7D\uAAB0\uAAB2-\uAAB4\uAAB7\uAAB8\uAABE\uAABF\uAAC1\uAAEB-\uAAEF\uAAF5\uAAF6\uABE3-\uABEA\uABEC\uABED\uFB1E\uFE00-\uFE0F\uFE20-\uFE2F]/g, "")) : ((str) => str);
var BitapSearch = class {
  constructor(pattern, {
    location = Config.location,
    threshold = Config.threshold,
    distance = Config.distance,
    includeMatches = Config.includeMatches,
    findAllMatches = Config.findAllMatches,
    minMatchCharLength = Config.minMatchCharLength,
    isCaseSensitive = Config.isCaseSensitive,
    ignoreDiacritics = Config.ignoreDiacritics,
    ignoreLocation = Config.ignoreLocation
  } = {}) {
    this.options = {
      location,
      threshold,
      distance,
      includeMatches,
      findAllMatches,
      minMatchCharLength,
      isCaseSensitive,
      ignoreDiacritics,
      ignoreLocation
    };
    pattern = isCaseSensitive ? pattern : pattern.toLowerCase();
    pattern = ignoreDiacritics ? stripDiacritics(pattern) : pattern;
    this.pattern = pattern;
    this.chunks = [];
    if (!this.pattern.length) {
      return;
    }
    const addChunk = (pattern2, startIndex) => {
      this.chunks.push({
        pattern: pattern2,
        alphabet: createPatternAlphabet(pattern2),
        startIndex
      });
    };
    const len = this.pattern.length;
    if (len > MAX_BITS) {
      let i = 0;
      const remainder = len % MAX_BITS;
      const end = len - remainder;
      while (i < end) {
        addChunk(this.pattern.substr(i, MAX_BITS), i);
        i += MAX_BITS;
      }
      if (remainder) {
        const startIndex = len - MAX_BITS;
        addChunk(this.pattern.substr(startIndex), startIndex);
      }
    } else {
      addChunk(this.pattern, 0);
    }
  }
  searchIn(text) {
    const { isCaseSensitive, ignoreDiacritics, includeMatches } = this.options;
    text = isCaseSensitive ? text : text.toLowerCase();
    text = ignoreDiacritics ? stripDiacritics(text) : text;
    if (this.pattern === text) {
      let result2 = {
        isMatch: true,
        score: 0
      };
      if (includeMatches) {
        result2.indices = [[0, text.length - 1]];
      }
      return result2;
    }
    const {
      location,
      distance,
      threshold,
      findAllMatches,
      minMatchCharLength,
      ignoreLocation
    } = this.options;
    let allIndices = [];
    let totalScore = 0;
    let hasMatches = false;
    this.chunks.forEach(({ pattern, alphabet, startIndex }) => {
      const { isMatch, score, indices } = search(text, pattern, alphabet, {
        location: location + startIndex,
        distance,
        threshold,
        findAllMatches,
        minMatchCharLength,
        includeMatches,
        ignoreLocation
      });
      if (isMatch) {
        hasMatches = true;
      }
      totalScore += score;
      if (isMatch && indices) {
        allIndices = [...allIndices, ...indices];
      }
    });
    let result = {
      isMatch: hasMatches,
      score: hasMatches ? totalScore / this.chunks.length : 1
    };
    if (hasMatches && includeMatches) {
      result.indices = allIndices;
    }
    return result;
  }
};
var BaseMatch = class {
  constructor(pattern) {
    this.pattern = pattern;
  }
  static isMultiMatch(pattern) {
    return getMatch(pattern, this.multiRegex);
  }
  static isSingleMatch(pattern) {
    return getMatch(pattern, this.singleRegex);
  }
  search() {
  }
};
function getMatch(pattern, exp) {
  const matches = pattern.match(exp);
  return matches ? matches[1] : null;
}
var ExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "exact";
  }
  static get multiRegex() {
    return /^="(.*)"$/;
  }
  static get singleRegex() {
    return /^=(.*)$/;
  }
  search(text) {
    const isMatch = text === this.pattern;
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [0, this.pattern.length - 1]
    };
  }
};
var InverseExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "inverse-exact";
  }
  static get multiRegex() {
    return /^!"(.*)"$/;
  }
  static get singleRegex() {
    return /^!(.*)$/;
  }
  search(text) {
    const index = text.indexOf(this.pattern);
    const isMatch = index === -1;
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [0, text.length - 1]
    };
  }
};
var PrefixExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "prefix-exact";
  }
  static get multiRegex() {
    return /^\^"(.*)"$/;
  }
  static get singleRegex() {
    return /^\^(.*)$/;
  }
  search(text) {
    const isMatch = text.startsWith(this.pattern);
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [0, this.pattern.length - 1]
    };
  }
};
var InversePrefixExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "inverse-prefix-exact";
  }
  static get multiRegex() {
    return /^!\^"(.*)"$/;
  }
  static get singleRegex() {
    return /^!\^(.*)$/;
  }
  search(text) {
    const isMatch = !text.startsWith(this.pattern);
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [0, text.length - 1]
    };
  }
};
var SuffixExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "suffix-exact";
  }
  static get multiRegex() {
    return /^"(.*)"\$$/;
  }
  static get singleRegex() {
    return /^(.*)\$$/;
  }
  search(text) {
    const isMatch = text.endsWith(this.pattern);
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [text.length - this.pattern.length, text.length - 1]
    };
  }
};
var InverseSuffixExactMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "inverse-suffix-exact";
  }
  static get multiRegex() {
    return /^!"(.*)"\$$/;
  }
  static get singleRegex() {
    return /^!(.*)\$$/;
  }
  search(text) {
    const isMatch = !text.endsWith(this.pattern);
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices: [0, text.length - 1]
    };
  }
};
var FuzzyMatch = class extends BaseMatch {
  constructor(pattern, {
    location = Config.location,
    threshold = Config.threshold,
    distance = Config.distance,
    includeMatches = Config.includeMatches,
    findAllMatches = Config.findAllMatches,
    minMatchCharLength = Config.minMatchCharLength,
    isCaseSensitive = Config.isCaseSensitive,
    ignoreDiacritics = Config.ignoreDiacritics,
    ignoreLocation = Config.ignoreLocation
  } = {}) {
    super(pattern);
    this._bitapSearch = new BitapSearch(pattern, {
      location,
      threshold,
      distance,
      includeMatches,
      findAllMatches,
      minMatchCharLength,
      isCaseSensitive,
      ignoreDiacritics,
      ignoreLocation
    });
  }
  static get type() {
    return "fuzzy";
  }
  static get multiRegex() {
    return /^"(.*)"$/;
  }
  static get singleRegex() {
    return /^(.*)$/;
  }
  search(text) {
    return this._bitapSearch.searchIn(text);
  }
};
var IncludeMatch = class extends BaseMatch {
  constructor(pattern) {
    super(pattern);
  }
  static get type() {
    return "include";
  }
  static get multiRegex() {
    return /^'"(.*)"$/;
  }
  static get singleRegex() {
    return /^'(.*)$/;
  }
  search(text) {
    let location = 0;
    let index;
    const indices = [];
    const patternLen = this.pattern.length;
    while ((index = text.indexOf(this.pattern, location)) > -1) {
      location = index + patternLen;
      indices.push([index, location - 1]);
    }
    const isMatch = !!indices.length;
    return {
      isMatch,
      score: isMatch ? 0 : 1,
      indices
    };
  }
};
var searchers = [
  ExactMatch,
  IncludeMatch,
  PrefixExactMatch,
  InversePrefixExactMatch,
  InverseSuffixExactMatch,
  SuffixExactMatch,
  InverseExactMatch,
  FuzzyMatch
];
var searchersLen = searchers.length;
var SPACE_RE = / +(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/;
var OR_TOKEN = "|";
function parseQuery(pattern, options = {}) {
  return pattern.split(OR_TOKEN).map((item) => {
    let query = item.trim().split(SPACE_RE).filter((item2) => item2 && !!item2.trim());
    let results = [];
    for (let i = 0, len = query.length; i < len; i += 1) {
      const queryItem = query[i];
      let found = false;
      let idx = -1;
      while (!found && ++idx < searchersLen) {
        const searcher = searchers[idx];
        let token = searcher.isMultiMatch(queryItem);
        if (token) {
          results.push(new searcher(token, options));
          found = true;
        }
      }
      if (found) {
        continue;
      }
      idx = -1;
      while (++idx < searchersLen) {
        const searcher = searchers[idx];
        let token = searcher.isSingleMatch(queryItem);
        if (token) {
          results.push(new searcher(token, options));
          break;
        }
      }
    }
    return results;
  });
}
var MultiMatchSet = /* @__PURE__ */ new Set([FuzzyMatch.type, IncludeMatch.type]);
var ExtendedSearch = class {
  constructor(pattern, {
    isCaseSensitive = Config.isCaseSensitive,
    ignoreDiacritics = Config.ignoreDiacritics,
    includeMatches = Config.includeMatches,
    minMatchCharLength = Config.minMatchCharLength,
    ignoreLocation = Config.ignoreLocation,
    findAllMatches = Config.findAllMatches,
    location = Config.location,
    threshold = Config.threshold,
    distance = Config.distance
  } = {}) {
    this.query = null;
    this.options = {
      isCaseSensitive,
      ignoreDiacritics,
      includeMatches,
      minMatchCharLength,
      findAllMatches,
      ignoreLocation,
      location,
      threshold,
      distance
    };
    pattern = isCaseSensitive ? pattern : pattern.toLowerCase();
    pattern = ignoreDiacritics ? stripDiacritics(pattern) : pattern;
    this.pattern = pattern;
    this.query = parseQuery(this.pattern, this.options);
  }
  static condition(_, options) {
    return options.useExtendedSearch;
  }
  searchIn(text) {
    const query = this.query;
    if (!query) {
      return {
        isMatch: false,
        score: 1
      };
    }
    const { includeMatches, isCaseSensitive, ignoreDiacritics } = this.options;
    text = isCaseSensitive ? text : text.toLowerCase();
    text = ignoreDiacritics ? stripDiacritics(text) : text;
    let numMatches = 0;
    let allIndices = [];
    let totalScore = 0;
    for (let i = 0, qLen = query.length; i < qLen; i += 1) {
      const searchers2 = query[i];
      allIndices.length = 0;
      numMatches = 0;
      for (let j = 0, pLen = searchers2.length; j < pLen; j += 1) {
        const searcher = searchers2[j];
        const { isMatch, indices, score } = searcher.search(text);
        if (isMatch) {
          numMatches += 1;
          totalScore += score;
          if (includeMatches) {
            const type = searcher.constructor.type;
            if (MultiMatchSet.has(type)) {
              allIndices = [...allIndices, ...indices];
            } else {
              allIndices.push(indices);
            }
          }
        } else {
          totalScore = 0;
          numMatches = 0;
          allIndices.length = 0;
          break;
        }
      }
      if (numMatches) {
        let result = {
          isMatch: true,
          score: totalScore / numMatches
        };
        if (includeMatches) {
          result.indices = allIndices;
        }
        return result;
      }
    }
    return {
      isMatch: false,
      score: 1
    };
  }
};
var registeredSearchers = [];
function register(...args) {
  registeredSearchers.push(...args);
}
function createSearcher(pattern, options) {
  for (let i = 0, len = registeredSearchers.length; i < len; i += 1) {
    let searcherClass = registeredSearchers[i];
    if (searcherClass.condition(pattern, options)) {
      return new searcherClass(pattern, options);
    }
  }
  return new BitapSearch(pattern, options);
}
var LogicalOperator = {
  AND: "$and",
  OR: "$or"
};
var KeyType = {
  PATH: "$path",
  PATTERN: "$val"
};
var isExpression = (query) => !!(query[LogicalOperator.AND] || query[LogicalOperator.OR]);
var isPath = (query) => !!query[KeyType.PATH];
var isLeaf = (query) => !isArray(query) && isObject(query) && !isExpression(query);
var convertToExplicit = (query) => ({
  [LogicalOperator.AND]: Object.keys(query).map((key) => ({
    [key]: query[key]
  }))
});
function parse(query, options, { auto = true } = {}) {
  const next = (query2) => {
    let keys = Object.keys(query2);
    const isQueryPath = isPath(query2);
    if (!isQueryPath && keys.length > 1 && !isExpression(query2)) {
      return next(convertToExplicit(query2));
    }
    if (isLeaf(query2)) {
      const key = isQueryPath ? query2[KeyType.PATH] : keys[0];
      const pattern = isQueryPath ? query2[KeyType.PATTERN] : query2[key];
      if (!isString(pattern)) {
        throw new Error(LOGICAL_SEARCH_INVALID_QUERY_FOR_KEY(key));
      }
      const obj = {
        keyId: createKeyId(key),
        pattern
      };
      if (auto) {
        obj.searcher = createSearcher(pattern, options);
      }
      return obj;
    }
    let node = {
      children: [],
      operator: keys[0]
    };
    keys.forEach((key) => {
      const value = query2[key];
      if (isArray(value)) {
        value.forEach((item) => {
          node.children.push(next(item));
        });
      }
    });
    return node;
  };
  if (!isExpression(query)) {
    query = convertToExplicit(query);
  }
  return next(query);
}
function computeScore(results, { ignoreFieldNorm = Config.ignoreFieldNorm }) {
  results.forEach((result) => {
    let totalScore = 1;
    result.matches.forEach(({ key, norm: norm2, score }) => {
      const weight = key ? key.weight : null;
      totalScore *= Math.pow(
        score === 0 && weight ? Number.EPSILON : score,
        (weight || 1) * (ignoreFieldNorm ? 1 : norm2)
      );
    });
    result.score = totalScore;
  });
}
function transformMatches(result, data) {
  const matches = result.matches;
  data.matches = [];
  if (!isDefined(matches)) {
    return;
  }
  matches.forEach((match) => {
    if (!isDefined(match.indices) || !match.indices.length) {
      return;
    }
    const { indices, value } = match;
    let obj = {
      indices,
      value
    };
    if (match.key) {
      obj.key = match.key.src;
    }
    if (match.idx > -1) {
      obj.refIndex = match.idx;
    }
    data.matches.push(obj);
  });
}
function transformScore(result, data) {
  data.score = result.score;
}
function format(results, docs, {
  includeMatches = Config.includeMatches,
  includeScore = Config.includeScore
} = {}) {
  const transformers = [];
  if (includeMatches) transformers.push(transformMatches);
  if (includeScore) transformers.push(transformScore);
  return results.map((result) => {
    const { idx } = result;
    const data = {
      item: docs[idx],
      refIndex: idx
    };
    if (transformers.length) {
      transformers.forEach((transformer) => {
        transformer(result, data);
      });
    }
    return data;
  });
}
var Fuse = class {
  constructor(docs, options = {}, index) {
    this.options = { ...Config, ...options };
    if (this.options.useExtendedSearch && false) {
      throw new Error(EXTENDED_SEARCH_UNAVAILABLE);
    }
    this._keyStore = new KeyStore(this.options.keys);
    this.setCollection(docs, index);
  }
  setCollection(docs, index) {
    this._docs = docs;
    if (index && !(index instanceof FuseIndex)) {
      throw new Error(INCORRECT_INDEX_TYPE);
    }
    this._myIndex = index || createIndex(this.options.keys, this._docs, {
      getFn: this.options.getFn,
      fieldNormWeight: this.options.fieldNormWeight
    });
  }
  add(doc) {
    if (!isDefined(doc)) {
      return;
    }
    this._docs.push(doc);
    this._myIndex.add(doc);
  }
  remove(predicate = () => false) {
    const results = [];
    for (let i = 0, len = this._docs.length; i < len; i += 1) {
      const doc = this._docs[i];
      if (predicate(doc, i)) {
        this.removeAt(i);
        i -= 1;
        len -= 1;
        results.push(doc);
      }
    }
    return results;
  }
  removeAt(idx) {
    this._docs.splice(idx, 1);
    this._myIndex.removeAt(idx);
  }
  getIndex() {
    return this._myIndex;
  }
  search(query, { limit = -1 } = {}) {
    const {
      includeMatches,
      includeScore,
      shouldSort,
      sortFn,
      ignoreFieldNorm
    } = this.options;
    let results = isString(query) ? isString(this._docs[0]) ? this._searchStringList(query) : this._searchObjectList(query) : this._searchLogical(query);
    computeScore(results, { ignoreFieldNorm });
    if (shouldSort) {
      results.sort(sortFn);
    }
    if (isNumber(limit) && limit > -1) {
      results = results.slice(0, limit);
    }
    return format(results, this._docs, {
      includeMatches,
      includeScore
    });
  }
  _searchStringList(query) {
    const searcher = createSearcher(query, this.options);
    const { records } = this._myIndex;
    const results = [];
    records.forEach(({ v: text, i: idx, n: norm2 }) => {
      if (!isDefined(text)) {
        return;
      }
      const { isMatch, score, indices } = searcher.searchIn(text);
      if (isMatch) {
        results.push({
          item: text,
          idx,
          matches: [{ score, value: text, norm: norm2, indices }]
        });
      }
    });
    return results;
  }
  _searchLogical(query) {
    const expression = parse(query, this.options);
    const evaluate = (node, item, idx) => {
      if (!node.children) {
        const { keyId, searcher } = node;
        const matches = this._findMatches({
          key: this._keyStore.get(keyId),
          value: this._myIndex.getValueForItemAtKeyId(item, keyId),
          searcher
        });
        if (matches && matches.length) {
          return [
            {
              idx,
              item,
              matches
            }
          ];
        }
        return [];
      }
      const res = [];
      for (let i = 0, len = node.children.length; i < len; i += 1) {
        const child = node.children[i];
        const result = evaluate(child, item, idx);
        if (result.length) {
          res.push(...result);
        } else if (node.operator === LogicalOperator.AND) {
          return [];
        }
      }
      return res;
    };
    const records = this._myIndex.records;
    const resultMap = {};
    const results = [];
    records.forEach(({ $: item, i: idx }) => {
      if (isDefined(item)) {
        let expResults = evaluate(expression, item, idx);
        if (expResults.length) {
          if (!resultMap[idx]) {
            resultMap[idx] = { idx, item, matches: [] };
            results.push(resultMap[idx]);
          }
          expResults.forEach(({ matches }) => {
            resultMap[idx].matches.push(...matches);
          });
        }
      }
    });
    return results;
  }
  _searchObjectList(query) {
    const searcher = createSearcher(query, this.options);
    const { keys, records } = this._myIndex;
    const results = [];
    records.forEach(({ $: item, i: idx }) => {
      if (!isDefined(item)) {
        return;
      }
      let matches = [];
      keys.forEach((key, keyIndex) => {
        matches.push(
          ...this._findMatches({
            key,
            value: item[keyIndex],
            searcher
          })
        );
      });
      if (matches.length) {
        results.push({
          idx,
          item,
          matches
        });
      }
    });
    return results;
  }
  _findMatches({ key, value, searcher }) {
    if (!isDefined(value)) {
      return [];
    }
    let matches = [];
    if (isArray(value)) {
      value.forEach(({ v: text, i: idx, n: norm2 }) => {
        if (!isDefined(text)) {
          return;
        }
        const { isMatch, score, indices } = searcher.searchIn(text);
        if (isMatch) {
          matches.push({
            score,
            key,
            value: text,
            idx,
            norm: norm2,
            indices
          });
        }
      });
    } else {
      const { v: text, n: norm2 } = value;
      const { isMatch, score, indices } = searcher.searchIn(text);
      if (isMatch) {
        matches.push({ score, key, value: text, norm: norm2, indices });
      }
    }
    return matches;
  }
};
Fuse.version = "7.1.0";
Fuse.createIndex = createIndex;
Fuse.parseIndex = parseIndex;
Fuse.config = Config;
{
  Fuse.parseQuery = parse;
}
{
  register(ExtendedSearch);
}

// ../question_types/placeholder-photo-data-uri.js
var PLACEHOLDER_PHOTO_DATA_URI = "data:image/png;base64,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";

// ../question_types/person-photo-resolve.js
function isMockFormplayerHost() {
  if (typeof navigator === "undefined" || !navigator.userAgent) return true;
  const ua = navigator.userAgent.toLowerCase();
  return !(/wv|android/.test(ua) || /(android).*(version\/[0-9].*)?(mobile\s?safari).*/.test(ua));
}
function pickPersonPhotoFilename(person, portrait, standing) {
  return person.photo_filename || portrait && portrait.filename || standing && standing.filename || "";
}
function resolvePersonPhotoSrc(person, formType) {
  if (!person || typeof person !== "object") {
    return PLACEHOLDER_PHOTO_DATA_URI;
  }
  const portrait = person.photo && typeof person.photo === "object" ? person.photo : null;
  const standing = person.photo_standing && typeof person.photo_standing === "object" ? person.photo_standing : null;
  const uri = portrait && portrait.uri || standing && standing.uri || "";
  if (uri && (uri.indexOf("http:") === 0 || uri.indexOf("https:") === 0 || uri.indexOf("file:") === 0 || uri.indexOf("blob:") === 0 || uri.indexOf("content:") === 0)) {
    return uri;
  }
  if (uri && uri.indexOf("/data/") === 0) return "file://" + uri;
  const filename = pickPersonPhotoFilename(person, portrait, standing);
  const instanceId = person.photo_instance_id || person.observationId;
  if (!formType || !instanceId || !filename) {
    return PLACEHOLDER_PHOTO_DATA_URI;
  }
  const cleanId = String(instanceId).replaceAll(":", "_").replaceAll("-", "_");
  if (isMockFormplayerHost()) {
    return "/default/config/assets/dist/mock_instances/" + formType + "/instances/" + cleanId + "/" + filename;
  }
  return "/default/data/tables/" + formType + "/instances/" + cleanId + "/" + filename;
}
function personPhotoFilenameBasename(person) {
  if (!person || typeof person !== "object") return "";
  const portrait = person.photo && typeof person.photo === "object" ? person.photo : null;
  const standing = person.photo_standing && typeof person.photo_standing === "object" ? person.photo_standing : null;
  const raw = pickPersonPhotoFilename(person, portrait, standing);
  if (!raw) return "";
  const base = String(raw).replace(/\\/g, "/").split("/").pop() || "";
  if (!base || base === "." || base === ".." || base.indexOf("..") !== -1) return "";
  return base;
}

// src/data/canonicalVillages.js
var CANONICAL_VILLAGES = [
  { value: "kopria", label: "Kopria (Nyangatom)" },
  { value: "nakebe", label: "Nakeb\xE9 (Nyangatom)" },
  { value: "lorenkacho", label: "Lorenkacho/Karmemas (Nyangatom)" },
  { value: "chare", label: "Chare (Nyangatom)" },
  { value: "kuchuro", label: "Kuchuro (Kwegu)" },
  { value: "galgida", label: "Galgida (Kwegu)" },
  { value: "chalaga", label: "Chalaga (Kwegu)" },
  { value: "dus", label: "Dus (Kara)" },
  { value: "korcho", label: "Korcho (Kara)" },
  { value: "labuk", label: "Labuk(Kara)" },
  { value: "magalo", label: "Magalo (Hamar)" },
  { value: "dile_baino", label: "Dile baino (Hamar)" },
  { value: "bida", label: "Bida (Hamar)" },
  { value: "zelekata", label: "Zelekata (Hamar)" }
];

// ../question_types/select-person/renderer.entry.js
var {
  Box,
  Typography,
  TextField,
  Button,
  ToggleButton,
  ToggleButtonGroup,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Autocomplete,
  Chip,
  Stack,
  Card,
  CardContent,
  Avatar,
  IconButton,
  CircularProgress,
  Grid
} = MaterialUI;
var DEFAULT_FUSE_KEYS = ["names", "name_mother", "name_father"];
function getVillageFromData(data) {
  if (!data) return "";
  return data.village || data.hh_village_name || data.p_hh_res_validation || data.village_name || data.p_res_village || data.residence_village || data.hh_res_village || "";
}
function resolveCanonicalVillageSlug(raw) {
  if (raw == null || raw === "") return "";
  var t = String(raw).trim();
  if (!t) return "";
  for (var i = 0; i < CANONICAL_VILLAGES.length; i++) {
    var loc = CANONICAL_VILLAGES[i];
    if (loc.value === t) return loc.value;
    if (loc.label === t) return loc.value;
  }
  return t;
}
function readDataPath(data, dotPath) {
  if (!dotPath || data == null) return "";
  const keys = String(dotPath).split(".");
  let cur = data;
  for (let i = 0; i < keys.length; i++) {
    if (cur == null) return "";
    cur = cur[keys[i]];
  }
  if (cur == null || cur === void 0) return "";
  return String(cur);
}
async function resolveFormulusApi() {
  try {
    var gf = typeof getFormulus === "function" && getFormulus || typeof globalThis !== "undefined" && globalThis.getFormulus && typeof globalThis.getFormulus === "function" && globalThis.getFormulus || typeof window !== "undefined" && window.getFormulus && typeof window.getFormulus === "function" && window.getFormulus;
    if (gf) return await gf();
  } catch (e) {
    console.error("[select-person] getFormulus failed", e);
  }
  return null;
}
function enrichObservationPersonRow(merged, formType) {
  var portrait = merged.photo && typeof merged.photo === "object" ? merged.photo : null;
  var standing = merged.photo_standing && typeof merged.photo_standing === "object" ? merged.photo_standing : null;
  var filename = merged.photo_filename || portrait && portrait.filename || standing && standing.filename || "";
  if (filename) {
    merged.photo_filename = filename;
  }
  merged.photo_instance_id = merged.photo_instance_id || merged.observationId;
  merged.photo_source = merged.photo_source || formType;
  return merged;
}
function personDisplayName(person, labelFn) {
  if (typeof labelFn === "function") {
    var fromLabel = labelFn(person);
    if (fromLabel) return fromLabel;
  }
  return person.names || person.name || person.observationId || "";
}
function rendererAdateToStorageFormat(val) {
  if (val == null || val === "") return "";
  var raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.substring(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    var parts = raw.split("/");
    return parts[2] + "-" + parts[1] + "-" + parts[0];
  }
  var d = new Date(raw);
  if (isNaN(d.getTime())) return "";
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
}
function rendererAgeInYears(dob) {
  var iso = rendererAdateToStorageFormat(dob);
  if (!iso) return "";
  var parts = iso.split("-");
  var birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  var now = /* @__PURE__ */ new Date();
  var age = now.getFullYear() - birthDate.getFullYear();
  var m = now.getMonth() - birthDate.getMonth();
  if (m < 0 || m === 0 && now.getDate() < birthDate.getDate()) age--;
  return age >= 0 ? String(age) : "";
}
var CARD_PHOTO_W_MAX = 180;
var CARD_PHOTO_H = 240;
var CARD_FOOTER_H = 52;
function PersonObservationCardGrid(props) {
  var displayedOptions = props.displayedOptions;
  var selectedId = props.selectedObservationId;
  var enabled = props.enabled;
  var showPhoto = props.showPhoto;
  var formType = props.formType;
  var rowLabelFn = props.rowLabel;
  var onSelect = props.onSelect;
  var attachmentUriByFilename = props.attachmentUriByFilename || null;
  return React.createElement(
    Box,
    {
      sx: {
        display: "grid",
        width: "100%",
        gap: 1,
        mb: 1,
        gridTemplateColumns: {
          xs: "repeat(2, minmax(0, 1fr))",
          sm: "repeat(4, minmax(0, 1fr))",
          md: "repeat(4, minmax(0, 1fr))"
        },
        "@media (min-width:900px) and (max-width:1366px) and (orientation: landscape)": {
          gridTemplateColumns: "repeat(6, minmax(0, 1fr))"
        }
      }
    },
    displayedOptions.map(function(person) {
      var isSel = person.observationId === selectedId;
      var displayName = personDisplayName(person, rowLabelFn);
      var dobStr = person.dob != null ? String(person.dob) : "";
      var baseFn = personPhotoFilenameBasename(person);
      var bridged = attachmentUriByFilename && baseFn ? attachmentUriByFilename[baseFn] : null;
      var photoSrc = bridged || (showPhoto ? resolvePersonPhotoSrc(person, formType) : PLACEHOLDER_PHOTO_DATA_URI);
      var photoAreaChildren = [
        React.createElement("img", {
          key: "_img",
          src: photoSrc,
          alt: displayName,
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "top",
            display: "block"
          },
          onError: function(e) {
            if (e.currentTarget.src !== PLACEHOLDER_PHOTO_DATA_URI) {
              e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
            }
          }
        })
      ];
      var footerMeta = [];
      if (person.clan && String(person.clan).length > 2) {
        footerMeta.push(React.createElement("span", { key: "cl", style: { color: "#aaa" } }, person.clan));
      }
      if (person.is_deceased) {
        footerMeta.push(React.createElement("span", { key: "dc", style: { color: "#f44336" } }, " \u271D"));
      } else if (dobStr.length) {
        footerMeta.push(React.createElement("i", { key: "age" }, " ", rendererAgeInYears(person.dob)));
      }
      footerMeta.push(
        person.sex === "female" ? React.createElement("span", { key: "sx", style: { color: "#f44336", marginLeft: "2px" } }, "\u2640") : React.createElement("span", { key: "sx", style: { color: "#29b6f6", marginLeft: "2px" } }, "\u2642")
      );
      return React.createElement(
        Box,
        {
          key: person.observationId,
          sx: {
            minWidth: 0,
            width: "100%",
            maxWidth: CARD_PHOTO_W_MAX + "px",
            justifySelf: "center",
            "@media (min-width:600px) and (max-width:1024px) and (orientation: portrait)": {
              maxWidth: "100%",
              justifySelf: "stretch"
            },
            "@media (min-width:900px) and (max-width:1366px) and (orientation: landscape)": {
              maxWidth: "100%",
              justifySelf: "stretch"
            }
          }
        },
        React.createElement(
          Card,
          {
            sx: {
              width: "100%",
              maxWidth: "100%",
              boxSizing: "border-box",
              borderRadius: "6px",
              cursor: enabled ? "pointer" : "default",
              opacity: enabled ? 1 : 0.65,
              transition: "all 0.15s",
              border: "2px solid",
              borderColor: isSel ? "primary.main" : "grey.300",
              overflow: "hidden",
              "&:hover": enabled ? { boxShadow: 3 } : {}
            },
            onClick: function() {
              if (enabled) onSelect(person.observationId);
            }
          },
          React.createElement(
            CardContent,
            { sx: { padding: "0 !important", "&:last-child": { pb: 0 } } },
            React.createElement(
              "div",
              {
                style: {
                  position: "relative",
                  width: "100%",
                  height: CARD_PHOTO_H + "px",
                  backgroundColor: "#e0e0e0",
                  overflow: "hidden"
                }
              },
              photoAreaChildren,
              React.createElement(
                "div",
                {
                  style: {
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: "#222",
                    color: "#fff",
                    fontSize: "11px",
                    fontWeight: "bold",
                    padding: "4px 6px",
                    overflow: "hidden",
                    minHeight: CARD_FOOTER_H + "px",
                    boxSizing: "border-box"
                  }
                },
                React.createElement(
                  "div",
                  {
                    style: {
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      width: "100%",
                      lineHeight: 1.2
                    }
                  },
                  displayName || "\xA0"
                ),
                React.createElement(
                  "div",
                  {
                    style: {
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      width: "100%",
                      lineHeight: 1.2,
                      marginTop: "1px"
                    }
                  },
                  footerMeta
                )
              )
            )
          )
        )
      );
    })
  );
}
async function fetchPersonRows(api, formType) {
  if (!api || !api.getObservations) return [];
  var observations = await api.getObservations(formType);
  var rows = observations.filter(function(obs) {
    return !obs.deleted && !obs.isDraft;
  }).sort(function(a, b) {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  }).map(function(obs) {
    var merged = Object.assign({}, obs.data, {
      observationId: obs.observationId,
      createdAt: obs.createdAt,
      updatedAt: obs.updatedAt,
      village: getVillageFromData(obs.data)
    });
    return enrichObservationPersonRow(merged, formType);
  });
  return rows;
}
function buildPersonFuse(FuseCtor, corpus, searchKeys) {
  if (!FuseCtor || !corpus || !corpus.length) return null;
  var keys = Array.isArray(searchKeys) && searchKeys.length ? searchKeys : DEFAULT_FUSE_KEYS;
  return new FuseCtor(corpus, {
    includeScore: true,
    keys,
    distance: 100
  });
}
function SexIcon(props) {
  var sex = props.sex;
  var iconStyle = { fontSize: "18px", fontWeight: "bold", marginLeft: "4px" };
  if (sex === "female") {
    return React.createElement("span", { style: Object.assign({}, iconStyle, { color: "#d32f2f" }) }, "\u2640");
  }
  return React.createElement("span", { style: Object.assign({}, iconStyle, { color: "#1976d2" }) }, "\u2642");
}
function SearchOutlineIcon(props) {
  var color = props.color || "currentColor";
  var size = props.size || 18;
  return React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      xmlns: "http://www.w3.org/2000/svg",
      "aria-hidden": "true"
    },
    React.createElement("circle", {
      cx: "11",
      cy: "11",
      r: "7",
      stroke: color,
      strokeWidth: "1.8"
    }),
    React.createElement("path", {
      d: "M20 20L16.5 16.5",
      stroke: color,
      strokeWidth: "1.8",
      strokeLinecap: "round"
    })
  );
}
function FemaleOutlineIcon(props) {
  var color = props.color || "currentColor";
  var size = props.size || 18;
  return React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      xmlns: "http://www.w3.org/2000/svg",
      "aria-hidden": "true"
    },
    React.createElement("circle", {
      cx: "12",
      cy: "8",
      r: "4.5",
      stroke: color,
      strokeWidth: "1.8"
    }),
    React.createElement("path", {
      d: "M12 12.5V21",
      stroke: color,
      strokeWidth: "1.8",
      strokeLinecap: "round"
    }),
    React.createElement("path", {
      d: "M8.5 17.5H15.5",
      stroke: color,
      strokeWidth: "1.8",
      strokeLinecap: "round"
    })
  );
}
function MaleOutlineIcon(props) {
  var color = props.color || "currentColor";
  var size = props.size || 18;
  return React.createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      xmlns: "http://www.w3.org/2000/svg",
      "aria-hidden": "true"
    },
    React.createElement("circle", {
      cx: "9",
      cy: "15",
      r: "4.5",
      stroke: color,
      strokeWidth: "1.8"
    }),
    React.createElement("path", {
      d: "M13 11L20 4",
      stroke: color,
      strokeWidth: "1.8",
      strokeLinecap: "round"
    }),
    React.createElement("path", {
      d: "M15 4H20V9",
      stroke: color,
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })
  );
}
function SelectPersonRenderer(props) {
  var value = props.value;
  var config = props.config || {};
  var onChange = props.onChange;
  var validation = props.validation;
  var enabled = props.enabled;
  var label = props.label;
  var description = props.description;
  var jsonFormsContext = props.jsonFormsContext;
  var isStatic = Array.isArray(config.people) && config.people.length > 0;
  if (isStatic) {
    return React.createElement(SelectPersonStaticMode, {
      value,
      config,
      onChange,
      validation,
      enabled,
      label,
      description
    });
  }
  return React.createElement(SelectPersonObservationMode, {
    value,
    config,
    onChange,
    validation,
    enabled,
    label,
    description,
    jsonFormsContext
  });
}
function SelectPersonStaticMode(props) {
  var value = props.value;
  var config = props.config || {};
  var onChange = props.onChange;
  var validation = props.validation;
  var enabled = props.enabled;
  var label = props.label;
  var description = props.description;
  var people = config.people;
  var showSearch = config.showSearch !== false;
  var showPhoto = config.showPhoto === true;
  var selectedPersonId = value || null;
  var selectedPerson = people.find(function(p) {
    return p.id === selectedPersonId;
  });
  var searchQueryState = React.useState("");
  var searchQuery = searchQueryState[0];
  var setSearchQuery = searchQueryState[1];
  var openState = React.useState(false);
  var open = openState[0];
  var setOpen = openState[1];
  var filteredPeople = React.useMemo(
    function() {
      if (!searchQuery) return people;
      var query = searchQuery.toLowerCase();
      return people.filter(function(p) {
        return p.name && p.name.toLowerCase().indexOf(query) !== -1 || p.clan && p.clan.toLowerCase().indexOf(query) !== -1 || p.id && String(p.id).toLowerCase().indexOf(query) !== -1;
      });
    },
    [people, searchQuery]
  );
  function handleSelect(personId) {
    onChange(personId);
    setOpen(false);
    setSearchQuery("");
  }
  function handleClear() {
    onChange("");
    setSearchQuery("");
  }
  function PersonAvatar(personProps) {
    var person = personProps.person;
    if (showPhoto) {
      var srcDemo = person.photo_filename || PLACEHOLDER_PHOTO_DATA_URI;
      return React.createElement(Avatar, {
        src: srcDemo,
        alt: person.name,
        sx: { width: 40, height: 40 },
        imgProps: {
          onError: function(e) {
            e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
          }
        }
      });
    }
    return React.createElement(Avatar, {
      src: PLACEHOLDER_PHOTO_DATA_URI,
      alt: person.name || "",
      sx: { width: 40, height: 40 },
      imgProps: {
        onError: function(e) {
          e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
        }
      }
    });
  }
  function SelectedPersonDisplay() {
    if (!selectedPerson) return null;
    return React.createElement(
      Card,
      {
        sx: {
          mt: 2,
          mb: 2,
          border: "1px solid",
          borderColor: "primary.main",
          backgroundColor: "primary.light"
        }
      },
      React.createElement(
        CardContent,
        {
          sx: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            p: 2
          }
        },
        React.createElement(
          Box,
          { sx: { display: "flex", alignItems: "center", gap: 2, flex: 1 } },
          React.createElement(PersonAvatar, { person: selectedPerson }),
          React.createElement(
            Box,
            { sx: { flex: 1 } },
            React.createElement(Typography, { variant: "body1", fontWeight: "bold" }, selectedPerson.name),
            React.createElement(
              Stack,
              { direction: "row", spacing: 1, alignItems: "center", sx: { mt: 0.5 } },
              selectedPerson.clan && React.createElement(Chip, { label: selectedPerson.clan, size: "small", variant: "outlined" }),
              React.createElement(SexIcon, { sex: selectedPerson.sex }),
              selectedPerson.age && React.createElement(
                Typography,
                { variant: "caption", color: "text.secondary" },
                "Age: " + selectedPerson.age
              )
            )
          )
        ),
        enabled && React.createElement(
          IconButton,
          {
            onClick: handleClear,
            size: "small",
            sx: { color: "error.main" },
            title: "Clear selection"
          },
          React.createElement("span", { style: { fontSize: "20px" } }, "\u2715")
        )
      )
    );
  }
  if (!showSearch) {
    return React.createElement(
      Box,
      { sx: { width: "100%", mb: 2 } },
      React.createElement(
        FormControl,
        {
          fullWidth: true,
          error: validation && validation.error,
          disabled: !enabled
        },
        React.createElement(InputLabel, null, label || "Select Person"),
        React.createElement(
          Select,
          {
            value: selectedPersonId || "",
            onChange: function(e) {
              handleSelect(e.target.value);
            },
            label: label || "Select Person"
          },
          React.createElement(MenuItem, { value: "" }, React.createElement("em", null, "None")),
          people.map(function(person) {
            return React.createElement(
              MenuItem,
              { key: person.id, value: person.id },
              React.createElement(
                Box,
                { sx: { display: "flex", alignItems: "center", gap: 1 } },
                React.createElement(PersonAvatar, { person }),
                React.createElement(Typography, { variant: "body1" }, person.name),
                React.createElement(SexIcon, { sex: person.sex })
              )
            );
          })
        ),
        validation && validation.error && React.createElement(
          Typography,
          { variant: "caption", color: "error", sx: { mt: 0.5 } },
          validation.message
        )
      ),
      React.createElement(SelectedPersonDisplay)
    );
  }
  return React.createElement(
    Box,
    { sx: { width: "100%", mb: 2 } },
    description && React.createElement(
      Typography,
      { variant: "caption", color: "text.secondary", sx: { mb: 1, display: "block" } },
      description
    ),
    React.createElement(Autocomplete, {
      open,
      onOpen: function() {
        setOpen(true);
      },
      onClose: function() {
        setOpen(false);
      },
      disabled: !enabled,
      options: filteredPeople,
      // Options are already filtered in useMemo; skip Autocomplete substring filter
      filterOptions: function(options) {
        return options;
      },
      getOptionLabel: function(option) {
        return option && (option.name || option.id) || "";
      },
      value: selectedPerson || null,
      onChange: function(event, newValue) {
        if (newValue) handleSelect(newValue.id);
        else handleClear();
      },
      inputValue: searchQuery,
      onInputChange: function(event, newInputValue) {
        setSearchQuery(newInputValue);
      },
      renderInput: function(params) {
        return React.createElement(TextField, Object.assign({}, params, {
          error: validation && validation.error,
          helperText: validation && validation.error ? validation.message : void 0,
          placeholder: "Search for a person...",
          variant: "outlined",
          fullWidth: true
        }));
      },
      renderOption: function(optProps, option) {
        return React.createElement(
          "li",
          Object.assign({}, optProps, { key: option.id }),
          React.createElement(
            Box,
            {
              sx: {
                display: "flex",
                alignItems: "center",
                gap: 2,
                width: "100%",
                py: 1
              }
            },
            React.createElement(PersonAvatar, { person: option }),
            React.createElement(
              Box,
              { sx: { flex: 1 } },
              React.createElement(Typography, { variant: "body1" }, option.name),
              React.createElement(
                Stack,
                { direction: "row", spacing: 1, alignItems: "center", sx: { mt: 0.5 } },
                option.clan && React.createElement(Chip, { label: option.clan, size: "small", variant: "outlined" }),
                React.createElement(SexIcon, { sex: option.sex }),
                option.age && React.createElement(
                  Typography,
                  { variant: "caption", color: "text.secondary" },
                  "Age: " + option.age
                )
              )
            )
          )
        );
      },
      noOptionsText: "No people found",
      sx: { mb: 2 }
    }),
    React.createElement(SelectedPersonDisplay)
  );
}
function SelectPersonObservationMode(props) {
  var value = props.value;
  var config = props.config || {};
  var onChange = props.onChange;
  var validation = props.validation;
  var enabled = props.enabled;
  var label = props.label;
  var jsonFormsContext = props.jsonFormsContext;
  var formType = config.formType || "hh_person";
  var villageField = config.villageField;
  var filterSex = config.filterSex || "";
  var showSearch = config.showSearch !== false;
  var showPhoto = config.showPhoto === true;
  var searchKeys = config.searchKeys;
  var formData = jsonFormsContext && jsonFormsContext.core && jsonFormsContext.core.data ? jsonFormsContext.core.data : {};
  var villageResolved = villageField ? readDataPath(formData, villageField) : "";
  var selectedVillageState = React.useState(villageResolved || "");
  var selectedVillage = selectedVillageState[0];
  var setSelectedVillage = selectedVillageState[1];
  var selectedSexState = React.useState(filterSex || "");
  var selectedSex = selectedSexState[0];
  var setSelectedSex = selectedSexState[1];
  var corpusState = React.useState([]);
  var corpus = corpusState[0];
  var setCorpus = corpusState[1];
  var fuseState = React.useState(null);
  var personFuse = fuseState[0];
  var setPersonFuse = fuseState[1];
  var loadingState = React.useState(false);
  var loading = loadingState[0];
  var setLoading = loadingState[1];
  var loadErrorState = React.useState(null);
  var loadError = loadErrorState[0];
  var setLoadError = loadErrorState[1];
  var searchQueryState = React.useState("");
  var searchQuery = searchQueryState[0];
  var setSearchQuery = searchQueryState[1];
  var activeQueryState = React.useState("");
  var activeQuery = activeQueryState[0];
  var setActiveQuery = activeQueryState[1];
  var attachmentUriState = React.useState({});
  var attachmentUriByFilename = attachmentUriState[0];
  var setAttachmentUriByFilename = attachmentUriState[1];
  var searchKeysKey = Array.isArray(searchKeys) ? searchKeys.join("\0") : "";
  React.useEffect(
    function() {
      var cancelled = false;
      if (!corpus.length) {
        setAttachmentUriByFilename({});
        return;
      }
      resolveFormulusApi().then(function(api) {
        if (cancelled) return;
        if (!api || typeof api.getAttachmentUri !== "function") {
          setAttachmentUriByFilename({});
          return;
        }
        var seen = {};
        var names = [];
        corpus.forEach(function(row) {
          var b = personPhotoFilenameBasename(row);
          if (b && !seen[b]) {
            seen[b] = true;
            names.push(b);
          }
        });
        if (!names.length) {
          setAttachmentUriByFilename({});
          return;
        }
        return Promise.all(
          names.map(function(n) {
            return api.getAttachmentUri(n).then(function(url) {
              return { n, url };
            }).catch(function() {
              return { n, url: null };
            });
          })
        ).then(function(pairs) {
          if (cancelled) return;
          var map = {};
          pairs.forEach(function(p) {
            if (p && p.url) map[p.n] = p.url;
          });
          setAttachmentUriByFilename(map);
        });
      });
      return function() {
        cancelled = true;
      };
    },
    [corpus]
  );
  React.useEffect(
    function() {
      var cancelled = false;
      setLoading(true);
      setLoadError(null);
      resolveFormulusApi().then(function(api) {
        if (!api) {
          if (!cancelled) {
            setLoadError("Formulus API not available");
            setCorpus([]);
            setPersonFuse(null);
            setLoading(false);
          }
          return;
        }
        return fetchPersonRows(api, formType).then(function(rows) {
          if (cancelled) return;
          setCorpus(rows);
          setPersonFuse(buildPersonFuse(Fuse, rows, searchKeys));
          setLoading(false);
        });
      });
      return function() {
        cancelled = true;
      };
    },
    [formType, searchKeysKey]
  );
  React.useEffect(
    function() {
      if (!selectedVillage && villageResolved) {
        setSelectedVillage(resolveCanonicalVillageSlug(villageResolved));
      }
    },
    [villageResolved]
  );
  var filteredCorpus = React.useMemo(
    function() {
      var out = corpus;
      if (selectedVillage) {
        out = out.filter(function(r) {
          var rowV = r && (r.village || getVillageFromData(r)) || "";
          return resolveCanonicalVillageSlug(String(rowV).trim()) === selectedVillage;
        });
      }
      if (selectedSex) {
        out = out.filter(function(r) {
          return r.sex === selectedSex;
        });
      }
      return out;
    },
    [corpus, selectedVillage, selectedSex]
  );
  var visibleFuse = React.useMemo(
    function() {
      return buildPersonFuse(Fuse, filteredCorpus, searchKeys);
    },
    [filteredCorpus, searchKeysKey]
  );
  var activeVillageSlugs = React.useMemo(
    function() {
      var set = {};
      for (var i = 0; i < corpus.length; i++) {
        var row = corpus[i];
        var v = row && (row.village || getVillageFromData(row)) || "";
        v = resolveCanonicalVillageSlug(String(v).trim());
        if (v) set[v] = true;
      }
      return set;
    },
    [corpus]
  );
  var selectedRow = React.useMemo(
    function() {
      if (!value || !filteredCorpus || !filteredCorpus.length) return null;
      for (var i = 0; i < filteredCorpus.length; i++) {
        if (filteredCorpus[i].observationId === value) return filteredCorpus[i];
      }
      return null;
    },
    [value, filteredCorpus]
  );
  function rowLabel(row) {
    return row.names || row.name || row.observationId || "";
  }
  function PersonAvatarObs(personProps) {
    var person = personProps.person;
    if (showPhoto) {
      var bn = personPhotoFilenameBasename(person);
      var bridgedAv = attachmentUriByFilename && bn ? attachmentUriByFilename[bn] : null;
      var srcAv = bridgedAv || resolvePersonPhotoSrc(person, formType);
      return React.createElement(Avatar, {
        src: srcAv,
        alt: rowLabel(person),
        sx: { width: 40, height: 40 },
        imgProps: {
          onError: function(e) {
            if (e.currentTarget.src !== PLACEHOLDER_PHOTO_DATA_URI) {
              e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
            }
          }
        }
      });
    }
    return React.createElement(Avatar, {
      src: PLACEHOLDER_PHOTO_DATA_URI,
      alt: rowLabel(person),
      sx: { width: 40, height: 40 },
      imgProps: {
        onError: function(e) {
          e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
        }
      }
    });
  }
  var displayedOptions = React.useMemo(
    function() {
      if (!filteredCorpus.length) return [];
      var q = (activeQuery || "").trim();
      if (!q) return [];
      if (visibleFuse) {
        return visibleFuse.search(q).map(function(r) {
          return r.item;
        });
      }
      var lower = q.toLowerCase();
      return filteredCorpus.filter(function(r) {
        return r.names && r.names.toLowerCase().indexOf(lower) !== -1 || r.name_mother && r.name_mother.toLowerCase().indexOf(lower) !== -1 || r.name_father && r.name_father.toLowerCase().indexOf(lower) !== -1;
      });
    },
    [filteredCorpus, activeQuery, visibleFuse]
  );
  function handleSelectObservation(observationId) {
    onChange(observationId ? observationId : "");
    setSearchQuery(activeQuery || "");
  }
  function handleClear() {
    onChange("");
    setSearchQuery("");
    setActiveQuery("");
  }
  function runSearch() {
    setActiveQuery((searchQuery || "").trim());
  }
  function SelectionNameBar() {
    var nameText = selectedRow ? rowLabel(selectedRow) : "";
    return React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "#b2dfdb",
          borderRadius: "6px",
          padding: "8px 14px",
          marginBottom: "10px",
          minHeight: "40px",
          boxSizing: "border-box"
        }
      },
      React.createElement(
        "span",
        { style: { fontWeight: "bold", fontSize: "14px", color: "#222" } },
        "Name: " + nameText
      ),
      enabled && React.createElement(
        "button",
        {
          type: "button",
          onClick: handleClear,
          style: {
            border: "1px solid #999",
            borderRadius: "4px",
            backgroundColor: "#fff",
            padding: "4px 14px",
            fontSize: "13px",
            cursor: "pointer",
            fontWeight: "bold",
            color: "#333"
          }
        },
        "Clear"
      )
    );
  }
  if (loading && !corpus.length) {
    return React.createElement(
      Box,
      { sx: { display: "flex", alignItems: "center", gap: 1, py: 2 } },
      React.createElement(CircularProgress, { size: 24 }),
      React.createElement(Typography, { variant: "body2" }, "Loading people\u2026")
    );
  }
  if (loadError && !corpus.length) {
    return React.createElement(
      Box,
      { sx: { mb: 2 } },
      React.createElement(Typography, { variant: "subtitle2", color: "error" }, loadError)
    );
  }
  if (!showSearch) {
    return React.createElement(
      Box,
      { sx: { width: "100%", mb: 2 } },
      React.createElement(
        FormControl,
        {
          fullWidth: true,
          error: validation && validation.error,
          disabled: !enabled || loading
        },
        React.createElement(InputLabel, null, label || "Select Person"),
        React.createElement(
          Select,
          {
            value: value || "",
            onChange: function(e) {
              handleSelectObservation(e.target.value || "");
            },
            label: label || "Select Person"
          },
          React.createElement(MenuItem, { value: "" }, React.createElement("em", null, "None")),
          corpus.map(function(row) {
            return React.createElement(
              MenuItem,
              { key: row.observationId, value: row.observationId },
              React.createElement(
                Box,
                { sx: { display: "flex", alignItems: "center", gap: 1 } },
                React.createElement(PersonAvatarObs, { person: row }),
                React.createElement(Typography, { variant: "body1" }, rowLabel(row)),
                React.createElement(SexIcon, { sex: row.sex })
              )
            );
          })
        ),
        validation && validation.error && React.createElement(
          Typography,
          { variant: "caption", color: "error", sx: { mt: 0.5 } },
          validation.message
        )
      ),
      React.createElement(SelectionNameBar)
    );
  }
  var theme = MaterialUI.useTheme ? MaterialUI.useTheme() : null;
  var filterRowControlHeight = 56;
  var sexToggleValue = selectedSex === "female" || selectedSex === "male" ? selectedSex : null;
  function handleSexToggle(_e, next) {
    if (next === null) {
      setSelectedSex("");
    } else {
      setSelectedSex(next);
    }
  }
  return React.createElement(
    Box,
    { sx: { width: "100%", mb: 2, overflow: "visible" } },
    React.createElement(SelectionNameBar),
    React.createElement(
      Box,
      {
        sx: {
          display: "flex",
          flexWrap: "wrap",
          alignItems: "stretch",
          gap: 1.5,
          width: "100%",
          mb: 1.5,
          overflow: "visible"
        }
      },
      React.createElement(
        Box,
        { sx: { flex: "2 1 220px", minWidth: 200 } },
        React.createElement(TextField, {
          id: "select-person-search",
          label: "Search by Person Name",
          variant: "outlined",
          size: "medium",
          value: searchQuery,
          fullWidth: true,
          disabled: !enabled || loading,
          onChange: function(e) {
            setSearchQuery(e.target.value);
          },
          onKeyDown: function(e) {
            if (e.key === "Enter") runSearch();
          },
          sx: {
            "& .MuiOutlinedInput-root": {
              height: filterRowControlHeight,
              borderRadius: 1,
              alignItems: "center"
            }
          }
        })
      ),
      React.createElement(
        Box,
        { sx: { display: "flex", alignItems: "stretch", flexShrink: 0 } },
        React.createElement(
          ToggleButtonGroup,
          {
            exclusive: true,
            value: sexToggleValue,
            onChange: handleSexToggle,
            size: "medium",
            disabled: !enabled || loading,
            "aria-label": "Filter by sex",
            sx: {
              height: filterRowControlHeight,
              "& .MuiToggleButtonGroup-grouped": {
                margin: 0,
                "&:not(:first-of-type)": {
                  borderLeft: "1px solid",
                  borderLeftColor: "divider",
                  marginLeft: 0
                }
              },
              "& .MuiToggleButton-root": {
                px: 2,
                py: 0,
                height: filterRowControlHeight,
                minWidth: 48,
                color: "text.secondary",
                "&.Mui-selected": {
                  color: "primary.main",
                  backgroundColor: "action.selected"
                }
              },
              "& .MuiToggleButton-root:first-of-type": {
                borderTopRightRadius: 0,
                borderBottomRightRadius: 0,
                borderTopLeftRadius: function(t) {
                  return t.shape.borderRadius;
                },
                borderBottomLeftRadius: function(t) {
                  return t.shape.borderRadius;
                },
                borderRight: "none",
                "&.Mui-selected": {
                  borderRight: "none"
                }
              },
              "& .MuiToggleButton-root:last-of-type": {
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
                borderTopRightRadius: function(t) {
                  return t.shape.borderRadius;
                },
                borderBottomRightRadius: function(t) {
                  return t.shape.borderRadius;
                }
              }
            }
          },
          React.createElement(
            ToggleButton,
            { value: "female", "aria-label": "female" },
            React.createElement(FemaleOutlineIcon, { size: 20, color: "currentColor" })
          ),
          React.createElement(
            ToggleButton,
            { value: "male", "aria-label": "male" },
            React.createElement(MaleOutlineIcon, { size: 20, color: "currentColor" })
          )
        )
      ),
      React.createElement(
        Box,
        {
          sx: {
            flex: "1 1 200px",
            minWidth: 180,
            display: "flex",
            alignItems: "stretch"
          }
        },
        React.createElement(
          TextField,
          {
            select: true,
            label: "Village",
            InputLabelProps: { shrink: true },
            value: selectedVillage,
            disabled: !enabled || loading,
            onChange: function(e) {
              setSelectedVillage(e.target.value);
            },
            SelectProps: {
              native: true,
              displayEmpty: true
            },
            fullWidth: true,
            size: "medium",
            sx: {
              "& .MuiOutlinedInput-root": {
                height: filterRowControlHeight,
                borderRadius: 1,
                alignItems: "center"
              }
            }
          },
          React.createElement("option", { value: "" }, "All villages"),
          CANONICAL_VILLAGES.map(function(loc) {
            var slug = loc.value;
            var isActive = !!activeVillageSlugs[slug];
            return React.createElement(
              "option",
              {
                key: slug,
                value: slug,
                style: isActive ? { fontWeight: "bold" } : void 0
              },
              loc.label
            );
          })
        )
      ),
      React.createElement(
        Box,
        { sx: { display: "flex", alignItems: "stretch", flexShrink: 0 } },
        React.createElement(
          Button,
          {
            variant: "outlined",
            size: "medium",
            sx: {
              minWidth: filterRowControlHeight,
              width: filterRowControlHeight,
              height: filterRowControlHeight,
              p: 0,
              borderRadius: 1
            },
            onClick: runSearch,
            disabled: !enabled || loading || !(searchQuery || "").trim(),
            "aria-label": "Search"
          },
          React.createElement(SearchOutlineIcon, {
            size: 18,
            color: theme && theme.palette && theme.palette.text.secondary || "currentColor"
          })
        )
      )
    ),
    displayedOptions.length === 0 ? !activeQuery ? null : React.createElement(
      Typography,
      { variant: "body2", color: "text.secondary", sx: { py: 2, textAlign: "center" } },
      filteredCorpus.length ? "No people match your search." : "No people loaded for this filter."
    ) : React.createElement(PersonObservationCardGrid, {
      displayedOptions,
      selectedObservationId: value || null,
      enabled: enabled && !loading,
      showPhoto,
      formType,
      rowLabel,
      onSelect: handleSelectObservation,
      attachmentUriByFilename
    })
  );
}
module.exports = {
  default: SelectPersonRenderer
};
