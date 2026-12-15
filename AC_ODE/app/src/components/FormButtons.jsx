import { useState, useEffect } from 'react';
import Button from '@mui/material/Button';
import AddVisitIcon from '@mui/icons-material/PostAddSharp';
import Badge from '@mui/material/Badge';
import { Card, CardContent, Typography, Box, CircularProgress } from '@mui/material';
import { getFormLabel } from '../utils/formLabels';

export default function FormButtons({ typePrefix, fnAddForm, overrides = [], formulusApi }) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadForms = async () => {
      if (!formulusApi?.getAvailableForms) return;
      setLoading(true);
      try {
        const available = await formulusApi.getAvailableForms();
        setForms(available || []);
      } catch (err) {
        console.error('Error loading available forms:', err);
      } finally {
        setLoading(false);
      }
    };
    loadForms();
  }, [formulusApi]);

  const overrideMap = new Map(overrides.map((override) => [override.form_id, override.override]));
  const supportedPrefixes =
    typePrefix === 'p' ? ['p_', 'de_p_'] : typePrefix === 'hh' ? ['hh_'] : [];

  const formsToShow = forms
    .filter((form) => supportedPrefixes.some((prefix) => form.formType?.startsWith(prefix)))
    .map((form, index) => {
      const override = overrideMap.get(form.formType) || {};
      return {
        formType: form.formType,
        label: override.label || getFormLabel(form.formType) || form.name,
        order: override.order ?? (index + 1) * 10,
        icon: override.icon,
        disabled: override.disabled ?? false,
        hidden: override.hidden ?? false,
        variant: override.variant ?? 'outlined',
        color: override.color ?? 'primary',
        count: override.count ?? 0,
      };
    })
    .sort((a, b) => a.order - b.order)
    .filter((item) => !item.hidden);

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="center" alignItems="center" py={4}>
            <CircularProgress />
            <Typography variant="body2" sx={{ ml: 2 }}>
              Loading forms...
            </Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  return formsToShow.map((item) => {
    const TheIcon = item.icon ?? AddVisitIcon;
    const label = item.label;
    const disabled = item.disabled ?? false;
    const variant = item.variant ?? 'outlined';
    const color = item.color ?? 'primary';
    const count = item.count ?? 0;
    const standardColors = ['primary', 'secondary', 'error', 'warning', 'info', 'success'];
    const isStandardColor = standardColors.includes(color);

    return (
      <Button
        key={item.formType}
        onClick={() => fnAddForm(item.formType)}
        aria-label={`New ${label} form`}
        variant={variant}
        style={{ margin: '8px 0', width: '100%' }}
        disabled={disabled}
        {...(isStandardColor ? { color } : {})}
        sx={!isStandardColor ? { color: color, borderColor: color } : {}}
      >
        <TheIcon
          sx={{
            position: 'absolute',
            left: '4px',
            top: '48%',
            transform: 'translateY(-50%)',
            opacity: 1,
          }}
        />
        {count > 0 && (
          <Badge
            sx={{
              position: 'absolute',
              right: '4px',
              top: '4px',
              opacity: 1,
              ...(isStandardColor ? {} : { '& .MuiBadge-badge': { backgroundColor: color } }),
            }}
            {...(isStandardColor ? { color } : {})}
            badgeContent={count}
          />
        )}
        {label}
      </Button>
    );
  });
}
