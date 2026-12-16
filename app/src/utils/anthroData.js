/**
 * Simplified AnthroCollect Data Access
 *
 * Direct Formulus API interface for ODE integration
 * Replaces complex adapter system with simple, direct API calls
 */
import { LOCATIONS } from './locations';
import {
  byDataFieldEq,
  byHouseholdId,
  byObservationId,
  byPersonRefs,
  byHhVillageName,
  byPersonVillage,
  byPersonInVillage,
} from '../queries/observationQueryRegistry';
import { queryFormType } from '../queries/observationQueryClient';

const LOCATION_VALUE_BY_KEY = (() => {
  const out = new Map();
  LOCATIONS.forEach((loc) => {
    const value = String(loc.value || '').trim();
    const label = String(loc.label || '').trim();
    if (value) out.set(value.toLowerCase(), value);
    if (label) out.set(label.toLowerCase(), value);
  });
  return out;
})();

function normalizeVillage(value) {
  if (value == null) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  return LOCATION_VALUE_BY_KEY.get(trimmed.toLowerCase()) || trimmed;
}

function householdFemaleHoh(value) {
  return String(value?.hoh_female || value?.hh_hoh_female || '')
    .trim()
    .toLowerCase();
}

function householdMaleHoh(value) {
  return String(value?.hoh_male || value?.hh_hoh_male || '')
    .trim()
    .toLowerCase();
}

function compareHouseholdsByHoh(a, b) {
  const fa = householdFemaleHoh(a);
  const fb = householdFemaleHoh(b);
  if (fa !== fb) return fa.localeCompare(fb);
  return householdMaleHoh(a).localeCompare(householdMaleHoh(b));
}

async function queryActiveObservations(formulusApi, formType, filter, context) {
  return queryFormType(formulusApi, formType, {
    includeDeleted: false,
    isDraft: false,
    filter,
    context,
  });
}

/**
 * Map ODE/JSON Forms photo objects on hh_person into FormPhoto-friendly fields.
 * Portrait `photo` is preferred over `photo_standing`.
 */
function enrichHhPersonPhotoFields(row) {
  const portrait = row.photo && typeof row.photo === 'object' ? row.photo : null;
  const standing =
    row.photo_standing && typeof row.photo_standing === 'object' ? row.photo_standing : null;
  const filenameFromNested = portrait?.filename || standing?.filename;
  const photoFilename = row.photo_filename || filenameFromNested;
  if (!photoFilename) {
    return row;
  }
  return {
    ...row,
    // Canonical runtime field for attachment basenames.
    photo_filename: photoFilename,
    photo_instance_id: row.photo_instance_id || row.observationId,
    photo_source: row.photo_source || 'hh_person',
  };
}

/**
 * Derive an adate string from an integer age estimate.
 * Mirrors the omo formDef.json calculates section:
 *   "D:NS,M:NS,Y:" + (currentYear - ageEstimate)
 */
function dobFromAgeEstimate(ageEstimate) {
  if (ageEstimate == null) return null;
  const parsed = Number(ageEstimate);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const year = new Date().getFullYear() - parsed;
  return `D:NS,M:NS,Y:${year}`;
}

