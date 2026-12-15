/* global module, exports */
// CustomTextRenderer - Custom text input renderer
// Pure browser-compatible version (no imports/exports)

(function () {
  'use strict';

  const CustomTextRenderer = function (props) {
    const React = window.React || globalThis.React;
    if (!React) {
      console.error('[CustomTextRenderer] React not available in global scope');
      return null;
    }

    const MUI = window.MaterialUI || globalThis.MaterialUI;
    if (!MUI) {
      console.error('[CustomTextRenderer] Material-UI not available in global scope');
      return null;
    }

    const { TextField } = MUI;

    // Support both JsonForms props and direct props
    const {
      data,
      handleChange,
      path,
      errors,
      label,
      schema,
      uischema,
      visible = true,
      // Direct props (when not using JsonForms wrapper)
      value,
      onChange,
      error,
      helperText: directHelperText,
      placeholder: directPlaceholder,
    } = props;

    if (visible === false) {
      return null;
    }

    // Use direct props if provided, otherwise use JsonForms props
    const fieldValue = value !== undefined ? value : data || '';
    const fieldLabel = label || schema?.title || path || '';
    const errorText = error || errors || '';
    const helperText =
      directHelperText || schema?.description || uischema?.options?.helperText || '';
    const fieldPlaceholder = directPlaceholder || uischema?.options?.placeholder || '';

    const handleValueChange = function (ev) {
      const newValue = ev.target.value;
      if (onChange) {
        onChange(newValue);
      } else if (handleChange && path) {
        handleChange(path, newValue);
      }
    };

    return React.createElement(TextField, {
      fullWidth: true,
      label: fieldLabel,
      value: fieldValue,
      onChange: handleValueChange,
      error: !!errorText,
      helperText: errorText || helperText,
      multiline: schema?.maxLength > 200,
      rows: schema?.maxLength > 200 ? 3 : 1,
      disabled: schema?.readOnly || false,
      required: schema?.required || false,
      placeholder: fieldPlaceholder,
    });
  };

  // Export as global or module
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CustomTextRenderer;
  } else if (typeof window !== 'undefined') {
    window.CustomTextRenderer = CustomTextRenderer;
  }

  // Also make it the default export for compatibility
  if (typeof exports !== 'undefined') {
    exports.default = CustomTextRenderer;
  }
})();
