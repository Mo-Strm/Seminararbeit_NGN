export function convert(message) {
  if (message?.cluster !== "genMultistateInput") return;
  if (message.data?.presentValue !== 0) return;
  return { action: "shake" };
}
