import { useEffect, useState, useCallback } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import MaleIcon from '@mui/icons-material/Male';
import FemaleIcon from '@mui/icons-material/Female';
import { anthroData } from '../../utils/anthroData';
import EloRanking from '../../assets/elo_ranking';
import FormPhoto from '../../components/FormPhoto';
import { ageInYears } from '../../utils/adateUtils';

const HARD_LIMIT = 250;

/**
 * RankingRenderer - Custom JsonForms/ODE renderer for pairwise person ranking
 *
 * Renders an Elo-based ranking UI inline within a form. Supports sex filtering
 * via uischema.options.sexFilter ('female' | 'male').
 *
 * Requires formulusApi (from Formulus context or props) and form params
 * (p_id, scope, age_min, age_max) for person fetching.
 */
const RankingRenderer = (props) => {
  const {
    data,
    handleChange,
    path,
    uischema,
    schema,
    label: _label,
    visible = true,
    formulusApi: propsFormulusApi,
    formParams = {},
  } = props;

  const formulusApi = propsFormulusApi ?? window.__formulusApi ?? null;

  const sexFilter = uischema?.options?.sexFilter || null;
  const promptText =
    uischema?.options?.promptText || schema?.title || 'Please select the highest ranking person';

  const [items, setItems] = useState([]);
  const [ranking, setRanking] = useState(null);
  const [currentPair, setCurrentPair] = useState(null);
  const [progress, setProgress] = useState(0);
  const [confusion, setConfusion] = useState(0);
  const [noOfRankings, setNoOfRankings] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const p_id = formParams.p_id ?? data?.p_id ?? formParams.personId;
  const scope = formParams.scope ?? uischema?.options?.scope ?? 'village';
  const age_min = formParams.age_min ?? uischema?.options?.age_min;
  const age_max = formParams.age_max ?? uischema?.options?.age_max;

  const dispatchResult = useCallback(
    (rankInst) => {
      if (!rankInst || !handleChange || !path) return;
      const result = JSON.stringify(rankInst.getSimplifiedHistory());
      handleChange(path, result);
    },
    [handleChange, path]
  );

  useEffect(() => {
    if (!formulusApi || !visible) {
      setLoading(false);
      setError(!formulusApi ? 'Ranking requires Formulus context' : null);
      return;
    }

    setLoading(true);
    setError(null);

    anthroData
      .getPersonsByScopeAndFilter(
        formulusApi,
        p_id,
        scope,
        age_min,
        age_max,
        sexFilter || undefined,
        HARD_LIMIT + 1
      )
      .then((res) => {
        let list = res || [];
        if (list.length > HARD_LIMIT) {
          const sampled = [];
          const indices = Array.from({ length: list.length }, (_, i) => i);
          for (let i = 0; i < HARD_LIMIT; i++) {
            const idx = Math.floor(Math.random() * indices.length);
            sampled.push(list[indices.splice(idx, 1)[0]]);
          }
          list = sampled;
        }
        const modified = list.map((item) => ({
          ...item,
          id: item.p_id || item.observationId,
          name: item.names || item.full_name,
        }));
        setItems(modified);
      })
      .catch((err) => {
        console.error('RankingRenderer: Failed to load persons', err);
        setError('Failed to load persons for ranking');
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [formulusApi, p_id, scope, age_min, age_max, sexFilter, visible]);

  useEffect(() => {
    if (!items.length || items.length < 2) return;

    const _ranking = new EloRanking(items);
    _ranking.clearState();
    setRanking(_ranking);
    setCurrentPair(_ranking.getNextPair());

    const dbValue = data ?? '';
    if (dbValue && typeof dbValue === 'string' && dbValue.length > 5) {
      try {
        const restored = JSON.parse(dbValue);
        _ranking.replayHistory(restored);
        setProgress(_ranking.getProgress());
        setConfusion(Math.round(_ranking.getConfusionScore() * 100));
        setNoOfRankings(_ranking.history?.length ?? 0);
      } catch {
        // ignore invalid stored value
      }
    }
  }, [items, data]);

  useEffect(() => {
    if (ranking && handleChange && path) {
      dispatchResult(ranking);
    }
  }, [ranking, progress, confusion, noOfRankings, dispatchResult, handleChange, path]);

  const rankPair = useCallback(
    (pair, winnerIndex) => {
      if (!ranking || !Array.isArray(pair) || winnerIndex < -1 || winnerIndex > 1) return;

      if (winnerIndex === -1) {
        ranking.addSkippedPair(pair);
        setCurrentPair(ranking.getNextPair());
        return;
      }

      const [winner, loser] = winnerIndex === 0 ? pair : pair.slice().reverse();
      ranking.updateRatings(winner, loser);
      setNoOfRankings((n) => n + 1);
      setProgress(ranking.getProgress());
      setConfusion(Math.round(ranking.getConfusionScore() * 100));
      dispatchResult(ranking);

      if (ranking.isComplete()) {
        setCurrentPair(null);
      } else {
        setCurrentPair(ranking.getNextPair());
      }
    },
    [ranking, dispatchResult]
  );

  const hidePerson = useCallback(
    (person) => {
      if (!ranking || !person?.id) return;
      const removed = ranking.hidePerson(person.id);
      if (removed) {
        setItems([...ranking.items]);
        if (currentPair?.some((p) => p.id === person.id)) {
          const next = ranking.getNextPair();
          setCurrentPair(next);
          if (!next) dispatchResult(ranking);
        } else {
          dispatchResult(ranking);
        }
      }
    },
    [ranking, currentPair, dispatchResult]
  );

  if (visible === false) return null;

  if (loading) {
    return (
      <Box sx={{ py: 2 }}>
        <Typography color="text.secondary">Loading persons for ranking...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ py: 2 }}>
        <Typography color="error">{error}</Typography>
      </Box>
    );
  }

  if (items.length < 2) {
    return (
      <Box sx={{ py: 2 }}>
        <Typography color="text.secondary">
          Not enough persons to rank (need at least 2). Found: {items.length}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ py: 2 }}>
      <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 600 }}>
        {promptText}
      </Typography>

      {currentPair && (
        <PairSelector
          pair={currentPair}
          callback={(winner) => rankPair(currentPair, winner)}
          onHidePerson={hidePerson}
          formulusApi={formulusApi}
        />
      )}

      <Button
        fullWidth
        variant="outlined"
        onClick={() => ranking && dispatchResult(ranking)}
        sx={{
          mt: 2,
          background: `linear-gradient(to right, #4caf50 ${progress}%, #ffeb3b ${progress}%)`,
          color: 'black',
          border: 'none',
          '&:hover': {
            border: 'none',
            background: `linear-gradient(to right, #43a047 ${progress}%, #fdd835 ${progress}%)`,
          },
        }}
      >
        DONE
      </Button>

      <Typography variant="caption" display="block" sx={{ mt: 1, color: 'text.secondary' }}>
        Persons: {items.length} · Rankings made: {noOfRankings} · Progress: {progress}% (Confusion:{' '}
        {confusion})
      </Typography>
    </Box>
  );
};

