type TrainingTarget = 'plan' | 'next';
let pending: TrainingTarget | undefined;
let listener: ((target: TrainingTarget) => void) | undefined;

export function requestTraining(target: TrainingTarget) {
  if (listener) listener(target);
  else pending = target;
}

export function onTrainingRequest(handle: (target: TrainingTarget) => void) {
  listener = handle;
  if (pending) handle(pending);
  pending = undefined;
  return () => {
    listener = undefined;
  };
}
