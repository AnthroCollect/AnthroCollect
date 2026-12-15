import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  Button,
  Box,
  Pagination,
  Typography,
  CircularProgress,
  TextField,
  ToggleButtonGroup,
  ToggleButton,
} from '@mui/material';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import MaleIcon from '@mui/icons-material/Male';
import FemaleIcon from '@mui/icons-material/Female';
import { useNavigate } from 'react-router-dom';
import { anthroData } from '../utils/anthroData';

const filterRowControlHeight = 56;

function getMaleHoh(hh) {
  return String(hh.hoh_male || hh.hh_hoh_male || '').trim();
}

function getFemaleHoh(hh) {
  return String(hh.hoh_female || hh.hh_hoh_female || '').trim();
}

export default function HouseholdTable({ village, formulusApi, refreshKey = 0, floaters = [] }) {
  const [households, setHouseholds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [hohSearchScope, setHohSearchScope] = useState('');
  const navigate = useNavigate();
  const inFlightRef = useRef(false);
  const pendingRef = useRef(false);
  const pendingBackgroundRef = useRef(true);
  const currentVillageRef = useRef(village);
  const requestIdRef = useRef(0);

  // Pagination state
  const [page, setPage] = useState(1);
  const [rowsPerPage] = useState(9); // Fixed at 9 rows per page

  useEffect(() => {
    currentVillageRef.current = village;
  }, [village]);

  const runLoad = useCallback(
    async ({ background = false } = {}) => {
      if (!village || !formulusApi) return;

      inFlightRef.current = true;
      let nextBackground = background;
      let shouldContinue = true;

      while (shouldContinue) {
        const requestId = ++requestIdRef.current;
        const requestVillage = currentVillageRef.current;

        if (!nextBackground) {
          setLoading(true);
        }
        setError(null);

        try {
          const householdData = await anthroData.getHouseholds(formulusApi, requestVillage);

          // Only apply latest request results for the currently selected village.
          if (requestId === requestIdRef.current && requestVillage === currentVillageRef.current) {
            setHouseholds(householdData);
          }
        } catch (err) {
          setError('Failed to load households');
          console.error('Error loading households:', err);
        } finally {
          if (!nextBackground) {
            setLoading(false);
          }
        }

        if (!pendingRef.current) {
          shouldContinue = false;
        } else {
          pendingRef.current = false;
          nextBackground = pendingBackgroundRef.current;
          pendingBackgroundRef.current = true;
        }
      }

      inFlightRef.current = false;
    },
    [formulusApi, village]
  );

  const queueLoad = useCallback(
    ({ background = false } = {}) => {
      if (!village || !formulusApi) return;

      if (inFlightRef.current) {
        pendingRef.current = true;
        // Any foreground request should force the queued refresh to run in foreground.
        if (!background) {
          pendingBackgroundRef.current = false;
        }
        return;
      }

      pendingRef.current = false;
      pendingBackgroundRef.current = true;
      void runLoad({ background });
    },
    [formulusApi, village, runLoad]
  );

  useEffect(() => {
    if (village && formulusApi) {
      queueLoad();
    }
  }, [village, formulusApi, refreshKey, queueLoad]);

  useEffect(() => {
    setPage(1);
  }, [village, searchQuery, hohSearchScope]);

  useEffect(() => {
    if (!village || !formulusApi) return undefined;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        queueLoad({ background: true });
      }
    }, 30000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [village, formulusApi, queueLoad]);

  useEffect(() => {
    if (!village || !formulusApi) return undefined;

    const onFocus = () => {
      queueLoad({ background: true });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        queueLoad({ background: true });
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [village, formulusApi, queueLoad]);

  const displayedHouseholds = useMemo(() => {
    const sorted = [...households].sort((a, b) => {
      const ma = getMaleHoh(a);
      const fa = getFemaleHoh(a);
      const mb = getMaleHoh(b);
      const fb = getFemaleHoh(b);
      const c = fa.localeCompare(fb, undefined, { sensitivity: 'base' });
      if (c !== 0) return c;
      return ma.localeCompare(mb, undefined, { sensitivity: 'base' });
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((hh) => {
      const m = getMaleHoh(hh).toLowerCase();
      const f = getFemaleHoh(hh).toLowerCase();
      if (hohSearchScope === 'male') return m.includes(q);
      if (hohSearchScope === 'female') return f.includes(q);
      return m.includes(q) || f.includes(q);
    });
  }, [households, searchQuery, hohSearchScope]);

  // Calculate pagination values
  const totalHouseholds = displayedHouseholds.length;
  const totalPages = Math.max(1, Math.ceil(totalHouseholds / rowsPerPage));

  // Get current page data
  const indexOfLastHousehold = page * rowsPerPage;
  const indexOfFirstHousehold = indexOfLastHousehold - rowsPerPage;
  const currentHouseholds = displayedHouseholds.slice(indexOfFirstHousehold, indexOfLastHousehold);

  // Handle page change
  const handlePageChange = (event, newPage) => {
    setPage(newPage);
  };

  const scopeToggleValue =
    hohSearchScope === 'female' || hohSearchScope === 'male' ? hohSearchScope : null;

  function handleScopeToggle(_e, next) {
    if (next === null) {
      setHohSearchScope('');
    } else {
      setHohSearchScope(next);
    }
  }

  // Handle row click - navigate to household screen
  const handleRowClick = (hh) => {
    navigate('/hh', {
      state: {
        observationId: hh.observationId,
        hh_id: hh.observationId,
        hh_number: hh.hh_number ?? hh.hh_num ?? null,
        floaters,
      },
    });
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" py={4}>
        <CircularProgress />
        <Typography variant="body2" sx={{ ml: 2 }}>
          Loading households...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box textAlign="center" py={4}>
        <Typography color="error">{error}</Typography>
        <Button onClick={() => queueLoad()} sx={{ mt: 2 }}>
          Retry
        </Button>
      </Box>
    );
  }

  if (households.length === 0) {
    return (
      <Box textAlign="center" py={4}>
        <Typography color="text.secondary">No households found in {village}</Typography>
      </Box>
    );
  }

  if (displayedHouseholds.length === 0) {
    return (
      <Box textAlign="center" py={4}>
        <Typography color="text.secondary">No households match your search</Typography>
        <Button
          variant="text"
          onClick={() => {
            setSearchQuery('');
            setHohSearchScope('');
          }}
          sx={{ mt: 1 }}
        >
          Clear search
        </Button>
      </Box>
    );
  }

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'stretch',
          gap: 1.5,
          width: '100%',
          mb: 2,
        }}
      >
        <Box sx={{ flex: '2 1 200px', minWidth: 160 }}>
          <TextField
            label="Search head of household"
            placeholder="Female HoH A–Z, then male"
            variant="outlined"
            size="medium"
            value={searchQuery}
            fullWidth
            onChange={(e) => setSearchQuery(e.target.value)}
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
            value={scopeToggleValue}
            onChange={handleScopeToggle}
            size="medium"
            aria-label="Match male or female head name"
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
            }}
          >
            <ToggleButton value="female" aria-label="Female head only">
              <FemaleIcon sx={{ fontSize: 20, color: 'currentColor' }} />
            </ToggleButton>
            <ToggleButton value="male" aria-label="Male head only">
              <MaleIcon sx={{ fontSize: 20, color: 'currentColor' }} />
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>

      <TableContainer sx={{ width: '100%' }}>
        <Table aria-label="households table" sx={{ marginTop: 0 }}>
          <TableHead>
            <TableRow>
              <TableCell
                component="th"
                sx={{
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  fontWeight: 'bold',
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Household
              </TableCell>
              <TableCell
                sx={{
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Male HoH
              </TableCell>
              <TableCell
                sx={{
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Female HoH
              </TableCell>
              <TableCell
                sx={{
                  display: { xs: 'none', sm: 'table-cell' },
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Reg.date
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currentHouseholds.map((hh) => {
              const hhNumLabel = hh.hh_number ?? hh.hh_num;
              const hhNumDisplay =
                hhNumLabel != null && hhNumLabel !== '' ? String(hhNumLabel) : 'N/A';
              const maleDisplay = getMaleHoh(hh) || 'N/A';
              const femaleDisplay = getFemaleHoh(hh) || 'N/A';
              return (
                <TableRow
                  key={hh.observationId}
                  hover
                  onClick={() => handleRowClick(hh)}
                  role="button"
                  tabIndex={0}
                  aria-label={`View household ${hhNumDisplay}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleRowClick(hh);
                    }
                  }}
                  sx={{
                    '&:last-child td, &:last-child th': { border: 0 },
                    cursor: 'pointer',
                    minHeight: '48px', // Minimum touch target size for mobile (Material Design 3)
                    '&:active': {
                      backgroundColor: 'action.selected',
                    },
                    // Better touch feedback on mobile
                    WebkitTapHighlightColor: 'transparent',
                    transition: 'background-color 0.2s ease',
                  }}
                >
                  <TableCell
                    component="th"
                    scope="row"
                    sx={{
                      fontWeight: 'bold',
                      fontSize: { xs: '0.875rem', sm: '1rem' },
                      py: { xs: 2, sm: 2.5 }, // Larger padding for easier tapping (48px min touch target)
                    }}
                  >
                    # {hhNumDisplay}
                  </TableCell>
                  <TableCell
                    sx={{
                      fontSize: { xs: '0.875rem', sm: '1rem' },
                      py: { xs: 2, sm: 2.5 },
                    }}
                  >
                    {maleDisplay}
                  </TableCell>
                  <TableCell
                    sx={{
                      fontSize: { xs: '0.875rem', sm: '1rem' },
                      py: { xs: 2, sm: 2.5 },
                    }}
                  >
                    {femaleDisplay}
                  </TableCell>
                  <TableCell
                    sx={{
                      display: { xs: 'none', sm: 'table-cell' },
                      fontSize: { xs: '0.875rem', sm: '1rem' },
                      py: { xs: 2, sm: 2.5 },
                    }}
                  >
                    {hh.createdAt ? new Date(hh.createdAt).toLocaleDateString() : 'N/A'}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination controls - mobile optimized */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          mt: 2,
          mb: 2,
          px: 1,
        }}
      >
        <Pagination
          count={totalPages}
          page={page}
          onChange={handlePageChange}
          color="primary"
          showFirstButton
          showLastButton
          size="medium"
          sx={{
            '& .MuiPaginationItem-root': {
              minWidth: { xs: '36px', sm: '40px' },
              height: { xs: '36px', sm: '40px' },
              fontSize: { xs: '0.875rem', sm: '1rem' },
            },
          }}
        />
      </Box>
    </>
  );
}
