export function convert(message) {
  if (
    message.cluster !== 'genMultistateInput' ||
    message.endpoint !== 2 ||
    message.type !== 'attributeReport'
  ) {
    return undefined;
  }

  const value = message.data?.presentValue;
  if (value === 2) {
    return { action: 'shake' };
  }

  return undefined;
}