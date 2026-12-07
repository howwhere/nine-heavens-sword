// Must be set to 'production' BEFORE loading @vitejs/plugin-react so JSX compiles
// against react/jsx-runtime (jsx/jsxs) instead of react/jsx-dev-runtime (jsxDEV),
// which exports nothing in production builds and works across Windows/macOS/Linux.
process.env.NODE_ENV = 'production';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const scrollImagePath = path.resolve(
  rootDir,
  'public/assets/aistudio/33___73ced14d.jpg',
);
const bunkerBackdropFiles = {
  1: 'public/assets/aistudio/_____361ed98a.jfif', // 青雲山腳
  2: 'public/assets/aistudio/_____fd556eb2.jfif', // 迷霧竹林
  3: 'public/assets/aistudio/_____3b451b2e.jfif', // 古剎荒村
  4: 'public/assets/aistudio/_____e470cf95.jfif', // 幽冥渡口
  5: 'public/assets/aistudio/_____878c40f9.jfif', // 萬妖荒原
  6: 'public/assets/aistudio/_____e64f3f15.jfif', // 蓬萊仙島
  7: 'public/assets/aistudio/_____4a91a9f2.jfif', // 南天門前
  8: 'public/assets/aistudio/_____729c6bf2.jfif', // 瑤池幻境
  9: 'public/assets/aistudio/_____a98c6608.jfif', // 九重天巔
};
const tempOutDir = path.resolve(rootDir, '.tmp-offline-build');
const distOfflineDir = path.resolve(rootDir, 'dist-offline');
const distOfflineFile = path.resolve(
  distOfflineDir,
  '三界御劍行-離線單檔版.html',
);
const publicOfflineFile = path.resolve(
  rootDir,
  'public/sanjie-yujian-offline.html',
);

function collectFiles(dir, result = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, result);
    } else {
      result.push(fullPath);
    }
  }
  return result;
}

