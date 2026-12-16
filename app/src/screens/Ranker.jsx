import React, { useEffect } from 'react';
import {
  Container,
  Button,
  Grid,
  Card,
  CardContent,
  Tooltip,
  IconButton,
  Typography,
} from '@mui/material';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import MaleIcon from '@mui/icons-material/Male';
import FemaleIcon from '@mui/icons-material/Female';
import { anthroData } from '../utils/anthroData';
import EloRanking from '../assets/elo_ranking';
import FormPhoto from '../components/FormPhoto';
import { ageInYears } from '../utils/adateUtils';

export default function Ranker({ formulusApi }) {
  const [progress, set_progress] = React.useState(0);
  const [confusion, set_confusion] = React.useState(0);
  const [no_of_rankings, set_no_of_rankings] = React.useState(0);
  const [ranking, set_ranking] = React.useState({});
  const [items, _set_items] = React.useState([]);
  const [config, set_config] = React.useState({
    promptText: 'Please select the highest ranking person',
  });
  const [current_pair, set_current_pair] = React.useState(null);
  const [db_value, set_db_value] = React.useState({ loaded: false, data: null });
  const HARD_LIMIT = 250;

  function set_items(items) {
    if (items.length > HARD_LIMIT) {
      const msg = `WARNING: Number of persons returned by query exceeds hard ranking limit of ${HARD_LIMIT}. A random sample of ${HARD_LIMIT} persons will be used.`;
      console.warn(msg);
      alert(msg);
      const sampleSize = Math.min(items.length, HARD_LIMIT);
      const sampledItems = [];
      const availableIndices = Array.from({ length: items.length }, (_, i) => i);

      for (let i = 0; i < sampleSize; i++) {
        const randomIndex = Math.floor(Math.random() * availableIndices.length);
        const itemIndex = availableIndices.splice(randomIndex, 1)[0];
        sampledItems.push(items[itemIndex]);
      }

      items = sampledItems;
    } else if (items.length < 2) {
      alert('Not enough items to rank');
      return;
    }
    let modifiedItems = items.map((item) => ({
      ...item,
      id: item.p_id || item.observationId,
      name: item.names || item.full_name,
    }));
    _set_items(modifiedItems);
  }

  useEffect(() => {
    window.addEventListener('message', (event) => {
      if (event?.data?.source !== 'sapiens-survey-prompt') return;
      if (event.origin !== window.location.origin) return;

      if (event.data.msgType === 'init_ranker') {
        set_config(event.data);
        const { p_id, scope, age_min, age_max, sex } = event.data;
        anthroData
          .getPersonsByScopeAndFilter(
            formulusApi,
            p_id,
            scope,
            age_min,
            age_max,
            sex,
            HARD_LIMIT + 1
          )
          .then((res) => set_items(res));
        RestoreDbValue({ loaded: true, data: event.data.dbValue });
      } else if (event.data.msgType === 'request_result') {
        dispatchResults();
      }
    });

    window.parent.postMessage(
      { source: 'sapiens-survey-prompt', msgType: 'ranker_ready', ready: true },
      top.location.origin
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dispatchResults intentionally omitted (message handler)
  }, [formulusApi]);

  useEffect(() => {
    if (!items || !db_value.loaded) return;
    const _ranking = new EloRanking(items);
    _ranking.clearState();
    set_ranking(_ranking);
    set_current_pair(_ranking.getNextPair());

    const dbValue = db_value.data;
    if (dbValue != null && dbValue.length > 5) {
      const restoredHistory = JSON.parse(dbValue);
      _ranking.replayHistory(restoredHistory);
      set_progress(_ranking.getProgress());
      set_confusion(Math.round(_ranking.getConfusionScore() * 100));
      set_no_of_rankings(restoredHistory.length);
    }
  }, [items, db_value]);

  function RestoreDbValue(DBValue) {
    set_db_value(DBValue);
  }

  function rankPair(pair, winnerIndex) {
    if (!Array.isArray(pair) || pair.length !== 2 || winnerIndex < -1 || winnerIndex > 1) {
      console.log(
        'The pair must contain exactly two items to rank, and winnerIndex must be -1 (skip), 0 or 1.'
      );
      return;
    }

    if (winnerIndex === -1) {
      ranking.addSkippedPair(pair);
      const newPair = ranking.getNextPair();
      set_current_pair(newPair);
      return;
    }

    const [winner, loser] = winnerIndex === 0 ? pair : pair.slice().reverse();
    ranking.updateRatings(winner, loser);
    set_no_of_rankings(no_of_rankings + 1);
    dispatchResults();
    set_progress(ranking.getProgress());
    set_confusion(Math.round(ranking.getConfusionScore() * 100));

    if (ranking.isComplete()) {
      alert('Ranking complete!');
      set_current_pair(null);
      const msg = {
        source: 'sapiens-survey-prompt',
        msgType: 'ranking_complete',
        completed: true,
      };
      window.parent.postMessage(msg, top.location.origin);
    } else {
      set_current_pair(ranking.getNextPair());
    }
  }

  function hidePerson(person) {
    if (!person || !person.id) return;
    const wasRemoved = ranking.hidePerson(person.id);
    if (wasRemoved) {
      _set_items(ranking.items);
      if (current_pair && current_pair.some((p) => p.id === person.id)) {
        const newPair = ranking.getNextPair();
        if (newPair) {
          set_current_pair(newPair);
        } else {
          set_current_pair(null);
          const msg = {
            source: 'sapiens-survey-prompt',
            msgType: 'ranking_complete',
            completed: true,
          };
          window.parent.postMessage(msg, top.location.origin);
        }
      }
      dispatchResults();
    }
  }

  function dispatchResults() {
    const rankingResult = JSON.stringify(ranking.getSimplifiedHistory());
    const msg = {
      source: 'sapiens-survey-prompt',
      msgType: 'ranking_result',
      result: rankingResult,
      confusion,
      progress,
    };
    window.parent.postMessage(msg, top.location.origin);
  }

  return (
    <Container sx={{ px: { xs: 1, sm: 2, md: 3 } }}>
      <Grid container spacing={2}>
        <Grid
          item
          xs={12}
          sx={{ position: 'sticky', top: 0, zIndex: 1, backgroundColor: '#fafafa' }}
        >
          <Typography
            variant="h6"
            component="h2"
            sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, py: 1 }}
          >
            {config.promptText}
          </Typography>
        </Grid>

        <Grid item xs={12}>
          <PairSelector
            pair={current_pair}
            callback={(winner) => rankPair(current_pair, winner)}
            onHidePerson={(person) => hidePerson(person)}
            formulusApi={formulusApi}
          />
          <br />
          <Button
            color="inherit"
            variant="outlined"
            onClick={() => dispatchResults()}
            sx={{
              width: '100%',
              my: '6px',
              background: `linear-gradient(to right, #4caf50 ${progress}%, #ffeb3b ${progress}%)`,
              color: 'black',
              border: 'none',
              minHeight: '44px',
            }}
          >
            DONE
          </Button>
          <br />
          <Typography variant="body2" component="i">
            Number of persons to rank: {items.length} (Ranking made {no_of_rankings})
          </Typography>
          <br />
          <Typography variant="body2" component="i">
            Approximated progress: {progress}% (Confusion: {confusion})
          </Typography>
        </Grid>
      </Grid>
    </Container>
  );
}

