/**
 * Tester for RankingRenderer
 * Matches when the UI schema specifies the ranking renderer
 *
 * Used by JsonForms/ODE to determine when to use the Ranking renderer
 */
export function rankingTester(uischema, _schema) {
  if (uischema?.options?.renderer === 'ranking') {
    return 10; // Higher = more specific than default renderers
  }
  return -1;
}

export default rankingTester;
