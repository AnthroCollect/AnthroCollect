/**
 * Select Person — ODE custom question type (format: "select-person")
 *
 * Observation mode (no config.people): loads hh_person (or config.formType) via Formulus
 * getFormulus().getObservations, fuzzy search with Fuse (bundled via pnpm run build:select-person-renderer), stores observationId.
 *
 * Static demo mode: config.people array with { id, name, ... } — stores id.
 *
 * Optional config: people, formType, villageField, filterSex, showSearch, showPhoto, searchKeys
 *
 * Keep Fuse keys/distance aligned with app/src/features/selectPerson/selectPersonConstants.js
 *
 * Source for esbuild — output: renderer.js (run from app/: pnpm run build:select-person-renderer).
 */

import Fuse from 'fuse.js';
import {
  PLACEHOLDER_PHOTO_DATA_URI as PLACEHOLDER_PHOTO,
  resolvePersonPhotoSrc,
  personPhotoFilenameBasename,
} from '../person-photo-resolve.js';
import { CANONICAL_VILLAGES } from '../../app/src/data/canonicalVillages.js';

const {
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
  Grid,
} = MaterialUI;

const DEFAULT_FUSE_KEYS = ['names', 'name_mother', 'name_father'];

function getVillageFromData(data) {
  if (!data) return '';
  return (
    data.village ||
    data.hh_village_name ||
    data.p_hh_res_validation ||
    data.village_name ||
    data.p_res_village ||
    data.residence_village ||
    data.hh_res_village ||
    ''
  );
}

/** Map stored village (slug or legacy display label) to canonical slug when possible. */
function resolveCanonicalVillageSlug(raw) {
  if (raw == null || raw === '') return '';
  var t = String(raw).trim();
  if (!t) return '';
  for (var i = 0; i < CANONICAL_VILLAGES.length; i++) {
    var loc = CANONICAL_VILLAGES[i];
    if (loc.value === t) return loc.value;
    if (loc.label === t) return loc.value;
  }
  return t;
}

function readDataPath(data, dotPath) {
  if (!dotPath || data == null) return '';
  const keys = String(dotPath).split('.');
  let cur = data;
  for (let i = 0; i < keys.length; i++) {
    if (cur == null) return '';
    cur = cur[keys[i]];
  }
  if (cur == null || cur === undefined) return '';
  return String(cur);
}

async function resolveFormulusApi() {
  try {
    var gf =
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
    console.error('[select-person] getFormulus failed', e);
  }
  return null;
}

/**
 * Align nested hh_person photo objects with flat fields used by search UI / FormPhoto paths.
 */
function enrichObservationPersonRow(merged, formType) {
  var portrait = merged.photo && typeof merged.photo === 'object' ? merged.photo : null;
  var standing =
    merged.photo_standing && typeof merged.photo_standing === 'object' ? merged.photo_standing : null;
  var filename =
    merged.photo_filename ||
    (portrait && portrait.filename) ||
    (standing && standing.filename) ||
    '';
  if (filename) {
    merged.photo_filename = filename;
  }
  merged.photo_instance_id = merged.photo_instance_id || merged.observationId;
  merged.photo_source = merged.photo_source || formType;
  return merged;
}

function personDisplayName(person, labelFn) {
  if (typeof labelFn === 'function') {
    var fromLabel = labelFn(person);
    if (fromLabel) return fromLabel;
  }
  return person.names || person.name || person.observationId || '';
}

function rendererAdateToStorageFormat(val) {
  if (val == null || val === '') return '';
  var raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.substring(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    var parts = raw.split('/');
    return parts[2] + '-' + parts[1] + '-' + parts[0];
  }
  var d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  var y = d.getFullYear();
  var m = String(d.getMonth() + 1).padStart(2, '0');
  var day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function rendererAgeInYears(dob) {
  var iso = rendererAdateToStorageFormat(dob);
  if (!iso) return '';
  var parts = iso.split('-');
  var birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  var now = new Date();
  var age = now.getFullYear() - birthDate.getFullYear();
  var m = now.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birthDate.getDate())) age--;
  return age >= 0 ? String(age) : '';
}

