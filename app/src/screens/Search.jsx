import React, { useEffect, useContext, useRef } from 'react';
import {
  Container,
  Grid,
  Card,
  CircularProgress,
  Snackbar,
  Alert,
  Box,
  TextField,
  Button,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import MaleIcon from '@mui/icons-material/Male';
import FemaleIcon from '@mui/icons-material/Female';
import { useNavigate } from 'react-router-dom';
import { GlobalContext } from '../assets/GlobalContext';
import util from '../assets/util';
import {
  refreshSelectPersonSearch,
  searchPersonsWithFuse,
} from '../features/selectPerson/selectPersonCorpusService';
import { MIN_AUTO_SEARCH_CHARS } from '../features/selectPerson/selectPersonConstants';
import { LOCATIONS } from '../utils/locations';
import { ageInYears } from '../utils/adateUtils';
import {
  resolvePersonPhotoSrc,
  personPhotoFilenameBasename,
  PLACEHOLDER_PHOTO_DATA_URI,
} from '../../../question_types/person-photo-resolve.js';

function resolveInitialVillage(globalVillage) {
  const fromGlobal = globalVillage == null ? '' : String(globalVillage).trim();
  if (fromGlobal) return fromGlobal;
  const cached = util.getStoredUserVillage().village;
  return cached == null ? '' : String(cached).trim();
}

export default function Search({ formulusApi, display_variant = 'normal' }) {
  const { globalState, updateGlobalState } = useContext(GlobalContext);
  const navigate = useNavigate();
  const corpusRequestIdRef = useRef(0);
  const corpusInFlightRef = useRef(0);
  const [village, setVillage] = React.useState(() => resolveInitialVillage(globalState.village));
  const [filterSex, setFilterSex] = React.useState('');
  const [corpusLoading, setCorpusLoading] = React.useState(false);
  const [alertText, setAlertText] = React.useState('');
  const [name, setName] = React.useState('');
  const [results, setResults] = React.useState([]);
  const [personFuse, setPersonFuse] = React.useState(null);
  const [attachmentUriByFilename, setAttachmentUriByFilename] = React.useState({});

  function popAlert(strTxt) {
    setAlertText(strTxt);
  }

  const handleVillageChangeNative = (e) => {
    const v = e.target.value;
    setVillage(v);
    updateGlobalState({ village: v || null });
    util.storeUserVillage(undefined, v);
  };

  function doSearch() {
    if (corpusLoading) return;
    if (!personFuse) return popAlert('Search index is still loading');
    util.log('Searching...');
    setResults(searchPersonsWithFuse(personFuse, name));
  }

  function updateCorpus() {
    if (!formulusApi) return;
    const requestId = ++corpusRequestIdRef.current;
    const sex = filterSex || '';
    corpusInFlightRef.current += 1;
    setCorpusLoading(true);
    refreshSelectPersonSearch(formulusApi, { village, sex })
      .then(({ fuse }) => {
        if (requestId !== corpusRequestIdRef.current) return;
        setPersonFuse(fuse);
        util.log(`Corpus set — village: ${village || '(all)'}, sex: ${sex || '(any)'}`);
        if (name.length >= MIN_AUTO_SEARCH_CHARS && fuse) {
          setResults(searchPersonsWithFuse(fuse, name));
        } else if (name.length === 0) {
          setResults([]);
        }
      })
      .catch((err) => {
        if (requestId !== corpusRequestIdRef.current) return;
        console.error('[Search] refreshSelectPersonSearch failed', err);
        setPersonFuse(null);
        setResults([]);
      })
      .finally(() => {
        corpusInFlightRef.current = Math.max(0, corpusInFlightRef.current - 1);
        setCorpusLoading(corpusInFlightRef.current > 0);
      });
  }

  useEffect(() => {
    if (name.length >= MIN_AUTO_SEARCH_CHARS && personFuse) {
      setResults(searchPersonsWithFuse(personFuse, name));
    } else if (name.length === 0) {
      setResults([]);
    }
  }, [name, personFuse]);

  useEffect(() => {
    if (!formulusApi) return;
    updateCorpus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- updateCorpus intentionally omitted
  }, [formulusApi, village, filterSex]);

  useEffect(() => {
    let cancelled = false;
    if (!formulusApi || typeof formulusApi.getAttachmentUri !== 'function') {
      setAttachmentUriByFilename({});
      return undefined;
    }
    const rows = (results || []).map((r) => r.item).filter(Boolean);
    if (!rows.length) {
      setAttachmentUriByFilename({});
      return undefined;
    }
    const seen = {};
    const names = [];
    rows.forEach((row) => {
      const base = personPhotoFilenameBasename(row);
      if (base && !seen[base]) {
        seen[base] = true;
        names.push(base);
      }
    });
    if (!names.length) {
      setAttachmentUriByFilename({});
      return undefined;
    }
    Promise.all(
      names.map((n) =>
        formulusApi
          .getAttachmentUri(n)
          .then((url) => ({ n, url }))
          .catch(() => ({ n, url: null }))
      )
    ).then((pairs) => {
      if (cancelled) return;
      const map = {};
      pairs.forEach((p) => {
        if (p && p.url) map[p.n] = p.url;
      });
      setAttachmentUriByFilename(map);
    });
    return () => {
      cancelled = true;
    };
  }, [results, formulusApi]);

  useEffect(() => {
    const resolved = resolveInitialVillage(globalState.village);
    if (!resolved) {
      navigate('/');
      return;
    }
    if (village !== resolved) {
      setVillage(resolved);
    }
    if (!globalState.village) {
      updateGlobalState({ village: resolved });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time village bootstrap
  }, []);

  const filterRowControlHeight = 56;
  const sexToggleValue = filterSex === 'female' || filterSex === 'male' ? filterSex : null;

  function handleSexToggle(_e, next) {
    if (next === null) {
      setFilterSex('');
    } else {
      setFilterSex(next);
    }
  }

  return (
    <>
      <Container sx={{ px: { xs: 1, sm: 2, md: 3 } }}>
        <Grid container spacing={2}>
          <Grid
            item
            xs={12}
            sx={{
              position: 'sticky',
              top: 0,
              zIndex: 10,
              backgroundColor: 'background.default',
            }}
          >
            <Box
              sx={{
                width: '100%',
                p: { xs: 1.5, sm: 2 },
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'stretch',
                  gap: 1.5,
                  width: '100%',
                }}
              >
                <Box sx={{ flex: '2 1 220px', minWidth: 200 }}>
                  <TextField
                    id="name"
                    label="Search by Person Name"
                    variant="outlined"
                    size="medium"
                    value={name}
                    fullWidth
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') doSearch();
                    }}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        height: filterRowControlHeight,
                        borderRadius: 1,
                        alignItems: 'center',
                      },
                    }}
                  />
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'stretch', flexShrink: 0 }}>
                  <ToggleButtonGroup
                    exclusive
                    value={sexToggleValue}
                    onChange={handleSexToggle}
                    size="medium"
                    aria-label="Filter by sex"
                    sx={{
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
                        borderTopLeftRadius: (t) => t.shape.borderRadius,
                        borderBottomLeftRadius: (t) => t.shape.borderRadius,
                        borderRight: 'none',
                        '&.Mui-selected': {
                          borderRight: 'none',
                        },
                      },
                      '& .MuiToggleButton-root:last-of-type': {
                        borderTopLeftRadius: 0,
                        borderBottomLeftRadius: 0,
                        borderTopRightRadius: (t) => t.shape.borderRadius,
                        borderBottomRightRadius: (t) => t.shape.borderRadius,
                      },
                    }}
                  >
                    <ToggleButton value="female" aria-label="female">
                      <FemaleIcon sx={{ fontSize: 20, color: 'currentColor' }} />
                    </ToggleButton>
                    <ToggleButton value="male" aria-label="male">
                      <MaleIcon sx={{ fontSize: 20, color: 'currentColor' }} />
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Box>

                <Box
                  sx={{
                    flex: '1 1 200px',
                    minWidth: 180,
                    display: 'flex',
                    alignItems: 'stretch',
                  }}
                >
                  <TextField
                    select
                    label="Village"
                    InputLabelProps={{ shrink: true }}
                    value={village}
                    onChange={handleVillageChangeNative}
                    SelectProps={{
                      native: true,
                      displayEmpty: true,
                    }}
                    fullWidth
                    size="medium"
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        height: filterRowControlHeight,
                        borderRadius: 1,
                        alignItems: 'center',
                      },
                    }}
                  >
                    <option value="">All villages</option>
                    {LOCATIONS.map((loc) => (
                      <option key={loc.value} value={loc.value}>
                        {loc.label}
                      </option>
                    ))}
                  </TextField>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'stretch', flexShrink: 0 }}>
                  <Button
                    variant="outlined"
                    size="medium"
                    sx={{
                      minWidth: filterRowControlHeight,
                      width: filterRowControlHeight,
                      height: filterRowControlHeight,
                      p: 0,
                      borderRadius: 1,
                    }}
                    onClick={doSearch}
                    disabled={corpusLoading || !personFuse || name.length < 1}
                    aria-label="Search"
                  >
                    {corpusLoading ? (
                      <CircularProgress size={22} color="inherit" />
                    ) : (
                      <SearchIcon fontSize="small" />
                    )}
                  </Button>
                </Box>
              </Box>
              {results.length > 0 ? (
                <Box
                  sx={{
                    height: '1px',
                    mx: { xs: 0.5, sm: 1 },
                    backgroundColor: 'divider',
                  }}
                />
              ) : null}
            </Box>
          </Grid>

          <Grid item xs={12}>
            <ResultsTable
              results={results}
              display_variant={display_variant}
              attachmentUriByFilename={attachmentUriByFilename}
            />
          </Grid>
        </Grid>
      </Container>

      <Snackbar
        open={alertText.length > 0}
        autoHideDuration={4000}
        onClose={() => setAlertText('')}
      >
        <Alert onClose={() => setAlertText('')} severity="warning" sx={{ width: '100%' }}>
          {alertText}
        </Alert>
      </Snackbar>
    </>
  );
}