async function run() {
  const [{ default: tailwindcss }, { default: react }, { build }] =
    await Promise.all([
      import('@tailwindcss/vite'),
      import('@vitejs/plugin-react'),
      import('vite'),
    ]);

  if (!fs.existsSync(scrollImagePath)) {
    throw new Error(`找不到古卷原圖素材：${scrollImagePath}`);
  }

  const imageBuffer = fs.readFileSync(scrollImagePath);
  const embeddedMapDataUrl = `data:image/jpeg;base64,${imageBuffer.toString('base64')}`;
  console.log(
    `[offline-build] 已讀取古卷原圖 (${(imageBuffer.byteLength / 1024).toFixed(1)} KB -> Base64 ${(embeddedMapDataUrl.length / 1024).toFixed(1)} KB)`,
  );

  const embeddedBunkerBackdrops = {};
  let totalBgBytes = 0;
  const overrideExts = [
    { ext: 'jpg', mime: 'image/jpeg' },
    { ext: 'jpeg', mime: 'image/jpeg' },
    { ext: 'png', mime: 'image/png' },
    { ext: 'webp', mime: 'image/webp' },
    { ext: 'jfif', mime: 'image/jpeg' },
  ];
  for (const [stageId, relPath] of Object.entries(bunkerBackdropFiles)) {
    let chosenPath = path.resolve(rootDir, relPath);
    let chosenMime = 'image/jpeg';
    for (const candidate of overrideExts) {
      const overrideAbs = path.resolve(
        rootDir,
        `src/assets/stages/stage_${stageId}.${candidate.ext}`,
      );
      if (fs.existsSync(overrideAbs)) {
        chosenPath = overrideAbs;
        chosenMime = candidate.mime;
        break;
      }
    }
    if (!fs.existsSync(chosenPath)) {
      throw new Error(`找不到第 ${stageId} 關背景圖素材：${chosenPath}`);
    }
    const buf = fs.readFileSync(chosenPath);
    totalBgBytes += buf.byteLength;
    embeddedBunkerBackdrops[stageId] = `data:${chosenMime};base64,${buf.toString('base64')}`;
  }
  console.log(
    `[offline-build] 已讀取 9 關專屬背景圖 (${(totalBgBytes / 1024 / 1024).toFixed(2)} MB)`,
  );

  fs.rmSync(tempOutDir, { recursive: true, force: true });

  try {
    await build({
      root: rootDir,
      configFile: false,
      mode: 'production',
      base: './',
      publicDir: false,
      logLevel: 'warn',
      plugins: [react(), tailwindcss()],
      resolve: {
        alias: {
          '@': rootDir,
        },
      },
      define: {
        __OFFLINE_SINGLEFILE__: 'true',
        __EMBEDDED_MAP_DATA_URL__: JSON.stringify(embeddedMapDataUrl),
        __EMBEDDED_BUNKER_BACKDROPS__: JSON.stringify(embeddedBunkerBackdrops),
        'process.env.NODE_ENV': '"production"',
      },
      build: {
        outDir: tempOutDir,
        emptyOutDir: true,
        copyPublicDir: false,
        cssCodeSplit: false,
        assetsInlineLimit: 100_000_000,
        sourcemap: false,
        target: 'es2020',
        minify: true,
        chunkSizeWarningLimit: 30000,
        rollupOptions: {
          input: path.resolve(rootDir, 'src/main.tsx'),
          output: {
            format: 'iife',
            name: 'SanJieYuJianApp',
            entryFileNames: 'bundle.js',
            assetFileNames: 'asset-[name][extname]',
          },
        },
      },
    });

    const emittedFiles = collectFiles(tempOutDir);
    const jsFiles = emittedFiles.filter((f) => f.endsWith('.js'));
    const cssFiles = emittedFiles.filter((f) => f.endsWith('.css'));

    if (jsFiles.length !== 1) {
      throw new Error(
        `預期產生 1 個 JS 檔案，實際產生 ${jsFiles.length} 個：${jsFiles.join(', ')}`,
      );
    }
    if (cssFiles.length === 0) {
      throw new Error('找不到編譯後的 CSS 檔案');
    }

    const rawJs = fs.readFileSync(jsFiles[0], 'utf8');
    const rawCss = cssFiles
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n');

    // Guard against React dev JSX runtime leaking into production single-file bundle
    if (/\bjsxDEV\b/.test(rawJs)) {
      throw new Error(
        '驗證失敗：JS 束檔包含開發模式 jsxDEV，請確認以 production 模式編譯',
      );
    }

    // Escape closing tags and HTML comment open sequences so inline blocks never
    // trigger HTML5 parser script termination or script data double-escape state.
    const safeCss = rawCss.replace(/<\/style/gi, '<\\/style');
    const safeJs = rawJs
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '\\x3c!--');

    // Verify the exact final inlined bundle parses cleanly as a classic non-module script (required for file://)
    new Function(safeJs);

    let html = fs.readFileSync(path.resolve(rootDir, 'index.html'), 'utf8');

    // Remove remote Google Fonts preconnect & stylesheet links for instant zero-network offline startup
    html = html
      .replace(
        /\s*<link[^>]*href=["']https?:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*["'][^>]*>\s*/gi,
        '\n',
      )
      .replace(
        /\s*<script\s+type=["']module["'][^>]*src=["']\/src\/main\.tsx["'][^>]*><\/script>\s*/gi,
        '\n',
      );

    if (!html.includes('</head>') || !html.includes('</body>')) {
      throw new Error('index.html 缺少 </head> 或 </body> 標籤');
    }

    // Use replacer callbacks to prevent `$&` / `$1` sequences in minified code from corrupting output
    html = html.replace(
      '</head>',
      () =>
        `    <meta name="offline-standalone" content="true" />\n    <style>\n${safeCss}\n    </style>\n  </head>`,
    );
    html = html.replace(
      '</body>',
      () => `    <script>\n${safeJs}\n    </script>\n  </body>`,
    );

    // Self-verification checks for file:// offline readiness
    if (!html.includes('data:image/jpeg;base64,')) {
      throw new Error('驗證失敗：離線檔未包含內嵌古卷 Base64 圖片');
    }
    if (/fonts\.(?:googleapis|gstatic)\.com/i.test(html)) {
      throw new Error('驗證失敗：離線檔仍殘留遠端 Google Fonts 連線');
    }
    if (/<script[^>]+type=["']module["']/i.test(html)) {
      throw new Error('驗證失敗：離線檔仍殘留 ES Module 腳本標籤');
    }
    const scriptCloseCount = (html.match(/<\/script>/gi) || []).length;
    if (scriptCloseCount !== 1) {
      throw new Error(
        `驗證失敗：預期恰有 1 個 </script> 結束標籤，實際為 ${scriptCloseCount} 個`,
      );
    }

    fs.mkdirSync(distOfflineDir, { recursive: true });
    fs.writeFileSync(distOfflineFile, html, 'utf8');
    fs.mkdirSync(path.dirname(publicOfflineFile), { recursive: true });
    fs.writeFileSync(publicOfflineFile, html, 'utf8');

    const sizeBytes = Buffer.byteLength(html, 'utf8');
    console.log(
      `[offline-build] 離線單檔打包成功！檔案大小：${(sizeBytes / 1024 / 1024).toFixed(2)} MB (${Math.round(sizeBytes / 1024)} KB)`,
    );
    console.log(`[offline-build] 已輸出：${distOfflineFile}`);
    console.log(`[offline-build] 已同步：${publicOfflineFile}`);
  } finally {
    fs.rmSync(tempOutDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[offline-build] 打包失敗：', err);
  process.exit(1);
});
