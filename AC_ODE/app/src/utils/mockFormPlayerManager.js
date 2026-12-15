/**
 * Mock Form Player Manager
 *
 * Manages the state of the mock form player dialog.
 * This allows the mock API to trigger form displays.
 */

let formPlayerState = {
  stack: [],
};

let listeners = [];

/**
 * Subscribe to form player state changes
 */
export function subscribe(listener) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

/**
 * Get current form player state
 */
export function getState() {
  return {
    stack: formPlayerState.stack.map(({ resolve: _resolve, reject: _reject, ...entry }) => ({
      ...entry,
    })),
  };
}

/**
 * Open form player
 * @param {string} formType - Form type to open
 * @param {object} initialValues - Initial form values
 * @param {object} savedData - Existing form data for editing
 * @param {object} options - Options like { subObservationMode: boolean }
 */
export function openFormPlayer(formType, initialValues = {}, savedData = {}, options = {}) {
  return new Promise((resolve, reject) => {
    const entry = {
      id: `${formType}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      open: true,
      formType,
      initialValues,
      savedData,
      options, // ← Pass options through
      resolve,
      reject,
    };
    formPlayerState = {
      stack: [...formPlayerState.stack, entry],
    };
    notifyListeners();
  });
}

/**
 * Close form player with result
 */
export function closeFormPlayer(result, entryId = null) {
  const targetIndex =
    entryId == null
      ? formPlayerState.stack.length - 1
      : formPlayerState.stack.findIndex((entry) => entry.id === entryId);
  if (targetIndex < 0) {
    return;
  }

  const targetEntry = formPlayerState.stack[targetIndex];
  if (targetEntry.resolve) {
    targetEntry.resolve(result);
  }

  formPlayerState = {
    stack: formPlayerState.stack.filter((entry) => entry.id !== targetEntry.id),
  };
  notifyListeners();
  notifyParentFocus();
}

/**
 * Cancel form player
 */
export function cancelFormPlayer(entryId = null) {
  const targetIndex =
    entryId == null
      ? formPlayerState.stack.length - 1
      : formPlayerState.stack.findIndex((entry) => entry.id === entryId);
  if (targetIndex < 0) {
    return;
  }

  const targetEntry = formPlayerState.stack[targetIndex];
  if (targetEntry.resolve) {
    targetEntry.resolve({
      status: 'cancelled',
      formType: targetEntry.formType,
    });
  }

  formPlayerState = {
    stack: formPlayerState.stack.filter((entry) => entry.id !== targetEntry.id),
  };
  notifyListeners();
  notifyParentFocus();
}

function notifyListeners() {
  const state = getState();
  listeners.forEach((listener) => listener(state));
}

function notifyParentFocus() {
  if (typeof window === 'undefined') {
    return;
  }

  // Restore parent form data context if there's a parent form in the stack
  const parentEntry = formPlayerState.stack[formPlayerState.stack.length - 1];
  if (parentEntry) {
    const parentFormData = { ...parentEntry.initialValues, ...parentEntry.savedData };
    window.formulusCurrentFormData = parentFormData;
  } else {
    // No parent form, clear the context
    window.formulusCurrentFormData = undefined;
  }

  setTimeout(() => {
    if (typeof window.onReceiveFocus === 'function') {
      window.onReceiveFocus();
    }
  }, 0);
}
