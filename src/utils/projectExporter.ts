import JSZip from 'jszip';
import { rootConfigModules, srcModules } from './rawGlobs';
import rawGlobsSource from './rawGlobs.ts?raw';

export interface ExportedFileEntry {
  path: string; // normalized without leading "/"
  sizeBytes: number;
  isGeneratedGuide?: boolean;
}

export interface ProjectManifest {
  entries: ExportedFileEntry[];
  totalFiles: number;
  estimatedKB: number;
  skippedFiles: string[];
  warnings: string[];
}

const EXCLUDED_PATTERNS = [
  /node_modules\//i,
  /^dist\//i,
  /\.git\//i,
  /(^|\/)\.env/i,
  /\.pem$/i,
  /\.key$/i,
  /secret/i,
  /credentials/i,
];

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|eot|mp3|wav|ogg|mp4|webm|zip|pdf)$/i;

const DEPLOY_GUIDE_CONTENT = `# Hướng dẫn chạy & chia sẻ UNO Arena Pro

File nén này chứa toàn bộ mã nguồn sạch của **UNO Arena Pro** (React + TypeScript + Vite + Tailwind CSS + MQTT over WebSockets Online). Không chứa \`.env\` hay khóa bí mật.

## Cách 1: Đưa lên web miễn phí bằng Netlify Drop (gửi link/QR cho bạn bè)
1. Giải nén file \`uno-arena-pro.zip\`, mở Terminal tại thư mục dự án và build ra thư mục \`dist/\`:
   \`\`\`bash
   npm install
   npm run build
   \`\`\`
2. Truy cập [https://app.netlify.com/drop](https://app.netlify.com/drop) và đăng nhập tài khoản miễn phí.
3. Kéo thả thư mục **\`dist\`** vừa build vào khung Upload.
4. Chờ ~15 giây để nhận đường link \`https://....netlify.app\` → mở lên, bấm **Tạo phòng Online** và đưa mã QR cho bạn bè quét bằng điện thoại!

*(Gợi ý: Bạn cũng có thể đẩy mã nguồn lên GitHub rồi kết nối Netlify / Vercel / Cloudflare Pages với Build command \`npm run build\` và Publish directory \`dist\`.)*

## Cách 2: Chơi trực tiếp qua Wi-Fi LAN tại nhà
1. Cài đặt **Node.js** (phiên bản 18 trở lên) tại [https://nodejs.org](https://nodejs.org).
2. Giải nén file \`uno-arena-pro.zip\`, mở Terminal / Command Prompt tại thư mục dự án.
3. Chạy lần lượt:
   \`\`\`bash
   npm install
   npm run dev -- --host
   \`\`\`
4. Terminal sẽ hiện dòng địa chỉ dạng \`Network: http://192.168.1.xx:3000/\`.
5. Cả nhóm kết nối cùng mạng Wi-Fi, mở địa chỉ đó trên điện thoại/máy tính → tạo phòng và quét QR để chơi!
`;

function normalizePath(rawPath: string): string {
  return rawPath.replace(/^\/+/, '').replace(/\\/g, '/');
}

function isExcluded(cleanPath: string): boolean {
  return EXCLUDED_PATTERNS.some((re) => re.test(cleanPath));
}

function byteLengthUtf8(str: string): number {
  return new TextEncoder().encode(str).length;
}

export async function collectProjectFiles(): Promise<{
  files: Record<string, string>;
  manifest: ProjectManifest;
}> {
  const files: Record<string, string> = {};
  const skippedFiles: string[] = [];
  const warnings: string[] = [];

  const allGlobs: Array<[string, () => Promise<string>]> = [
    ...Object.entries(rootConfigModules),
    ...Object.entries(srcModules),
  ];

  let foundRootPkg = false;

  for (const [rawPath, loader] of allGlobs) {
    const clean = normalizePath(rawPath);
    if (!clean) continue;

    if (isExcluded(clean)) {
      skippedFiles.push(`${clean} (bị loại trừ bảo mật)`);
      continue;
    }
    if (BINARY_EXT.test(clean)) {
      skippedFiles.push(`${clean} (tệp nhị phân)`);
      continue;
    }

    try {
      const content = await loader();
      if (typeof content === 'string') {
        files[clean] = content;
        if (clean === 'package.json') foundRootPkg = true;
      } else {
        skippedFiles.push(`${clean} (không phải text)`);
      }
    } catch {
      warnings.push(`Không thể đọc trực tiếp file "${clean}" trong môi trường preview hiện tại.`);
    }
  }

  if (!foundRootPkg) {
    warnings.push(
      'Môi trường preview chặn đọc package.json gốc. Bạn vẫn có đầy đủ thư mục src/; nếu cần file cấu hình ngoài src/, hãy dùng nút Download ở góc trên phải AI Studio.'
    );
  }

  // Ensure Vite's glob-caller file itself is included so the unzipped project compiles out of the box
  if (!files['src/utils/rawGlobs.ts'] && typeof rawGlobsSource === 'string') {
    files['src/utils/rawGlobs.ts'] = rawGlobsSource;
  }

  // Always bundle deployment guide inside the zip
  files['DEPLOY_HUONG_DAN.md'] = DEPLOY_GUIDE_CONTENT;

  const entries: ExportedFileEntry[] = Object.keys(files)
    .sort((a, b) => a.localeCompare(b))
    .map((path) => ({
      path,
      sizeBytes: byteLengthUtf8(files[path]),
      isGeneratedGuide: path === 'DEPLOY_HUONG_DAN.md',
    }));

  const totalBytes = entries.reduce((sum, e) => sum + e.sizeBytes, 0);

  return {
    files,
    manifest: {
      entries,
      totalFiles: entries.length,
      estimatedKB: Math.max(1, Math.round((totalBytes / 1024) * 10) / 10),
      skippedFiles,
      warnings,
    },
  };
}

export async function buildAndDownloadProjectZip(
  files: Record<string, string>,
  onProgress?: (percent: number) => void
): Promise<{ fileName: string; fileCount: number }> {
  const zip = new JSZip();
  const keys = Object.keys(files).sort();

  for (const key of keys) {
    const safeKey = normalizePath(key);
    if (!isExcluded(safeKey)) {
      zip.file(safeKey, files[key]);
    }
  }

  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => {
      onProgress?.(Math.round(meta.percent));
    }
  );

  const fileName = 'uno-arena-pro.zip';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);

  return { fileName, fileCount: keys.length };
}
