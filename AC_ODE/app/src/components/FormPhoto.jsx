import { useEffect, useState } from 'react';
import {
  personPhotoFilenameBasename,
  PLACEHOLDER_PHOTO_DATA_URI,
} from '../../../question_types/person-photo-resolve.js';

/**
 * @param {object} props
 * @param {object|null} [props.photo] - Nested portrait control value
 * @param {object|null} [props.person] - Full person row containing photo filename metadata
 * @param {object|null} [props.formulusApi] - Formulus bridge (uses getAttachmentUri)
 * @param {function} [props.onClick]
 */
export default function FormPhoto({ photo, person, formulusApi, onClick }) {
  const row =
    person && typeof person === 'object'
      ? {
          ...person,
          photo: person.photo !== undefined && person.photo !== null ? person.photo : photo,
        }
      : { photo };
  const photoBasename = personPhotoFilenameBasename(row);

  const [bridgedPhotoUri, setBridgedPhotoUri] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!formulusApi || typeof formulusApi.getAttachmentUri !== 'function') {
      setBridgedPhotoUri(null);
      return () => {
        cancelled = true;
      };
    }
    if (!photoBasename) {
      setBridgedPhotoUri(null);
      return () => {
        cancelled = true;
      };
    }
    formulusApi
      .getAttachmentUri(photoBasename)
      .then((url) => {
        if (cancelled) return;
        setBridgedPhotoUri(url || null);
      })
      .catch(() => {
        if (cancelled) return;
        setBridgedPhotoUri(null);
      });
    return () => {
      cancelled = true;
    };
  }, [formulusApi, photoBasename]);

  const imgProps = {
    src: bridgedPhotoUri || PLACEHOLDER_PHOTO_DATA_URI,
    className: 'person_photo',
    onError: (e) => {
      if (e.currentTarget.src !== PLACEHOLDER_PHOTO_DATA_URI) {
        e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
      }
    },
    ...(typeof onClick === 'function' ? { onClick } : {}),
  };

  return <img {...imgProps} />;
}
