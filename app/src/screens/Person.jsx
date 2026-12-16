import React, { useEffect, useContext } from 'react';
import { useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import { GlobalContext } from '../assets/GlobalContext';
import { anthroData } from '../utils/anthroData';
import GroupIcon from '@mui/icons-material/Group';
import PeopleIcon from '@mui/icons-material/People';
import WcIcon from '@mui/icons-material/Wc';
import WealthIcon from '@mui/icons-material/AttachMoney';
import BungalowOutlinedIcon from '@mui/icons-material/BungalowOutlined';
import ClearIcon from '@mui/icons-material/Clear';
import ScaleIcon from '@mui/icons-material/Scale';
import ThumbUpOffAltIcon from '@mui/icons-material/ThumbUpOffAlt';
import {
  Container,
  Divider,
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
} from '@mui/material';
import util from '../assets/util';
import { displayAdate } from '../utils/adateUtils';
import { getFormLabel } from '../utils/formLabels';
import { byPersonRefs } from '../queries/observationQueryRegistry';
import { queryFormType } from '../queries/observationQueryClient';
import VisitTable from '../components/VisitTable';
import FormButtons from '../components/FormButtons';
import FormPhoto from '../components/FormPhoto';
import DrawerHandle from '../components/DrawerHandle';
import RankingIcon from '@mui/icons-material/UnfoldMore';

/** Normalize hh_person sex for form visibility (male vs female ranking, etc.). */
function normalizePersonSex(person) {
  if (!person || typeof person !== 'object') return '';
  const raw =
    person.sex ??
    person.data?.sex ??
    person.p_sex ??
    person.data?.p_sex ??
    person.gender ??
    person.data?.gender;
  if (raw === undefined || raw === null || raw === '') return '';
  const s = String(raw).trim().toLowerCase();
  if (['male', 'm', 'man', 'boy', '1'].includes(s)) return 'male';
  if (['female', 'f', 'woman', 'girl', '2'].includes(s)) return 'female';
  return s;
}

function personRefCandidates(personLike) {
  const refs = [];
  const values = [
    personLike?.p_id,
    personLike?.p_num,
    personLike?.observationId,
    personLike?.data?.p_id,
    personLike?.data?.p_num,
  ];
  values.forEach((value) => {
    const text = String(value || '').trim();
    if (text && !refs.includes(text)) refs.push(text);
  });
  return refs;
}

function observationRecencyMs(obs) {
  const survey = new Date(obs?.data?.obsdate || obs?.obsdate || 0).getTime();
  if (Number.isFinite(survey) && survey > 0) return survey;
  const updated = new Date(obs?.updatedAt || obs?.updated_at || 0).getTime();
  if (Number.isFinite(updated) && updated > 0) return updated;
  const created = new Date(obs?.createdAt || obs?.created_at || 0).getTime();
  return Number.isFinite(created) ? created : 0;
}

function buildPersonOverlayFromVisits(basePersonObs, allVisits) {
  if (!basePersonObs) return null;
  const refs = new Set(personRefCandidates(basePersonObs));
  const consentObs = allVisits.filter(
    (obs) =>
      (obs.form_type || obs.formType) === 'p_consent' &&
      refs.has(String(obs.data?.p_id || '').trim()) &&
      !obs.deleted &&
      !obs.isDraft
  );
  const deathObs = allVisits.filter(
    (obs) =>
      (obs.form_type || obs.formType) === 'de_p_death' &&
      refs.has(String(obs.data?.p_id || '').trim()) &&
      !obs.deleted &&
      !obs.isDraft
  );
  const latestConsent = [...consentObs].sort(
    (a, b) => observationRecencyMs(b) - observationRecencyMs(a)
  )[0];
  const latestPhotoConsent = [...consentObs]
    .filter((obs) => obs?.data?.p_photo_update && typeof obs.data.p_photo_update === 'object')
    .sort((a, b) => observationRecencyMs(b) - observationRecencyMs(a))[0];

  const merged = {
    observationId: basePersonObs.observationId,
    createdAt: basePersonObs.createdAt,
    updatedAt: basePersonObs.updatedAt,
    village: anthroData.getVillageFromData(basePersonObs.data),
    ...(basePersonObs.data || {}),
  };
  if (latestConsent?.data?.p_name_new === 'yes' && latestConsent?.data?.p_name_update) {
    merged.names = latestConsent.data.p_name_update;
  }
  const consentPhotoFilename = latestPhotoConsent?.data?.p_photo_update?.filename || '';
  if (consentPhotoFilename) {
    merged.photo_filename = consentPhotoFilename;
    merged.photo_source = 'p_consent';
    merged.photo_instance_id = latestPhotoConsent.observationId;
  }
  merged.is_deceased = deathObs.length > 0;
  return anthroData.sanitizeHhPersonFormData(merged);
}

export default function Person({ formulusApi }) {
  const { globalState, updateGlobalState } = useContext(GlobalContext);
  const navigate = useNavigate();
  const [village, setVillage] = React.useState();
  const [married, setMarried] = React.useState(null);
  const [visits, setVisits] = React.useState([]);
  const [buttonOverrides, setButtonOverrides] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [person, setPerson] = React.useState({});
  const location = useLocation();
  const { observationId, hh_id, hh_number } = location.state ? location.state : {};

  const getPersonId = (p) => p?.p_id || p?.p_num || p?.observationId;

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
    if (!village || !observationId) return;
    loadPersonData(observationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when observationId changes
  }, [village, observationId]);

  const loadPersonData = async (personRef) => {
    if (!formulusApi) return;
    const personRefs = personRefCandidates({
      observationId,
      p_id: personRef,
      p_num: personRef,
    });
    const filter = byPersonRefs(personRefs);
    if (!filter) {
      setVisits([]);
      setButtonOverrides(getButtonOverrides(person, []));
      return;
    }

    const allVisitsRaw = await queryFormType(formulusApi, '*', {
      includeDeleted: false,
      isDraft: false,
      filter,
      context: `person page visits ${personRef || observationId}`,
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

    const personRegistrations = allVisits.filter(
      (obs) => (obs.form_type || obs.formType) === 'hh_person'
    );
    const basePersonObs =
      personRegistrations.find((obs) => obs.observationId === observationId) ||
      [...personRegistrations].sort((a, b) => observationRecencyMs(b) - observationRecencyMs(a))[0];

    let displayPerson = person;
    if (basePersonObs) {
      const mergedPerson = buildPersonOverlayFromVisits(basePersonObs, allVisits);
      if (mergedPerson) {
        displayPerson = mergedPerson;
        setPerson(mergedPerson);
        setMarried(mergedPerson?.data?.marital_status || mergedPerson?.marital_status || 'unknown');
      }
    }

    setVisits(allVisits);
    setButtonOverrides(getButtonOverrides(displayPerson, allVisits));
  };

  const toggleDrawer = (newOpen) => () => {
    setDrawerOpen(newOpen);
  };

  /** First defined household scalar (preserves 0); never null/undefined so JSON Schema stays valid. */
  const pickHhScalar = function () {
    for (let i = 0; i < arguments.length; i++) {
      const v = arguments[i];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return '';
  };

  const cleanReadonlyString = function (v) {
    if (v === undefined || v === null) return '';
    const s = String(v).trim();
    if (s === '' || s.toUpperCase() === 'N/A') return '';
    return s;
  };

  const getJsonMap = function (p) {
    const rawHhNum = pickHhScalar(p.hh_number, hh_number);
    const hhNumberValue = rawHhNum === '' ? null : rawHhNum;
    return {
      obsdate: new Date().toISOString(),
      p_id: getPersonId(p),
      p_names: p.names,
      p_dob: p.dob,
      p_sex: normalizePersonSex(p),
      p_clan: p.clan,
      p_name_father: p.name_father,
      p_name_mother: p.name_mother,
      hh_id: pickHhScalar(hh_id, p.hh_id),
      hh_number: hhNumberValue,
      hh_hoh_male: cleanReadonlyString(p.hh_hoh_male),
      hh_hoh_female: cleanReadonlyString(p.hh_hoh_female),
      village: p.village || village,
    };
  };

  const getButtonOverrides = function (_person, _visits) {
    const overrides = [
      { form_id: 'p_consent', override: { order: 0, color: 'warning', icon: ThumbUpOffAltIcon } },
      { form_id: 'p_payment', override: { order: 1, color: 'warning', icon: WealthIcon } },
      { form_id: 'p_kinship', override: { order: 2, color: 'error', icon: GroupIcon } },
      { form_id: 'p_marital_repro_history', override: { order: 3, color: 'error', icon: WcIcon } },
      {
        form_id: 'p_close_relationship',
        override: { order: 5, color: 'blue', icon: PeopleIcon, label: 'CLOSE RELATIONSHIP' },
      },
      {
        form_id: 'p_perceived_social_support',
        override: { order: 6, color: 'blue', icon: PeopleIcon, label: 'PER. SOCIAL SUPPORT' },
      },
      {
        form_id: 'p_valued_contributions',
        override: { order: 7, color: 'blue', icon: PeopleIcon, label: 'VALUED CONTRIBUTION' },
      },
      {
        form_id: 'p_anthropometrics',
        override: { order: 9, color: 'blue', icon: ScaleIcon, label: 'ANTHROPOMETRICS' },
      },
      {
        form_id: 'p_pathway_adulthood',
        override: { order: 8, color: 'blue', icon: PeopleIcon, label: 'PATHWAY ADULTHOOD' },
      },

      {
        form_id: 'p_ranking',
        override: { order: 10, color: 'red', icon: RankingIcon },
      },
      {
        form_id: 'p_marital_repro_history_update',
        override: { order: 4, color: 'warning', icon: WcIcon },
      },
      {
        form_id: 'de_p_moveout',
        override: { order: 23, color: 'gray', icon: BungalowOutlinedIcon, label: 'MOVE OUT' },
      },
      {
        form_id: 'de_p_death',
        override: { order: 24, color: 'gray', icon: ClearIcon, label: 'DEATH' },
      },
      { form_id: 'de_p_movein', override: { hidden: true } },
    ];
    return overrides;
  };

  const addForm = async (formName, jsonMap) => {
    if (person.is_deceased) {
      util.error('Cannot add form to deceased person');
      if (!confirm('Are you sure you want to add a form to a deceased person?')) {
        return;
      }
    }
    setOpen(true);
    const jm = jsonMap ?? getJsonMap(person);
    if (!formulusApi) {
      setOpen(false);
      return;
    }
    try {
      await formulusApi.openFormplayer(formName, jm, {});
    } finally {
      setTimeout(() => setOpen(false), 3000);
      await loadPersonData(getPersonId(person));
    }
  };

  return (
    <>
      <DrawerHandle
        onClick={toggleDrawer(true)}
        hidden={drawerOpen}
        ariaLabel="Open person options"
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
              to="/hh"
              state={{
                hh_id: person.hh_id,
                hh_number,
              }}
              aria-label="Go to household"
              variant="text"
              style={{
                margin: 0,
                padding: 0,
                fontSize: 'inherit',
                paddingLeft: '6px',
                minWidth: 0,
              }}
            >
              {hh_number}
            </Button>
            &nbsp;&middot;
            <Button
              component={RouterLink}
              to="/"
              disabled={true}
              aria-label="Go to person"
              variant="text"
              style={{
                margin: 0,
                padding: 0,
                paddingLeft: '6px',
                fontSize: 'inherit',
                minWidth: 0,
                color: 'black',
              }}
            >
              {person.p_num || person.p_id || person.observationId}
            </Button>
          </Typography>
          <Divider />
          <Typography
            variant="normal2"
            sx={{ flexGrow: 1 }}
            style={{ margin: '20px 0', lineHeight: '150%' }}
          >
            <b>Name: </b>
            {person.is_deceased ? person.names + ' (✝)' : person.names}
            <br />
            <FormPhoto person={person} formulusApi={formulusApi} />
            <br />
            <b>Mother: </b>
            {person.name_mother}
            <br />
            <b>Father: </b>
            {person.name_father}
            <br />
            <b>Clan: </b>
            {person.clan}
            <br />
            <b>Regdate: </b>
            {displayAdate(person.obsdate || person.data?.obsdate)}
            <br />
            <b>Marital status: </b>
            {married ? married : '?'}
            <br />
            &nbsp;
            <br />
            <Divider style={{ marginBottom: '20px' }} />
            {buttonOverrides && (
              <FormButtons
                typePrefix="p"
                fnAddForm={addForm}
                overrides={buttonOverrides}
                formulusApi={formulusApi}
              />
            )}
          </Typography>
        </Stack>
      </SwipeableDrawer>
      <Container sx={{ px: { xs: 1, sm: 2, md: 3 }, py: { xs: 1, sm: 2 } }}>
        <Grid container spacing={{ xs: 2, sm: 2 }}>
          <Grid item xs={12}>
            <Card>
              <CardHeader
                title={`Previous visits for ${person.names}`}
                titleTypographyProps={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}
              />
              <CardContent sx={{ px: { xs: 1, sm: 2 }, pt: 0 }}>
                <Divider sx={{ mb: 1 }} />
                <VisitTable visits={visits} formulusApi={formulusApi} />
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Backdrop
          sx={{ color: '#fff', zIndex: (theme) => theme.zIndex.drawer + 1 }}
          open={open}
          onClick={() => setOpen(false)}
        >
          <CircularProgress color="inherit" />
        </Backdrop>
      </Container>
    </>
  );
}
