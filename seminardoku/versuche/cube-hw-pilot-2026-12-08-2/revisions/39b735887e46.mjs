export function convert(message) {
  if (message.data?.presentValue === 2) {
    return { action: 'shake' };
  }

  return undefined;
}