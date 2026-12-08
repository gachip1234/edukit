/** Khóa Gemini lưu trong trình duyệt, dùng chung cho Hình phẳng, Hình thực tế và Tạo đề kiểm tra. */
export const API_KEY_STORAGE = 'edukit_gemini_api_key';
export const readApiKey = () => {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
};
export const saveApiKey = (key: string) => {
  try {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  } catch {
    /* bỏ qua */
  }
};
