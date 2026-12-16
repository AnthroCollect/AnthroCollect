import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../utils/anthroData.js', () => ({
  anthroData: {
    getPersons: vi.fn(),
  },
}));

import { anthroData } from '../../utils/anthroData.js';
import {
  corpusSignature,
  invalidateSelectPersonCorpusCache,
  refreshSelectPersonSearch,
  searchPersonsWithFuse,
} from './selectPersonCorpusService.js';

const mockApi = {};

function personRow(overrides) {
  return Object.assign(
    {
      observationId: 'o1',
      names: 'Ada Lovelace',
      name_mother: 'Anne',
      name_father: 'Byron',
      sex: 'female',
      village: 'V1',
      updatedAt: '2024-01-02T00:00:00.000Z',
    },
    overrides
  );
}

describe('corpusSignature', () => {
  it('returns 0: for empty', () => {
    expect(corpusSignature([])).toBe('0:');
    expect(corpusSignature(null)).toBe('0:');
  });

  it('combines length and max updatedAt ms', () => {
    const rows = [
      personRow({ updatedAt: '2024-01-01T00:00:00.000Z' }),
      personRow({ observationId: 'o2', updatedAt: '2024-06-01T00:00:00.000Z' }),
    ];
    expect(corpusSignature(rows)).toBe('2:' + new Date('2024-06-01T00:00:00.000Z').getTime());
  });
});

describe('refreshSelectPersonSearch', () => {
  beforeEach(() => {
    invalidateSelectPersonCorpusCache();
    vi.mocked(anthroData.getPersons).mockReset();
  });

  it('returns empty when no api', async () => {
    const a = await refreshSelectPersonSearch(null, { village: 'V1' });
    expect(a.corpus).toEqual([]);
    expect(a.fuse).toBeNull();
  });

  it('loads all persons when village is empty (same as forms)', async () => {
    vi.mocked(anthroData.getPersons).mockResolvedValue([personRow({ observationId: 'all1' })]);
    const { corpus, fuse, fromCache } = await refreshSelectPersonSearch(mockApi, {
      village: '',
      sex: '',
    });
    expect(anthroData.getPersons).toHaveBeenCalledWith(mockApi, '');
    expect(fromCache).toBe(false);
    expect(corpus).toHaveLength(1);
    expect(fuse).toBeTruthy();
  });

  it('builds corpus and Fuse from getPersons', async () => {
    vi.mocked(anthroData.getPersons).mockResolvedValue([
      personRow({ names: 'Zara Test', observationId: 'a' }),
      personRow({ names: 'Beta Other', observationId: 'b' }),
    ]);
    const { corpus, fuse, fromCache } = await refreshSelectPersonSearch(mockApi, {
      village: 'V1',
      sex: '',
    });
    expect(fromCache).toBe(false);
    expect(corpus).toHaveLength(2);
    expect(fuse).toBeTruthy();
    const hits = searchPersonsWithFuse(fuse, 'Zara');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].item.observationId).toBe('a');
  });

  it('filters by sex', async () => {
    vi.mocked(anthroData.getPersons).mockResolvedValue([
      personRow({ sex: 'male', observationId: 'm' }),
      personRow({ sex: 'female', observationId: 'f' }),
    ]);
    const { corpus } = await refreshSelectPersonSearch(mockApi, { village: 'V1', sex: 'female' });
    expect(corpus).toHaveLength(1);
    expect(corpus[0].observationId).toBe('f');
  });

  it('reuses Fuse when signature unchanged (cache hit)', async () => {
    vi.mocked(anthroData.getPersons).mockResolvedValue([personRow()]);
    const first = await refreshSelectPersonSearch(mockApi, { village: 'V1', sex: '' });
    const second = await refreshSelectPersonSearch(mockApi, { village: 'V1', sex: '' });
    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(second.fuse).toBe(first.fuse);
  });

  it('rebuilds when updatedAt changes', async () => {
    vi.mocked(anthroData.getPersons).mockResolvedValueOnce([personRow()]);
    const first = await refreshSelectPersonSearch(mockApi, { village: 'V1', sex: '' });
    vi.mocked(anthroData.getPersons).mockResolvedValueOnce([
      personRow({ updatedAt: '2025-01-01T00:00:00.000Z' }),
    ]);
    const second = await refreshSelectPersonSearch(mockApi, { village: 'V1', sex: '' });
    expect(second.fromCache).toBe(false);
    expect(second.fuse).not.toBe(first.fuse);
  });
});
