/**
 * Tester for CustomTextRenderer
 * Matches when the UI schema specifies the custom renderer
 *
 * This is a minimal tester that can be used with JsonForms
 * If JsonForms is not available, ODE can use this function directly
 * to determine when to use the CustomText renderer
 */
export function customTextTester(uischema, _schema) {
  // Check if the UI schema specifies the CustomText renderer
  if (uischema?.options?.renderer === 'CustomText') {
    return 10; // Return priority/rank (higher = more specific)
  }

  // Check if uischema type is CustomText
  if (uischema?.type === 'CustomText') {
    return 10;
  }

  return -1; // Don't match
}

// Export default for compatibility
export default customTextTester;
