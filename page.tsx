'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDropzone } from 'react-dropzone';
import { Document, Page, pdfjs } from 'react-pdf';
import { 
  Upload, FileText, Languages, Settings, History, Download, RefreshCw, 
  CheckCircle, AlertCircle, X, ArrowRight, Shield, Zap 
} from 'lucide-react';
import { Button } from '@/components/Button';
import { Toaster, toast } from 'sonner';
import { formatFileSize, formatDate, encryptKey, decryptKey } from '@/lib/utils';
import { DEEPL_LANGUAGES, TARGET_LANGUAGES, FORMALITY_OPTIONS, MAX_FILE_SIZE_MB, MAX_FILE_SIZE_BYTES } from '@/lib/constants';
import type { TranslationHistoryItem, FileWithPreview } from '@/lib/types';
import { format } from 'date-fns';

// Setup PDF.js worker (CDN for simplicity in standalone app)
if (typeof window !== 'undefined') {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs`;
}

type Tab = 'original' | 'translated';
type UiLang = 'vi' | 'en';

interface TranslationResult {
  originalFile: File;
  translatedBlob: Blob;
  translatedUrl: string;
  sourceLang: string;
  targetLang: string;
  pageCount: number;
}

export default function DeepPDF() {
  // UI Language
  const [uiLang, setUiLang] = useState<UiLang>('vi');

  // Core states
  const [selectedFile, setSelectedFile] = useState<FileWithPreview | null>(null);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('VI');
  const [formality, setFormality] = useState('default');
  const [chessMode, setChessMode] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  // Flow states
  const [isTranslating, setIsTranslating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState<'uploading' | 'processing' | 'downloading' | 'done'>('uploading');
  const [estimatedTime, setEstimatedTime] = useState<number | null>(null);

  const [result, setResult] = useState<TranslationResult | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('original');

  // History & Stats
  const [history, setHistory] = useState<TranslationHistoryItem[]>([]);
  const [stats, setStats] = useState({ totalFiles: 0, totalPages: 0 });

  // Settings
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [deeplKey, setDeeplKey] = useState('');
  const [maxFileSize, setMaxFileSize] = useState(MAX_FILE_SIZE_MB);

  // Batch (simple version)
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [isBatchMode, setIsBatchMode] = useState(false);

  // Load from localStorage
  useEffect(() => {
    const savedHistory = localStorage.getItem('deeppdf_history');
    if (savedHistory) setHistory(JSON.parse(savedHistory));

    const savedStats = localStorage.getItem('deeppdf_stats');
    if (savedStats) setStats(JSON.parse(savedStats));

    const savedKey = localStorage.getItem('deeppdf_deepl_key');
    if (savedKey) {
      setDeeplKey(decryptKey(savedKey));
    }

    // System preference for dark (already default dark)
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (!prefersDark) {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  // Save history
  const saveHistory = (newHistory: TranslationHistoryItem[]) => {
    setHistory(newHistory);
    localStorage.setItem('deeppdf_history', JSON.stringify(newHistory));
  };

  // Save stats
  const updateStats = (pages: number) => {
    const newStats = {
      totalFiles: stats.totalFiles + 1,
      totalPages: stats.totalPages + pages,
    };
    setStats(newStats);
    localStorage.setItem('deeppdf_stats', JSON.stringify(newStats));
  };

  // Save API key
  const saveApiKey = (key: string) => {
    setDeeplKey(key);
    if (key) {
      localStorage.setItem('deeppdf_deepl_key', encryptKey(key));
    } else {
      localStorage.removeItem('deeppdf_deepl_key');
    }
  };

  // === File Upload Handling ===
  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    if (file.size > maxFileSize * 1024 * 1024) {
      toast.error(`File quá lớn. Tối đa ${maxFileSize}MB`, { 
        description: "Vui lòng chọn file nhỏ hơn hoặc thay đổi trong Cài đặt." 
      });
      return;
    }

    if (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Chỉ hỗ trợ file PDF');
      return;
    }

    // Get page count using pdfjs
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const pageCount = pdf.numPages;

      const previewUrl = URL.createObjectURL(file);

      setSelectedFile({
        file,
        previewUrl,
        pageCount,
      });

      setResult(null);
      setProgress(0);
      setActiveTab('original');

      toast.success('Đã chọn file', { 
        description: `${file.name} • ${pageCount} trang • ${formatFileSize(file.size)}` 
      });
    } catch (err) {
      toast.error('Không thể đọc file PDF', { description: 'File có thể bị hỏng.' });
    }
  }, [maxFileSize]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    multiple: false,
  });

  // Remove selected file
  const removeFile = () => {
    if (selectedFile) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }
    setSelectedFile(null);
    setResult(null);
  };

  // === Translation Flow ===
  const startTranslation = async () => {
    if (!selectedFile || !deeplKey) {
      if (!deeplKey) {
        setIsSettingsOpen(true);
        toast.error('Vui lòng nhập DeepL API key trước', { 
          description: 'Lấy key miễn phí tại deepl.com/pro-api' 
        });
      }
      return;
    }

    setIsTranslating(true);
    setProgress(10);
    setProgressStage('uploading');

    const formData = new FormData();
    formData.append('file', selectedFile.file);
    if (sourceLang !== 'auto') formData.append('source_lang', sourceLang);
    formData.append('target_lang', targetLang);
    if (formality !== 'default' && !chessMode) formData.append('formality', formality);
    if (chessMode) formData.append('chess_mode', 'true');

    try {
      // Simulate nice progress
      const progressInterval = setInterval(() => {
        setProgress(p => {
          if (p < 35) return p + 8;
          if (p < 65 && progressStage === 'uploading') {
            setProgressStage('processing');
            return p + 5;
          }
          return p + 3;
        });
      }, 400);

      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: {
          'x-deepl-key': deeplKey,
        },
        body: formData,
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Lỗi dịch thuật');
      }

      setProgressStage('downloading');
      setProgress(85);

      const blob = await response.blob();
      const translatedUrl = URL.createObjectURL(blob);

      const newResult: TranslationResult = {
        originalFile: selectedFile.file,
        translatedBlob: blob,
        translatedUrl,
        sourceLang: sourceLang === 'auto' ? 'Tự động' : sourceLang,
        targetLang,
        pageCount: selectedFile.pageCount,
      };

      setResult(newResult);
      setProgress(100);
      setProgressStage('done');

      // Save to history
      const historyItem: TranslationHistoryItem = {
        id: Date.now().toString(36),
        filename: selectedFile.file.name,
        sourceLang: sourceLang === 'auto' ? 'Auto' : sourceLang,
        targetLang,
        date: new Date().toISOString(),
        pages: selectedFile.pageCount,
        status: 'success',
      };

      const newHistory = [historyItem, ...history].slice(0, 20); // keep last 20
      saveHistory(newHistory);
      updateStats(selectedFile.pageCount);

      // Success animation
      setTimeout(() => {
        toast.success('Dịch thành công!', { 
          description: `Đã dịch ${selectedFile.pageCount} trang sang ${targetLang}` 
        });
      }, 300);

    } catch (error: any) {
      console.error(error);
      toast.error('Dịch thất bại', { 
        description: error.message || 'Vui lòng kiểm tra API key và thử lại.' 
      });
      setProgressStage('uploading');
    } finally {
      setIsTranslating(false);
      setTimeout(() => setProgress(0), 800);
    }
  };

  // Download translated
  const downloadTranslated = () => {
    if (!result) return;

    const link = document.createElement('a');
    link.href = result.translatedUrl;
    link.download = `DeepPDF_${result.originalFile.name.replace('.pdf', '')}_vi.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success('Đã tải file đã dịch');
  };

  // Download original
  const downloadOriginal = () => {
    if (!selectedFile) return;
    const link = document.createElement('a');
    link.href = selectedFile.previewUrl;
    link.download = selectedFile.file.name;
    link.click();
  };

  // Reset for new file
  const resetForNewFile = () => {
    if (result) {
      URL.revokeObjectURL(result.translatedUrl);
    }
    setResult(null);
    setSelectedFile(null);
    setProgress(0);
    setActiveTab('original');
  };

  // Re-translate from history (simple version)
  const retranslateFromHistory = (item: TranslationHistoryItem) => {
    toast.info('Chức năng re-translate từ lịch sử đang được phát triển', {
      description: 'Hiện tại bạn có thể upload lại file.'
    });
    // In full version: find file or ask user to re-upload
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        // Focus upload or open file dialog
        const input = document.querySelector('input[type="file"]') as HTMLInputElement;
        input?.click();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && selectedFile && !isTranslating) {
        e.preventDefault();
        startTranslation();
      }
      if (e.key === 'Escape' && result) {
        resetForNewFile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedFile, isTranslating, result]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (selectedFile) URL.revokeObjectURL(selectedFile.previewUrl);
      if (result) URL.revokeObjectURL(result.translatedUrl);
    };
  }, []);

  // Simple EN/VI translations for UI
  const t = (key: string) => {
    const translations: Record<string, Record<UiLang, string>> = {
      heroTitle: {
        vi: "Dịch PDF chất lượng DeepL – Giữ nguyên định dạng, nhanh chóng & bảo mật",
        en: "DeepL-Powered PDF Translation – Preserve layout, fast & secure"
      },
      startBtn: { vi: "Bắt đầu dịch ngay", en: "Start translating now" },
      howItWorks: { vi: "Cách hoạt động", en: "How it works" },
      // Add more as needed...
    };
    return translations[key]?.[uiLang] || key;
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#0A66C2] flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-semibold tracking-tight text-xl">DeepPDF</div>
              <div className="text-[10px] text-zinc-500 -mt-1">Powered by DeepL</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setUiLang(uiLang === 'vi' ? 'en' : 'vi')}
            >
              {uiLang === 'vi' ? 'EN' : 'VI'}
            </Button>
            
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setIsSettingsOpen(true)}
            >
              <Settings className="w-4 h-4 mr-2" /> Cài đặt
            </Button>

            <Button 
              variant="outline" 
              size="sm"
              onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })}
            >
              <History className="w-4 h-4 mr-2" /> Lịch sử
            </Button>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="max-w-5xl mx-auto px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-sm mb-6">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span className="text-zinc-400">Sử dụng DeepL Document API chính thức • File không được lưu trữ</span>
        </div>

        <h1 className="text-6xl font-semibold tracking-tighter leading-[1.05] mb-6">
          {t('heroTitle')}
        </h1>
        
        <p className="max-w-2xl mx-auto text-xl text-zinc-400 mb-10">
          Dịch tài liệu PDF chuyên nghiệp với chất lượng DeepL. Giữ nguyên bố cục, font chữ, bảng biểu và hình ảnh.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Button 
            size="lg" 
            onClick={() => document.getElementById('tool-section')?.scrollIntoView({ behavior: 'smooth' })}
            className="text-base px-10"
          >
            {t('startBtn')} <ArrowRight className="ml-2 w-5 h-5" />
          </Button>
          <Button 
            variant="outline" 
            size="lg"
            onClick={() => document.getElementById('how-section')?.scrollIntoView({ behavior: 'smooth' })}
          >
            Tìm hiểu cách hoạt động
          </Button>
        </div>

        <div className="mt-8 flex justify-center gap-8 text-sm text-zinc-500">
          <div className="flex items-center gap-2"><Zap className="w-4 h-4" /> Nhanh &amp; chính xác</div>
          <div className="flex items-center gap-2"><Shield className="w-4 h-4" /> Bảo mật cao</div>
          <div className="flex items-center gap-2">Miễn phí với key DeepL của bạn</div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-section" className="max-w-6xl mx-auto px-6 py-16 border-t border-zinc-800">
        <div className="text-center mb-12">
          <div className="text-[#0A66C2] text-sm font-medium tracking-widest mb-2">3 BƯỚC ĐƠN GIẢN</div>
          <h2 className="text-4xl font-semibold tracking-tight">Cách DeepPDF hoạt động</h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            { icon: Upload, title: "1. Tải lên PDF", desc: "Kéo thả hoặc chọn file PDF của bạn (tối đa 10MB)" },
            { icon: Languages, title: "2. Chọn ngôn ngữ", desc: "Chọn ngôn ngữ nguồn và đích. Hỗ trợ đầy đủ các ngôn ngữ DeepL." },
            { icon: Download, title: "3. Nhận file đã dịch", desc: "DeepL dịch và trả về file PDF giữ nguyên định dạng chỉ sau vài giây." },
          ].map((step, i) => (
            <div key={i} className="glass rounded-3xl p-8 border border-zinc-800">
              <div className="w-12 h-12 rounded-2xl bg-zinc-900 flex items-center justify-center mb-6">
                <step.icon className="w-6 h-6 text-[#0A66C2]" />
              </div>
              <h3 className="text-2xl font-semibold mb-3 tracking-tight">{step.title}</h3>
              <p className="text-zinc-400 leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MAIN TOOL */}
      <section id="tool-section" className="max-w-5xl mx-auto px-6 pb-24">
        <div className="glass rounded-3xl border border-zinc-800 p-8 md:p-12">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Dịch tài liệu PDF</h2>
              <p className="text-zinc-400 mt-1">Sử dụng DeepL Document Translation API chính thức</p>
            </div>
            {selectedFile && (
              <Button variant="ghost" onClick={removeFile} size="sm">
                <X className="w-4 h-4 mr-1" /> Hủy
              </Button>
            )}
          </div>

          {/* Upload Zone */}
          {!selectedFile && (
            <div
              {...getRootProps()}
              className={`dropzone border-2 border-dashed rounded-3xl p-16 text-center cursor-pointer transition-all
                ${isDragActive ? 'dropzone-active border-[#0A66C2] bg-[#0A66C2]/5' : 'border-zinc-700 hover:border-zinc-600'}`}
            >
              <input {...getInputProps()} />
              <div className="mx-auto w-16 h-16 rounded-2xl bg-zinc-900 flex items-center justify-center mb-6">
                <Upload className="w-8 h-8 text-zinc-400" />
              </div>
              <p className="text-2xl font-medium tracking-tight mb-2">
                Kéo thả file PDF vào đây
              </p>
              <p className="text-zinc-400 mb-6">hoặc click để chọn file từ máy tính</p>
              <div className="text-xs text-zinc-500">
                PDF • Tối đa {maxFileSize}MB • Giữ nguyên định dạng 100%
              </div>
            </div>
          )}

          {/* Selected File Preview Card */}
          {selectedFile && !result && (
            <div className="file-card border border-zinc-800 rounded-2xl p-6 mb-8 bg-zinc-900/50">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-zinc-800 rounded-xl flex items-center justify-center flex-shrink-0">
                    <FileText className="w-7 h-7 text-[#0A66C2]" />
                  </div>
                  <div>
                    <div className="font-medium text-lg tracking-tight pr-8">{selectedFile.file.name}</div>
                    <div className="text-sm text-zinc-400 mt-0.5">
                      {formatFileSize(selectedFile.file.size)} • {selectedFile.pageCount} trang
                    </div>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={removeFile}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* Language Selectors & Options */}
          {selectedFile && !result && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Source */}
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Ngôn ngữ nguồn</label>
                  <select 
                    value={sourceLang} 
                    onChange={(e) => setSourceLang(e.target.value)}
                    className="lang-select w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-3 text-white focus:outline-none focus:border-[#0A66C2]"
                  >
                    {DEEPL_LANGUAGES.map(lang => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name} {lang.nativeName && `(${lang.nativeName})`}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target */}
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Ngôn ngữ đích</label>
                  <select 
                    value={targetLang} 
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="lang-select w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-3 text-white focus:outline-none focus:border-[#0A66C2]"
                  >
                    {TARGET_LANGUAGES.map(lang => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name} {lang.code === 'VI' && '★'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Advanced Options */}
              <div>
                <button 
                  onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
                  className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white mb-3"
                >
                  Tùy chọn nâng cao {isAdvancedOpen ? '−' : '+'}
                </button>
                
                <AnimatePresence>
                  {isAdvancedOpen && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-5 space-y-4">
                        <div>
                          <label className="text-sm text-zinc-400 block mb-2">Độ trang trọng (Formality)</label>
                          <select 
                            value={formality} 
                            onChange={e => setFormality(e.target.value)}
                            disabled={chessMode}
                            className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-4 py-2.5 text-sm disabled:opacity-50"
                          >
                            {FORMALITY_OPTIONS.map(opt => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                          <p className="text-[11px] text-zinc-500 mt-1.5">Chỉ áp dụng cho một số ngôn ngữ</p>
                        </div>

                        {/* Chess Mode - Special for chess content */}
                        <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                          <div>
                            <label className="text-sm font-medium text-white flex items-center gap-2">
                              ♟️ Chế độ Cờ vua
                            </label>
                            <p className="text-[11px] text-emerald-400">Bảo vệ ký hiệu nước đi (e4, Nf3, O-O, v.v.) tốt hơn</p>
                          </div>
                          <button
                            onClick={() => setChessMode(!chessMode)}
                            className={`w-11 h-6 rounded-full transition-colors ${chessMode ? 'bg-emerald-600' : 'bg-zinc-700'}`}
                          >
                            <div className={`w-5 h-5 bg-white rounded-full shadow transition-transform ${chessMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Translate Button */}
              <Button 
                size="lg" 
                className="w-full text-base py-6 mt-4" 
                onClick={startTranslation}
                isLoading={isTranslating}
                disabled={!deeplKey}
              >
                {isTranslating ? 'Đang dịch với DeepL...' : 'Dịch ngay với DeepL'}
              </Button>

              {!deeplKey && (
                <p className="text-center text-xs text-amber-400">
                  Bạn cần nhập DeepL API key trong phần Cài đặt để sử dụng.
                </p>
              )}

              {/* Smart warning */}
              {selectedFile && selectedFile.file.size > 5 * 1024 * 1024 && (
                <div className="text-xs text-amber-400 bg-amber-950/30 border border-amber-900 rounded-xl p-3">
                  File lớn hơn 5MB có thể mất nhiều thời gian và tốn nhiều ký tự hơn.
                </div>
              )}
            </div>
          )}

          {/* Progress */}
          <AnimatePresence>
            {isTranslating && (
              <div className="mt-8">
                <div className="flex justify-between text-sm mb-2">
                  <div className="font-medium">
                    {progressStage === 'uploading' && 'Đang tải lên DeepL...'}
                    {progressStage === 'processing' && 'DeepL đang dịch tài liệu...'}
                    {progressStage === 'downloading' && 'Đang tải file đã dịch...'}
                  </div>
                  <div className="text-zinc-400">{progress}%</div>
                </div>
                {estimatedTime && progressStage === 'processing' && (
                  <div className="text-xs text-emerald-400 mb-1">
                    DeepL ước tính còn lại: ~{estimatedTime} giây
                  </div>
                )}
                <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div 
                    className="progress-bar h-2 bg-[#0A66C2] rounded-full" 
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {estimatedTime && <p className="text-xs text-zinc-500 mt-1.5">Thời gian ước tính còn lại: ~{estimatedTime}s</p>}
              </div>
            )}
          </AnimatePresence>

          {/* RESULT VIEW */}
          <AnimatePresence>
            {result && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-6 h-6 text-emerald-400" />
                    <div>
                      <div className="font-semibold text-xl tracking-tight">Dịch hoàn tất</div>
                      <div className="text-sm text-zinc-400">
                        {result.sourceLang} → {result.targetLang} • {result.pageCount} trang
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Button variant="outline" onClick={downloadOriginal}>
                      <Download className="w-4 h-4 mr-2" /> Tải bản gốc
                    </Button>
                    <Button onClick={downloadTranslated} className="bg-emerald-600 hover:bg-emerald-700">
                      <Download className="w-4 h-4 mr-2" /> Tải PDF đã dịch
                    </Button>
                    <Button variant="ghost" onClick={resetForNewFile}>
                      Dịch file khác
                    </Button>
                  </div>
                </div>

                {/* Tabs for preview */}
                <div className="flex border-b border-zinc-800 mb-4">
                  <button 
                    onClick={() => setActiveTab('original')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'original' ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                  >
                    Bản gốc
                  </button>
                  <button 
                    onClick={() => setActiveTab('translated')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === 'translated' ? 'border-white text-white' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                  >
                    Bản đã dịch
                  </button>
                </div>

                {/* PDF Preview using react-pdf */}
                <div className="pdf-container bg-zinc-900 rounded-2xl p-4 border border-zinc-800 overflow-auto max-h-[620px]">
                  {activeTab === 'original' && selectedFile && (
                    <Document file={selectedFile.previewUrl} className="flex justify-center">
                      <Page pageNumber={1} width={620} />
                    </Document>
                  )}
                  {activeTab === 'translated' && result && (
                    <Document file={result.translatedUrl} className="flex justify-center">
                      <Page pageNumber={1} width={620} />
                    </Document>
                  )}
                </div>
                <p className="text-center text-xs text-zinc-500 mt-3">Chỉ hiển thị trang đầu tiên. File đầy đủ sẽ được tải về.</p>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Privacy & Trust */}
        <div className="mt-8 text-center text-xs text-zinc-500 max-w-md mx-auto">
          File của bạn chỉ được gửi đến DeepL. Chúng tôi không lưu trữ file sau khi dịch xong. 
          API key được lưu an toàn trên trình duyệt của bạn.
        </div>
      </section>

      {/* HISTORY SECTION */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-2xl font-semibold tracking-tight flex items-center gap-3">
            <History className="w-6 h-6" /> Lịch sử dịch
          </h3>
          <div className="text-sm text-zinc-400">
            {stats.totalFiles} file • {stats.totalPages} trang
          </div>
        </div>

        {history.length === 0 ? (
          <div className="text-center py-12 text-zinc-500 border border-dashed border-zinc-800 rounded-3xl">
            Chưa có lịch sử dịch. Hãy dịch file đầu tiên của bạn!
          </div>
        ) : (
          <div className="border border-zinc-800 rounded-2xl overflow-hidden">
            <table className="history-table w-full text-sm">
              <thead className="bg-zinc-900 text-zinc-400">
                <tr>
                  <th className="text-left px-6 py-4 font-normal">File</th>
                  <th className="text-left px-6 py-4 font-normal">Ngôn ngữ</th>
                  <th className="text-left px-6 py-4 font-normal">Ngày</th>
                  <th className="text-right px-6 py-4 font-normal">Trang</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-900/60">
                    <td className="px-6 py-4 font-medium truncate max-w-[280px]">{item.filename}</td>
                    <td className="px-6 py-4 text-zinc-400">
                      {item.sourceLang} → {item.targetLang}
                    </td>
                    <td className="px-6 py-4 text-zinc-400">{formatDate(item.date)}</td>
                    <td className="px-6 py-4 text-right text-zinc-400">{item.pages}</td>
                    <td className="px-4 py-4">
                      <Button variant="ghost" size="sm" onClick={() => retranslateFromHistory(item)}>
                        Dịch lại
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer className="border-t border-zinc-800 py-12 text-center text-sm text-zinc-500">
        <div className="max-w-5xl mx-auto px-6">
          Made with precision • Powered by DeepL Document Translation API<br />
          <span className="text-xs">DeepPDF không lưu trữ file hoặc API key của bạn trên máy chủ.</span>
        </div>
      </footer>

      {/* SETTINGS MODAL */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-6" onClick={() => setIsSettingsOpen(false)}>
            <motion.div 
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ ease: [0.23, 1, 0.32, 1] }}
              onClick={e => e.stopPropagation()}
              className="glass w-full max-w-md rounded-3xl border border-zinc-700 p-8"
            >
              <div className="flex justify-between items-center mb-8">
                <h3 className="text-2xl font-semibold tracking-tight">Cài đặt</h3>
                <button onClick={() => setIsSettingsOpen(false)}><X className="w-5 h-5" /></button>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium mb-2 text-zinc-300">DeepL API Key (bắt buộc)</label>
                  <input
                    type="password"
                    value={deeplKey}
                    onChange={(e) => saveApiKey(e.target.value)}
                    placeholder="dpl-xxx hoặc your-key-here"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-3 font-mono text-sm focus:border-[#0A66C2] outline-none"
                  />
                  <p className="text-xs text-zinc-500 mt-2">
                    Lấy key miễn phí tại{' '}
                    <a href="https://www.deepl.com/pro-api" target="_blank" className="underline hover:text-white">deepl.com/pro-api</a>. 
                    Key chỉ lưu trong trình duyệt của bạn.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-zinc-300">Giới hạn kích thước file (MB)</label>
                  <input 
                    type="number" 
                    value={maxFileSize} 
                    onChange={e => setMaxFileSize(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))} 
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-2xl px-4 py-3" 
                  />
                </div>
              </div>

              <div className="mt-8 flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setIsSettingsOpen(false)}>Đóng</Button>
                <Button className="flex-1" onClick={() => setIsSettingsOpen(false)}>Lưu thay đổi</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
