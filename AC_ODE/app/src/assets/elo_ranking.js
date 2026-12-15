/**
 * EloRanking System
 *
 * This class manages an Elo-based ranking system, allowing pairwise comparisons of items
 * to determine a ranked order. It includes automatic state persistence via localStorage,
 * progress tracking, and stability detection. Additionally, rankings can be serialized
 * as a JSON string for database storage and restored for resuming ranking work.
 *
 */
class EloRanking {
  constructor(items, kFactor = 30, stabilityThreshold = 5, storageKey = null) {
    this.kFactor = kFactor;
    this.stabilityThreshold = stabilityThreshold;
    this.storageKey = storageKey ?? 'ranking_state_' + Math.round(Math.random() * 1000);

    // Load state from localStorage if available
    const savedState = this.loadState();
    if (savedState) {
      this.items = savedState.items;
      this.history = savedState.history;
      this.skippedPairs = savedState.skippedPairs || [];
    } else {
      this.items = items.map((item) => ({ ...item, rating: 1000 }));
      this.history = [];
      this.skippedPairs = [];
    }
  }

  saveState() {
    const state = {
      items: this.items,
      history: this.history,
      skippedPairs: this.skippedPairs,
    };
    localStorage.setItem(this.storageKey, JSON.stringify(state));
  }

  loadState() {
    const savedState = localStorage.getItem(this.storageKey);
    return savedState ? JSON.parse(savedState) : null;
  }

  clearState() {
    // We don't have originalItems anymore, so we can't reset to them
    // Just reset ratings on current items
    this.items = this.items.map((item) => ({ ...item, rating: 1000 }));
    this.history = [];
    this.skippedPairs = [];
    localStorage.removeItem(this.storageKey);
  }

  getSimplifiedHistory() {
    return this.history.map((h) => `${h.winner}>${h.loser}`);
  }

  replayHistory(simplified_history_array) {
    let history_to_replay = simplified_history_array.map((entry) => {
      const [winner, loser] = entry.split('>');
      return { winner, loser };
    });
    history_to_replay.forEach(({ winner, loser }) => {
      let winnerItem = this.items.find((item) => item.id === winner);
      let loserItem = this.items.find((item) => item.id === loser);
      if (winnerItem && loserItem) {
        this.updateRatings(winnerItem, loserItem);
      }
    });
  }

  expectedScore(ratingA, ratingB) {
    return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  }

  updateRatings(winner, loser) {
    let expectedWinner = this.expectedScore(winner.rating, loser.rating);
    let expectedLoser = 1 - expectedWinner;

    winner.rating = Math.round(winner.rating + this.kFactor * (1 - expectedWinner));
    loser.rating = Math.round(loser.rating + this.kFactor * (0 - expectedLoser));

    this.history.push({ winner: winner.id, loser: loser.id });
    this.saveState();
  }

  getRanking() {
    return [...this.items].sort((a, b) => b.rating - a.rating);
  }

  getConfusionScore() {
    let violations = 0;
    for (let i = 0; i < this.history.length; i++) {
      for (let j = i + 1; j < this.history.length; j++) {
        let { winner: a, loser: b } = this.history[i];
        let { winner: b2, loser: c } = this.history[j];
        if (b === b2) {
          let aRating = this.items.find((x) => x.id === a).rating;
          let cRating = this.items.find((x) => x.id === c).rating;
          if (cRating > aRating) violations++;
        }
      }
    }
    return violations / (this.history.length || 1);
  }

  isRankingStable() {
    if (this.history.length === 0) return false;
    if (this.items.length < 2) return true;
    if (this.items.length == 2 && this.history.length > 0) return true; // trap door exit for 2 item cases
    if (this.items.length == 3 && this.history.length > 2) return true; // trap door exit for 3 item cases

    // Track recent rating changes per item
    let ratingChanges = new Map();
    let participationCounts = new Map();

    this.history
      .slice(-this.stabilityThreshold * this.items.length)
      .forEach(({ winner, loser }) => {
        let winnerItem = this.items.find((x) => x.id === winner);
        let loserItem = this.items.find((x) => x.id === loser);

        // Track rating changes
        if (!ratingChanges.has(winner)) ratingChanges.set(winner, winnerItem.rating);
        if (!ratingChanges.has(loser)) ratingChanges.set(loser, loserItem.rating);

        // Track number of times each item has been ranked
        participationCounts.set(winner, (participationCounts.get(winner) || 0) + 1);
        participationCounts.set(loser, (participationCounts.get(loser) || 0) + 1);
      });

    // Check if all items have been ranked at least 'stabilityThreshold' times
    let allItemsRanked = this.items.every(
      (item) => (participationCounts.get(item.id) || 0) >= this.stabilityThreshold
    );

    // Check if all recent rating changes are minimal
    let isStable = [...ratingChanges.keys()].every((id) => {
      let currentItem = this.items.find((x) => x.id === id);
      let pastRating = ratingChanges.get(id);
      return Math.abs(currentItem.rating - pastRating) < 2;
    });

    return allItemsRanked && isStable;
  }