/**
 * Stacked photo + footer (fixed px heights). Reliable in RN WebView; avoids aspect-ratio /
 * padding-bottom / absolute footer tricks that collapsed to blank.
 * Uniform card height; long text ellipsized (does not stretch the card).
 * CSS Grid + minmax(0,1fr) keeps every card the same width per row; fewer columns on small screens = larger tiles.
 */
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
        display: 'grid',
        width: '100%',
        gap: 1,
        mb: 1,
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          sm: 'repeat(4, minmax(0, 1fr))',
          md: 'repeat(4, minmax(0, 1fr))',
        },
        '@media (min-width:900px) and (max-width:1366px) and (orientation: landscape)': {
          gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
        },
      },
    },
    displayedOptions.map(function (person) {
      var isSel = person.observationId === selectedId;
      var displayName = personDisplayName(person, rowLabelFn);
      var dobStr = person.dob != null ? String(person.dob) : '';
      var baseFn = personPhotoFilenameBasename(person);
      var bridged =
        attachmentUriByFilename && baseFn ? attachmentUriByFilename[baseFn] : null;
      var photoSrc =
        bridged || (showPhoto ? resolvePersonPhotoSrc(person, formType) : PLACEHOLDER_PHOTO);

      var photoAreaChildren = [
        React.createElement('img', {
          key: '_img',
          src: photoSrc,
          alt: displayName,
          style: {
            position: 'absolute', top: 0, left: 0,
            width: '100%', height: '100%',
            objectFit: 'cover', objectPosition: 'top',
            display: 'block',
          },
          onError: function (e) {
            if (e.currentTarget.src !== PLACEHOLDER_PHOTO) {
              e.currentTarget.src = PLACEHOLDER_PHOTO;
            }
          },
        }),
      ];

      var footerMeta = [];
      if (person.clan && String(person.clan).length > 2) {
        footerMeta.push(React.createElement('span', { key: 'cl', style: { color: '#aaa' } }, person.clan));
      }
      if (person.is_deceased) {
        footerMeta.push(React.createElement('span', { key: 'dc', style: { color: '#f44336' } }, ' ✝'));
      } else if (dobStr.length) {
        footerMeta.push(React.createElement('i', { key: 'age' }, ' ', rendererAgeInYears(person.dob)));
      }
      footerMeta.push(
        person.sex === 'female'
          ? React.createElement('span', { key: 'sx', style: { color: '#f44336', marginLeft: '2px' } }, '♀')
          : React.createElement('span', { key: 'sx', style: { color: '#29b6f6', marginLeft: '2px' } }, '♂'),
      );

      return React.createElement(
        Box,
        {
          key: person.observationId,
          sx: {
            minWidth: 0,
            width: '100%',
            maxWidth: CARD_PHOTO_W_MAX + 'px',
            justifySelf: 'center',
            '@media (min-width:600px) and (max-width:1024px) and (orientation: portrait)': {
              maxWidth: '100%',
              justifySelf: 'stretch',
            },
            '@media (min-width:900px) and (max-width:1366px) and (orientation: landscape)': {
              maxWidth: '100%',
              justifySelf: 'stretch',
            },
          },
        },
        React.createElement(
          Card,
          {
            sx: {
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box',
              borderRadius: '6px',
              cursor: enabled ? 'pointer' : 'default',
              opacity: enabled ? 1 : 0.65,
              transition: 'all 0.15s',
              border: '2px solid',
              borderColor: isSel ? 'primary.main' : 'grey.300',
              overflow: 'hidden',
              '&:hover': enabled ? { boxShadow: 3 } : {},
            },
            onClick: function () {
              if (enabled) onSelect(person.observationId);
            },
          },
          React.createElement(
            CardContent,
            { sx: { padding: '0 !important', '&:last-child': { pb: 0 } } },
            React.createElement(
              'div',
              {
                style: {
                  position: 'relative',
                  width: '100%',
                  height: CARD_PHOTO_H + 'px',
                  backgroundColor: '#e0e0e0',
                  overflow: 'hidden',
                },
              },
              photoAreaChildren,
              React.createElement(
                'div',
                {
                  style: {
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: '#222',
                    color: '#fff',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    padding: '4px 6px',
                    overflow: 'hidden',
                    minHeight: CARD_FOOTER_H + 'px',
                    boxSizing: 'border-box',
                  },
                },
                React.createElement(
                  'div',
                  {
                    style: {
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                      lineHeight: 1.2,
                    },
                  },
                  displayName || '\u00a0',
                ),
                React.createElement(
                  'div',
                  {
                    style: {
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                      lineHeight: 1.2,
                      marginTop: '1px',
                    },
                  },
                  footerMeta,
                ),
              ),
            ),
          ),
        ),
      );
    }),
  );
}

