# DeepPDF

**Dịch PDF chất lượng DeepL – Giữ nguyên định dạng, nhanh chóng & bảo mật**

DeepPDF là ứng dụng web hiện đại, production-ready được xây dựng bằng Next.js 15, cho phép bạn dịch file PDF sử dụng **DeepL Document Translation API** chính thức.

## Tính năng nổi bật

- Giao diện đẹp, tối giản, lấy cảm hứng từ DeepL & Linear
- Hỗ trợ đầy đủ DeepL Document API (giữ nguyên layout, bảng, hình ảnh)
- Xem trước PDF gốc và đã dịch ngay trên trình duyệt
- Lịch sử dịch + thống kê sử dụng (localStorage)
- Cài đặt API key an toàn (chỉ lưu trong trình duyệt)
- Hỗ trợ Formality, Auto-detect ngôn ngữ
- Keyboard shortcuts (Cmd/Ctrl + K để upload, Cmd/Ctrl + Enter để dịch)
- Responsive, dark mode đẹp
- PWA-ready

## Yêu cầu

- Node.js 20+
- DeepL API key (miễn phí tại https://www.deepl.com/pro-api)

## Cách chạy locally

1. Clone hoặc tải project
2. Cài đặt dependencies:
   ```bash
   npm install
   ```
3. Chạy development server:
   ```bash
   npm run dev
   ```
4. Mở http://localhost:3000
5. Vào **Cài đặt** → nhập DeepL API key của bạn
6. Upload PDF và dịch!

## Deploy lên Vercel (1-click)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fyour-repo%2Fdeeppdf)

Hoặc:
1. Push code lên GitHub
2. Import project vào Vercel
3. Deploy (không cần biến môi trường nào)

## Lưu ý bảo mật

- API key của bạn **không bao giờ** được gửi đến server của DeepPDF.
- Key chỉ được gửi trực tiếp từ trình duyệt đến DeepL trong header `x-deepl-key`.
- File PDF chỉ được gửi đến DeepL, không lưu trên server.

## Tech Stack

- Next.js 15 (App Router) + TypeScript
- Tailwind CSS + Framer Motion + Sonner
- react-dropzone + react-pdf + pdfjs-dist
- DeepL Document Translation API

Được xây dựng với sự tận tâm bởi Grok.

## License

MIT
