export function convert(message) {
  if (!message?.data) {
    return undefined;
  }

  const { type, data } = message;
  const gesture = data.action ?? data.operation;

  if (type === 'shake' || gesture === 'shake') {
    return { action: 'beta' };
  }

  return undefined;
}