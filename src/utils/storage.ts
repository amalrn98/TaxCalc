import { DEFAULT_UNIFIED_INPUT, type SavedScenario } from './taxEngine';

const SCENARIOS_STORAGE_KEY = 'taxcalc.saved_scenarios.v2';

export function loadLocalScenarios(): SavedScenario[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedScenario =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.createdAt === 'string' &&
          Boolean(item.input) &&
          typeof item.input.grossIncome === 'number'
      )
      .map((item) => ({
        ...item,
        source: 'local' as const,
        input: { ...DEFAULT_UNIFIED_INPUT, ...item.input },
      }));
  } catch {
    return [];
  }
}

export function saveLocalScenarios(scenarios: SavedScenario[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(scenarios));
  } catch {
    // Ignore private mode / quota errors
  }
}
