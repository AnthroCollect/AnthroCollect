/**
 * Tester for DynamicEnumControl
 * Determines when to use the dynamic enum renderer
 */

// Helper to resolve the actual field schema from a scope path
function resolveSchemaFromScope(scope, rootSchema) {
  if (!scope || !rootSchema) return rootSchema;

  // Parse scope like "#/properties/field_name" or "#/properties/nested/properties/field"
  const parts = scope.split('/').filter((p) => p && p !== '#');

  let resolved = rootSchema;
  for (const part of parts) {
    if (resolved && typeof resolved === 'object') {
      resolved = resolved[part];
    } else {
      return rootSchema;
    }
  }

  return resolved || rootSchema;
}

/**
 * Tester function - returns priority (higher = more likely to be used)
 * Returns 100 if the field has x-dynamicEnum property
 */
export function dynamicEnumTester(uischema, schema, _context) {
  // Resolve the actual field schema from the scope
  const fieldSchema = resolveSchemaFromScope(uischema?.scope, schema);

  // Check if this field has x-dynamicEnum configuration
  if (fieldSchema && fieldSchema['x-dynamicEnum']) {
    return 100; // High priority
  }

  return -1; // Not applicable
}