function PairSelector({ pair, callback, onHidePerson, formulusApi }) {
  if (!pair || typeof callback !== 'function' || typeof onHidePerson !== 'function') return null;

  return (
    <Grid container spacing={2}>
      {pair.map((v, i) => (
        <Grid item xs={6} sm={6} md={6} key={v.p_id || v.observationId || v.id}>
          <Card>
            <CardContent sx={{ position: 'relative' }}>
              <FormPhoto person={v} formulusApi={formulusApi} onClick={() => callback(i)} />
              <br />
              <Typography component="span" fontWeight="bold">
                {v.names || v.full_name}
              </Typography>
              <br />
              <Typography component="span" variant="caption">
                Tribe: {v.clan}{' '}
                {v.sex === 'female' ? (
                  <FemaleIcon sx={{ height: 14, color: 'error.main', verticalAlign: 'middle' }} />
                ) : (
                  <MaleIcon sx={{ height: 14, color: 'primary.main', verticalAlign: 'middle' }} />
                )}
              </Typography>
              <br />
              <Typography component="span" variant="caption">
                Age: {v.dob?.length ? ageInYears(v.dob) : '?'}
              </Typography>
              <br />
              <Tooltip title="Mark as unknown to ranker">
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (
                      window.confirm(
                        'Please confirm that this person should be excluded from further ranking'
                      )
                    ) {
                      onHidePerson(v);
                    }
                  }}
                  sx={{
                    position: 'absolute',
                    bottom: 8,
                    right: 8,
                    backgroundColor: 'rgba(255, 255, 255, 0.7)',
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
          onClick={() => callback(-1)}
          sx={{ width: '50%' }}
        >
          Skip
        </Button>
      </Grid>
    </Grid>
  );
}

export default RankingRenderer;
export { RankingRenderer };
