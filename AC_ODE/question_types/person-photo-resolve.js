/**
 * Shared hh_person photo URL rules for ranking + select-person renderers and the AnthroCollect app (FormPhoto).
 * Uses embedded placeholder so Formplayer custom bundles need no host-relative asset paths.
 */
import { PLACEHOLDER_PHOTO_DATA_URI } from './placeholder-photo-data-uri.js';

export { PLACEHOLDER_PHOTO_DATA_URI };

export function isMockFormplayerHost() {
  if (typeof navigator === 'undefined' || !navigator.userAgent) return true;
  const ua = navigator.userAgent.toLowerCase();
  return !(
    /wv|android/.test(ua) ||
    /(android).*(version\/[0-9].*)?(mobile\s?safari).*/.test(ua)
  );
}

function pickPersonPhotoFilename(person, portrait, standing) {
  return (
    person.photo_filename ||
    (portrait && portrait.filename) ||
    (standing && standing.filename) ||
    ''
  );
}

/**
 * @param {object|null|undefined} person - Row-shaped: photo, photo_standing, photo_filename, photo_instance_id, observationId
 * @param {string} formType - e.g. hh_person
 * @returns {string} Displayable image URL or data URI placeholder
 */
export function resolvePersonPhotoSrc(person, formType) {
  if (!person || typeof person !== 'object') {
    return PLACEHOLDER_PHOTO_DATA_URI;
  }
  const portrait = person.photo && typeof person.photo === 'object' ? person.photo : null;
  const standing =
    person.photo_standing && typeof person.photo_standing === 'object' ? person.photo_standing : null;
  const uri = (portrait && portrait.uri) || (standing && standing.uri) || '';
  if (
    uri &&
    (uri.indexOf('http:') === 0 ||
      uri.indexOf('https:') === 0 ||
      uri.indexOf('file:') === 0 ||
      uri.indexOf('blob:') === 0 ||
      uri.indexOf('content:') === 0)
  ) {
    return uri;
  }
  if (uri && uri.indexOf('/data/') === 0) return 'file://' + uri;
  const filename = pickPersonPhotoFilename(person, portrait, standing);
  const instanceId = person.photo_instance_id || person.observationId;
  if (!formType || !instanceId || !filename) {
    return PLACEHOLDER_PHOTO_DATA_URI;
  }
  const cleanId = String(instanceId).replaceAll(':', '_').replaceAll('-', '_');
  if (isMockFormplayerHost()) {
    return (
      '/default/config/assets/dist/mock_instances/' +
      formType +
      '/instances/' +
      cleanId +
      '/' +
      filename
    );
  }
  return '/default/data/tables/' + formType + '/instances/' + cleanId + '/' + filename;
}

/** Basename for Formulus getAttachmentUri (camera/sync store files by basename under attachments/). */
export function personPhotoFilenameBasename(person) {
  if (!person || typeof person !== 'object') return '';
  const portrait = person.photo && typeof person.photo === 'object' ? person.photo : null;
  const standing =
    person.photo_standing && typeof person.photo_standing === 'object' ? person.photo_standing : null;
  const raw = pickPersonPhotoFilename(person, portrait, standing);
  if (!raw) return '';
  const base = String(raw).replace(/\\/g, '/').split('/').pop() || '';
  if (!base || base === '.' || base === '..' || base.indexOf('..') !== -1) return '';
  return base;
}
