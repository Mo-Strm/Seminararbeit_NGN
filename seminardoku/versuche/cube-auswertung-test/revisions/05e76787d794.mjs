export function convert(message) {
  if (message?.cluster !== "genMultistateInput") return;
  return { action: "shake" };
}