function sanitizeHhPersonFormData(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const out = { ...payload };
  const pickScalar = function () {
    for (let i = 0; i < arguments.length; i++) {
      const v = arguments[i];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  };
  out.hh_id = pickScalar(out.hh_id, out.household_id, out.householdId);
  {
    const hhNumPick = pickScalar(out.hh_number);
    out.hh_number = hhNumPick === '' ? null : hhNumPick;
  }
  const cleanHoh = function (v) {
    if (v === undefined || v === null) return '';
    const s = String(v).trim();
    if (s === '' || s.toUpperCase() === 'N/A') return '';
    return s;
  };
  out.hh_hoh_male = cleanHoh(out.hh_hoh_male);
  out.hh_hoh_female = cleanHoh(out.hh_hoh_female);

  // Derive dob / p_dob_min / p_dob_max from age estimates when not already set.
  // This replicates the omo formula-engine calculates that AnthroCollect's
  // JSON-Forms formplayer does not run automatically.
  if (!out.dob && out.p_age_participant_estimate != null) {
    out.dob = dobFromAgeEstimate(out.p_age_participant_estimate);
  }
  if (!out.p_dob_min && out.p_age_years_min != null) {
    out.p_dob_min = dobFromAgeEstimate(out.p_age_years_min);
  }
  if (!out.p_dob_max && out.p_age_years_max != null) {
    out.p_dob_max = dobFromAgeEstimate(out.p_age_years_max);
  }

  // Person screen / ranking uses `sex`; some rows only store `p_sex`.
  if (!out.sex && out.p_sex) {
    out.sex = out.p_sex;
  }

  return out;
}

function latestTimestampMs(row) {
  if (!row) return 0;
  const t = row.updatedAt || row.createdAt;
  const ms = t ? new Date(t).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
}

function sameScalar(a, b) {
  if (a === undefined || a === null || a === '') return false;
  if (b === undefined || b === null || b === '') return false;
  return String(a) === String(b);
}

function nonEmptyString(value) {
  if (value === undefined || value === null) return '';
  const str = String(value).trim();
  return str;
}

function personRefs(row) {
  const refs = [];
  const pid = nonEmptyString(row?.p_id);
  const oid = nonEmptyString(row?.observationId);
  if (pid) refs.push(pid);
  if (oid && oid !== pid) refs.push(oid);
  return refs;
}

function eventTimestampMs(obs) {
  const t = obs?.data?.obsdate || obs?.updatedAt || obs?.createdAt;
  const ms = t ? new Date(t).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
}

function buildLatestEventByPersonRef(moveinObs, moveoutObs, deathObs = []) {
  const latestEventByPersonRef = new Map();
  const recordLatestEvent = (personRef, event) => {
    if (!personRef) return;
    const prev = latestEventByPersonRef.get(personRef);
    if (!prev || event.ts >= prev.ts) {
      latestEventByPersonRef.set(personRef, event);
    }
  };

  moveinObs.forEach((obs) => {
    const personRef = nonEmptyString(obs.data?.p_id);
    recordLatestEvent(personRef, {
      type: 'movein',
      ts: eventTimestampMs(obs),
      hhId: obs.data?.hh_id,
      hhNumber: obs.data?.hh_number,
      eventDate: obs.data?.obsdate || obs.updatedAt || obs.createdAt || null,
    });
  });

  moveoutObs.forEach((obs) => {
    const personRef = nonEmptyString(obs.data?.p_id);
    recordLatestEvent(personRef, {
      type: 'moveout',
      ts: eventTimestampMs(obs),
      hhId: null,
      hhNumber: null,
      eventDate: obs.data?.obsdate || obs.updatedAt || obs.createdAt || null,
    });
  });

  deathObs.forEach((obs) => {
    const personRef = nonEmptyString(obs.data?.p_id);
    recordLatestEvent(personRef, {
      type: 'death',
      ts: eventTimestampMs(obs),
      hhId: null,
      hhNumber: null,
      eventDate: obs.data?.obsdate || obs.updatedAt || obs.createdAt || null,
    });
  });

  return latestEventByPersonRef;
}

function intersectsPersonRef(row, refsSet) {
  return personRefs(row).some((ref) => refsSet.has(ref));
}

function isActiveObservation(obs) {
  return Boolean(obs) && !obs.deleted && !obs.isDraft;
}

function isObservationFormType(obs, formType) {
  const normalized = String(obs?.form_type || obs?.formType || '').trim();
  return normalized === formType;
}

function mapHhPersonObservationToRow(obs) {
  return sanitizeHhPersonFormData(
    enrichHhPersonPhotoFields({
      observationId: obs.observationId,
      createdAt: obs.createdAt,
      updatedAt: obs.updatedAt,
      village: normalizeVillage(anthroData.getVillageFromData(obs.data)),
      ...(obs.data || {}),
    })
  );
}

function dedupePersonsByIdentity(rows) {
  const deduped = new Map();
  rows.forEach((person) => {
    const key = nonEmptyString(person?.observationId) || nonEmptyString(person?.p_id);
    if (key && !deduped.has(key)) {
      deduped.set(key, person);
    }
  });
  return [...deduped.values()];
}

async function classifyHouseholdPersonsFromVisits(formulusApi, visits, hhId) {
  if (!hhId) {
    return { activePersons: [], movedOutPersons: [] };
  }

  const allVisits = Array.isArray(visits) ? visits : [];
  const personObs = allVisits.filter(
    (obs) => isObservationFormType(obs, 'hh_person') && isActiveObservation(obs)
  );
  const moveinObs = allVisits.filter(
    (obs) => isObservationFormType(obs, 'de_p_movein') && isActiveObservation(obs)
  );
  const moveoutObs = allVisits.filter(
    (obs) => isObservationFormType(obs, 'de_p_moveout') && isActiveObservation(obs)
  );
  const deathObs = allVisits.filter(
    (obs) => isObservationFormType(obs, 'de_p_death') && isActiveObservation(obs)
  );
  const hhMatches = (row) => sameScalar(row?.hh_id, hhId);

  const personRows = personObs.map((obs) => mapHhPersonObservationToRow(obs));
  const latestEventByPersonRef = buildLatestEventByPersonRef(moveinObs, moveoutObs, deathObs);
  const residentRefSet = new Set();

  personRows.forEach((person) => {
    if (hhMatches(person)) {
      personRefs(person).forEach((ref) => residentRefSet.add(ref));
    }
  });

  moveinObs.forEach((obs) => {
    const data = obs?.data || {};
    if (!hhMatches(data)) return;
    const personRef = nonEmptyString(data.p_id);
    if (personRef) residentRefSet.add(personRef);
  });

  const activeResidentRefSet = new Set();
  const movedOutResidentRefSet = new Set();
  residentRefSet.forEach((ref) => {
    const latestEvent = latestEventByPersonRef.get(ref);
    if (latestEvent?.type === 'death') {
      movedOutResidentRefSet.add(ref);
      return;
    }
    if (latestEvent?.type === 'moveout') {
      movedOutResidentRefSet.add(ref);
      return;
    }
    if (latestEvent?.type === 'movein') {
      if (sameScalar(latestEvent.hhId, hhId)) {
        activeResidentRefSet.add(ref);
      } else {
        movedOutResidentRefSet.add(ref);
      }
      return;
    }
    activeResidentRefSet.add(ref);
  });

  const residentRefUnion = new Set([...activeResidentRefSet, ...movedOutResidentRefSet]);
  const knownRefs = new Set(personRows.flatMap((person) => personRefs(person)));
  const missingRefs = [...residentRefUnion].filter((ref) => !knownRefs.has(ref));

  let allPersonRows = [...personRows];
  if (missingRefs.length > 0 && formulusApi) {
    try {
      const fetchedObs = await queryActiveObservations(
        formulusApi,
        'hh_person',
        byPersonRefs(missingRefs),
        'household members by moved refs'
      );
      const fetchedPersonRows = fetchedObs
        .filter((obs) => isObservationFormType(obs, 'hh_person') && isActiveObservation(obs))
        .map((obs) => mapHhPersonObservationToRow(obs));
      allPersonRows = allPersonRows.concat(fetchedPersonRows);
    } catch (error) {
      console.error('Error fetching moved household person registrations:', error);
    }
  }

  const activePersons = dedupePersonsByIdentity(
    allPersonRows.filter((person) => intersectsPersonRef(person, activeResidentRefSet))
  );
  const movedOutPersons = dedupePersonsByIdentity(
    allPersonRows.filter((person) => intersectsPersonRef(person, movedOutResidentRefSet))
  ).map((person) => {
    const latestEvent = personRefs(person)
      .map((ref) => latestEventByPersonRef.get(ref))
      .filter(Boolean)
      .sort((a, b) => b.ts - a.ts)[0];
    const previousMemberReason =
      latestEvent?.type === 'death' ? 'died' : latestEvent?.type === 'moveout' ? 'moved_out' : null;

    return {
      ...person,
      previous_member_reason: previousMemberReason || 'moved_out',
      previous_member_event_date:
        latestEvent?.eventDate || person?.obsdate || person?.updatedAt || person?.createdAt || null,
      previous_member_event_type: latestEvent?.type || 'moveout',
      previous_member_event_ts: latestEvent?.ts || 0,
    };
  });

  return { activePersons, movedOutPersons };
}

function applyLatestConsentAndDeathOverlay(personObs, consentObs, deathObs) {
  const latestNameByPid = new Map();
  const latestPhotoByPid = new Map();

  consentObs
    .filter((obs) => !obs.deleted && !obs.isDraft)
    .forEach((obs) => {
      const pid = String(obs.data?.p_id || '').trim();
      if (!pid) return;
      const ts = latestTimestampMs(obs);
      if (obs.data?.p_name_new === 'yes' && obs.data?.p_name_update) {
        const prev = latestNameByPid.get(pid);
        if (!prev || ts >= prev.ts) {
          latestNameByPid.set(pid, { ts, row: obs });
        }
      }
      const consentPhotoFilename =
        obs.data?.p_photo_update && typeof obs.data.p_photo_update === 'object'
          ? obs.data.p_photo_update.filename || ''
          : '';
      if (consentPhotoFilename) {
        const prev = latestPhotoByPid.get(pid);
        if (!prev || ts >= prev.ts) {
          latestPhotoByPid.set(pid, { ts, row: obs, filename: consentPhotoFilename });
        }
      }
    });

  const deceasedPids = new Set(
    deathObs
      .filter((obs) => !obs.deleted && !obs.isDraft && obs.data?.p_id)
      .map((obs) => String(obs.data.p_id))
  );

  return personObs.map((obs) => {
    const personId = String(obs.observationId || '');
    const namePatch = latestNameByPid.get(personId);
    const photoPatch = latestPhotoByPid.get(personId);
    const merged = {
      observationId: obs.observationId,
      createdAt: obs.createdAt,
      updatedAt: obs.updatedAt,
      village: normalizeVillage(anthroData.getVillageFromData(obs.data)),
      ...obs.data,
    };
    if (namePatch?.row?.data?.p_name_update) {
      merged.names = namePatch.row.data.p_name_update;
    }
    if (photoPatch?.filename) {
      merged.photo_filename = photoPatch.filename;
      merged.photo_source = 'p_consent';
      merged.photo_instance_id = photoPatch.row.observationId;
    }
    merged.is_deceased = deceasedPids.has(personId);
    return enrichHhPersonPhotoFields(merged);
  });
}

export const anthroData = {
  sanitizeHhPersonFormData,
  getVillageFromData: (data) => {
    if (!data) return '';
    return normalizeVillage(data.hh_village_name || data.village || '');
  },
  /**
   * Get households for a specific location
   */
  getHouseholds: async (formulusApi, location) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return [];
    }

    try {
      const wantedVillage = normalizeVillage(location);
      const observations = await queryActiveObservations(
        formulusApi,
        'household',
        byHhVillageName(wantedVillage),
        'household list by village'
      );

      return observations
        .map((obs) => ({
          observationId: obs.observationId,
          createdAt: obs.createdAt,
          updatedAt: obs.updatedAt,
          village: normalizeVillage(anthroData.getVillageFromData(obs.data)),
          ...obs.data,
        }))
        .sort(compareHouseholdsByHoh);
    } catch (error) {
      console.error('Error fetching households:', error);
      return [];
    }
  },

  getHouseholdByReference: async (formulusApi, hhId) => {
    if (!formulusApi) return null;
    if (hhId == null || hhId === '') return null;
    try {
      const observations = await queryActiveObservations(
        formulusApi,
        'household',
        byObservationId(hhId),
        'household by reference'
      );
      if (!observations.length) return null;
      const latest = [...observations].sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime()
      )[0];
      return {
        observationId: latest.observationId,
        createdAt: latest.createdAt,
        updatedAt: latest.updatedAt,
        village: anthroData.getVillageFromData(latest.data),
        ...latest.data,
        data: latest.data,
      };
    } catch (error) {
      console.error('Error fetching household by reference:', error);
      return null;
    }
  },

  /**
   * Get persons for a specific location, or all persons when location is null/undefined/''.
   * Matches select-person observation mode when village is not scoped.
   */
  getPersons: async (formulusApi, location) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return [];
    }

    const locationTrimmed = normalizeVillage(location);
    const filterByVillage = Boolean(locationTrimmed);

    try {
      const [personObs, consentObs, deathObs] = await Promise.all([
        queryActiveObservations(
          formulusApi,
          'hh_person',
          filterByVillage ? byPersonInVillage(locationTrimmed) : undefined,
          'persons by village'
        ),
        queryActiveObservations(formulusApi, 'p_consent', undefined, 'person consent').catch(
          () => []
        ),
        queryActiveObservations(formulusApi, 'de_p_death', undefined, 'person deaths').catch(
          () => []
        ),
      ]);

      return applyLatestConsentAndDeathOverlay(personObs, consentObs, deathObs).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (error) {
      console.error('Error fetching persons:', error);
      return [];
    }
  },

  getPersonWithConsentOverlay: async (formulusApi, observationId) => {
    if (!formulusApi || !observationId) return null;
    try {
      const [personObs, consentObs, deathObs] = await Promise.all([
        queryActiveObservations(formulusApi, 'hh_person', undefined, 'person overlay base'),
        queryActiveObservations(
          formulusApi,
          'p_consent',
          undefined,
          'person overlay consent'
        ).catch(() => []),
        queryActiveObservations(formulusApi, 'de_p_death', undefined, 'person overlay death').catch(
          () => []
        ),
      ]);
      const person = personObs.find((obs) => obs.observationId === observationId);
      if (!person) return null;
      const [merged] = applyLatestConsentAndDeathOverlay([person], consentObs, deathObs);
      return sanitizeHhPersonFormData(merged);
    } catch (error) {
      console.error('Error fetching person with consent overlay:', error);
      return null;
    }
  },

  /**
   * OMO-aligned household membership helper:
   * - Household members: linked in hh_person (hh_id/hh_number) OR listed in de_p_movein for that household.
   * - Floaters: no hh_person link and never listed in de_p_movein; optionally scoped to village.
   */
  getPersonsByHouseholdId: async (formulusApi, hhId, options = {}) => {
    if (!formulusApi) return [];
    const village = normalizeVillage(options.village || '');
    if (hhId === null || hhId === undefined || hhId === '') {
      return anthroData.getFloatersByVillage(formulusApi, village);
    }
    try {
      const householdFilter = byHouseholdId(hhId);

      const [personObs, moveinObs, moveoutObs] = await Promise.all([
        queryActiveObservations(
          formulusApi,
          'hh_person',
          householdFilter,
          'hh_person by household'
        ),
        queryActiveObservations(
          formulusApi,
          'de_p_movein',
          householdFilter,
          'movein by household'
        ).catch(() => []),
        queryActiveObservations(formulusApi, 'de_p_moveout', undefined, 'moveout events').catch(
          () => []
        ),
      ]);

      const activePersons = personObs.map((obs) =>
        enrichHhPersonPhotoFields({
          observationId: obs.observationId,
          createdAt: obs.createdAt,
          updatedAt: obs.updatedAt,
          village: normalizeVillage(anthroData.getVillageFromData(obs.data)),
          ...obs.data,
        })
      );
      const latestEventByPersonRef = buildLatestEventByPersonRef(moveinObs, moveoutObs);

      if (hhId !== null && hhId !== undefined && hhId !== '') {
        return activePersons.filter((person) => {
          const refs = personRefs(person);
          const latestEvent = refs
            .map((ref) => latestEventByPersonRef.get(ref))
            .filter(Boolean)
            .sort((a, b) => b.ts - a.ts)[0];

          if (latestEvent?.type === 'moveout') return false;
          if (latestEvent?.type === 'movein') {
            return sameScalar(latestEvent.hhId, hhId);
          }
          return sameScalar(person.hh_id, hhId);
        });
      }

      return activePersons.filter((person) => {
        const refs = personRefs(person);
        const latestEvent = refs
          .map((ref) => latestEventByPersonRef.get(ref))
          .filter(Boolean)
          .sort((a, b) => b.ts - a.ts)[0];
        const hasAnyHouseholdLink = Boolean(
          nonEmptyString(person.hh_id) || nonEmptyString(person.hh_number)
        );
        const currentlyMovedInByEvent = latestEvent?.type === 'movein';
        if (hasAnyHouseholdLink || currentlyMovedInByEvent) return false;
        if (!village) return true;
        return normalizeVillage(anthroData.getVillageFromData(person)) === village;
      });
    } catch (error) {
      console.error('Error fetching persons by household:', error);
      return [];
    }
  },

  getFloatersByVillage: async (formulusApi, village) => {
    if (!formulusApi) return [];
    const wantedVillage = normalizeVillage(village);
    if (!wantedVillage) return [];

    try {
      const [personObs, moveinObs, moveoutObs] = await Promise.all([
        queryActiveObservations(
          formulusApi,
          'hh_person',
          byPersonInVillage(wantedVillage),
          'floaters hh_person by village'
        ),
        queryActiveObservations(formulusApi, 'de_p_movein', undefined, 'floaters all movein').catch(
          () => []
        ),
        queryActiveObservations(
          formulusApi,
          'de_p_moveout',
          undefined,
          'floaters all moveout'
        ).catch(() => []),
      ]);

      const personRows = personObs.map((obs) =>
        sanitizeHhPersonFormData(
          enrichHhPersonPhotoFields({
            observationId: obs.observationId,
            createdAt: obs.createdAt,
            updatedAt: obs.updatedAt,
            village: normalizeVillage(anthroData.getVillageFromData(obs.data)),
            ...obs.data,
          })
        )
      );

      const latestEventByPersonRef = buildLatestEventByPersonRef(moveinObs, moveoutObs);
      return personRows.filter((person) => {
        const personVillage = normalizeVillage(
          person.p_hh_res_validation || anthroData.getVillageFromData(person)
        );
        if (personVillage !== wantedVillage) {
          return false;
        }
        const refs = personRefs(person);
        const latestEvent = refs
          .map((ref) => latestEventByPersonRef.get(ref))
          .filter(Boolean)
          .sort((a, b) => b.ts - a.ts)[0];

        if (latestEvent?.type === 'moveout') return true;

        const hasAnyHouseholdLink = Boolean(
          nonEmptyString(person.hh_id) || nonEmptyString(person.hh_number)
        );
        if (hasAnyHouseholdLink) return false;
        return latestEvent?.type !== 'movein';
      });
    } catch (error) {
      console.error('Error fetching floaters by village:', error);
      return [];
    }
  },

  /**
   * Derive active household members from already fetched visit rows.
   * Used by Household screen to avoid additional query roundtrips.
   */
  getHouseholdPersonListsByVisits: async (formulusApi, visits, hhId) => {
    try {
      return await classifyHouseholdPersonsFromVisits(formulusApi, visits, hhId);
    } catch (error) {
      console.error('Error deriving household persons from visits:', error);
      return { activePersons: [], movedOutPersons: [] };
    }
  },

  /**
   * Backward-compatible helper that returns active household persons only.
   */
  getPersonsByHouseholdVisits: async (formulusApi, visits, hhId) => {
    const { activePersons } = await classifyHouseholdPersonsFromVisits(formulusApi, visits, hhId);
    return activePersons;
  },

  /**
   * Add new household
   */
  addHousehold: async (formulusApi, initialData) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return null;
    }

    try {
      const result = await formulusApi.openFormplayer('household', initialData, {});

      if (result.status === 'form_submitted') {
        console.log('Household created successfully:', result.observationId);
        return result.observationId;
      } else {
        console.log('Household form cancelled or error:', result.status);
        return null;
      }
    } catch (error) {
      console.error('Error creating household:', error);
      return null;
    }
  },

  /**
   * Add new person
   */
  addPerson: async (formulusApi, initialData) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return null;
    }

    try {
      const result = await formulusApi.openFormplayer('hh_person', initialData, {});

      if (result.status === 'form_submitted') {
        console.log('Person created successfully:', result.observationId);
        return result.observationId;
      } else {
        console.log('Person form cancelled or error:', result.status);
        return null;
      }
    } catch (error) {
      console.error('Error creating person:', error);
      return null;
    }
  },

  /**
   * Edit existing household
   */
  editHousehold: async (formulusApi, householdId, data) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return null;
    }

    try {
      const result = await formulusApi.openFormplayer('household', {}, data);

      if (result.status === 'form_updated') {
        console.log('Household updated successfully:', result.observationId);
        return result.observationId;
      } else {
        console.log('Household edit cancelled or error:', result.status);
        return null;
      }
    } catch (error) {
      console.error('Error updating household:', error);
      return null;
    }
  },

  /**
   * Edit existing person
   */
  editPerson: async (formulusApi, personId, data) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return null;
    }

    try {
      const result = await formulusApi.openFormplayer('hh_person', {}, data);

      if (result.status === 'form_updated') {
        console.log('Person updated successfully:', result.observationId);
        return result.observationId;
      } else {
        console.log('Person edit cancelled or error:', result.status);
        return null;
      }
    } catch (error) {
      console.error('Error updating person:', error);
      return null;
    }
  },

  /**
   * Get observations for any form type
   */
  getObservations: async (formulusApi, formType, location = null) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return [];
    }

    try {
      const village = location ? normalizeVillage(location) : '';
      const filter = village
        ? formType === 'household'
          ? byHhVillageName(village)
          : byPersonVillage(village)
        : undefined;
      return queryActiveObservations(
        formulusApi,
        formType,
        filter,
        `generic observations ${formType}`
      );
    } catch (error) {
      console.error(`Error fetching ${formType} observations:`, error);
      return [];
    }
  },

  /**
   * Get specific observation by ID
   */
  getObservation: async (formulusApi, formType, observationId) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return null;
    }

    try {
      const rows = await queryFormType(formulusApi, formType, {
        includeDeleted: true,
        isDraft: false,
        filter: byObservationId(observationId),
        context: `observation ${formType} by id`,
      });
      const obs = rows[0] || null;
      if (!obs) return null;
      return enrichHhPersonPhotoFields(
        sanitizeHhPersonFormData({
          observationId: obs.observationId,
          createdAt: obs.createdAt,
          updatedAt: obs.updatedAt,
          village: anthroData.getVillageFromData(obs.data),
          ...obs.data,
          data: obs.data,
        })
      );
    } catch (error) {
      console.error('Error fetching observation:', error);
      return null;
    }
  },
  getActiveVillages: async (formulusApi) => {
    if (!formulusApi) return [];
    try {
      const [households, persons] = await Promise.all([
        queryActiveObservations(formulusApi, 'household', undefined, 'active villages households'),
        queryActiveObservations(formulusApi, 'hh_person', undefined, 'active villages persons'),
      ]);
      const all = [...households, ...persons]
        .map((obs) => normalizeVillage(anthroData.getVillageFromData(obs.data)))
        .filter(Boolean);
      return Array.from(new Set(all));
    } catch (error) {
      console.error('Error fetching active villages:', error);
      return [];
    }
  },
  getPersonsByScopeAndFilter: async (formulusApi, personId, scope, ageMin, ageMax, sex, limit) => {
    if (!formulusApi) return [];
    try {
      const persons = await queryActiveObservations(
        formulusApi,
        'hh_person',
        undefined,
        'persons by scope'
      );
      const filtered = persons.map((obs) => ({
        observationId: obs.observationId,
        createdAt: obs.createdAt,
        updatedAt: obs.updatedAt,
        village: anthroData.getVillageFromData(obs.data),
        ...obs.data,
      }));

      let scoped = filtered;
      if (scope && personId) {
        const ref = filtered.find((p) => p.observationId === personId || p.p_id === personId);
        if (ref) {
          if (scope === 'household') {
            const scopeId = ref.hh_id;
            const scopeNum = ref.hh_number;
            const hasIdScope = scopeId != null && scopeId !== '';
            const hasNumScope = scopeNum !== null && scopeNum !== undefined;
            if (hasIdScope || hasNumScope) {
              scoped = filtered.filter((p) => {
                const idHit = hasIdScope && sameScalar(p.hh_id, scopeId);
                const numHit = hasNumScope && p.hh_number === scopeNum;
                return idHit || numHit;
              });
            }
          } else if (scope === 'village') {
            scoped = filtered.filter((p) => p.village === ref.village);
          }
        }
      }

      const normalizedSex = sex ? sex.toLowerCase() : '';
      let result = scoped.filter((p) => {
        if (!normalizedSex) return true;
        const personSex = (p.sex || p.gender || '').toString().toLowerCase();
        if (personSex === 'male' || personSex === 'males')
          return normalizedSex === 'male' || normalizedSex === 'males';
        if (personSex === 'female' || personSex === 'females')
          return normalizedSex === 'female' || normalizedSex === 'females';
        return personSex === normalizedSex;
      });

      if (ageMin !== undefined || ageMax !== undefined) {
        const min = ageMin ? parseInt(ageMin, 10) : null;
        const max = ageMax ? parseInt(ageMax, 10) : null;
        result = result.filter((p) => {
          const years = p.age_years || p.age || p.p_age_years || null;
          if (!years) return true;
          if (min !== null && years < min) return false;
          if (max !== null && years > max) return false;
          return true;
        });
      }

      if (limit && result.length > limit) {
        return result.slice(0, limit);
      }
      return result;
    } catch (error) {
      console.error('Error fetching persons by scope:', error);
      return [];
    }
  },

  /**
   * Check if a person is deceased by looking up de_p_death observations.
   * @param {object} formulusApi - Formulus API instance
   * @param {string} personId - The person's observation ID (_id / p_id)
   * @returns {Promise<boolean>}
   */
  isDeceased: async (formulusApi, personId) => {
    if (!formulusApi || !personId) return false;
    try {
      const deaths = await queryActiveObservations(
        formulusApi,
        'de_p_death',
        byDataFieldEq('p_id', personId),
        'deceased lookup'
      );
      return deaths.length > 0;
    } catch (error) {
      console.error('Error checking deceased status:', error);
      return false;
    }
  },
};

export default anthroData;
