import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getVehicleModel, vehicleModels } from '../maintenance/catalog';
import { getPartSummaries, monthlyKmEstimate, odoUpdatedDaysAgo, recordOdo, servicePart } from '../maintenance/engine';
import {
  applyForm,
  maintenanceToForm,
  parseOdo,
  removedPartNames,
  validateForm,
  type MaintenanceForm,
  type SetupItem,
} from '../maintenance/form';
import type { PartSummary, ServiceAgeRange, UsageLevel, VehicleMaintenanceState } from '../maintenance/types';
import { scheduleMonthlyOdoReminders } from '../services/maintenanceNotifications';

interface Props {
  visible: boolean;
  maintenance: VehicleMaintenanceState | null;
  onClose: () => void;
  onChange: (next: VehicleMaintenanceState) => void;
}

const ages: { key: Exclude<ServiceAgeRange, 'unknown'>; label: string }[] = [
  { key: 'under-1', label: '< 1 tháng' },
  { key: '1-3', label: '1–3 tháng' },
  { key: '3-6', label: '3–6 tháng' },
  { key: '6-12', label: '6–12 tháng' },
  { key: '1-2y', label: '1–2 năm' },
  { key: 'over-2y', label: '> 2 năm' },
];
const levels: { key: UsageLevel; label: string }[] = [
  { key: 'light', label: 'Ít' },
  { key: 'occasional', label: 'Thỉnh thoảng' },
  { key: 'frequent', label: 'Thường xuyên' },
];
const blankItem = (): SetupItem => ({ source: 'unknown', odo: '', age: 'unknown' });

const Button = ({ title, onPress, primary = false }: { title: string; onPress: () => void; primary?: boolean }) => (
  <Pressable onPress={onPress} style={[styles.button, primary && styles.primary]}>
    <Text style={[styles.buttonText, primary && styles.primaryText]}>{title}</Text>
  </Pressable>
);

function statusText(item: PartSummary): string {
  if (item.status === 'overdue') {
    const parts = ['Đã đến hạn'];
    if (item.overKm > 0) parts.push(`quá ${item.overKm.toLocaleString('vi-VN')} km`);
    if (item.overMonths > 0) parts.push(`quá ${item.overMonths} tháng`);
    return parts.join(' · ');
  }
  const parts = [item.status === 'warning' ? 'Sắp cần kiểm tra' : 'Ổn'];
  if (item.remainingKm !== null) parts.push(`còn ${item.remainingKm.toLocaleString('vi-VN')} km`);
  if (item.remainingMonths !== null) parts.push(`còn ${item.remainingMonths} tháng`);
  return parts.join(' · ');
}

