export function convert(message) {
  const { cluster, type, data } = message;
  if (
    cluster === "demoInput" &&
    type === "attributeReport" &&
    data?.code === "k-alpha"
  ) {
    return { action: "alpha" };
  }
  return undefined;
}