import type { MaintenancePart, VehicleModel, VehicleTypeId } from './types';

const scooterParts: MaintenancePart[] = [
  { id: 'ENGINE_OIL', name: 'Nhớt máy', kind: 'REPLACE_KM', intervalKm: 6000, severeKm: 3000, intervalMonths: 12 },
  { id: 'AIR_FILTER', name: 'Lọc gió', kind: 'REPLACE_KM', intervalKm: 18000, severeKm: 9000 },
  { id: 'SPARK_PLUG', name: 'Bugi', kind: 'REPLACE_KM', intervalKm: 12000, severeKm: 6000 },
  { id: 'DRIVE_BELT', name: 'Đai truyền động', kind: 'REPLACE_KM', intervalKm: 24000, severeKm: 12000 },
  { id: 'BRAKE_PAD', name: 'Kiểm tra má phanh', kind: 'CHECK_KM', intervalKm: 12000, severeKm: 6000 },
  { id: 'GEAR_OIL', name: 'Nhớt láp', kind: 'REPLACE_KM', intervalKm: 12000, severeKm: 6000 },
  { id: 'COOLANT', name: 'Dung dịch làm mát', kind: 'TIME_ONLY', intervalMonths: 24 },
  { id: 'BRAKE_FLUID', name: 'Dầu phanh', kind: 'TIME_ONLY', intervalMonths: 24 },
];

const underboneParts: MaintenancePart[] = [
  { id: 'ENGINE_OIL', name: 'Nhớt máy', kind: 'REPLACE_KM', intervalKm: 6000, severeKm: 3000, intervalMonths: 12 },
  { id: 'AIR_FILTER', name: 'Lọc gió', kind: 'REPLACE_KM', intervalKm: 16000, severeKm: 8000 },
  { id: 'SPARK_PLUG', name: 'Bugi', kind: 'REPLACE_KM', intervalKm: 12000, severeKm: 6000 },
  { id: 'CHAIN_SPROCKET', name: 'Nhông sên dĩa', kind: 'REPLACE_KM', intervalKm: 16000, severeKm: 8000 },
  { id: 'BRAKE_PAD', name: 'Kiểm tra má/guốc phanh', kind: 'CHECK_KM', intervalKm: 12000, severeKm: 6000 },
  { id: 'BRAKE_FLUID', name: 'Dầu phanh', kind: 'TIME_ONLY', intervalMonths: 24 },
];

const cloneParts = (parts: MaintenancePart[]) => parts.map((part) => ({ ...part }));

const LEGACY_MODEL_MAP: Record<string, VehicleTypeId> = {
  scooter: 'scooter',
  underbone: 'underbone',
  'honda-air-blade': 'scooter',
  'honda-vision': 'scooter',
  'honda-sh': 'scooter',
  'honda-wave-alpha': 'underbone',
  'honda-blade': 'underbone',
  'yamaha-exciter-155': 'underbone',
  'yamaha-sirius': 'underbone',
};

export const vehicleModels: VehicleModel[] = [
  { id: 'scooter', name: 'Xe tay ga', parts: cloneParts(scooterParts) },
  { id: 'underbone', name: 'Xe số', parts: cloneParts(underboneParts) },
];

export function normalizeVehicleModelId(modelId: string): VehicleTypeId | undefined {
  return LEGACY_MODEL_MAP[modelId];
}

export function getVehicleModel(modelId: string): VehicleModel | undefined {
  const normalized = normalizeVehicleModelId(modelId);
  return normalized
    ? vehicleModels.find((model) => model.id === normalized)
    : undefined;
}
