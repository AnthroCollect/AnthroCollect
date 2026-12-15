import { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  CardActionArea,
  Grid,
  TextField,
  Chip,
  CircularProgress,
  Alert,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';

/**
 * FormExplorer - Browse all available forms for local development
 *
 * Access at: http://localhost:5173/forms
 */
export default function FormExplorer() {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadForms();
  }, []);

  const loadForms = async () => {
    try {
      // Try to load forms manifest
      const response = await fetch('/forms/forms-manifest.json');
      if (response.ok) {
        const manifest = await response.json();
        // Handle both array format and { forms: [] } format
        const formsList = Array.isArray(manifest) ? manifest : manifest.forms || [];
        // Normalize: accept both 'id' and 'formType' as the identifier
        const normalizedForms = formsList.map((f) => ({
          id: f.id || f.formType,
          title: f.title,
          fieldCount: f.fieldCount,
        }));
        setForms(normalizedForms);
      } else {
        // Fallback: try to load individual forms from known list
        setError('forms-manifest.json not found. Run "npm run copy-forms" first.');
      }
    } catch (err) {
      setError(`Failed to load forms: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const filteredForms = forms.filter(
    (form) =>
      form.id.toLowerCase().includes(search.toLowerCase()) ||
      (form.title && form.title.toLowerCase().includes(search.toLowerCase()))
  );

  // Group forms by category (based on prefix)
  const groupedForms = filteredForms.reduce((acc, form) => {
    const prefix = form.id.split('_')[0];
    const category =
      {
        hh: 'Household',
        p: 'Person',
        de: 'Demographic Events',
        obs: 'Observations',
        other: 'Other',
      }[prefix] || 'Other';

    if (!acc[category]) acc[category] = [];
    acc[category].push(form);
    return acc;
  }, {});

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, maxWidth: 1200, margin: '0 auto' }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold', color: '#1976d2' }}>
        📋 Form Explorer
      </Typography>
      <Typography variant="body1" color="text.secondary" gutterBottom>
        Browse and test all {forms.length} converted forms locally. Click a form to open it.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TextField
        fullWidth
        placeholder="Search forms..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 3, mt: 2 }}
        size="small"
      />

      {Object.entries(groupedForms).map(([category, categoryForms]) => (
        <Box key={category} sx={{ mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 2, color: '#666' }}>
            {category} <Chip label={categoryForms.length} size="small" />
          </Typography>
          <Grid container spacing={2}>
            {categoryForms.map((form) => (
              <Grid item xs={12} sm={6} md={4} key={form.id}>
                <Card
                  sx={{
                    height: '100%',
                    '&:hover': { boxShadow: 4, transform: 'translateY(-2px)' },
                    transition: 'all 0.2s',
                  }}
                >
                  <CardActionArea
                    onClick={() => navigate(`/forms/${form.id}`)}
                    sx={{ height: '100%', p: 1 }}
                  >
                    <CardContent>
                      <Typography variant="h6" sx={{ fontSize: '1rem', fontWeight: 'bold' }}>
                        {form.title || form.id}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {form.id}
                      </Typography>
                      {form.fieldCount && (
                        <Chip label={`${form.fieldCount} fields`} size="small" sx={{ mt: 1 }} />
                      )}
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      ))}

      {filteredForms.length === 0 && !error && (
        <Alert severity="info">
          No forms found. Make sure to run <code>npm run copy-forms</code> first.
        </Alert>
      )}
    </Box>
  );
}
