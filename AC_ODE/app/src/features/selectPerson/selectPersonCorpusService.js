import Fuse from 'fuse.js';
import { anthroData } from '../../utils/anthroData';
import { getDefaultPersonFuseOptions, SELECT_PERSON_FORM_TYPE } from './selectPersonConstants';

/**
 * @param {Array<{ updatedAt?: string }>} corpus
 * @returns {string}
 */
export function corpusSignature(corpus) {
  if (!corpus?.length) return '0:';
  let maxMs = 0;
  for (const row of corpus) {
    const t = row.updatedAt ? new Date(row.updatedAt).getTime() : 0;
    if (t > maxMs) maxMs = t;
  }
  return `${corpus.length}:${maxMs}`;
}

function cacheKey(village, sex, formType) {
  const v = village == null || String(village).trim() === '' ? '__all__' : String(village).trim();
  return `${formType}\0${v}\0${sex || ''}`;
}

const cache = {
  key: null,
  signature: null,
  corpus: null,
  fuse: null,
};

export function invalidateSelectPersonCorpusCache() {
  cache.key = null;
  cache.signature = null;
  cache.corpus = null;
  cache.fuse = null;
}

/**
 * Fetch persons for a village, optional sex filter, build Fuse index.
 * Skips rebuilding Fuse when corpus signature matches cached entry for the same key.
 *
 * @param {object | null | undefined} formulusApi - object with getObservations (Formulus API)
 * @param {{ village?: string, sex?: string, formType?: string, fuseOptions?: object }} opts
 * @returns {Promise<{ corpus: object[], fuse: InstanceType<typeof Fuse> | null, fromCache: boolean }>}
 */
export async function refreshSelectPersonSearch(formulusApi, opts) {
  const { village, sex = '', formType = SELECT_PERSON_FORM_TYPE, fuseOptions } = opts;

  if (!formulusApi) {
    return { corpus: [], fuse: null, fromCache: false };
  }

  const villageArg = village == null || String(village).trim() === '' ? '' : String(village).trim();
  const raw = await anthroData.getPersons(formulusApi, villageArg);
  let corpus = raw;
  if (sex) {
    corpus = corpus.filter((person) => person.sex === sex);
  }

  const key = cacheKey(village, sex, formType);
  const sig = corpusSignature(corpus);

  if (cache.key === key && cache.signature === sig && cache.fuse) {
    return { corpus: cache.corpus, fuse: cache.fuse, fromCache: true };
  }

  const options = getDefaultPersonFuseOptions(fuseOptions);
  const fuse = corpus.length ? new Fuse(corpus, options) : null;

  cache.key = key;
  cache.signature = sig;
  cache.corpus = corpus;
  cache.fuse = fuse;

  return { corpus, fuse, fromCache: false };
}

/**
 * @param {InstanceType<typeof Fuse> | null} fuse
 * @param {string} query
 */
export function searchPersonsWithFuse(fuse, query) {
  if (!fuse || query == null) return [];
  return fuse.search(String(query));
}
