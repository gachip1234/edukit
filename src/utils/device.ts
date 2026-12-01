/** Thiết bị cảm ứng (điện thoại, máy tính bảng) */
export const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
