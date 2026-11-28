/** Phân tích chuỗi HH:mm thành số phút tính từ 00:00.
 *  Trả về null nếu định dạng sai hoặc giá trị ngoài khoảng 00:00–23:59.
 */
export function parseHHMM(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}
