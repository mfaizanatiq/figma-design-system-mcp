export function ok(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

export function fail(error: unknown) {
  const text =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'The request failed.';
  return { isError: true as const, content: [{ type: 'text' as const, text }] };
}

export function jsonOk(value: unknown) {
  return ok(JSON.stringify(value, null, 2));
}
