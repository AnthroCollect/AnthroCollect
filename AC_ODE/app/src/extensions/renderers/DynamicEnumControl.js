/* global module, exports */
// DynamicEnumControl - Renderer for x-dynamicEnum fields
// Pure browser-compatible version (no imports/exports)

(function () {
  'use strict';

  // Helper to resolve template variables in params using form data
  function resolveTemplateParams(params, formData) {
    const resolved = {};

    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string' && value.startsWith('{{') && value.endsWith('}}')) {
        const path = value.slice(2, -2).trim();
        const dataPath = path.startsWith('data.') ? path.slice(5) : path;
        const pathParts = dataPath.split('.');
        let resolvedValue = formData;
        for (const part of pathParts) {
          if (resolvedValue && typeof resolvedValue === 'object') {
            resolvedValue = resolvedValue[part];
          } else {
            resolvedValue = undefined;
            break;
          }
        }
        resolved[key] = resolvedValue !== undefined ? resolvedValue : value;
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }

  const DynamicEnumControl = function (props) {
    const React = window.React || globalThis.React;
    if (!React) {
      console.error('[DynamicEnumControl] React not available in global scope');
      return null;
    }
    const MUI = window.MaterialUI || globalThis.MaterialUI;
    if (!MUI) {
      console.error('[DynamicEnumControl] Material-UI not available in global scope');
      return null;
    }
    return React.createElement(DynamicEnumControlInner, Object.assign({}, props, { React, MUI }));
  };

  function DynamicEnumControlInner(innerProps) {
    const { React: ReactLib, MUI: MUILib, ...props } = innerProps;
    const { useState, useEffect, useCallback, useMemo } = ReactLib;
    const { Autocomplete, TextField, Box, Typography, Alert, CircularProgress } = MUILib;

    const {
      data,
      handleChange,
      path,
      errors,
      schema,
      uischema,
      enabled = true,
      visible = true,
    } = props;

    const [choices, setChoices] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const dynamicConfig = useMemo(() => {
      return schema?.['x-dynamicEnum'];
    }, [schema]);

    const _getFormData = useCallback(() => {
      try {
        const current = window.formulusCurrentFormData;
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/4223c7d0-a1b3-46a6-a4a6-f15a44063bc3', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            location: 'DynamicEnumControl.js:73',
            message: '[H1] getFormData read window.formulusCurrentFormData',
            data: {
              hasValue: !!current,
              keys: current && typeof current === 'object' ? Object.keys(current) : null,
            },
            timestamp: Date.now(),
            sessionId: 'debug-session',
            hypothesisId: 'H1',
          }),
        }).catch(() => {});
        // #endregion
        if (current) {
          console.log('[DynamicEnumControl] getFormData keys:', Object.keys(current));
          return current;
        }
        console.warn('[DynamicEnumControl] window.formulusCurrentFormData not available');
        return {};
      } catch (err) {
        console.error('[DynamicEnumControl] Error getting form data:', err);
        return {};
      }
    }, []);

    const handleValueChange = useCallback(
      function (_event, newValue) {
        handleChange(path, newValue ? newValue.const : '');
      },
      [handleChange, path]
    );

    const selectedOption = useMemo(() => {
      return (
        choices.find(function (opt) {
          return opt.const === data;
        }) || null
      );
    }, [choices, data]);

    const label = useMemo(() => {
      return uischema?.label || schema.title || path.split('.').pop() || 'Field';
    }, [uischema, schema, path]);

    const description = schema.description;
    const hasValidationErrors = errors && errors.length > 0;

    const loadChoices = useCallback(
      async function () {
        if (!dynamicConfig) {
          setError('x-dynamicEnum configuration is missing');
          return;
        }

        if (!dynamicConfig.query) {
          setError('x-dynamicEnum: query is required');
          return;
        }

        const functionName = dynamicConfig.function || 'getDynamicChoiceList';

        let func;
        try {
          if (
            window.formulus &&
            window.formulus.functions &&
            window.formulus.functions[functionName]
          ) {
            func = window.formulus.functions[functionName];
          } else {
            setError('Function "' + functionName + '" not found');
            return;
          }
        } catch (err) {
          setError('Error accessing function: ' + err.message);
          return;
        }

        setLoading(true);
        setError(null);

        try {
          // CRITICAL FIX: Read form data directly from window right before use
          // This ensures we get the latest value, not a stale closure
          const currentFormData = window.formulusCurrentFormData || {};

          console.log('[DynamicEnumControl] Loading choices for:', path);
          console.log('[DynamicEnumControl] Current form data keys:', Object.keys(currentFormData));
          console.log(
            '[DynamicEnumControl] Current form data:',
            JSON.stringify(currentFormData).substring(0, 200)
          );

          const resolvedParams = dynamicConfig.params
            ? resolveTemplateParams(dynamicConfig.params, currentFormData)
            : {};

          console.log('[DynamicEnumControl] Resolved params:', resolvedParams);

          const paramsWithConfig = Object.assign({}, resolvedParams, {
            _config: {
              valueField: dynamicConfig.valueField || 'observationId',
              labelField: dynamicConfig.labelField || 'data.name',
              distinct: dynamicConfig.distinct || false,
              distinctField: dynamicConfig.labelField || 'data.name',
            },
          });

          const result = await func(dynamicConfig.query, paramsWithConfig, currentFormData);

          console.log('[DynamicEnumControl] Got result:', result?.length, 'choices');

          if (!Array.isArray(result)) {
            throw new Error('Function returned ' + typeof result + ', expected array');
          }

          setChoices(result);
        } catch (err) {
          const errorMessage = err?.message || 'Failed to load dynamic choices';
          setError('' + errorMessage);
          console.error('[DynamicEnumControl] Error loading choices for ' + path + ':', err);
        } finally {
          setLoading(false);
        }
      },
      [dynamicConfig, path]
    );

    const dynamicQuery = dynamicConfig?.query;
    const dynamicParamsKey = dynamicConfig?.params ? JSON.stringify(dynamicConfig.params) : null;
    useEffect(() => {
      if (dynamicConfig && visible && enabled) {
        loadChoices();
      }
    }, [dynamicConfig, dynamicQuery, dynamicParamsKey, visible, enabled, loadChoices]);

    useEffect(() => {
      if (!dynamicConfig?.params) return;

      const hasTemplates = Object.values(dynamicConfig.params).some(function (v) {
        return typeof v === 'string' && v.includes('{{');
      });

      if (hasTemplates) {
        const timeoutId = setTimeout(() => {
          loadChoices();
        }, 300);

        return function () {
          clearTimeout(timeoutId);
        };
      }
    }, [data, dynamicConfig, loadChoices]);

    // NOTE: Cascading dropdowns are not supported. Event listeners removed.

    if (!visible) {
      return null;
    }

    if (!dynamicConfig) {
      return ReactLib.createElement(
        Box,
        { sx: { mb: 2 } },
        ReactLib.createElement(
          Typography,
          { variant: 'h6', sx: { mb: 1, fontWeight: 500 } },
          label
        ),
        description &&
          ReactLib.createElement(
            Typography,
            { variant: 'body2', color: 'text.secondary', sx: { mb: 1 } },
            description
          ),
        ReactLib.createElement(
          Alert,
          { severity: 'error' },
          'x-dynamicEnum configuration is missing'
        )
      );
    }

    return ReactLib.createElement(
      Box,
      { sx: { mb: 2 } },
      ReactLib.createElement(
        Typography,
        { variant: 'h6', sx: { mb: 1, fontWeight: 500 } },
        label,
        schema.required && ReactLib.createElement('span', { style: { color: 'red' } }, ' *')
      ),

      description &&
        ReactLib.createElement(
          Typography,
          { variant: 'body2', color: 'text.secondary', sx: { mb: 1 } },
          description
        ),

      hasValidationErrors &&
        ReactLib.createElement(
          Alert,
          { severity: 'error', sx: { mb: 1 } },
          Array.isArray(errors) ? errors.join(', ') : String(errors)
        ),

      loading
        ? ReactLib.createElement(
            Box,
            { display: 'flex', alignItems: 'center', gap: 2, sx: { mt: 1 } },
            ReactLib.createElement(CircularProgress, { size: 20 }),
            ReactLib.createElement(
              Typography,
              { variant: 'body2', color: 'text.secondary' },
              'Loading choices...'
            )
          )
        : error
          ? ReactLib.createElement(
              Box,
              { sx: { mt: 1 } },
              ReactLib.createElement(Alert, { severity: 'error', sx: { mb: 1 } }, error),
              ReactLib.createElement(
                Typography,
                {
                  variant: 'body2',
                  color: 'primary',
                  sx: { cursor: 'pointer', textDecoration: 'underline' },
                  onClick: loadChoices,
                },
                'Retry'
              )
            )
          : choices.length === 0
            ? ReactLib.createElement(
                Typography,
                { variant: 'body2', color: 'text.secondary', sx: { mt: 1 } },
                'No options available'
              )
            : ReactLib.createElement(Autocomplete, {
                value: selectedOption,
                onChange: handleValueChange,
                options: choices,
                getOptionLabel: function (option) {
                  return option.title || String(option.const);
                },
                isOptionEqualToValue: function (option, value) {
                  return option.const === value.const;
                },
                disabled: !enabled,
                sx: { mt: 1 },
                renderInput: function (params) {
                  return ReactLib.createElement(
                    TextField,
                    Object.assign({}, params, {
                      error: !!hasValidationErrors,
                      helperText: hasValidationErrors
                        ? Array.isArray(errors)
                          ? errors.join(', ')
                          : String(errors)
                        : '',
                      placeholder: 'Select an option...',
                    })
                  );
                },
              })
    );
  }

  // Export as global or module
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DynamicEnumControl;
  } else if (typeof window !== 'undefined') {
    window.DynamicEnumControl = DynamicEnumControl;
  }

  // Also make it the default export for compatibility
  if (typeof exports !== 'undefined') {
    exports.default = DynamicEnumControl;
  }
})();
