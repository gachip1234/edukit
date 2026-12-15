import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // MathJax tự đọc package.json bằng require khi thiếu hằng này; trình duyệt không có require
  define: { PACKAGE_VERSION: JSON.stringify('3.2.2') },
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    // hai trang: ứng dụng vẽ hình (/) và công cụ tạo video (/video/)
    rolldownOptions: { input: { main: 'index.html', video: 'video/index.html' } },
  },
})
