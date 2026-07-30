/**
 * LocalStorage Migrator & Data Integrity Wrapper
 * Safe migration script to preserve all existing user data while adding Cockpit v2 schema keys.
 */
export function migrateCockpitState(existingState, seedData) {
  const merged = Object.assign({}, JSON.parse(JSON.stringify(seedData)), existingState || {});

  // Ensure arrays exist
  if (!merged.companies) merged.companies = JSON.parse(JSON.stringify(seedData.companies || []));
  if (!merged.dsaProblems) merged.dsaProblems = JSON.parse(JSON.stringify(seedData.dsaProblems || []));
  if (!merged.roadmapWeeks) merged.roadmapWeeks = JSON.parse(JSON.stringify(seedData.roadmapWeeks || []));
  if (!merged.hackathons) merged.hackathons = JSON.parse(JSON.stringify(seedData.hackathons || []));
  if (!merged.certifications) merged.certifications = JSON.parse(JSON.stringify(seedData.certifications || []));
  if (!merged.projects) merged.projects = JSON.parse(JSON.stringify(seedData.projects || []));

  // Cockpit Integrity V2 Object
  if (!merged.cockpitIntegrity) {
    merged.cockpitIntegrity = {
      version: '2.0',
      verifiedProblemIds: [], // IDs of problems solved 100% independently (no AI, timed)
      aiFreeStreak: 0,
      bestStreak: 0,
      aiFreeMinutesToday: 0,
      terminalLogs: [
        { id: 'log-1', timestamp: new Date().toLocaleTimeString(), text: 'Cockpit OS v2.0 Initialized', type: 'system' },
        { id: 'log-2', timestamp: new Date().toLocaleTimeString(), text: 'Data integrity layer active', type: 'success' }
      ],
      projectAutopsyScores: {
        tataSteel: { score: 0, lastQuizDate: null, studyRequired: true },
        evBattery: { score: 0, lastQuizDate: null, studyRequired: true },
        salaryPredictor: { score: 0, lastQuizDate: null, studyRequired: true },
        signalRank: { score: 0, lastQuizDate: null, studyRequired: true }
      }
    };
  }

  return merged;
}
