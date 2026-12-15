import { Box } from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';

/**
 * Minimal edge affordance to reveal left swipe drawer.
 * Visible as a small tab on the left side with a forward arrow.
 */
export default function DrawerHandle({ onClick, hidden = false, ariaLabel = 'Open menu' }) {
  if (hidden) return null;

  return (
    <Box
      role="button"
      aria-label={ariaLabel}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick?.();
        }
      }}
      sx={{
        position: 'fixed',
        left: 0,
        top: '52%',
        transform: 'translateY(-50%)',
        zIndex: (theme) => theme.zIndex.drawer + 2,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderLeft: 0,
        borderRadius: '0 10px 10px 0',
        boxShadow: 2,
        px: 0.75,
        py: 1,
        cursor: 'pointer',
        userSelect: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 36,
        minHeight: 44,
        opacity: 0.92,
      }}
    >
      <ArrowForwardRounded sx={{ fontSize: 22, color: 'text.secondary' }} aria-hidden />
    </Box>
  );
}
