import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Box,
  Typography,
  FormControlLabel,
  Checkbox,
  CircularProgress,
} from '@mui/material';

function MockFormPlayer({
  open,
  formType,
  initialValues = {},
  savedData = {},
  options: _options = {},
  onClose,
  onSubmit,
}) {
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({ ...initialValues, ...savedData });
  const [errors, setErrors] = useState({});

  const loadSchema = useCallback(async () => {
    setLoading(true);
    try {
      // Load schema from /forms/ path
      // Forms are automatically copied from root /forms to app/public/forms during dev/build
      // In production builds, forms are in app-bundles/app/forms/
      const schemaPath = `/forms/${formType}/schema.json`;
      const response = await fetch(schemaPath);

      if (!response.ok) {
        throw new Error(
          `Failed to load schema: ${response.statusText}. Make sure forms are in public/forms/ folder.`
        );
      }

      const schemaData = await response.json();
      setSchema(schemaData);
    } catch (error) {
      console.error('Error loading form schema:', error);
      console.warn(
        'Failed to load form schema. Forms should be automatically copied during dev/build. Run: npm run copy-forms'
      );
      setSchema({
        type: 'object',
        properties: {},
        title: `${formType} Form`,
      });
    } finally {
      setLoading(false);
    }
  }, [formType]);

  useEffect(() => {
    if (open && formType) {
      loadSchema();
      const mergedData = { ...initialValues, ...savedData };
      setFormData(mergedData);
      setErrors({});

      // Expose current form data to window for nested forms (especially linkedtable)
      if (typeof window !== 'undefined') {
        window.formulusCurrentFormData = mergedData;
      }
    }
  }, [open, formType, initialValues, savedData, loadSchema]);

  const handleChange = (fieldName, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [fieldName]: value };
      // Keep window.formulusCurrentFormData in sync for nested forms
      if (typeof window !== 'undefined') {
        window.formulusCurrentFormData = updated;
      }
      return updated;
    });
    if (errors[fieldName]) {
      setErrors((prev) => {
        const { [fieldName]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!schema || !schema.properties) {
      return true;
    }

    Object.keys(schema.properties).forEach((key) => {
      const prop = schema.properties[key];
      const value = formData[key];

      if (
        schema.required &&
        schema.required.includes(key) &&
        (value === undefined || value === null || value === '')
      ) {
        newErrors[key] = `${prop.title || key} is required`;
      }

      if (value !== undefined && value !== null && value !== '') {
        const numValue = Number(value);
        if ((prop.type === 'integer' || prop.type === 'number') && isNaN(numValue)) {
          newErrors[key] = `${prop.title || key} must be a number`;
        }
        if (prop.minimum !== undefined && numValue < prop.minimum) {
          newErrors[key] = `${prop.title || key} must be at least ${prop.minimum}`;
        }
        if (prop.maximum !== undefined && numValue > prop.maximum) {
          newErrors[key] = `${prop.title || key} must be at most ${prop.maximum}`;
        }
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (validateForm()) {
      const finalFormData = {
        ...initialValues,
        ...formData,
      };

      // Clean up window context when closing form
      if (typeof window !== 'undefined') {
        window.formulusCurrentFormData = undefined;
      }

      onSubmit({
        status: savedData.observationId ? 'form_updated' : 'form_submitted',
        observationId: savedData.observationId || null,
        formData: finalFormData,
        formType,
      });
    }
  };

  const handleCancel = () => {
    // Clean up window context when closing form
    if (typeof window !== 'undefined') {
      window.formulusCurrentFormData = undefined;
    }
    onClose();
  };

  const renderField = (fieldName, property) => {
    const value = formData[fieldName] ?? '';
    const error = errors[fieldName];
    const label = property.title || fieldName;

    if (property.oneOf || property.enum) {
      const options = property.oneOf || property.enum.map((val) => ({ const: val, title: val }));
      return (
        <FormControl key={fieldName} fullWidth error={!!error} sx={{ mb: 2 }}>
          <InputLabel>{label}</InputLabel>
          <Select
            value={value}
            label={label}
            onChange={(e) => handleChange(fieldName, e.target.value)}
          >
            {options.map((option, idx) => {
              const optionValue = option.const !== undefined ? option.const : option;
              const optionLabel = option.title || optionValue;
              return (
                <MenuItem key={idx} value={optionValue}>
                  {optionLabel}
                </MenuItem>
              );
            })}
          </Select>
          {error && (
            <Typography variant="caption" color="error" sx={{ mt: 0.5 }}>
              {error}
            </Typography>
          )}
        </FormControl>
      );
    }

    if (property.type === 'boolean') {
      return (
        <FormControlLabel
          key={fieldName}
          control={
            <Checkbox
              checked={!!value}
              onChange={(e) => handleChange(fieldName, e.target.checked)}
            />
          }
          label={label}
          sx={{ mb: 2 }}
        />
      );
    }

    if (property.format === 'date') {
      return (
        <TextField
          key={fieldName}
          fullWidth
          type="date"
          label={label}
          value={value || ''}
          onChange={(e) => handleChange(fieldName, e.target.value)}
          error={!!error}
          helperText={error || property.description}
          InputLabelProps={{ shrink: true }}
          sx={{ mb: 2 }}
        />
      );
    }

    if (property.type === 'integer' || property.type === 'number') {
      return (
        <TextField
          key={fieldName}
          fullWidth
          type="number"
          label={label}
          value={value || ''}
          onChange={(e) => handleChange(fieldName, e.target.value)}
          error={!!error}
          helperText={error || property.description}
          inputProps={{
            min: property.minimum,
            max: property.maximum,
          }}
          sx={{ mb: 2 }}
        />
      );
    }

    return (
      <TextField
        key={fieldName}
        fullWidth
        label={label}
        value={value || ''}
        onChange={(e) => handleChange(fieldName, e.target.value)}
        error={!!error}
        helperText={error || property.description}
        multiline={property.type === 'string' && (!property.maxLength || property.maxLength > 100)}
        rows={
          property.type === 'string' && (!property.maxLength || property.maxLength > 100) ? 4 : 1
        }
        sx={{ mb: 2 }}
      />
    );
  };

  if (!open) return null;

  return (
    <Dialog open={open} onClose={handleCancel} maxWidth="md" fullWidth>
      <DialogTitle>
        {schema?.title || `${formType} Form`}
        {savedData.observationId && (
          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
            (Edit Mode)
          </Typography>
        )}
      </DialogTitle>
      <DialogContent>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : schema && schema.properties ? (
          <Box sx={{ mt: 2 }}>
            {Object.keys(schema.properties).map((fieldName) => {
              const property = schema.properties[fieldName];
              return renderField(fieldName, property);
            })}
          </Box>
        ) : (
          <Typography color="error">Failed to load form schema</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCancel}>Cancel</Button>
        <Button onClick={handleSubmit} variant="contained" color="primary">
          {savedData.observationId ? 'Update' : 'Submit'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default MockFormPlayer;
