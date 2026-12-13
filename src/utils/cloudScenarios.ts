import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  calculateUnifiedTaxes,
  DEFAULT_UNIFIED_INPUT,
  type SavedScenario,
  type UnifiedTaxInput,
} from './taxEngine';

const COLLECTION_PATH = 'scenarios';
export const SCENARIO_NAME_MAX_LENGTH = 60;

function clampNum(v: number, max = 1_000_000_000): number {
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.min(v, max);
}

function sanitizePayload(input: UnifiedTaxInput): UnifiedTaxInput {
  const validCountries = ['US', 'IN', 'UK', 'CA', 'AU'] as const;
  const country = validCountries.includes(input.country) ? input.country : 'IN';
  return {
    country,
    taxYear: input.taxYear === 2025 ? 2025 : 2026,
    filingStatus: input.filingStatus,
    grossIncome: clampNum(input.grossIncome),
    preTaxRetirement: clampNum(input.preTaxRetirement),
    deductionType: input.deductionType === 'itemized' ? 'itemized' : 'standard',
    itemizedDeductions: clampNum(input.itemizedDeductions),
    usStateCode: input.usStateCode ?? 'CA',
    stateTaxRate: clampNum(input.stateTaxRate, 20),
    taxCredits: clampNum(input.taxCredits),
    isSelfEmployed: Boolean(input.isSelfEmployed),
    indiaRegime: input.indiaRegime === 'old' ? 'old' : 'new',
    indiaSection80C: clampNum(input.indiaSection80C, 100_000_000),
    indiaSection80D: clampNum(input.indiaSection80D, 100_000_000),
    indiaHraExemption: clampNum(input.indiaHraExemption, 100_000_000),
    indiaOtherDeductions: clampNum(input.indiaOtherDeductions, 100_000_000),
    ukRegion: input.ukRegion === 'scotland' ? 'scotland' : 'england_wales_ni',
    ukPension: clampNum(input.ukPension, 100_000_000),
    ukStudentLoan: input.ukStudentLoan,
    caProvince: input.caProvince ?? 'ON',
    caRrsp: clampNum(input.caRrsp ?? 0, 100_000_000),
    caFhsa: clampNum(input.caFhsa ?? 0, 100_000_000),
    auSuperSacrifice: clampNum(input.auSuperSacrifice ?? 0, 100_000_000),
    auHasPrivateHospitalCover: Boolean(input.auHasPrivateHospitalCover),
    auHasHelpDebt: Boolean(input.auHasHelpDebt),
  };
}

export function subscribeUserScenarios(
  uid: string,
  onData: (scenarios: SavedScenario[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_PATH),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedScenario[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const createdAtVal =
          data.createdAt instanceof Timestamp
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();

        return {
          id: docSnap.id,
          name: typeof data.name === 'string' ? data.name : 'Saved Scenario',
          createdAt: createdAtVal,
          source: 'cloud',
          input: {
            ...DEFAULT_UNIFIED_INPUT,
            ...(data.payload as Partial<UnifiedTaxInput>),
          },
        };
      });

      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_PATH);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createCloudScenario(
  uid: string,
  rawName: string,
  rawInput: UnifiedTaxInput
): Promise<string> {
  const name = rawName.trim().slice(0, SCENARIO_NAME_MAX_LENGTH);
  if (!name) {
    throw new Error('Scenario name is required.');
  }

  const payload = sanitizePayload(rawInput);
  const result = calculateUnifiedTaxes(payload);
  const scenarioId = `sc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_PATH}/${scenarioId}`;

  try {
    await setDoc(doc(db, COLLECTION_PATH, scenarioId), {
      ownerId: uid,
      name,
      country: payload.country,
      taxYear: payload.taxYear,
      summaryGross: clampNum(result.grossIncome),
      summaryNet: clampNum(result.netTakeHome),
      summaryTotalTax: clampNum(result.totalTax),
      summaryEffectiveRate: clampNum(result.effectiveTotalRate, 100),
      payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return scenarioId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteCloudScenario(scenarioId: string): Promise<void> {
  const docPath = `${COLLECTION_PATH}/${scenarioId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_PATH, scenarioId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
