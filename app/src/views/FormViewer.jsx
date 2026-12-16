import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Button, CircularProgress, Alert, IconButton } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { createMockFormulusApi } from '../utils/mockFormulusApi';

/**
 * FormViewer - Opens forms using real Formulus formplayer
 *
 * This component replaces the custom form renderer with the actual
 * Formulus formplayer WebView integration.
 *
 * Access at: http://localhost:5173/forms/:formType
 */
export default function FormViewer() {
  const { formType } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formulusApi, setFormulusApi] = useState(null);
  const [formStatus, setFormStatus] = useState(null);

  // Initialize Formulus API
  useEffect(() => {
    const initFormulus = async () => {
      try {
        setLoading(true);
        let api = null;

        // Try to get real Formulus API
        try {
          api = await window.getFormulus();
          console.log('FormViewer: Real Formulus API loaded successfully');
        } catch (err) {
          console.warn(
            'FormViewer: Formulus API not available (expected in development):',
            err.message
          );
          console.info('FormViewer: Using mock Formulus API for development');
          api = await createMockFormulusApi();
        }

        setFormulusApi(api);
      } catch (err) {
        console.error('FormViewer: API initialization failed:', err);
        setError('Failed to initialize Formulus API');
      } finally {
        setLoading(false);
      }
    };

    initFormulus();
  }, []);

  // Handle form completion result
  const handleFormResult = useCallback(
    (result) => {
      setFormStatus(result);
      if (result.status === 'form_submitted' || result.status === 'form_updated') {
        console.log('Form completed successfully:', result);
        setTimeout(() => navigate('/forms'), 2000);
      } else if (result.status === 'draft_saved') {
        console.log('Draft saved:', result);
      } else if (result.status === 'cancelled') {
        console.log('Form cancelled');
        navigate('/forms');
      } else if (result.status === 'error') {
        setError(result.message || 'An error occurred while completing the form');
      }
    },
    [navigate]
  );

  // Open form when API is ready
  const openForm = useCallback(async () => {
    if (!formType) {
      setError('No form type specified');
      return;
    }

    if (!formulusApi || !formulusApi.openFormplayer) {
      // Fallback to mock API in development
      console.log('FormViewer: Using mock API for development');
      setLoading(false); // Stop loading so form can show
      const { createMockFormulusApi } = await import('../utils/mockFormulusApi');
      const mockApi = await createMockFormulusApi();

      try {
        console.log('FormViewer: Opening form with mock API:', formType);
        const result = await mockApi.openFormplayer(formType, {}, {});
        console.log('FormViewer: Form result:', result);
        handleFormResult(result);
      } catch (err) {
        console.error('FormViewer: Error opening form:', err);
        setError(`Failed to open form: ${err.message}`);
      }
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Register callbacks if available
      if (window.onFormInit) {
        window.onFormInit = (data) => {
          console.log('Form initialized:', data);
        };
      }

      if (window.onSavePartialComplete) {
        window.onSavePartialComplete = (data) => {
          console.log('Draft saved:', data);
        };
      }

      // Open the form using real Formulus formplayer
      const result = await formulusApi.openFormplayer(formType, {}, {});

      handleFormResult(result);
    } catch (err) {
      setError(`Failed to open form: ${err.message}`);
      console.error('Form opening error:', err);
    } finally {
      setLoading(false);
    }
  }, [formType, formulusApi, handleFormResult]);

  // Auto-open form when ready
  useEffect(() => {
    // Open form when loading is complete and we have a formType
    // We don't need to wait for formulusApi if it's null (will use mock)
    if (!loading && formType) {
      openForm();
    }
  }, [loading, formType, openForm]);

  // Show loading or "form opening" message
  if (loading && !formStatus) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          p: 4,
          minHeight: '50vh',
        }}
      >
        <CircularProgress sx={{ mb: 2 }} />
        <Typography variant="body2" color="text.secondary">
          {formulusApi ? 'Opening form...' : 'Initializing Formulus API...'}
        </Typography>
      </Box>
    );
  }

  // If form is opening (no status yet, not loading, no error), show "opening" message
  // The actual form dialog will be shown by MockFormPlayerWrapper
  if (!formStatus && !error && !loading && formType) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          p: 4,
          minHeight: '50vh',
        }}
      >
        <CircularProgress sx={{ mb: 2 }} />
        <Typography variant="body2" color="text.secondary">
          Opening form: {formType}...
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          The form dialog should appear shortly.
        </Typography>
      </Box>
    );
  }

  if (error && !formStatus) {
    return (
      <Box sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <IconButton onClick={() => navigate('/forms')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, ml: 1 }}>
            Error
          </Typography>
        </Box>
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
        <Button variant="outlined" onClick={() => navigate('/forms')} sx={{ mt: 2 }}>
          Back to Forms
        </Button>
      </Box>
    );
  }

  // Show form status after completion
  if (formStatus) {
    return (
      <Box sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <IconButton onClick={() => navigate('/forms')}>
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6" sx={{ flexGrow: 1, ml: 1 }}>
            Form {formType}
          </Typography>
        </Box>

        <Alert
          severity={
            formStatus.status === 'form_submitted' || formStatus.status === 'form_updated'
              ? 'success'
              : formStatus.status === 'draft_saved'
                ? 'info'
                : 'warning'
          }
          sx={{ mt: 2 }}
        >
          {formStatus.status === 'form_submitted' && 'Form submitted successfully!'}
          {formStatus.status === 'form_updated' && 'Form updated successfully!'}
          {formStatus.status === 'draft_saved' && 'Draft saved successfully!'}
          {formStatus.status === 'cancelled' && 'Form was cancelled.'}
          {formStatus.status === 'error' && `Error: ${formStatus.message || 'Unknown error'}`}
        </Alert>

        {formStatus.observationId && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Observation ID: {formStatus.observationId}
          </Typography>
        )}

        <Button variant="contained" onClick={() => navigate('/forms')} sx={{ mt: 2 }}>
          Back to Forms
        </Button>
      </Box>
    );
  }

  // This shouldn't be reached, but just in case
  return (
    <Box sx={{ p: 3 }}>
      <Button onClick={() => navigate('/forms')}>Back to Forms</Button>
    </Box>
  );
}
