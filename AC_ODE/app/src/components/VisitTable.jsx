import { Button } from '@mui/material';
import { Table, TableBody, TableCell, TableHead, TableRow, TableContainer } from '@mui/material';
import EditIcon from '@mui/icons-material/EditNote';
import { displayAdate } from '../utils/adateUtils';
import { anthroData } from '../utils/anthroData';

export default function VisitTable({ visits, formulusApi }) {
  if (!visits || visits.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '20px', color: '#666' }}>No visits recorded</div>
    );
  }

  const editForm = async (formType, observationId) => {
    if (!formulusApi) return;

    try {
      // Get the visit data
      const visitData = visits.find((v) => v.observationId === observationId);
      if (!visitData) return;
      const rawSaved =
        visitData.data && typeof visitData.data === 'object'
          ? { ...visitData.data, observationId: visitData.observationId }
          : { ...visitData };
      const saved =
        formType === 'hh_person' ? anthroData.sanitizeHhPersonFormData(rawSaved) : visitData;
      await formulusApi.openFormplayer(formType, {}, saved);
    } catch (err) {
      console.error('Error opening form:', err);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString();
    } catch (err) {
      return 'Invalid Date';
    }
  };

  const getVisitDate = (visit) => {
    if (visit?.data?.obsdate) {
      const date = displayAdate(visit.data.obsdate);
      if (date !== 'n/a') return date;
    }
    if (visit?.obsdate) {
      const date = displayAdate(visit.obsdate);
      if (date !== 'n/a') return date;
    }
    return formatDate(visit.createdAt);
  };

  /** Humanize form type: "hh_gco_collaboration" → "Gco Collaboration" */
  const shortFormType = (formType) => {
    if (!formType) return 'N/A';
    return formType
      .replace(/^(hh_|p_|de_p_|de_)/, '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (m) => m.toUpperCase());
  };

  /** Responsive style: hidden on xs, visible from sm up */
  const hiddenOnXs = { display: { xs: 'none', sm: 'table-cell' } };

  return (
    <TableContainer sx={{ width: '100%' }}>
      <Table aria-label="Visit table" sx={{ marginTop: 0 }}>
        <TableHead>
          <TableRow>
            <TableCell
              sx={{ ...hiddenOnXs, fontWeight: 800, py: { xs: 1.5, sm: 2 } }}
              component="th"
            >
              #
            </TableCell>
            <TableCell
              sx={{
                fontWeight: 800,
                fontSize: { xs: '0.875rem', sm: '1rem' },
                py: { xs: 1.5, sm: 2 },
              }}
              component="th"
            >
              Date
            </TableCell>
            <TableCell
              sx={{
                fontWeight: 800,
                fontSize: { xs: '0.875rem', sm: '1rem' },
                py: { xs: 1.5, sm: 2 },
              }}
              component="th"
            >
              Type
            </TableCell>
            <TableCell
              sx={{
                fontWeight: 800,
                fontSize: { xs: '0.875rem', sm: '1rem' },
                py: { xs: 1.5, sm: 2 },
              }}
              component="th"
            >
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {visits.map((visit, index) => (
            <TableRow
              key={visit.observationId}
              hover
              sx={{
                cursor: 'pointer',
                WebkitTapHighlightColor: 'transparent',
                '&:active': { backgroundColor: 'action.selected' },
              }}
              onClick={() =>
                editForm(visit.form_type || visit.formType || 'visit', visit.observationId)
              }
            >
              <TableCell component="th" scope="row" sx={{ ...hiddenOnXs, py: { xs: 2, sm: 2.5 } }}>
                {index + 1}
              </TableCell>
              <TableCell
                sx={{
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 2, sm: 2.5 },
                }}
              >
                {getVisitDate(visit)}
              </TableCell>
              <TableCell
                sx={{
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 2, sm: 2.5 },
                  maxWidth: { xs: '120px', sm: 'none' },
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {shortFormType(visit.form_label || visit.form_type || visit.formType)}
              </TableCell>
              <TableCell
                align="right"
                sx={{
                  py: { xs: 2, sm: 2.5 },
                }}
              >
                <Button
                  color="inherit"
                  variant="text"
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    editForm(visit.form_type || visit.formType || 'visit', visit.observationId);
                  }}
                  sx={{ minWidth: '44px', minHeight: '44px' }}
                >
                  <EditIcon />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
