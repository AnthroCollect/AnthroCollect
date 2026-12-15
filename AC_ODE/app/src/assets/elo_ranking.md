# ELO Ranking System Documentation

## **High-Level Overview of Algorithm**

The **EloRanking** system is based on **Elo rating system**, commonly used in competitive ranking (e.g., chess). It works as follows:

### **1. Initialization**
- Each item starts with a **default Elo rating** (e.g., 1000).
- The system loads previous rankings from `localStorage` if available.
- Storage key is generated uniquely to prevent conflicts between instances.

### **2. Pairwise Comparisons**
- Two items are **intelligently selected** for comparison (`getNextPair()`).
- Selection prioritizes:
  - Pairs with **fewest comparisons** first
  - Then pairs with **closest expected scores** (near 50% probability)
- The user picks the preferred item.
- The system **updates Elo scores** using the Elo formula:

  \[
  R_A' = R_A + K(S_A - E_A)
  \]

  where:
  - \( K \) (**kFactor**) controls **rating adjustment speed**.
  - \( S_A \) is `1` if A wins, `0` if B wins.
  - \( E_A \) is the expected probability of A winning.

### **3. Progress and Stability**
- The **stabilityThreshold** ensures rankings have **converged** before stopping.
- Stability is reached when:
  - **All items** have been compared at least `stabilityThreshold` times
  - **Recent rating changes** are minimal (less than 2 points)
  - Special cases: 2 items need 1 comparison, 3 items need 3 comparisons
- A **confusion score** tracks inconsistent user choices (e.g., A > B, B > C, but C > A).
- Progress is calculated using empirical adjustment factors based on dataset size.

### **4. State Persistence**
- **Automatic saving** to localStorage after each comparison.
- **History compression** for efficient storage:
  - Uses dictionary-based encoding for large histories
  - Falls back to JSON format for small datasets
- **State restoration** on component initialization.
- **Unique storage keys** prevent conflicts between multiple ranking instances.

### **5. Completion and Result Handling**
- Once stable, the system provides:
  - The final **ranked list** with Elo ratings.
  - The **confusion score** (measuring inconsistencies).
  - Complete **comparison history** for analysis.
  - **Progress percentage** and completion status.

---

## **Key Parameters**

### **kFactor** (`kFactor = 30` by default)
- Determines **how much ratings change** per comparison.
- **Higher values** → Faster updates (good for small datasets).
- **Lower values** → More gradual ranking adjustments (good for stability).

### **stabilityThreshold** (`stabilityThreshold = 5` by default)
- Defines **how many recent comparisons** must have **minimal change** before stopping.
- Ensures that ranking **is not fluctuating wildly** before concluding.

### **storageKey** (auto-generated)
- Unique identifier for localStorage persistence.
- Format: `'ranking_state_' + timestamp` to prevent conflicts.

---

## **Data Structures**

### **Input Items**
```javascript
[
  {
    id: "unique_id",
    name: "Display Name",
    age: 25,
    sex: "male|female",
    clan: "Clan Name",
    // ... other fields
  }
]
```

### **Output Format**
```json
{
  "history": ["winner>loser", "winner2>loser2", ...],
  "rankings": [
    {
      "id": "unique_id",
      "name": "Display Name", 
      "rating": 1150
    }
  ],
  "progress": 85,
  "completed": false,
  "confusionScore": 0.12,
  "timestamp": "2026-04-08T10:20:00.000Z"
}
```

---

## **Integration Features**

### **Formulus API Compatibility**
- **anthroData.js integration** for consistent data access patterns
- **Field name normalization** handles various database schemas
- **Scope filtering**: household vs village level filtering
- **Gender filtering**: male, female, or all participants
- **Age filtering**: min/max age range support

### **Formplayer Integration**
- **CommonJS exports** for runtime evaluation
- **No JSX/imports** - uses global React and MaterialUI
- **JSON Schema driven** configuration
- **Inline form compatibility** - no iframe approach

---

## **Why This Works Well**

✅ **Efficient sorting** with fewer comparisons than full sorting.  
✅ **Adaptive ranking** (new comparisons refine rankings over time).  
✅ **Handles inconsistencies** (confusion score helps detect issues).  
✅ **Auto-saves state** (resumes ranking if interrupted).
✅ **Intelligent pair selection** (optimizes for faster convergence).
✅ **Comprehensive filtering** (gender, age, scope support).
✅ **Production ready** (battle-tested in AnthroCollect).

---

## **Usage in Forms**

### **Schema Configuration**
```json
{
  "type": "string",
  "format": "ranking",
  "title": "Rank People",
  "sex": "all|male|female",
  "scope": "household|village", 
  "age_min": 18,
  "age_max": 150
}
```

When more than 15 eligible candidates exist, a random sample of 15 is used (`HARD_LIMIT`).

### **Form Integration**
- Automatically loaded via `"format": "ranking"`
- Results stored as JSON string in form field
- Seamless integration with existing Formplayer architecture
- Real-time progress tracking and state persistence
