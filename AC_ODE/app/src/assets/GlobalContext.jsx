// GlobalContext.js
import { createContext, useState, useCallback } from 'react';

// Create a context
export const GlobalContext = createContext();

// Provides global state
export const GlobalStateProvider = ({ children }) => {
  const [globalState, setGlobalState] = useState({
    // Your global state properties here
    username: null,
    village: null,
  });

  // Function to update state — wrapped in useCallback to maintain stable reference
  const updateGlobalState = useCallback((newState) => {
    setGlobalState((prevState) => ({ ...prevState, ...newState }));
  }, []);

  return (
    <GlobalContext.Provider value={{ globalState, updateGlobalState }}>
      {children}
    </GlobalContext.Provider>
  );
};
