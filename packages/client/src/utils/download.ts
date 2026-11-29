// Datei-Download aus einer API-Antwort (THE-857: Datenexport).
/** Dateiname aus Content-Disposition, sonst ein Datum-Fallback. REIN. */
export function filenameFrom(contentDisposition: unknown): string {
  const m = typeof contentDisposition === 'string' ? /filename="([^"]+)"/.exec(contentDisposition) : null;
  return m?.[1] ?? `thearchitect-data-export-${new Date().toISOString().slice(0, 10)}.json`;
}

export function saveBlob(data: Blob, filename: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
