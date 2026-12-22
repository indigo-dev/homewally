import type { StudyFeatureId } from './study';

type StudyTarget = { view: StudyFeatureId; id?: string };
let pending: StudyTarget | undefined;
let listener: ((target: StudyTarget) => void) | undefined;

export function requestStudy(view: StudyFeatureId, id?: string) {
  if (listener) listener({ view, id });
  else pending = { view, id };
}

export function onStudyRequest(handle: (target: StudyTarget) => void) {
  listener = handle;
  if (pending) handle(pending);
  pending = undefined;
  return () => {
    listener = undefined;
  };
}