function ResultsTable(props) {
  const navigate = useNavigate();
  if (!props.results) return null;

  function dispatchPersonId(person) {
    const msg = {
      source: 'sapiens-survey-prompt',
      result: person,
    };

    window.parent.postMessage(msg, top.location.origin);
  }

  function handleClick(person) {
    if (props.display_variant === 'survey') {
      dispatchPersonId(person);
    } else {
      navigate('/person', { state: { observationId: person.observationId } });
    }
  }

  return (
    <Box
      sx={{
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
      }}
    >
      {props.results.map((v) => {
        const person = v.item;
        const baseFn = personPhotoFilenameBasename(person);
        const bridged = baseFn ? props.attachmentUriByFilename?.[baseFn] : null;
        const imgSrc = bridged || resolvePersonPhotoSrc(person, person.photo_source || 'hh_person');
        return (
          <Box
            key={person.observationId}
            sx={{
              minWidth: 0,
              width: '100%',
              maxWidth: '180px',
              justifySelf: 'center',
              '@media (min-width:600px) and (max-width:1024px) and (orientation: portrait)': {
                maxWidth: '100%',
                justifySelf: 'stretch',
              },
              '@media (min-width:900px) and (max-width:1366px) and (orientation: landscape)': {
                maxWidth: '100%',
                justifySelf: 'stretch',
              },
            }}
          >
            <Card
              sx={{
                width: '100%',
                maxWidth: '100%',
                boxSizing: 'border-box',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'all 0.15s',
                border: '1px solid',
                borderColor: 'divider',
                overflow: 'hidden',
                WebkitTapHighlightColor: 'transparent',
                '&:hover': { boxShadow: 3 },
                '&:active': { opacity: 0.8 },
              }}
              onClick={() => handleClick(person)}
            >
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  height: '240px',
                  backgroundColor: '#e0e0e0',
                  overflow: 'hidden',
                }}
              >
                <img
                  src={imgSrc}
                  alt={person.names || ''}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'top',
                    display: 'block',
                  }}
                  onError={(e) => {
                    if (e.currentTarget.src !== PLACEHOLDER_PHOTO_DATA_URI) {
                      e.currentTarget.src = PLACEHOLDER_PHOTO_DATA_URI;
                    }
                  }}
                />
                <Box
                  sx={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: '#222',
                    color: '#fff',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    p: '4px 6px',
                    overflow: 'hidden',
                    minHeight: '52px',
                    boxSizing: 'border-box',
                  }}
                >
                  <Box
                    sx={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                      lineHeight: 1.2,
                    }}
                  >
                    {person.names || '\u00a0'}
                  </Box>
                  <Box
                    sx={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      width: '100%',
                      lineHeight: 1.2,
                      mt: '1px',
                    }}
                  >
                    {person.clan?.length > 2 ? (
                      <span style={{ color: '#aaa' }}>{person.clan}</span>
                    ) : null}
                    {person.is_deceased ? (
                      <span style={{ color: '#f44336' }}> ✝</span>
                    ) : person.dob?.length ? (
                      <i> {ageInYears(person.dob)}</i>
                    ) : null}
                    {person.sex === 'female' ? (
                      <FemaleIcon
                        style={{ margin: '0 0 -2px 2px', height: '14px', color: '#f44336' }}
                      />
                    ) : (
                      <MaleIcon
                        style={{ margin: '0 0 -2px 2px', height: '14px', color: '#29b6f6' }}
                      />
                    )}
                  </Box>
                </Box>
              </Box>
            </Card>
          </Box>
        );
      })}
    </Box>
  );
}
