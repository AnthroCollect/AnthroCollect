import { useEffect, useState } from 'react';
import {
  Button,
  Typography,
  Box,
  Stack,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
} from '@mui/material';
import { byPersonIdentity } from '../queries/observationQueryRegistry';
import { queryFormType } from '../queries/observationQueryClient';

function ObservationListDetails({ personId, formType, formTypeLabel, onBack, formulusApi }) {
  const [observations, setObservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    async function loadObservations() {
      if (!formulusApi || !personId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const filtered = await queryFormType(formulusApi, formType, {
          includeDeleted: false,
          isDraft: false,
          filter: byPersonIdentity(personId),
          context: `observation details ${formType}`,
        });

        if (isCancelled) return;

        setObservations(filtered);
      } catch (e) {
        if (!isCancelled) {
          setError(e?.message || 'Failed to load observations');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadObservations();

    return () => {
      isCancelled = true;
    };
  }, [formulusApi, personId, formType]);

  const handleEdit = async (observation) => {
    if (window.formulus && window.formulus.openFormplayer && observation) {
      try {
        const obsData = observation.data || {};
        const result = await window.formulus.openFormplayer(formType, {}, obsData);

        switch (result.status) {
          case 'form_submitted':
          case 'form_updated':
          case 'draft_saved': {
            const filtered = await queryFormType(formulusApi, formType, {
              includeDeleted: false,
              isDraft: false,
              filter: byPersonIdentity(personId),
              context: `observation details reload ${formType}`,
            });
            setObservations(filtered);
            break;
          }
          case 'cancelled':
          case 'error':
          default:
            break;
        }
      } catch (e) {
        // Swallow errors
      }
    }
  };

  const handleViewDetails = (observation) => {
    // Show full details in a prompt (or could navigate to a detail view)
    const details = {
      observationId: observation.observationId,
      createdAt: observation.createdAt,
      updatedAt: observation.updatedAt,
      isDraft: observation.isDraft,
      deleted: observation.deleted,
      formType: observation.formType,
      formVersion: observation.formVersion,
      data: observation.data,
    };
    alert(`Observation Details:\n\n${JSON.stringify(details, null, 2)}`);
  };

  // Define table columns based on form type
  const getTableColumns = () => {
    return [
      { id: 'id', label: 'ID' },
      { id: 'created', label: 'Created' },
      { id: 'updated', label: 'Updated' },
      { id: 'draft', label: 'Draft' },
      { id: 'deleted', label: 'Deleted' },
      { id: 'actions', label: 'Actions', align: 'right' },
    ];
  };

  const getCellValue = (observation, columnId) => {
    switch (columnId) {
      case 'id':
        return observation.observationId;
      case 'created':
        return observation.createdAt ? new Date(observation.createdAt).toLocaleString() : '-';
      case 'updated':
        return observation.updatedAt ? new Date(observation.updatedAt).toLocaleString() : '-';
      case 'draft':
        return String(observation.isDraft);
      case 'deleted':
        return String(observation.deleted);
      default:
        return '-';
    }
  };

  const columns = getTableColumns();

  return (
    <Box sx={{ mt: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h6">{formTypeLabel} Details</Typography>
        <Button variant="outlined" onClick={onBack}>
          ⬅ Back
        </Button>
      </Stack>

      {loading ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 2 }}>
          <CircularProgress size={20} />
          <Typography variant="body2">
            Loading {formTypeLabel.toLowerCase()} observations...
          </Typography>
        </Box>
      ) : error ? (
        <Typography variant="body2" color="error" sx={{ mt: 2 }}>
          {error}
        </Typography>
      ) : observations.length === 0 ? (
        <Paper sx={{ p: 3, mt: 2 }}>
          <Typography variant="body2">
            No {formTypeLabel.toLowerCase()} observations for this patient.
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} sx={{ mt: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {columns.map((column) => (
                  <TableCell key={column.id} align={column.align || 'left'}>
                    {column.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {observations.map((obs) => (
                <TableRow key={obs.observationId}>
                  {columns.map((column) => {
                    if (column.id === 'actions') {
                      return (
                        <TableCell key={column.id} align="right">
                          <Stack direction="row" spacing={1} justifyContent="flex-end">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => handleViewDetails(obs)}
                            >
                              View
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              color="primary"
                              onClick={() => handleEdit(obs)}
                            >
                              Edit
                            </Button>
                          </Stack>
                        </TableCell>
                      );
                    }
                    return <TableCell key={column.id}>{getCellValue(obs, column.id)}</TableCell>;
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

export default ObservationListDetails;
