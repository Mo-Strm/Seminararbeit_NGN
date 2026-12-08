export function convert(message) {
  if (message.cluster !== "genMultistateInput") return undefined;
  if (message.type !== "attributeReport") return undefined;
  if (message.data?.presentValue === 2) {
    return { action: "shake" };
  }
  return undefined;
}