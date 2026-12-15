import { useState, useEffect } from 'react';
import MockFormPlayer from './MockFormPlayer';
import {
  subscribe,
  getState,
  closeFormPlayer,
  cancelFormPlayer,
} from '../utils/mockFormPlayerManager';

/**
 * Mock Form Player Wrapper
 *
 * This component manages the form player dialog state and displays it
 * when triggered by the mock Formulus API.
 */
function MockFormPlayerWrapper() {
  const [formState, setFormState] = useState(getState());

  useEffect(() => {
    const unsubscribe = subscribe((newState) => {
      setFormState(newState);
    });
    return unsubscribe;
  }, []);

  const handleSubmit = (entryId, result) => {
    closeFormPlayer(result, entryId);
  };

  const handleClose = (entryId) => {
    cancelFormPlayer(entryId);
  };

  return (
    <>
      {formState.stack.map((entry) => (
        <MockFormPlayer
          key={entry.id}
          open={entry.open}
          formType={entry.formType}
          initialValues={entry.initialValues}
          savedData={entry.savedData}
          options={entry.options || {}}
          onClose={() => handleClose(entry.id)}
          onSubmit={(result) => handleSubmit(entry.id, result)}
        />
      ))}
    </>
  );
}

export default MockFormPlayerWrapper;
