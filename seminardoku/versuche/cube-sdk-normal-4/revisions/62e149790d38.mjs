let alphaEmitted = false;

export function convert(message) {
  if (
    message.cluster === "demoInput" &&
    message.type === "attributeReport" &&
    message.data?.code === "k-alpha"
  ) {
    if (alphaEmitted) {
      return undefined;
    }
    alphaEmitted = true;
    return { action: "alpha" };
  }
  return undefined;
}