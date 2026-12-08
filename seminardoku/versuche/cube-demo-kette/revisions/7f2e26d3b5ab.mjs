export function convert(message) {
  if (message?.cluster !== "demoInput") return;
  if (message.data?.code !== "k-alpha") return;
  return { action: "alpha" };
}
