import type { HealthPartId } from './types';
export interface HealthPartDefinition { id: HealthPartId; name: string; description: string; intervalDays: number; intervalMonths: number; warningDays: number; }
export const healthParts: HealthPartDefinition[] = [
  { id: 'toothbrush', name: 'Thay bàn chải / đầu bàn chải', description: 'Nên thay định kỳ để giữ vệ sinh răng miệng.', intervalDays: 90, intervalMonths: 3, warningDays: 14 },
  { id: 'deworming', name: 'Tẩy giun định kỳ', description: 'Theo dõi mốc tẩy giun cá nhân.', intervalDays: 180, intervalMonths: 6, warningDays: 21 },
  { id: 'dental', name: 'Lấy cao răng & Khám nha khoa', description: 'Chăm sóc răng miệng định kỳ.', intervalDays: 180, intervalMonths: 6, warningDays: 21 },
  { id: 'general_checkup', name: 'Khám sức khỏe tổng quát', description: 'Chủ động theo dõi sức khỏe tổng quát.', intervalDays: 365, intervalMonths: 12, warningDays: 30 },
];
export const HEALTH_PART_IDS = healthParts.map((part) => part.id);
export function getHealthPart(id: HealthPartId): HealthPartDefinition { const part = healthParts.find((item) => item.id === id); if (!part) throw new Error(`Không tìm thấy hạng mục sức khỏe: ${id}`); return part; }
