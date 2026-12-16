import React, { useEffect, useContext } from 'react';
import { useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import { GlobalContext } from '../assets/GlobalContext';
import {
  Container,
  Grid,
  Typography,
  Button,
  Card,
  CardContent,
  CardHeader,
  Stack,
  Backdrop,
  CircularProgress,
  SwipeableDrawer,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { anthroData } from '../utils/anthroData';
import { calculateAge, displayAdate } from '../utils/adateUtils';
import { getFormLabel } from '../utils/formLabels';
import HouseIcon from '@mui/icons-material/AddHome';
import GroupIcon from '@mui/icons-material/Group';
import util from '../assets/util';
import FormButtons from '../components/FormButtons';
import HutIcon from '@mui/icons-material/OtherHouses';
import WealthIcon from '@mui/icons-material/LocalAtm';
import VisitTable from '../components/VisitTable';
import PersonTable from '../components/PersonTable';
import DrawerHandle from '../components/DrawerHandle';
import { byHouseholdId } from '../queries/observationQueryRegistry';
import { queryFormType } from '../queries/observationQueryClient';

function parseTimeMs(v) {
  if (v == null || v === '') return 0;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Prefer form obsdate, then updatedAt, then createdAt (camelCase or snake_case). */
function observationRecencyMs(obs) {
  const survey = parseTimeMs(obs?.data?.obsdate ?? obs?.obsdate);
  if (survey > 0) return survey;
  const updated = parseTimeMs(obs?.updatedAt ?? obs?.updated_at);
  if (updated > 0) return updated;
  return parseTimeMs(obs?.createdAt ?? obs?.created_at);
}

function personRefValue(row) {
  if (!row) return '';
  return String(row.p_id || row.observationId || '').trim();
}

function previousMemberReasonLabel(reason) {
  return reason === 'died' ? 'Died' : 'Moved out';
}

export default function Household({ formulusApi }) {
  const { globalState, updateGlobalState } = useContext(GlobalContext);
  const navigate = useNavigate();
  const [village, setVillage] = React.useState();
  const [visits, setVisits] = React.useState([]);
  const [buttonOverrides, setButtonOverrides] = React.useState(false);
  const location = useLocation();
  const { hh_id, hh_number } = location.state ? location.state : {};
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [hh, setHh] = React.useState({});
  const [persons, setPersons] = React.useState([]);
  const [movedOutPersons, setMovedOutPersons] = React.useState([]);
  const [floaters, setFloaters] = React.useState([]);
  const routeFloaters = React.useMemo(
    () => (Array.isArray(location.state?.floaters) ? location.state.floaters : []),
    [location.state?.floaters]
  );

  const toggleDrawer = (newOpen) => () => {
    setDrawerOpen(newOpen);
  };

  useEffect(() => {
    util.checkAuth(
      globalState,
      updateGlobalState,
      (v) => {
        setVillage(v);
      },
      () => navigate('/')
    );
  }, [globalState, navigate, updateGlobalState]);

  useEffect(() => {
    if (!village || !hh_id) return;
    loadHouseholdData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadHouseholdData stable for hh_id/formulusApi
  }, [village, hh_id]);

  useEffect(() => {
    let cancelled = false;
    if (!village || !formulusApi) return undefined;

    if (routeFloaters.length > 0) {
      setFloaters(routeFloaters);
      return undefined;
    }

    anthroData
      .getFloatersByVillage(formulusApi, village)
      .then((rows) => {
        if (!cancelled) {
          setFloaters(Array.isArray(rows) ? rows : []);
        }
      })
      .catch((error) => {
        console.error('Error loading household floaters:', error);
        if (!cancelled) setFloaters([]);
      });

    return () => {
      cancelled = true;
    };
  }, [formulusApi, routeFloaters, village]);

  const loadHouseholdData = async () => {
    if (!hh_id || !formulusApi) return;
    util.log(`Loading household #${hh_number} (hh_id = ${hh_id}) screen`);

    const householdData = await anthroData.getHouseholdByReference(formulusApi, hh_id);
    if (!householdData) return;
    setHh(householdData);

    const allVisitsRaw = await queryFormType(formulusApi, '*', {
      includeDeleted: false,
      isDraft: false,
      filter: byHouseholdId(hh_id),
      context: `household visits ${hh_id}`,
    });

    const allVisits = allVisitsRaw.map((obs) => {
      const formType = obs.form_type || obs.formType || '';
      return {
        ...obs,
        form_type: formType,
        form_label: getFormLabel(formType),
      };
    });
    allVisits.sort((a, b) => observationRecencyMs(b) - observationRecencyMs(a));
    setVisits(allVisits);
    setButtonOverrides(getButtonOverrides(householdData, allVisits));

    const { activePersons, movedOutPersons: movedOut } =
      await anthroData.getHouseholdPersonListsByVisits(formulusApi, allVisits, hh_id);
    const personsSorted = [...activePersons].sort(
      (a, b) => observationRecencyMs(b) - observationRecencyMs(a)
    );
    const movedOutSorted = [...movedOut].sort(
      (a, b) => Number(b.previous_member_event_ts || 0) - Number(a.previous_member_event_ts || 0)
    );
    setPersons(personsSorted);
    setMovedOutPersons(movedOutSorted);
  };

  const getButtonOverrides = (household, visits) => {
    return [
      {
        form_id: 'hh_person',
        override: {
          label: 'Register Person',
          order: 0,
          variant: 'contained',
          count: visits.filter((item) => item.form_type === 'hh_person').length,
        },
      },
      {
        form_id: 'hh_hut',
        override: {
          order: 1,
          count: visits.filter((item) => item.form_type === 'hh_hut').length,
          icon: HutIcon,
        },
      },
      { form_id: 'hh_residency', override: { order: 2 } },
      { form_id: 'hh_wealth', override: { order: 3, icon: WealthIcon } },
      { form_id: 'hh_group_follow', override: { order: 4, color: 'error' } },
      { form_id: 'hh_wi_men_perception', override: { order: 5, color: 'black' } },
      { form_id: 'hh_gco_collaboration', override: { order: 6, color: 'black', icon: GroupIcon } },
      { form_id: 'de_p_movein', override: { disabled: true, hidden: true } },
    ];
  };

  const handleClose = () => {
    setOpen(false);
  };

  const getJsonMap = function (household) {
    const jm = { ...household };
    jm.hh_hoh_male = jm.hoh_male;
    jm.hh_hoh_female = jm.hoh_female;
    // Canonical household link for downstream forms.
    jm.hh_id = jm.observationId;
    jm.hh_number = household.hh_number ?? hh_number ?? null;
    jm.obsdate = new Date().toISOString();
    jm.village = jm.village || village;
    return jm;
  };

  const addForm = async (formName, jsonMap) => {
    setOpen(true);
    const jm = jsonMap ?? getJsonMap(hh);
    if (!formulusApi) {
      setOpen(false);
      return;
    }
    try {
      const result = await formulusApi.openFormplayer(formName, jm, {});
      // OMO-aligned behavior: household membership is derived from hh_person links
      // and de_p_movein events, not by mutating hh_person after the event form.
      return result;
    } finally {
      setTimeout(() => setOpen(false), 3000);
      loadHouseholdData();
    }
  };

  const personRowFunction = function (p) {
    navigate('/person', {
      state: { observationId: p.observationId, hh_id: hh.observationId, hh_number: hh.hh_number },
    });
  };

  const floaterRowFunction = async function (p) {
    const result = await addForm('de_p_movein', {
      hh_id: hh.observationId,
      hh_number: hh.hh_number,
      hh_hoh_male: hh.hoh_male,
      hh_hoh_female: hh.hoh_female,
      p_id: p.p_id || p.observationId,
      p_sex: p.sex,
      p_dob: p.dob,
      p_names: p.names,
      p_clan: p.clan,
      p_name_father: p.name_father,
      p_name_mother: p.name_mother,
    });
    if (result?.status === 'form_submitted' || result?.status === 'form_updated') {
      const movedRef = personRefValue(p);
      setFloaters((prev) => prev.filter((row) => personRefValue(row) !== movedRef));
    }
  };

  return (
    <>
      <DrawerHandle
        onClick={toggleDrawer(true)}
        hidden={drawerOpen}
        ariaLabel="Open household options"
      />
      <SwipeableDrawer
        open={drawerOpen}
        onOpen={toggleDrawer(true)}
        onClose={toggleDrawer(false)}
        anchor="left"
        disableSwipeToOpen={false}
        swipeAreaWidth={20}
        ModalProps={{
          keepMounted: true,
          disableScrollLock: true,
          disablePortal: true,
        }}
      >
        <Stack spacing={1} padding={2} width={290 + 'px'}>
          <Card style={{ marginBottom: '20px' }}>
            <CardContent>
              <Typography variant="h6" sx={{ flexGrow: 1 }} style={{ marginBottom: 20 + 'px' }}>
                <Button
                  component={RouterLink}
                  to="/"
                  aria-label="Go to village"
                  variant="text"
                  style={{ margin: 0, padding: 0, fontSize: 'inherit' }}
                >
                  {village}
                </Button>
                &nbsp;&middot;
                <Button
                  component={RouterLink}
                  to="/"
                  disabled={true}
                  aria-label="Go to household"
                  variant="text"
                  style={{
                    margin: 0,
                    color: 'black',
                    padding: 0,
                    fontSize: 'inherit',
                    paddingLeft: '6px',
                    minWidth: 0,
                  }}
                >
                  {hh.hh_number}
                </Button>
              </Typography>
              <Typography
                variant="normal2"
                sx={{ flexGrow: 1 }}
                style={{ marginBottom: '20px', lineHeight: '150%' }}
              >
                <b>Senior male: </b>
                {hh.hoh_male}
                <br />
                <b>Senior female: </b>
                {hh.hoh_female}
                <br />
                <b>Regdate: </b>
                {displayAdate(hh.obsdate || hh.data?.obsdate)}
                <br />
                &nbsp;
              </Typography>
            </CardContent>
          </Card>
          {buttonOverrides && (
            <FormButtons
              typePrefix="hh"
              fnAddForm={addForm}
              overrides={buttonOverrides}
              formulusApi={formulusApi}
            />
          )}
        </Stack>
      </SwipeableDrawer>
      <Container sx={{ px: { xs: 1, sm: 2, md: 3 }, py: { xs: 1, sm: 2 } }}>
        <Grid container spacing={{ xs: 2, sm: 3 }}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                title={`People in household #${hh.hh_number}`}
                subheader={`${hh.hoh_male || '–'} / ${hh.hoh_female || '–'}`}
                titleTypographyProps={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}
              />
              <CardContent sx={{ px: { xs: 1, sm: 2 }, pt: 0 }}>
                <PersonTable persons={persons} rowFunction={personRowFunction} hideIdColumn />
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card>
              <CardHeader
                title="Previous visits in this household"
                titleTypographyProps={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}
              />
              <CardContent sx={{ px: { xs: 1, sm: 2 }, pt: 0 }}>
                <VisitTable visits={visits} formulusApi={formulusApi} />
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card>
              <CardHeader
                title={`Floaters in ${village}`}
                titleTypographyProps={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}
              />
              <CardContent sx={{ px: { xs: 1, sm: 2 }, pt: 0 }}>
                {floaters?.length > 0 ? (
                  <PersonTable
                    persons={floaters}
                    rowIcon={HouseIcon}
                    rowFunction={floaterRowFunction}
                  />
                ) : (
                  <Typography color="text.secondary">
                    No floaters registered in this village.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card>
              <CardHeader
                title={`Previous members of household #${hh.hh_number}`}
                titleTypographyProps={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}
              />
              <CardContent sx={{ px: { xs: 1, sm: 2 }, pt: 0 }}>
                {movedOutPersons?.length > 0 ? (
                  <TableContainer sx={{ width: '100%' }}>
                    <Table aria-label="Previous household members table">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 'bold' }}>Names</TableCell>
                          <TableCell sx={{ fontWeight: 'bold' }}>Age</TableCell>
                          <TableCell sx={{ fontWeight: 'bold' }}>Status</TableCell>
                          <TableCell sx={{ fontWeight: 'bold' }}>Event date</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {movedOutPersons.map((p) => (
                          <TableRow
                            key={`previous-member-${p.observationId || p.p_id || p.p_num}`}
                            hover
                            onClick={() => personRowFunction(p)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                personRowFunction(p);
                              }
                            }}
                            sx={{ cursor: 'pointer' }}
                          >
                            <TableCell>{p.names || p.full_name || 'N/A'}</TableCell>
                            <TableCell>
                              {(calculateAge(p.dob) ??
                                (p.p_age_participant_estimate != null
                                  ? `~${p.p_age_participant_estimate}`
                                  : null)) ||
                                'N/A'}
                            </TableCell>
                            <TableCell>
                              {previousMemberReasonLabel(p.previous_member_reason)}
                            </TableCell>
                            <TableCell>{displayAdate(p.previous_member_event_date)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : (
                  <Typography color="text.secondary">
                    No previous household members registered.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Backdrop
          sx={{ color: '#fff', zIndex: (theme) => theme.zIndex.drawer + 1 }}
          open={open}
          onClick={handleClose}
        >
          <CircularProgress color="inherit" />
        </Backdrop>
      </Container>
    </>
  );
}
