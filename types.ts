export interface Language {
  code: string;
  name: string;
  nativeName?: string;
}

export interface TranslationHistoryItem {
  id: string;
  filename: string;
  sourceLang: string;
  targetLang: string;
  date: string; // ISO string
  pages: number;
  status: 'success' | 'error';
  translatedFileName?: string; // for re-download if we store base64 or something, but we don't store files
}

export interface UsageStats {
  totalFiles: number;
  totalPages: number;
  favoritePairs: Record<string, number>; // "EN→VI": count
}

export type DeepLStatus = 'queued' | 'translating' | 'done' | 'error';

export interface DeepLUploadResponse {
  document_id: string;
  document_key: string;
}

export interface DeepLStatusResponse {
  document_id: string;
  status: DeepLStatus;
  seconds_remaining?: number;
  billed_characters?: number;
}

export interface FileWithPreview {
  file: File;
  previewUrl: string;
  pageCount: number;
}