async function fetchPersonRows(api, formType) {
  if (!api || !api.getObservations) return [];
  var observations = await api.getObservations(formType);
  var rows = observations
    .filter(function (obs) {
      return !obs.deleted && !obs.isDraft;
    })
    .sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .map(function (obs) {
      var merged = Object.assign({}, obs.data, {
        observationId: obs.observationId,
        createdAt: obs.createdAt,
        updatedAt: obs.updatedAt,
        village: getVillageFromData(obs.data),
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
    keys: keys,
    distance: 100,
  });
}

function SexIcon(props) {
  var sex = props.sex;
  var iconStyle = { fontSize: '18px', fontWeight: 'bold', marginLeft: '4px' };
  if (sex === 'female') {
    return React.createElement('span', { style: Object.assign({}, iconStyle, { color: '#d32f2f' }) }, '♀');
  }
  return React.createElement('span', { style: Object.assign({}, iconStyle, { color: '#1976d2' }) }, '♂');
}

function SearchOutlineIcon(props) {
  var color = props.color || 'currentColor';
  var size = props.size || 18;
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      xmlns: 'http://www.w3.org/2000/svg',
      'aria-hidden': 'true',
    },
    React.createElement('circle', {
      cx: '11',
      cy: '11',
      r: '7',
      stroke: color,
      strokeWidth: '1.8',
    }),
    React.createElement('path', {
      d: 'M20 20L16.5 16.5',
      stroke: color,
      strokeWidth: '1.8',
      strokeLinecap: 'round',
    }),
  );
}

function FemaleOutlineIcon(props) {
  var color = props.color || 'currentColor';
  var size = props.size || 18;
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      xmlns: 'http://www.w3.org/2000/svg',
      'aria-hidden': 'true',
    },
    React.createElement('circle', {
      cx: '12',
      cy: '8',
      r: '4.5',
      stroke: color,
      strokeWidth: '1.8',
    }),
    React.createElement('path', {
      d: 'M12 12.5V21',
      stroke: color,
      strokeWidth: '1.8',
      strokeLinecap: 'round',
    }),
    React.createElement('path', {
      d: 'M8.5 17.5H15.5',
      stroke: color,
      strokeWidth: '1.8',
      strokeLinecap: 'round',
    }),
  );
}