function PairSelector(props) {
  if (!props.pair) return <></>;
  if (typeof props.callback !== 'function')
    return <>Error rendering PairSelector: callback must be a function!</>;
  if (typeof props.onHidePerson !== 'function')
    return <>Error rendering PairSelector: onHidePerson must be a function!</>;

  return (
    <Grid container spacing={{ xs: 1, sm: 2 }}>
      {props.pair.map((v, i) => (
        <Grid item xs={6} key={v.p_id || v.observationId}>
          <Card
            sx={{
              cursor: 'pointer',
              WebkitTapHighlightColor: 'transparent',
              '&:active': { opacity: 0.8 },
            }}
            onClick={() => props.callback(i)}
          >
            <CardContent sx={{ position: 'relative', p: { xs: 1, sm: 2 } }}>
              <FormPhoto
                person={v}
                formulusApi={props.formulusApi}
                onClick={() => props.callback(i)}
              />
              <Typography
                variant="body2"
                sx={{ fontWeight: 'bold', mt: 1, fontSize: { xs: '0.8rem', sm: '0.875rem' } }}
              >
                {v.names || v.full_name}
              </Typography>
              <Typography variant="caption" component="div">
                Tribe: {v.clan}{' '}
                {v.sex === 'female' ? (
                  <FemaleIcon style={{ margin: '0 0 -2px 0', height: '14px', color: 'red' }} />
                ) : (
                  <MaleIcon style={{ margin: '0 0 -2px 0', height: '14px', color: 'blue' }} />
                )}
              </Typography>
              <Typography variant="caption" component="div">
                Age: {v.dob?.length ? ageInYears(v.dob) : '?'}
              </Typography>
              <Tooltip title="Mark as unknown to ranker">
                <IconButton
                  size="small"
                  color="default"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (
                      window.confirm(
                        'Please confirm that this person should be excluded from further ranking'
                      )
                    ) {
                      props.onHidePerson(v);
                    }
                  }}
                  sx={{
                    position: 'absolute',
                    bottom: '8px',
                    right: '8px',
                    backgroundColor: 'rgba(255, 255, 255, 0.7)',
                    minWidth: '44px',
                    minHeight: '44px',
                  }}
                >
                  <VisibilityOffIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </CardContent>
          </Card>
        </Grid>
      ))}
      <Grid item xs={12} sx={{ textAlign: 'center', mt: 1 }}>
        <Button
          variant="outlined"
          color="secondary"
          onClick={() => props.callback(-1)}
          sx={{ width: { xs: '80%', sm: '50%' }, minHeight: '44px' }}
        >
          Skip
        </Button>
      </Grid>
    </Grid>
  );
}
