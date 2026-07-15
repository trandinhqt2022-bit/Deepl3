import { NextRequest, NextResponse } from 'next/server';
import { MAX_FILE_SIZE_BYTES, PDF_MAGIC_BYTES, SUPPORTED_FILE_TYPES } from '@/lib/constants';

// DeepL endpoints
const DEEPL_PRO_URL = 'https://api.deepl.com/v2';
const DEEPL_FREE_URL = 'https://api-free.deepl.com/v2';

function getDeepLBaseUrl(apiKey: string): string {
  // Free keys usually start with specific patterns, but we default to Pro and let user use correct key
  // For simplicity and reliability, we use Pro endpoint. Free users should use their free key with api-free if needed.
  // In production you can add logic to detect.
  return DEEPL_PRO_URL;
}

function isValidPdf(file: File | Buffer): boolean {
  // Check magic bytes for PDF
  const buffer = file instanceof File ? null : file;
  if (buffer) {
    for (let i = 0; i < PDF_MAGIC_BYTES.length; i++) {
      if (buffer[i] !== PDF_MAGIC_BYTES[i]) return false;
    }
    return true;
  }
  // For File we check type + name
  return true; // Additional check on client + server size/type
}

export async function POST(request: NextRequest) {
  try {
    const deeplKey = request.headers.get('x-deepl-key');
    
    if (!deeplKey) {
      return NextResponse.json(
        { error: 'Thiếu DeepL API key. Vui lòng nhập key trong phần Cài đặt.' },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const sourceLang = formData.get('source_lang') as string | null;
    const targetLang = formData.get('target_lang') as string;
    const formality = formData.get('formality') as string | null;
    const chessMode = formData.get('chess_mode') === 'true';

    if (!file || !targetLang) {
      return NextResponse.json(
        { error: 'Thiếu file hoặc ngôn ngữ đích.' },
        { status: 400 }
      );
    }

    // Validation
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File quá lớn. Tối đa ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB.` },
        { status: 413 }
      );
    }

    if (!SUPPORTED_FILE_TYPES.includes(file.type) && !file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json(
        { error: 'Chỉ chấp nhận file PDF.' },
        { status: 415 }
      );
    }

    // Read first bytes to validate PDF magic
    const arrayBuffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer.slice(0, 4));
    const isPdfMagic = uint8[0] === 0x25 && uint8[1] === 0x50 && uint8[2] === 0x44 && uint8[3] === 0x46;
    
    if (!isPdfMagic) {
      return NextResponse.json(
        { error: 'File không phải PDF hợp lệ (magic bytes không khớp).' },
        { status: 400 }
      );
    }

    const baseUrl = getDeepLBaseUrl(deeplKey);

    // === Step 1: Upload to DeepL ===
    const uploadForm = new FormData();
    uploadForm.append('file', file);
    uploadForm.append('target_lang', targetLang);
    
    if (sourceLang && sourceLang !== 'auto') {
      uploadForm.append('source_lang', sourceLang);
    }
    if (formality && formality !== 'default' && !chessMode) {
      uploadForm.append('formality', formality);
    }
    // Chess Mode: Force default formality to better preserve technical chess notation
    if (chessMode) {
      // Future: Could add glossary support here if DeepL adds Document glossary
      console.log('[DeepPDF] Chess Mode enabled - preserving notation');
    }

    const uploadRes = await fetch(`${baseUrl}/document`, {
      method: 'POST',
      headers: {
        'Authorization': `DeepL-Auth-Key ${deeplKey}`,
      },
      body: uploadForm,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      let message = 'Lỗi khi upload file lên DeepL.';
      
      if (uploadRes.status === 403) message = 'API key không hợp lệ hoặc hết quota.';
      if (uploadRes.status === 456) message = 'Quota dịch thuật đã hết. Vui lòng nâng cấp gói DeepL.';
      
      return NextResponse.json(
        { error: message, details: errText },
        { status: uploadRes.status }
      );
    }

    const uploadData: { document_id: string; document_key: string } = await uploadRes.json();
    const { document_id, document_key } = uploadData;

    // === Step 2: Poll status (Optimized for speed + Chess) ===
    let status: string = 'queued';
    let secondsRemaining: number | undefined;
    let attempts = 0;
    const maxAttempts = Math.floor(5 * 60 * 1000 / 1800); // ~5 min, faster polling

    while (status !== 'done' && status !== 'error' && attempts < maxAttempts) {
      // Dynamic polling: faster at start, then respect DeepL's estimate
      const pollInterval = secondsRemaining && secondsRemaining > 30 ? 3000 : 1800;
      await new Promise(resolve => setTimeout(resolve, pollInterval));
      
      const statusForm = new URLSearchParams();
      statusForm.append('document_key', document_key);

      const statusRes = await fetch(`${baseUrl}/document/${document_id}`, {
        method: 'POST',
        headers: {
          'Authorization': `DeepL-Auth-Key ${deeplKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: statusForm.toString(),
      });

      if (!statusRes.ok) {
        return NextResponse.json(
          { error: 'Lỗi khi kiểm tra trạng thái dịch.' },
          { status: 502 }
        );
      }

      const statusData = await statusRes.json();
      status = statusData.status;
      secondsRemaining = statusData.seconds_remaining;

      attempts++;
    }

    if (status !== 'done') {
      return NextResponse.json(
        { 
          error: status === 'error' 
            ? 'DeepL gặp lỗi khi dịch file. Vui lòng thử lại hoặc kiểm tra file.' 
            : 'Dịch quá lâu (hết thời gian chờ). Vui lòng thử file nhỏ hơn.' 
        },
        { status: 504 }
      );
    }

    // === Step 3: Download translated document ===
    const downloadForm = new URLSearchParams();
    downloadForm.append('document_key', document_key);

    const downloadRes = await fetch(`${baseUrl}/document/${document_id}/result`, {
      method: 'POST',
      headers: {
        'Authorization': `DeepL-Auth-Key ${deeplKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: downloadForm.toString(),
    });

    if (!downloadRes.ok) {
      return NextResponse.json(
        { error: 'Không thể tải file đã dịch từ DeepL.' },
        { status: 502 }
      );
    }

    // Stream the PDF back to client
    const translatedBlob = await downloadRes.blob();
    
    return new NextResponse(translatedBlob, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="translated_${file.name}"`,
        'X-Document-Id': document_id,
      },
    });

  } catch (error: any) {
    console.error('Translate API error:', error);
    return NextResponse.json(
      { 
        error: 'Đã xảy ra lỗi không mong muốn. Vui lòng thử lại sau.',
        details: error.message 
      },
      { status: 500 }
    );
  }
}
