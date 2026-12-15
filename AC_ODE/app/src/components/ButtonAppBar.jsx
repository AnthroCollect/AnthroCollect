import { Link as RouterLink } from 'react-router-dom';
import { useContext, useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Box,
} from '@mui/material';
import logo from '../assets/logo_full.png';
import MenuIcon from '@mui/icons-material/ArrowBackSharp';
import { GlobalContext } from '../assets/GlobalContext';
import util from '../assets/util';
import { LOCATIONS } from '../utils/locations';

export default function ButtonAppBar() {
  const { globalState, updateGlobalState } = useContext(GlobalContext);
  const username = globalState.username;
  const village = globalState.village;
  const user = username;

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const openLocationModal = () => setLocationModalOpen(true);
  const closeLocationModal = () => setLocationModalOpen(false);

  const handleLocationChange = (event) => {
    const location = event.target.value;

    updateGlobalState({ village: location });
    util.storeUserVillage(username ?? undefined, location);
    util.log(`Location changed to: ${location}`);

    closeLocationModal();
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar
        position="static"
        color="primary"
        enableColorOnDark
        sx={{
          boxShadow: 'none',
          marginBottom: '16px',
          position: 'relative',
          zIndex: 1100,
        }}
      >
        <Toolbar>
          <IconButton
            size="large"
            edge="start"
            color="inherit"
            aria-label="menu"
            sx={{ mr: 2 }}
            component={RouterLink}
            to={-1}
          >
            <MenuIcon />
          </IconButton>
          <Typography
            variant="h6"
            component="div"
            sx={{ flexGrow: 1, display: { xs: 'none', sm: 'block' } }}
          >
            Omo Valley Research Project
          </Typography>
          <Button
            type="button"
            onClick={openLocationModal}
            color="inherit"
            variant="text"
            sx={{
              border: '1px solid rgba(255, 255, 255, 0.5)',
              borderRadius: '4px',
              px: 2,
              py: 0.5,
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
              mr: 2,
              textTransform: 'none',
              minWidth: 'auto',
              '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.18)' },
            }}
          >
            {user ? `${user} @ ${village || 'Select location'}` : 'user @ village'}
          </Button>
          &nbsp;&nbsp;
          <Button color="inherit" component={RouterLink} variant="text" to="/">
            <img src={logo} className="logo_small" alt="Logo" />
          </Button>
        </Toolbar>
      </AppBar>

      <Dialog
        open={locationModalOpen}
        onClose={closeLocationModal}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { overflow: 'visible' } }}
      >
        <DialogTitle>Village Selection</DialogTitle>
        <DialogContent sx={{ overflow: 'visible', pt: 2, pb: 2.5 }}>
          <FormControl fullWidth variant="outlined" sx={{ mt: 0.5 }}>
            <InputLabel id="location-village-label" shrink>
              Location/Village
            </InputLabel>
            <Select
              labelId="location-village-label"
              id="location-village-select"
              label="Location/Village"
              value={village ?? ''}
              onChange={handleLocationChange}
              displayEmpty
              renderValue={(selected) => {
                if (!selected) {
                  return (
                    <Typography component="span" variant="body1" color="text.secondary">
                      Select village/location
                    </Typography>
                  );
                }
                return LOCATIONS.find((l) => l.value === selected)?.label ?? selected;
              }}
            >
              <MenuItem value="" disabled>
                Select village/location
              </MenuItem>
              {LOCATIONS.map((location) => (
                <MenuItem key={location.value} value={location.value}>
                  {location.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