function MaleOutlineIcon(props) {
  var color = props.color || 'currentColor';
  var size = props.size || 18;
  return React.createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      xmlns: 'http://www.w3.org/2000/svg',
      'aria-hidden': 'true',
    },
    React.createElement('circle', {
      cx: '9',
      cy: '15',
      r: '4.5',
      stroke: color,
      strokeWidth: '1.8',
    }),
    React.createElement('path', {
      d: 'M13 11L20 4',
      stroke: color,
      strokeWidth: '1.8',
      strokeLinecap: 'round',
    }),
    React.createElement('path', {
      d: 'M15 4H20V9',
      stroke: color,
      strokeWidth: '1.8',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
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
      value: value,
      config: config,
      onChange: onChange,
      validation: validation,
      enabled: enabled,
      label: label,
      description: description,
    });
  }

  return React.createElement(SelectPersonObservationMode, {
    value: value,
    config: config,
    onChange: onChange,
    validation: validation,
    enabled: enabled,
    label: label,
    description: description,
    jsonFormsContext: jsonFormsContext,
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
  var selectedPerson = people.find(function (p) {
    return p.id === selectedPersonId;
  });

  var searchQueryState = React.useState('');
  var searchQuery = searchQueryState[0];
  var setSearchQuery = searchQueryState[1];
  var openState = React.useState(false);
  var open = openState[0];
  var setOpen = openState[1];

  var filteredPeople = React.useMemo(
    function () {
      if (!searchQuery) return people;
      var query = searchQuery.toLowerCase();
      return people.filter(function (p) {
        return (
          (p.name && p.name.toLowerCase().indexOf(query) !== -1) ||
          (p.clan && p.clan.toLowerCase().indexOf(query) !== -1) ||
          (p.id && String(p.id).toLowerCase().indexOf(query) !== -1)
        );
      });
    },
    [people, searchQuery],
  );

  function handleSelect(personId) {
    onChange(personId);
    setOpen(false);
    setSearchQuery('');
  }

  function handleClear() {
    onChange('');
    setSearchQuery('');
  }

  function PersonAvatar(personProps) {
    var person = personProps.person;
    if (showPhoto) {
      var srcDemo = person.photo_filename || PLACEHOLDER_PHOTO;
      return React.createElement(Avatar, {
        src: srcDemo,
        alt: person.name,
        sx: { width: 40, height: 40 },
        imgProps: {
          onError: function (e) {
            e.currentTarget.src = PLACEHOLDER_PHOTO;
          },
        },
      });
    }
    return React.createElement(Avatar, {
      src: PLACEHOLDER_PHOTO,
      alt: person.name || '',
      sx: { width: 40, height: 40 },
      imgProps: {
        onError: function (e) {
          e.currentTarget.src = PLACEHOLDER_PHOTO;
        },
      },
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
          border: '1px solid',
          borderColor: 'primary.main',
          backgroundColor: 'primary.light',
        },
      },
      React.createElement(
        CardContent,
        {
          sx: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            p: 2,
          },
        },
        React.createElement(
          Box,
          { sx: { display: 'flex', alignItems: 'center', gap: 2, flex: 1 } },
          React.createElement(PersonAvatar, { person: selectedPerson }),
          React.createElement(
            Box,
            { sx: { flex: 1 } },
            React.createElement(Typography, { variant: 'body1', fontWeight: 'bold' }, selectedPerson.name),
            React.createElement(
              Stack,
              { direction: 'row', spacing: 1, alignItems: 'center', sx: { mt: 0.5 } },
              selectedPerson.clan &&
                React.createElement(Chip, { label: selectedPerson.clan, size: 'small', variant: 'outlined' }),
              React.createElement(SexIcon, { sex: selectedPerson.sex }),
              selectedPerson.age &&
                React.createElement(
                  Typography,
                  { variant: 'caption', color: 'text.secondary' },
                  'Age: ' + selectedPerson.age,
                ),
            ),
          ),
        ),
        enabled &&
          React.createElement(
            IconButton,
            {
              onClick: handleClear,
              size: 'small',
              sx: { color: 'error.main' },
              title: 'Clear selection',
            },
            React.createElement('span', { style: { fontSize: '20px' } }, '✕'),
          ),
      ),
    );
  }

  if (!showSearch) {
    return React.createElement(
      Box,
      { sx: { width: '100%', mb: 2 } },
      React.createElement(
        FormControl,
        {
          fullWidth: true,
          error: validation && validation.error,
          disabled: !enabled,
        },
        React.createElement(InputLabel, null, label || 'Select Person'),
        React.createElement(
          Select,
          {
            value: selectedPersonId || '',
            onChange: function (e) {
              handleSelect(e.target.value);
            },
            label: label || 'Select Person',
          },
          React.createElement(MenuItem, { value: '' }, React.createElement('em', null, 'None')),
          people.map(function (person) {
            return React.createElement(
              MenuItem,
              { key: person.id, value: person.id },
              React.createElement(
                Box,
                { sx: { display: 'flex', alignItems: 'center', gap: 1 } },
                React.createElement(PersonAvatar, { person: person }),
                React.createElement(Typography, { variant: 'body1' }, person.name),
                React.createElement(SexIcon, { sex: person.sex }),
              ),
            );
          }),
        ),
        validation &&
          validation.error &&
          React.createElement(
            Typography,
            { variant: 'caption', color: 'error', sx: { mt: 0.5 } },
            validation.message,
          ),
      ),
      React.createElement(SelectedPersonDisplay),
    );
  }

  return React.createElement(
    Box,
    { sx: { width: '100%', mb: 2 } },
    description &&
      React.createElement(
        Typography,
        { variant: 'caption', color: 'text.secondary', sx: { mb: 1, display: 'block' } },
        description,
      ),
    React.createElement(Autocomplete, {
      open: open,
      onOpen: function () {
        setOpen(true);
      },
      onClose: function () {
        setOpen(false);
      },
      disabled: !enabled,
      options: filteredPeople,
      // Options are already filtered in useMemo; skip Autocomplete substring filter
      filterOptions: function (options) {
        return options;
      },
      getOptionLabel: function (option) {
        return (option && (option.name || option.id)) || '';
      },
      value: selectedPerson || null,
      onChange: function (event, newValue) {
        if (newValue) handleSelect(newValue.id);
        else handleClear();
      },
      inputValue: searchQuery,
      onInputChange: function (event, newInputValue) {
        setSearchQuery(newInputValue);
      },
      renderInput: function (params) {
        return React.createElement(TextField, Object.assign({}, params, {
          error: validation && validation.error,
          helperText: validation && validation.error ? validation.message : undefined,
          placeholder: 'Search for a person...',
          variant: 'outlined',
          fullWidth: true,
        }));
      },
      renderOption: function (optProps, option) {
        return React.createElement(
          'li',
          Object.assign({}, optProps, { key: option.id }),
          React.createElement(
            Box,
            {
              sx: {
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                width: '100%',
                py: 1,
              },
            },
            React.createElement(PersonAvatar, { person: option }),
            React.createElement(
              Box,
              { sx: { flex: 1 } },
              React.createElement(Typography, { variant: 'body1' }, option.name),
              React.createElement(
                Stack,
                { direction: 'row', spacing: 1, alignItems: 'center', sx: { mt: 0.5 } },
                option.clan &&
                  React.createElement(Chip, { label: option.clan, size: 'small', variant: 'outlined' }),
                React.createElement(SexIcon, { sex: option.sex }),
                option.age &&
                  React.createElement(
                    Typography,
                    { variant: 'caption', color: 'text.secondary' },
                    'Age: ' + option.age,
                  ),
              ),
            ),
          ),
        );
      },
      noOptionsText: 'No people found',
      sx: { mb: 2 },
    }),
    React.createElement(SelectedPersonDisplay),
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

  var formType = config.formType || 'hh_person';
  var villageField = config.villageField;
  var filterSex = config.filterSex || '';
  var showSearch = config.showSearch !== false;
  var showPhoto = config.showPhoto === true;
  var searchKeys = config.searchKeys;

  var formData =
    jsonFormsContext && jsonFormsContext.core && jsonFormsContext.core.data
      ? jsonFormsContext.core.data
      : {};

  var villageResolved = villageField ? readDataPath(formData, villageField) : '';
  var selectedVillageState = React.useState(villageResolved || '');
  var selectedVillage = selectedVillageState[0];
  var setSelectedVillage = selectedVillageState[1];
  var selectedSexState = React.useState(filterSex || '');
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

  var searchQueryState = React.useState('');
  var searchQuery = searchQueryState[0];
  var setSearchQuery = searchQueryState[1];
  var activeQueryState = React.useState('');
  var activeQuery = activeQueryState[0];
  var setActiveQuery = activeQueryState[1];

  var attachmentUriState = React.useState({});
  var attachmentUriByFilename = attachmentUriState[0];
  var setAttachmentUriByFilename = attachmentUriState[1];

  var searchKeysKey = Array.isArray(searchKeys) ? searchKeys.join('\0') : '';

  // Resolve on-disk attachment files to file:// URLs via Formulus 1.2+ getAttachmentUri (WebView-safe).
  React.useEffect(
    function () {
      var cancelled = false;
      if (!corpus.length) {
        setAttachmentUriByFilename({});
        return;
      }
      resolveFormulusApi().then(function (api) {
        if (cancelled) return;
        if (!api || typeof api.getAttachmentUri !== 'function') {
          setAttachmentUriByFilename({});
          return;
        }
        var seen = {};
        var names = [];
        corpus.forEach(function (row) {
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
          names.map(function (n) {
            return api.getAttachmentUri(n).then(function (url) {
              return { n: n, url: url };
            }).catch(function () {
              return { n: n, url: null };
            });
          }),
        ).then(function (pairs) {
          if (cancelled) return;
          var map = {};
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
    [corpus],
  );

  React.useEffect(
    function () {
      var cancelled = false;
      setLoading(true);
      setLoadError(null);
      resolveFormulusApi().then(function (api) {
        if (!api) {
          if (!cancelled) {
            setLoadError('Formulus API not available');
            setCorpus([]);
            setPersonFuse(null);
            setLoading(false);
          }
          return;
        }
        return fetchPersonRows(api, formType).then(function (rows) {
          if (cancelled) return;
          setCorpus(rows);
          setPersonFuse(buildPersonFuse(Fuse, rows, searchKeys));
          setLoading(false);
        });
      });
      return function () {
        cancelled = true;
      };
    },
    [formType, searchKeysKey],
  );

  // Keep default village synced from form data until user changes manually.
  React.useEffect(
    function () {
      if (!selectedVillage && villageResolved) {
        setSelectedVillage(resolveCanonicalVillageSlug(villageResolved));
      }
    },
    [villageResolved],
  );

  var filteredCorpus = React.useMemo(
    function () {
      var out = corpus;
      if (selectedVillage) {
        out = out.filter(function (r) {
          var rowV = (r && (r.village || getVillageFromData(r))) || '';
          return resolveCanonicalVillageSlug(String(rowV).trim()) === selectedVillage;
        });
      }
      if (selectedSex) {
        out = out.filter(function (r) {
          return r.sex === selectedSex;
        });
      }
      return out;
    },
    [corpus, selectedVillage, selectedSex],
  );

  var visibleFuse = React.useMemo(
    function () {
      return buildPersonFuse(Fuse, filteredCorpus, searchKeys);
    },
    [filteredCorpus, searchKeysKey],
  );

  /** Villages that have at least one person in the loaded corpus (omo-style active hint). */
  var activeVillageSlugs = React.useMemo(
    function () {
      var set = {};
      for (var i = 0; i < corpus.length; i++) {
        var row = corpus[i];
        var v = (row && (row.village || getVillageFromData(row))) || '';
        v = resolveCanonicalVillageSlug(String(v).trim());
        if (v) set[v] = true;
      }
      return set;
    },
    [corpus],
  );

  var selectedRow = React.useMemo(
    function () {
      if (!value || !filteredCorpus || !filteredCorpus.length) return null;
      for (var i = 0; i < filteredCorpus.length; i++) {
        if (filteredCorpus[i].observationId === value) return filteredCorpus[i];
      }
      return null;
    },
    [value, filteredCorpus],
  );

  function rowLabel(row) {
    return row.names || row.name || row.observationId || '';
  }

  function PersonAvatarObs(personProps) {
    var person = personProps.person;
    if (showPhoto) {
      var bn = personPhotoFilenameBasename(person);
      var bridgedAv =
        attachmentUriByFilename && bn ? attachmentUriByFilename[bn] : null;
      var srcAv = bridgedAv || resolvePersonPhotoSrc(person, formType);
      return React.createElement(Avatar, {
        src: srcAv,
        alt: rowLabel(person),
        sx: { width: 40, height: 40 },
        imgProps: {
          onError: function (e) {
            if (e.currentTarget.src !== PLACEHOLDER_PHOTO) {
              e.currentTarget.src = PLACEHOLDER_PHOTO;
            }
          },
        },
      });
    }
    return React.createElement(Avatar, {
      src: PLACEHOLDER_PHOTO,
      alt: rowLabel(person),
      sx: { width: 40, height: 40 },
      imgProps: {
        onError: function (e) {
          e.currentTarget.src = PLACEHOLDER_PHOTO;
        },
      },
    });
  }

  var displayedOptions = React.useMemo(
    function () {
      if (!filteredCorpus.length) return [];
      var q = (activeQuery || '').trim();
      if (!q) return [];
      if (visibleFuse) {
        return visibleFuse.search(q).map(function (r) {
          return r.item;
        });
      }
      var lower = q.toLowerCase();
      return filteredCorpus.filter(function (r) {
        return (
          (r.names && r.names.toLowerCase().indexOf(lower) !== -1) ||
          (r.name_mother && r.name_mother.toLowerCase().indexOf(lower) !== -1) ||
          (r.name_father && r.name_father.toLowerCase().indexOf(lower) !== -1)
        );
      });
    },
    [filteredCorpus, activeQuery, visibleFuse],
  );

  function handleSelectObservation(observationId) {
    onChange(observationId ? observationId : '');
    setSearchQuery(activeQuery || '');
  }

  function handleClear() {
    onChange('');
    setSearchQuery('');
    setActiveQuery('');
  }

  function runSearch() {
    setActiveQuery((searchQuery || '').trim());
  }

  function SelectionNameBar() {
    var nameText = selectedRow ? rowLabel(selectedRow) : '';
    return React.createElement(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#b2dfdb',
          borderRadius: '6px',
          padding: '8px 14px',
          marginBottom: '10px',
          minHeight: '40px',
          boxSizing: 'border-box',
        },
      },
      React.createElement(
        'span',
        { style: { fontWeight: 'bold', fontSize: '14px', color: '#222' } },
        'Name: ' + nameText,
      ),
      enabled &&
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: handleClear,
            style: {
              border: '1px solid #999',
              borderRadius: '4px',
              backgroundColor: '#fff',
              padding: '4px 14px',
              fontSize: '13px',
              cursor: 'pointer',
              fontWeight: 'bold',
              color: '#333',
            },
          },
          'Clear',
        ),
    );
  }

  if (loading && !corpus.length) {
    return React.createElement(
      Box,
      { sx: { display: 'flex', alignItems: 'center', gap: 1, py: 2 } },
      React.createElement(CircularProgress, { size: 24 }),
      React.createElement(Typography, { variant: 'body2' }, 'Loading people…'),
    );
  }

  if (loadError && !corpus.length) {
    return React.createElement(
      Box,
      { sx: { mb: 2 } },
      React.createElement(Typography, { variant: 'subtitle2', color: 'error' }, loadError),
    );
  }

  if (!showSearch) {
    return React.createElement(
      Box,
      { sx: { width: '100%', mb: 2 } },
      React.createElement(
        FormControl,
        {
          fullWidth: true,
          error: validation && validation.error,
          disabled: !enabled || loading,
        },
        React.createElement(InputLabel, null, label || 'Select Person'),
        React.createElement(
          Select,
          {
            value: value || '',
            onChange: function (e) {
              handleSelectObservation(e.target.value || '');
            },
            label: label || 'Select Person',
          },
          React.createElement(MenuItem, { value: '' }, React.createElement('em', null, 'None')),
          corpus.map(function (row) {
            return React.createElement(
              MenuItem,
              { key: row.observationId, value: row.observationId },
              React.createElement(
                Box,
                { sx: { display: 'flex', alignItems: 'center', gap: 1 } },
                React.createElement(PersonAvatarObs, { person: row }),
                React.createElement(Typography, { variant: 'body1' }, rowLabel(row)),
                React.createElement(SexIcon, { sex: row.sex }),
              ),
            );
          }),
        ),
        validation &&
          validation.error &&
          React.createElement(
            Typography,
            { variant: 'caption', color: 'error', sx: { mt: 0.5 } },
            validation.message,
          ),
      ),
      React.createElement(SelectionNameBar),
    );
  }

  var theme = MaterialUI.useTheme ? MaterialUI.useTheme() : null;
  var filterRowControlHeight = 56;
  var sexToggleValue = selectedSex === 'female' || selectedSex === 'male' ? selectedSex : null;
  function handleSexToggle(_e, next) {
    if (next === null) {
      setSelectedSex('');
    } else {
      setSelectedSex(next);
    }
  }

  return React.createElement(
    Box,
    { sx: { width: '100%', mb: 2, overflow: 'visible' } },

    React.createElement(SelectionNameBar),

    React.createElement(
      Box,
      {
        sx: {
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'stretch',
          gap: 1.5,
          width: '100%',
          mb: 1.5,
          overflow: 'visible',
        },
      },
      React.createElement(
        Box,
        { sx: { flex: '2 1 220px', minWidth: 200 } },
        React.createElement(TextField, {
          id: 'select-person-search',
          label: 'Search by Person Name',
          variant: 'outlined',
          size: 'medium',
          value: searchQuery,
          fullWidth: true,
          disabled: !enabled || loading,
          onChange: function (e) { setSearchQuery(e.target.value); },
          onKeyDown: function (e) { if (e.key === 'Enter') runSearch(); },
          sx: {
            '& .MuiOutlinedInput-root': {
              height: filterRowControlHeight,
              borderRadius: 1,
              alignItems: 'center',
            },
          },
        }),
      ),

      React.createElement(
        Box,
        { sx: { display: 'flex', alignItems: 'stretch', flexShrink: 0 } },
        React.createElement(ToggleButtonGroup, {
          exclusive: true,
          value: sexToggleValue,
          onChange: handleSexToggle,
          size: 'medium',
          disabled: !enabled || loading,
          'aria-label': 'Filter by sex',
          sx: {
            height: filterRowControlHeight,
            '& .MuiToggleButtonGroup-grouped': {
              margin: 0,
              '&:not(:first-of-type)': {
                borderLeft: '1px solid',
                borderLeftColor: 'divider',
                marginLeft: 0,
              },
            },
            '& .MuiToggleButton-root': {
              px: 2,
              py: 0,
              height: filterRowControlHeight,
              minWidth: 48,
              color: 'text.secondary',
              '&.Mui-selected': {
                color: 'primary.main',
                backgroundColor: 'action.selected',
              },
            },
            '& .MuiToggleButton-root:first-of-type': {
              borderTopRightRadius: 0,
              borderBottomRightRadius: 0,
              borderTopLeftRadius: function (t) {
                return t.shape.borderRadius;
              },
              borderBottomLeftRadius: function (t) {
                return t.shape.borderRadius;
              },
              borderRight: 'none',
              '&.Mui-selected': {
                borderRight: 'none',
              },
            },
            '& .MuiToggleButton-root:last-of-type': {
              borderTopLeftRadius: 0,
              borderBottomLeftRadius: 0,
              borderTopRightRadius: function (t) {
                return t.shape.borderRadius;
              },
              borderBottomRightRadius: function (t) {
                return t.shape.borderRadius;
              },
            },
          },
        },
          React.createElement(
            ToggleButton,
            { value: 'female', 'aria-label': 'female' },
            React.createElement(FemaleOutlineIcon, { size: 20, color: 'currentColor' }),
          ),
          React.createElement(
            ToggleButton,
            { value: 'male', 'aria-label': 'male' },
            React.createElement(MaleOutlineIcon, { size: 20, color: 'currentColor' }),
          ),
        ),
      ),

      React.createElement(
        Box,
        {
          sx: {
            flex: '1 1 200px',
            minWidth: 180,
            display: 'flex',
            alignItems: 'stretch',
          },
        },
        React.createElement(TextField, {
          select: true,
          label: 'Village',
          InputLabelProps: { shrink: true },
          value: selectedVillage,
          disabled: !enabled || loading,
          onChange: function (e) { setSelectedVillage(e.target.value); },
          SelectProps: {
            native: true,
            displayEmpty: true,
          },
          fullWidth: true,
          size: 'medium',
          sx: {
            '& .MuiOutlinedInput-root': {
              height: filterRowControlHeight,
              borderRadius: 1,
              alignItems: 'center',
            },
          },
        },
          React.createElement('option', { value: '' }, 'All villages'),
          CANONICAL_VILLAGES.map(function (loc) {
            var slug = loc.value;
            var isActive = !!activeVillageSlugs[slug];
            return React.createElement(
              'option',
              {
                key: slug,
                value: slug,
                style: isActive ? { fontWeight: 'bold' } : undefined,
              },
              loc.label,
            );
          }),
        ),
      ),

      React.createElement(
        Box,
        { sx: { display: 'flex', alignItems: 'stretch', flexShrink: 0 } },
        React.createElement(
          Button,
          {
            variant: 'outlined',
            size: 'medium',
            sx: {
              minWidth: filterRowControlHeight,
              width: filterRowControlHeight,
              height: filterRowControlHeight,
              p: 0,
              borderRadius: 1,
            },
            onClick: runSearch,
            disabled: !enabled || loading || !(searchQuery || '').trim(),
            'aria-label': 'Search',
          },
          React.createElement(SearchOutlineIcon, {
            size: 18,
            color: (theme && theme.palette && theme.palette.text.secondary) || 'currentColor',
          }),
        ),
      ),
    ),

    displayedOptions.length === 0
      ? !activeQuery
        ? null
        : React.createElement(
            Typography,
            { variant: 'body2', color: 'text.secondary', sx: { py: 2, textAlign: 'center' } },
            filteredCorpus.length
              ? 'No people match your search.'
              : 'No people loaded for this filter.'
          )
      : React.createElement(PersonObservationCardGrid, {
          displayedOptions: displayedOptions,
          selectedObservationId: value || null,
          enabled: enabled && !loading,
          showPhoto: showPhoto,
          formType: formType,
          rowLabel: rowLabel,
          onSelect: handleSelectObservation,
          attachmentUriByFilename: attachmentUriByFilename,
        }),
  );
}

module.exports = {
  default: SelectPersonRenderer,
};
