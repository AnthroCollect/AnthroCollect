import { Button } from '@mui/material';
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import { calculateAge } from '../utils/adateUtils';
import ArrowIcon from '@mui/icons-material/ArrowForwardRounded';

export default function PersonTable(props) {
  if (!props.persons) return <></>;
  const RowIcon = props.rowIcon ?? ArrowIcon;
  const hideIdColumn = Boolean(props.hideIdColumn);

  const handleClick =
    props.rowFunction ??
    function (_p) {
      console.warn(
        "You can define a row function by setting the 'rowFunction' property to a function taking a single <person> argument"
      );
      alert('No row function defined for this table.');
    };

  /** Responsive style: hidden on xs, visible from sm up */
  const hiddenOnXs = { display: { xs: 'none', sm: 'table-cell' } };

  return (
    <>
      <TableContainer sx={{ width: '100%' }}>
        <Table aria-label="Person table">
          <TableHead>
            <TableRow>
              {!hideIdColumn && (
                <TableCell
                  component="th"
                  sx={{
                    ...hiddenOnXs,
                    fontWeight: 'bold',
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    py: { xs: 1.5, sm: 2 },
                  }}
                >
                  ID
                </TableCell>
              )}
              <TableCell
                sx={{
                  fontWeight: 'bold',
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Names
              </TableCell>
              <TableCell
                sx={{
                  fontWeight: 'bold',
                  fontSize: { xs: '0.875rem', sm: '1rem' },
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                Age
              </TableCell>
              <TableCell
                sx={{
                  py: { xs: 1.5, sm: 2 },
                }}
              >
                &nbsp;
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {props.persons.map((p) => (
              <TableRow
                key={p.observationId || p.p_id || p.p_num}
                hover
                onClick={() => handleClick(p)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleClick(p);
                  }
                }}
                sx={{
                  '&:last-child td, &:last-child th': { border: 0 },
                  cursor: 'pointer',
                  WebkitTapHighlightColor: 'transparent',
                  '&:active': { backgroundColor: 'action.selected' },
                }}
              >
                {!hideIdColumn && (
                  <TableCell
                    scope="row"
                    sx={{
                      ...hiddenOnXs,
                      fontSize: { xs: '0.875rem', sm: '1rem' },
                      py: { xs: 2, sm: 2.5 },
                    }}
                  >
                    {p.p_num || p.p_id || p.observationId}
                  </TableCell>
                )}
                <TableCell
                  sx={{
                    fontWeight: p.is_deceased ? 'normal' : 'bold',
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    py: { xs: 2, sm: 2.5 },
                  }}
                >
                  {p.is_deceased ? '✝ ' + (p.names || p.full_name) : p.names || p.full_name}
                </TableCell>
                <TableCell
                  sx={{
                    fontSize: { xs: '0.875rem', sm: '1rem' },
                    py: { xs: 2, sm: 2.5 },
                  }}
                >
                  {p.is_deceased ? (
                    <b>✝</b>
                  ) : (
                    (calculateAge(p.dob) ??
                      (p.p_age_participant_estimate != null
                        ? `~${p.p_age_participant_estimate}`
                        : null)) ||
                    'N/A'
                  )}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    py: { xs: 2, sm: 2.5 },
                  }}
                >
                  <Button
                    color="inherit"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleClick(p);
                    }}
                    variant="text"
                    sx={{ minWidth: '44px', minHeight: '44px' }}
                  >
                    <RowIcon />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