  isComplete() {
    return this.isRankingStable();
  }

  getNextPair() {
    if (this.isRankingStable()) return null;

    let pairs = [];
    for (let i = 0; i < this.items.length; i++) {
      for (let j = i + 1; j < this.items.length; j++) {
        const a = this.items[i];
        const b = this.items[j];

        // Check if this pair is in the skipped pairs list
        const isSkipped = this.skippedPairs.some(
          (pair) =>
            (pair[0].id === a.id && pair[1].id === b.id) ||
            (pair[0].id === b.id && pair[1].id === a.id)
        );

        if (!isSkipped) {
          const expected = Math.abs(this.expectedScore(a.rating, b.rating) - 0.5);
          const historyCount = this.history.filter(
            (h) =>
              (h.winner === a.id && h.loser === b.id) || (h.winner === b.id && h.loser === a.id)
          ).length;

          pairs.push({ a, b, expected, historyCount });
        }
      }
    }

    // If all possible pairs have been skipped, clear the skipped pairs and try again
    if (pairs.length === 0 && this.skippedPairs.length > 0) {
      console.log('All possible pairs have been skipped. Clearing skipped pairs list.');
      this.skippedPairs = [];
      return this.getNextPair();
    }

    pairs.sort((p1, p2) => p1.historyCount - p2.historyCount || p1.expected - p2.expected);
    return pairs.length > 0 ? [pairs[0].a, pairs[0].b] : null;
  }

  getProgress() {
    if (this.isComplete()) return 100;
    const n = this.items.length;
    if (n < 2) return 100; // If only one item, ranking is trivially complete.

    // Empirical adjustment factor C to match observed data
    const C = n < 15 ? 1.2 : n < 30 ? 1.55 : 1.6;
    const estimatedComparisons = Math.round(((n * n) / Math.log2(n)) * C);

    return Math.round(Math.min((this.history.length / estimatedComparisons) * 100, 100));
  }

  /**
   * Add a pair to the skipped pairs list
   * @param {Object} pair - The pair to skip [item1, item2]
   */
  addSkippedPair(pair) {
    if (!Array.isArray(pair) || pair.length !== 2) {
      console.error('Invalid pair format. Expected an array with two items.');
      return;
    }

    // Check if this pair is already in the skipped pairs list
    const alreadySkipped = this.skippedPairs.some(
      (skippedPair) =>
        (skippedPair[0].id === pair[0].id && skippedPair[1].id === pair[1].id) ||
        (skippedPair[0].id === pair[1].id && skippedPair[1].id === pair[0].id)
    );

    if (!alreadySkipped) {
      this.skippedPairs.push(pair);
      this.saveState();
    }
  }

  /**
   * Get the list of skipped pairs
   * @returns {Array} - The list of skipped pairs
   */
  getSkippedPairs() {
    return this.skippedPairs;
  }

  /**
   * Remove a person from the items array
   * @param {string} personId - The ID of the person to hide
   * @returns {boolean} - True if the person was found and removed, false otherwise
   */
  hidePerson(personId) {
    if (!personId) {
      console.error('Invalid person ID.');
      return false;
    }

    const initialLength = this.items.length;
    this.items = this.items.filter((item) => item.id !== personId);

    // If we removed an item, save the state
    if (this.items.length < initialLength) {
      this.saveState();
      return true;
    }

    return false;
  }

  /**
   * Check if a person is hidden (removed from items)
   * @param {string} personId - The ID of the person to check
   * @returns {boolean} - True if the person is hidden, false otherwise
   */
  isPersonHidden(personId) {
    return !this.items.some((item) => item.id === personId);
  }
}

export default EloRanking;
