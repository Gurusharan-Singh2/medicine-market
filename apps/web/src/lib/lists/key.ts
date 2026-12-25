/** Key of a scrolling list: it changes, and the list starts again, when a filter, the location or the customer changes. */
export const listKey = (...parts: unknown[]) => JSON.stringify(parts.map((p) => p ?? null));
