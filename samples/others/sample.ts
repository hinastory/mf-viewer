export interface DocumentMeta {
  title: string;
  format: 'markdown' | 'marp' | 'csv' | 'json';
  tags: string[];
}

export function formatSummary(doc: DocumentMeta): string {
  return `[${doc.format.toUpperCase()}] ${doc.title} (${doc.tags.join(', ')})`;
}
