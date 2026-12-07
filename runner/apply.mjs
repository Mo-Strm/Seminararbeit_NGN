export async function applyCandidate(convert, message) {
  const result = await convert(message);
  if (result == null) return [];
  if (Array.isArray(result)) return result;
  return [result];
}
