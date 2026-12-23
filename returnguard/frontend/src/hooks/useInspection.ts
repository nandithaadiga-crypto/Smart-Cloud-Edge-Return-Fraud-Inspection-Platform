// src/hooks/useInspection.ts
'use client';

import { useState, useCallback } from 'react';
import { InspectionResult, InspectionParams, InspectionStep } from '@/types';
import { runInspection } from '@/services/mockApi';
import { sleep } from '@/lib/utils';

export interface AnalysisStepState {
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  durationMs?: number;
}

const INITIAL_STEPS: AnalysisStepState[] = [
  { label: 'Gateway Authentication', status: 'pending' },
  { label: 'Serial Verification',    status: 'pending' },
  { label: 'Weight Check',           status: 'pending' },
  { label: 'Vision Analysis',        status: 'pending' },
  { label: 'Audit Logging',          status: 'pending' },
];

interface UseInspectionReturn {
  step:          InspectionStep;
  analysisSteps: AnalysisStepState[];
  result:        InspectionResult | null;
  error:         string | null;
  startScan:     () => void;
  goToDetails:   () => void;
  goToVision:    () => void;
  analyze:       (params: InspectionParams) => Promise<void>;
  reset:         () => void;
}

export function useInspection(): UseInspectionReturn {
  const [step,          setStep]          = useState<InspectionStep>('idle');
  const [analysisSteps, setAnalysisSteps] = useState<AnalysisStepState[]>(INITIAL_STEPS);
  const [result,        setResult]        = useState<InspectionResult | null>(null);
  const [error,         setError]         = useState<string | null>(null);

  const startScan = useCallback(() => {
    setStep('scanning');
  }, []);

  const goToDetails = useCallback(() => {
    setStep('details');
  }, []);

  const goToVision = useCallback(() => {
    setStep('vision');
  }, []);

  const updateStep = useCallback(
    (index: number, patch: Partial<AnalysisStepState>) => {
      setAnalysisSteps((prev) =>
        prev.map((s, i) => (i === index ? { ...s, ...patch } : s))
      );
    },
    []
  );

  const analyze = useCallback(
    async (params: InspectionParams) => {
      setStep('analyzing');
      setError(null);
      setAnalysisSteps(INITIAL_STEPS.map((s) => ({ ...s, status: 'pending' })));

      try {
        const delays = [200, 350, 300, 600, 250];

        for (let i = 0; i < INITIAL_STEPS.length; i++) {
          updateStep(i, { status: 'running' });
          const start = Date.now();
          await sleep(delays[i]);
          updateStep(i, { status: 'done', durationMs: Date.now() - start });
        }

        const inspectionResult = await runInspection(params);
        setResult(inspectionResult);
        setStep('results');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Inspection failed');
        setAnalysisSteps((prev) =>
          prev.map((s) => (s.status === 'running' ? { ...s, status: 'error' } : s))
        );
      }
    },
    [updateStep]
  );

  const reset = useCallback(() => {
    setStep('idle');
    setResult(null);
    setError(null);
    setAnalysisSteps(INITIAL_STEPS.map((s) => ({ ...s, status: 'pending' })));
  }, []);

  return { step, analysisSteps, result, error, startScan, goToDetails, goToVision, analyze, reset };
}