export function VehicleMaintenanceModal({ visible, maintenance, onClose, onChange }: Props) {
  const [brand, setBrand] = useState<'Honda' | 'Yamaha'>('Honda');
  const [modelId, setModelId] = useState(vehicleModels[0].id);
  const [odoText, setOdoText] = useState('');
  const [monthlyKm, setMonthlyKm] = useState('1000');
  const [dustFlood, setDustFlood] = useState<UsageLevel>('light');
  const [heavyLoad, setHeavyLoad] = useState<UsageLevel>('light');
  const [setup, setSetup] = useState<Record<string, SetupItem>>({});
  const [showSetup, setShowSetup] = useState(!maintenance);
  // Ô cập nhật ODO nhanh tách riêng khỏi form thiết lập để không bị ghi đè.
  const [quickOdo, setQuickOdo] = useState('');

  const loadForm = (state: VehicleMaintenanceState) => {
    const form = maintenanceToForm(state);
    setModelId(form.modelId);
    setBrand((getVehicleModel(form.modelId) ?? vehicleModels[0]).brand);
    setOdoText(form.odoText);
    setMonthlyKm(form.monthlyKm);
    setDustFlood(form.dustFlood);
    setHeavyLoad(form.heavyLoad);
    setSetup(form.setup);
  };

  // Mỗi lần mở modal: có xe thì vào màn tổng quan, chưa có thì vào thiết lập.
  useEffect(() => {
    if (!visible) return;
    setQuickOdo('');
    if (maintenance) {
      loadForm(maintenance);
      setShowSetup(false);
    } else {
      setShowSetup(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const model = getVehicleModel(modelId) ?? vehicleModels[0];
  const summaries = useMemo(() => (maintenance ? getPartSummaries(maintenance) : []), [maintenance]);
  const speed = maintenance ? monthlyKmEstimate(maintenance.odoHistory, maintenance.defaultMonthlyKm) : null;

  const setupFor = (id: string): SetupItem => setup[id] ?? blankItem();
  const updateSetup = (id: string, patch: Partial<SetupItem>) =>
    setSetup((old) => ({ ...old, [id]: { ...setupFor(id), ...patch } }));
  const selectBrand = (next: 'Honda' | 'Yamaha') => {
    setBrand(next);
    setModelId(vehicleModels.find((item) => item.brand === next)?.id ?? modelId);
  };
  const buildForm = (): MaintenanceForm => ({
    modelId,
    odoText,
    monthlyKm,
    dustFlood,
    heavyLoad,
    setup: Object.fromEntries(model.parts.map((part) => [part.id, setupFor(part.id)])),
  });

  const finishSetup = async () => {
    const form = buildForm();
    const error = validateForm(form);
    if (error) {
      Alert.alert('Dữ liệu chưa hợp lệ', error);
      return;
    }
    const odo = parseOdo(odoText) as number;
    const save = async (keepHistory: boolean) => {
      try {
        onChange(applyForm(maintenance, form, keepHistory, new Date()));
      } catch (e) {
        Alert.alert('Không thể lưu', e instanceof Error ? e.message : 'Dữ liệu chưa hợp lệ.');
        return;
      }
      setShowSetup(false);
      try {
        await scheduleMonthlyOdoReminders();
      } catch (e) {
        console.warn('Failed to schedule maintenance reminders:', e);
      }
    };

    if (maintenance && maintenance.modelId !== modelId) {
      const removed = removedPartNames(maintenance, modelId);
      Alert.alert(
        'Đổi mẫu xe',
        `${removed.length ? `Mẫu xe mới không có: ${removed.join(', ')}.\n` : ''}Bạn muốn giữ lịch sử các hạng mục trùng nhau hay xóa lịch sử cũ?`,
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Xóa lịch sử', style: 'destructive', onPress: () => void save(false) },
          { text: 'Giữ lịch sử', onPress: () => void save(true) },
        ],
      );
      return;
    }
    if (maintenance && odo < maintenance.odo) {
      Alert.alert(
        'ODO thấp hơn hiện tại',
        `ODO hiện đang là ${maintenance.odo.toLocaleString('vi-VN')} km. Nếu tiếp tục, ODO được sửa lại và lịch sử ODO sẽ bắt đầu lại.`,
        [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Tiếp tục', onPress: () => void save(true) },
        ],
      );
      return;
    }
    await save(true);
  };

  const submitOdo = () => {
    if (!maintenance) return;
    const odo = parseOdo(quickOdo);
    if (odo === null) {
      Alert.alert('Không thể cập nhật ODO', 'ODO phải là số nguyên không âm.');
      return;
    }
    try {
      onChange(recordOdo(maintenance, odo));
      setQuickOdo('');
    } catch (error) {
      Alert.alert('Không thể cập nhật ODO', error instanceof Error ? error.message : 'Dữ liệu chưa hợp lệ.');
    }
  };

  const confirmService = (state: VehicleMaintenanceState, item: PartSummary) => {
    const check = item.part.kind === 'CHECK_KM';
    Alert.alert(
      check ? 'Ghi nhận đã kiểm tra' : 'Ghi nhận đã thay',
      `${item.part.name}: ${check ? 'vừa kiểm tra' : 'vừa thay'} ở ODO ${state.odo.toLocaleString('vi-VN')} km, hôm nay?`,
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xác nhận', onPress: () => onChange(servicePart(state, item.part.id)) },
      ],
    );
  };

  const levelRow = (value: UsageLevel, onSelect: (level: UsageLevel) => void) => (
    <View style={styles.row}>
      {levels.map((level) => (
        <Button key={level.key} title={level.label} onPress={() => onSelect(level.key)} primary={value === level.key} />
      ))}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Bảo dưỡng xe</Text>
          <Button title="Đóng" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {showSetup ? (
            <>
              <Text style={styles.copy}>
                Không nhớ lịch sử không bị coi là “vừa thay”. NoteIn sẽ nhắc an toàn hơn và gắn nhãn rõ ràng.
              </Text>
              <Text style={styles.label}>Hãng xe</Text>
              <View style={styles.row}>
                <Button title="Honda" onPress={() => selectBrand('Honda')} primary={brand === 'Honda'} />
                <Button title="Yamaha" onPress={() => selectBrand('Yamaha')} primary={brand === 'Yamaha'} />
              </View>
              <Text style={styles.label}>Mẫu xe</Text>
              <View style={styles.row}>
                {vehicleModels
                  .filter((item) => item.brand === brand)
                  .map((item) => (
                    <Button key={item.id} title={item.name} onPress={() => setModelId(item.id)} primary={item.id === modelId} />
                  ))}
              </View>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="ODO hiện tại (km)"
                value={odoText}
                onChangeText={setOdoText}
              />
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="Mặc định km/tháng (1000)"
                value={monthlyKm}
                onChangeText={setMonthlyKm}
              />
              <Text style={styles.copy}>
                Mức này dùng để ước tính mốc ban đầu từ các khoảng thời gian bạn nhớ. Khi đủ dữ liệu ODO, app sẽ hiển thị
                tốc độ đi thực tế để bạn tham khảo.
              </Text>

              <Text style={styles.label}>Điều kiện sử dụng</Text>
              <Text style={styles.copy}>
                Đường bụi, ngập nước hoặc chở nặng làm rút ngắn chu kỳ thay nhớt, lọc gió, bugi… Chọn mức gần đúng nhất với
                thói quen của bạn.
              </Text>
              <Text style={styles.strong}>Đường bụi / ngập nước</Text>
              {levelRow(dustFlood, setDustFlood)}
              <Text style={styles.strong}>Chở nặng, kéo tải</Text>
              {levelRow(heavyLoad, setHeavyLoad)}

              <Text style={styles.label}>Lịch sử từng hạng mục</Text>
              {model.parts.map((part) => {
                const item = setupFor(part.id);
                const timeOnly = part.kind === 'TIME_ONLY';
                return (
                  <View key={part.id} style={styles.card}>
                    <Text style={styles.strong}>{part.name}</Text>
                    <View style={styles.row}>
                      {!timeOnly && (
                        <Button title="Nhớ ODO" onPress={() => updateSetup(part.id, { source: 'exact' })} primary={item.source === 'exact'} />
                      )}
                      <Button
                        title="Nhớ khoảng thời gian"
                        onPress={() => updateSetup(part.id, { source: 'estimated' })}
                        primary={item.source === 'estimated'}
                      />
                      <Button
                        title="Không nhớ"
                        onPress={() => updateSetup(part.id, { source: 'unknown', age: 'unknown' })}
                        primary={item.source === 'unknown'}
                      />
                    </View>
                    {item.source === 'exact' && !timeOnly ? (
                      <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        placeholder="ODO lúc bảo dưỡng gần nhất"
                        value={item.odo}
                        onChangeText={(value) => updateSetup(part.id, { odo: value })}
                      />
                    ) : item.source === 'exact' ? (
                      <Text style={styles.copy}>Đã ghi nhận vừa thay/kiểm tra gần đây.</Text>
                    ) : item.source === 'estimated' ? (
                      <View style={styles.row}>
                        {ages.map((age) => (
                          <Button
                            key={age.key}
                            title={age.label}
                            onPress={() => updateSetup(part.id, { age: age.key })}
                            primary={item.age === age.key}
                          />
                        ))}
                      </View>
                    ) : (
                      <Text style={styles.copy}>
                        Giả định an toàn: đã dùng khoảng nửa chu kỳ, nên kiểm tra ở lần ghé tiệm tới.
                      </Text>
                    )}
                  </View>
                );
              })}
              <Button title="Hoàn tất & bật nhắc ODO" onPress={() => void finishSetup()} primary />
            </>
          ) : maintenance ? (
            <>
              <Text style={styles.copy}>
                {getVehicleModel(maintenance.modelId)?.name} · ODO:{' '}
                <Text style={styles.strong}>{maintenance.odo.toLocaleString('vi-VN')} km</Text>
              </Text>
              <Text style={styles.copy}>
                Cập nhật lần cuối: {odoUpdatedDaysAgo(maintenance)} ngày trước · tốc độ tính:{' '}
                {speed?.value.toLocaleString('vi-VN')} km/tháng {speed?.learned ? '(đã học từ ODO)' : '(mặc định)'}
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="Nhập ODO mới"
                value={quickOdo}
                onChangeText={setQuickOdo}
              />
              <View style={styles.row}>
                <Button title="Cập nhật ODO" onPress={submitOdo} primary />
              </View>
              <Text style={styles.label}>Tình trạng linh kiện</Text>
              {summaries.map((item) => (
                <View
                  key={item.part.id}
                  style={[styles.card, item.status === 'overdue' && styles.overdue, item.status === 'warning' && styles.warning]}
                >
                  <View style={styles.partText}>
                    <Text style={styles.strong}>
                      {item.part.name}{' '}
                      {item.source !== 'exact' ? (
                        <Text style={styles.estimate}>· {item.source === 'estimated' ? 'ước tính' : 'chưa rõ'}</Text>
                      ) : null}
                    </Text>
                    <Text style={styles.copy}>{statusText(item)}</Text>
                    {item.safetyNote ? <Text style={styles.note}>{item.safetyNote}</Text> : null}
                  </View>
                  <Button
                    title={item.part.kind === 'CHECK_KM' ? 'Vừa kiểm tra' : 'Vừa thay xong'}
                    onPress={() => confirmService(maintenance, item)}
                  />
                </View>
              ))}
              <Button
                title="Thiết lập lại xe"
                onPress={() => {
                  loadForm(maintenance);
                  setShowSetup(true);
                }}
              />
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f5f5f7' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    backgroundColor: '#fff',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#111827' },
  content: { padding: 18, gap: 12 },
  copy: { color: '#64748b', lineHeight: 20 },
  note: { color: '#9a3412', lineHeight: 18, marginTop: 4 },
  label: { fontSize: 16, fontWeight: '700', color: '#1e293b', marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  primary: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  buttonText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  primaryText: { color: '#111827' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, backgroundColor: '#fff', fontSize: 16 },
  card: { gap: 9, padding: 12, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  partText: { flex: 1, gap: 3 },
  strong: { fontWeight: '800', color: '#1e293b' },
  estimate: { color: '#b45309', fontSize: 12 },
  warning: { borderColor: '#fbbf24', backgroundColor: '#fffbeb' },
  overdue: { borderColor: '#fb7185', backgroundColor: '#fff1f2' },
});
