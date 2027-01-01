// Separate from bulletins.js so the browser bundle gets no node:fs.
export const isStale = (generatedAt, now) => now - Date.parse(generatedAt) > 36 * 3600e3;
