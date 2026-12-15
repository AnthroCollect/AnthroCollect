/**
 * Simple Test Custom Question Type
 * 
 * This is a minimal example to test the custom question type system.
 * It renders a simple text input with a custom label.
 * 
 * Usage in schema:
 * {
 *   "type": "string",
 *   "format": "test-simple",
 *   "title": "Test Field",
 *   "placeholder": "Enter something..."
 * }
 * 
 * Note: Properties like "placeholder" are passed as config.placeholder to the renderer.
 */

// React and MaterialUI are provided as parameters to this module by FormPlayer's loader
// They are passed in via the factory function, so we don't need to access window/globalThis
// If they're not provided, we'll get a clear error from the loader

const { TextField, Box, Typography } = MaterialUI;

/**
 * Simple test renderer component
 * 
 * @param {Object} props - CustomQuestionTypeProps
 * @param {any} props.value - Current field value
 * @param {Object} props.config - Configuration from x-config
 * @param {Function} props.onChange - Callback to update value
 * @param {Object} props.validation - Validation state
 * @param {boolean} props.enabled - Whether field is enabled
 * @param {string} props.fieldPath - Field path
 * @param {string} props.label - Field label
 * @param {string} [props.description] - Field description
 */
function TestSimpleRenderer({
  value,
  config,
  onChange,
  validation,
  enabled,
  label,
  description,
}) {
  const placeholder = config?.placeholder || 'Enter value...';
  const currentValue = value || '';

  const handleChange = (event) => {
    onChange(event.target.value);
  };

  return React.createElement(
    Box,
    { sx: { width: '100%' } },
    React.createElement(
      Typography,
      { variant: 'body2', color: 'text.secondary', sx: { mb: 1 } },
      `[Test Renderer] ${label || 'Test Field'}`
    ),
    React.createElement(TextField, {
      fullWidth: true,
      value: currentValue,
      onChange: handleChange,
      placeholder: placeholder,
      disabled: !enabled,
      error: validation?.error || false,
      helperText: validation?.error ? validation.message : description,
      variant: 'outlined',
    })
  );
}

// Export as default (required by the loader)
module.exports = {
  default: TestSimpleRenderer,
};
