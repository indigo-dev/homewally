// Require the original installation before initializing Firebase or refreshing credentials.
export function expectedDevice(binding, enroll, projectId, appId, expectedEpoch = 1) {
  if (enroll && binding === null) return null;
  if (
    enroll ||
    typeof binding?.uid !== 'string' ||
    !/^[-_a-zA-Z0-9]{1,128}$/.test(binding.uid) ||
    binding.projectId !== projectId ||
    binding.appId !== appId ||
    !Number.isSafeInteger(expectedEpoch) ||
    expectedEpoch < 1 ||
    binding.epoch !== expectedEpoch
  )
    throw Error('Invalid binding');
  return binding.uid;
}
