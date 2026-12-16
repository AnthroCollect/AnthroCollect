import { useEffect, useContext, useState } from 'react';
import HouseholdIcon from '@mui/icons-material/GroupAdd';
import PersonIcon from '@mui/icons-material/PersonPin';
import SearchIcon from '@mui/icons-material/Search';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import {
  Divider,
  Grid,
  Button,
  Card,
  CardContent,
  CardHeader,
  Backdrop,
  CircularProgress,
  Container,
  Typography,
  Box,
} from '@mui/material';

import { useNavigate, Link as RouterLink } from 'react-router-dom';
import HouseholdTable from '../components/HouseholdTable';
import util from '../assets/util';
import { GlobalContext } from '../assets/GlobalContext';
import { LOCATIONS } from '../utils/locations';
import { anthroData } from '../utils/anthroData';

export default function Home({ formulusApi }) {
  const { globalState, updateGlobalState } = useContext(GlobalContext);
  const _navigate = useNavigate();
  const [selectedLocation, setSelectedLocation] = useState('');
  const [open, setOpen] = useState(false);
  const [householdRefreshKey, setHouseholdRefreshKey] = useState(0);
  const [villageFloaters, setVillageFloaters] = useState([]);

  useEffect(() => {
    if (formulusApi && formulusApi.getCurrentUser) {
      formulusApi
        .getCurrentUser()
        .then((userInfo) => {
          updateGlobalState({ username: userInfo.username });
        })
        .catch((error) => {
          console.warn('Could not get username from Formulus API:', error);
          const cached = util.getStoredUserVillage();
          if (cached.username) {
            updateGlobalState({ username: cached.username });
          }
        });
    }

    util.checkAuth(
      globalState,
      updateGlobalState,
      (v) => {
        setSelectedLocation(v);
      },
      () => {
        // No cached village - stay on home screen for village selection
        console.log('No cached village found - showing village selection');
      }
    );
  }, [formulusApi, globalState, updateGlobalState]);

  useEffect(() => {
    let cancelled = false;
    if (!formulusApi || !selectedLocation) {
      setVillageFloaters([]);
      return () => {
        cancelled = true;
      };
    }

    anthroData
      .getFloatersByVillage(formulusApi, selectedLocation)
      .then((rows) => {
        if (!cancelled) {
          setVillageFloaters(Array.isArray(rows) ? rows : []);
        }
      })
      .catch((error) => {
        console.error('Error loading village floaters:', error);
        if (!cancelled) {
          setVillageFloaters([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [formulusApi, selectedLocation, householdRefreshKey]);

  const handleClose = () => {
    setOpen(false);
  };

  const addForm = async (formName, jsonMap) => {
    if (!formulusApi) {
      console.error('Formulus API not available');
      return;
    }

    setOpen(true);
    const rawParams = jsonMap ?? { village: selectedLocation };
    const params =
      formName === 'hh_person' && rawParams && typeof rawParams === 'object'
        ? anthroData.sanitizeHhPersonFormData({ ...rawParams })
        : rawParams;

    try {
      const result = await formulusApi.openFormplayer(formName, params, {});
      console.log('Form result:', result);
      const changed = result?.status === 'form_submitted' || result?.status === 'form_updated';
      if (changed) {
        setHouseholdRefreshKey((k) => k + 1);
      }
      setTimeout(() => setOpen(false), 2000);
    } catch (error) {
      console.error('Error opening form:', error);
      setOpen(false);
    }
  };

  const addHousehold = async function () {
    if (!selectedLocation) {
      alert('Please select a location first');
      return;
    }

    const households = await anthroData.getHouseholds(formulusApi, selectedLocation);
    const maxHousehold = households.reduce((max, hh) => {
      const value = hh.hh_number ?? 0;
      return Number.isFinite(value) ? Math.max(max, value) : max;
    }, 0);
    const suggested_hh_num = maxHousehold + 1;
    addForm('household', {
      hh_village_name: selectedLocation,
      suggested_hh_num,
      obsdate: new Date().toISOString(),
    });
  };

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 'calc(100vh - 140px)',
        backgroundColor: (theme) => theme.palette.background.default,
        color: (theme) => theme.palette.text.primary,
        overflow: 'auto',
      }}
    >
      <Container
        maxWidth="lg"
        sx={{
          px: { xs: 1, sm: 2, md: 3 },
          py: { xs: 2, sm: 3 },
        }}
      >
        <Grid container spacing={1}>
          {/* Action Buttons */}
          <Grid item xs={4} sm={4} md={4}>
            <Button
              component={RouterLink}
              to="/search"
              aria-label="Search"
              variant="outlined"
              fullWidth
              size="medium"
              startIcon={<SearchIcon fontSize="small" />}
              sx={{
                py: { xs: 1, sm: 1.25, md: 1.75 },
                minWidth: 0,
                fontSize: { xs: '0.75rem', sm: '0.875rem', md: '1rem' },
                whiteSpace: 'nowrap',
              }}
            >
              Find Person
            </Button>
          </Grid>
          <Grid item xs={4} sm={4} md={4}>
            <Button
              onClick={addHousehold}
              aria-label="New household"
              variant="contained"
              fullWidth
              size="medium"
              startIcon={<HouseholdIcon fontSize="small" />}
              disabled={!selectedLocation}
              sx={{
                py: { xs: 1, sm: 1.25, md: 1.75 },
                minWidth: 0,
                fontSize: { xs: '0.75rem', sm: '0.875rem', md: '1rem' },
                whiteSpace: 'nowrap',
              }}
            >
              New Household
            </Button>
          </Grid>
          <Grid item xs={4} sm={4} md={4}>
            <Button
              onClick={() =>
                addForm('hh_person', {
                  village: selectedLocation,
                })
              }
              aria-label="New person"
              variant="outlined"
              fullWidth
              size="medium"
              startIcon={<PersonIcon fontSize="small" />}
              disabled={!selectedLocation}
              sx={{
                py: { xs: 1, sm: 1.25, md: 1.75 },
                minWidth: 0,
                fontSize: { xs: '0.75rem', sm: '0.875rem', md: '1rem' },
                whiteSpace: 'nowrap',
              }}
            >
              New Person
            </Button>
          </Grid>
          {/* Household list */}
          <Grid item xs={12}>
            <Card
              elevation={0}
              sx={{
                borderRadius: 2,
                border: '1px solid',
                borderColor: (theme) =>
                  theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
                backgroundColor: (theme) => theme.palette.background.paper,
                boxShadow: 'none',
              }}
            >
              <Box sx={{ m: 2.5 }}>
                <CardHeader
                  title={
                    <Box display="flex" alignItems="center" gap={1}>
                      <LocationOnIcon color="primary" />
                      <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                        {`Households in ${LOCATIONS.find((l) => l.value === selectedLocation)?.label?.toUpperCase() || 'SELECTED LOCATION'}`}
                      </Typography>
                    </Box>
                  }
                />
                <CardContent sx={{ px: { xs: 1, sm: 2 } }}>
                  <Divider sx={{ mb: 2 }} />
                  {selectedLocation ? (
                    <HouseholdTable
                      village={selectedLocation}
                      formulusApi={formulusApi}
                      refreshKey={householdRefreshKey}
                      floaters={villageFloaters}
                    />
                  ) : (
                    <Box
                      display="flex"
                      justifyContent="center"
                      alignItems="center"
                      py={8}
                      textAlign="center"
                    >
                      <Typography color="text.secondary" variant="h6">
                        Please select a location to view households
                      </Typography>
                    </Box>
                  )}
                </CardContent>
              </Box>
            </Card>
          </Grid>
        </Grid>

        <Backdrop
          sx={{
            color: '#fff',
            zIndex: (theme) => theme.zIndex.drawer + 1,
            backdropFilter: 'blur(4px)',
          }}
          open={open}
          onClick={handleClose}
        >
          <Box display="flex" flexDirection="column" alignItems="center" gap={2}>
            <CircularProgress color="inherit" size={48} />
            <Typography variant="body1">Opening form...</Typography>
          </Box>
        </Backdrop>
      </Container>
    </Box>
  );
}
