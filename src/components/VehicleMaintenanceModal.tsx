import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getVehicleModel, vehicleModels } from '../maintenance/catalog';
import {
  getPartSummaries,
  learnedMonthlyKm,
  odoUpdatedDaysAgo,
  recordOdo,
  servicePart,
} from '../maintenance/engine';
import type {
  ServiceAgeRange,
  UsageLevel,
  VehicleMaintenanceState,
} from '../maintenance/types';
import {
  applyForm,
  maintenanceToForm,
  parseOdo,
  removedPartNames,
  type SetupItem,
} from '../maintenance/form';
import { scheduleMonthlyOdoReminders } from '../services/maintenanceNotifications';
import { translations } from '../i18n/translations';
import { useScheduleStore } from '../store/scheduleStore';

interface Props {
  visible: boolean;
  maintenance: VehicleMaintenanceState | null;
  onClose: () => void;
  onChange: (next: VehicleMaintenanceState) => void;
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  primary?: boolean;
}

const usageLevels: UsageLevel[] = ['light', 'occasional', 'frequent'];

const Button = ({ title, onPress, primary = false }: ButtonProps) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={[styles.button, primary && styles.primary]}
  >
    <Text style={[styles.buttonText, primary && styles.primaryText]}>{title}</Text>
  </Pressable>
);

interface UsageSelectorProps {
  title: string;
  description: string;
  value: UsageLevel;
  labels: Record<UsageLevel, string>;
  onChange: (value: UsageLevel) => void;
}

function UsageSelector({
  title,
  description,
  value,
  labels,
  onChange,
}: UsageSelectorProps) {
  return (
    <View style={styles.selector}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.copy}>{description}</Text>
      <View style={styles.row}>
        {usageLevels.map((level) => (
          <Button
            key={level}
            title={labels[level]}
            onPress={() => onChange(level)}
            primary={value === level}
          />
        ))}
      </View>
    </View>
  );
}

const emptySetupItem = (): SetupItem => ({
  source: 'unknown',
  odo: '',
  age: 'unknown',
});

export function VehicleMaintenanceModal({
  visible,
  maintenance,
  onClose,
  onChange,
}: Props) {
  const language = useScheduleStore((state) => state.language);
  const t = translations[language];
  const [brand, setBrand] = useState<'Honda' | 'Yamaha'>('Honda');
  const [modelId, setModelId] = useState(vehicleModels[0].id);
  const [setupOdoText, setSetupOdoText] = useState('');
  const [quickOdoText, setQuickOdoText] = useState('');
  const [monthlyKm, setMonthlyKm] = useState('1000');
  const [dustFlood, setDustFlood] = useState<UsageLevel>('light');
  const [heavyLoad, setHeavyLoad] = useState<UsageLevel>('light');
  const [setup, setSetup] = useState<Record<string, SetupItem>>({});
  const [isEditing, setIsEditing] = useState(false);

  const model = getVehicleModel(modelId) ?? vehicleModels[0];
  const summaries = useMemo(
    () => maintenance ? getPartSummaries(maintenance) : [],
    [maintenance],
  );
  const showSetup = !maintenance || isEditing;
  const usageLabels: Record<UsageLevel, string> = {
    light: t.maintenanceUsageLight,
    occasional: t.maintenanceUsageOccasional,
    frequent: t.maintenanceUsageFrequent,
  };
  const ageOptions: { key: Exclude<ServiceAgeRange, 'unknown'>; label: string }[] = [
    { key: 'under-1', label: t.maintenanceAgeUnder1 },
    { key: '1-3', label: t.maintenanceAge1To3 },
    { key: '3-6', label: t.maintenanceAge3To6 },
    { key: '6-12', label: t.maintenanceAge6To12 },
    { key: '1-2y', label: t.maintenanceAge1To2 },
    { key: 'over-2y', label: t.maintenanceAgeOver2 },
  ];

  const setupFor = (id: string): SetupItem => setup[id] ?? emptySetupItem();
  const updateSetup = (id: string, patch: Partial<SetupItem>) => {
    setSetup((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptySetupItem()), ...patch },
    }));
  };

  const loadSetup = (state: VehicleMaintenanceState) => {
    const form = maintenanceToForm(state);
    setModelId(form.modelId);
    setBrand((getVehicleModel(form.modelId) ?? vehicleModels[0]).brand);
    setSetupOdoText(form.odoText);
    setMonthlyKm(form.monthlyKm);
    setDustFlood(form.dustFlood);
    setHeavyLoad(form.heavyLoad);
    setSetup(form.setup);
  };

  const openSetup = () => {
    if (maintenance) loadSetup(maintenance);
    setIsEditing(true);
  };

  const selectBrand = (next: 'Honda' | 'Yamaha') => {
    setBrand(next);
    setModelId(vehicleModels.find((item) => item.brand === next)?.id ?? modelId);
  };

  const saveSetup = async (keepHistory: boolean) => {
    let next: VehicleMaintenanceState;
    try {
      next = applyForm(
        maintenance,
        {
          modelId,
          odoText: setupOdoText,
          monthlyKm,
          dustFlood,
          heavyLoad,
          setup,
        },
        keepHistory,
      );
    } catch (error) {
      Alert.alert(
        'Dữ liệu chưa hợp lệ',
        error instanceof Error ? error.message : 'Vui lòng kiểm tra lại thông tin.',
      );
      return;
    }

    onChange(next);
    setIsEditing(false);
    try {
      await scheduleMonthlyOdoReminders();
    } catch {
      Alert.alert(
        'Không thể bật nhắc ODO',
        'Xe đã được lưu. Vui lòng kiểm tra quyền thông báo trong Cài đặt.',
      );
    }
  };

  const continueSetup = () => {
    if (maintenance && maintenance.modelId !== modelId) {
      const removed = removedPartNames(maintenance, modelId);
      const message = [
        ...(removed.length
          ? [`Mẫu xe mới không có: ${removed.join(', ')}.`]
          : []),
        'Bạn muốn giữ lịch sử các hạng mục trùng nhau hay xóa lịch sử cũ?',
      ].join('\n');
      Alert.alert(
        'Đổi mẫu xe',
        message,
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Xóa lịch sử',
            style: 'destructive',
            onPress: () => void saveSetup(false),
          },
          {
            text: 'Giữ lịch sử',
            onPress: () => void saveSetup(true),
          },
        ],
      );
      return;
    }
    void saveSetup(true);
  };

  const finishSetup = () => {
    const odo = parseOdo(setupOdoText);
    const defaultMonthlyKm = Number(monthlyKm);
    if (odo === null || !Number.isInteger(defaultMonthlyKm) || defaultMonthlyKm < 100) {
      Alert.alert('Dữ liệu chưa hợp lệ', 'ODO và km/tháng phải là số nguyên hợp lệ.');
      return;
    }

    if (model.parts.some((part) => {
      const item = setupFor(part.id);
      return item.source === 'estimated' && item.age === 'unknown';
    })) {
      Alert.alert(
        t.maintenanceSetupAgeRequiredTitle,
        t.maintenanceSetupAgeRequiredMessage,
      );
      return;
    }

    if (model.parts.some((part) => {
      const item = setupFor(part.id);
      if (item.source !== 'exact' || part.kind === 'TIME_ONLY') return false;
      const serviceOdo = parseOdo(item.odo);
      return serviceOdo === null || serviceOdo > odo;
    })) {
      Alert.alert(
        'ODO bảo dưỡng chưa hợp lệ',
        'Mốc chính xác phải là số km từ 0 đến ODO hiện tại.',
      );
      return;
    }

    if (maintenance && odo < maintenance.odo) {
      Alert.alert(
        t.maintenanceOdoLowerTitle,
        t.maintenanceOdoLowerMessage,
        [
          { text: t.cancelBtn, style: 'cancel' },
          {
            text: t.maintenanceOdoLowerAction,
            style: 'destructive',
            onPress: continueSetup,
          },
        ],
      );
      return;
    }

    continueSetup();
  };

  const submitOdo = () => {
    if (!maintenance) return;
    const odo = parseOdo(quickOdoText);
    if (odo === null) {
      Alert.alert('ODO không hợp lệ', 'Nhập ODO bằng số nguyên không âm.');
      return;
    }
    try {
      onChange(recordOdo(maintenance, odo));
      setQuickOdoText('');
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật ODO',
        error instanceof Error ? error.message : 'Dữ liệu chưa hợp lệ.',
      );
    }
  };

  const confirmService = (partId: string, partName: string) => {
    Alert.alert(
      t.maintenanceServiceConfirmTitle,
      t.maintenanceServiceConfirmMessage.replace('{name}', partName),
      [
        { text: t.cancelBtn, style: 'cancel' },
        {
          text: t.maintenanceServiceConfirmAction,
          onPress: () => {
            if (maintenance) onChange(servicePart(maintenance, partId));
          },
        },
      ],
    );
  };

  const closeModal = () => {
    setIsEditing(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={closeModal}
    >
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Bảo dưỡng xe</Text>
          <Button title="Đóng" onPress={closeModal} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {showSetup ? (
            <>
              <Text style={styles.copy}>
                Không nhớ lịch sử không bị coi là “vừa thay”. NoteIn sẽ nhắc an toàn hơn và gắn nhãn rõ ràng.
              </Text>

              <Text style={styles.label}>Hãng xe</Text>
              <View style={styles.row}>
                <Button
                  title="Honda"
                  onPress={() => selectBrand('Honda')}
                  primary={brand === 'Honda'}
                />
                <Button
                  title="Yamaha"
                  onPress={() => selectBrand('Yamaha')}
                  primary={brand === 'Yamaha'}
                />
              </View>

              <Text style={styles.label}>Mẫu xe</Text>
              <View style={styles.row}>
                {vehicleModels.filter((item) => item.brand === brand).map((item) => (
                  <Button
                    key={item.id}
                    title={item.name}
                    onPress={() => setModelId(item.id)}
                    primary={item.id === modelId}
                  />
                ))}
              </View>

              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="ODO hiện tại (km)"
                value={setupOdoText}
                onChangeText={setSetupOdoText}
              />
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="Mặc định km/tháng (1000)"
                value={monthlyKm}
                onChangeText={setMonthlyKm}
              />
              <Text style={styles.copy}>
                Mức này chỉ dùng để ước tính lần đầu; sau ít nhất 3 lần nhập ODO, app tự dùng tốc độ đi thực tế.
              </Text>

              <UsageSelector
                title={t.maintenanceDustFloodTitle}
                description={t.maintenanceDustFloodDescription}
                value={dustFlood}
                labels={usageLabels}
                onChange={setDustFlood}
              />
              <UsageSelector
                title={t.maintenanceHeavyLoadTitle}
                description={t.maintenanceHeavyLoadDescription}
                value={heavyLoad}
                labels={usageLabels}
                onChange={setHeavyLoad}
              />

              <Text style={styles.label}>Lịch sử từng hạng mục</Text>
              {model.parts.map((part) => {
                const item = setupFor(part.id);
                return (
                  <View key={part.id} style={styles.card}>
                    <Text style={styles.strong}>{part.name}</Text>
                    <View style={styles.row}>
                      {part.kind !== 'TIME_ONLY' && (
                        <Button
                          title="Nhớ ODO"
                          onPress={() => updateSetup(part.id, { source: 'exact' })}
                          primary={item.source === 'exact'}
                        />
                      )}
                      <Button
                        title="Nhớ khoảng thời gian"
                        onPress={() => updateSetup(part.id, { source: 'estimated' })}
                        primary={item.source === 'estimated'}
                      />
                      <Button
                        title="Không nhớ"
                        onPress={() => updateSetup(part.id, {
                          source: 'unknown',
                          age: 'unknown',
                        })}
                        primary={item.source === 'unknown'}
                      />
                    </View>

                    {item.source === 'exact' && part.kind !== 'TIME_ONLY' ? (
                      <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        placeholder="ODO lúc bảo dưỡng gần nhất"
                        value={item.odo}
                        onChangeText={(value) => updateSetup(part.id, { odo: value })}
                      />
                    ) : item.source === 'estimated' ? (
                      <View style={styles.row}>
                        {ageOptions.map((age) => (
                          <Button
                            key={age.key}
                            title={age.label}
                            onPress={() => updateSetup(part.id, { age: age.key })}
                            primary={item.age === age.key}
                          />
                        ))}
                      </View>
                    ) : item.source === 'unknown' ? (
                      <Text style={styles.copy}>
                        Giả định an toàn: đã dùng khoảng nửa chu kỳ, nên kiểm tra ở lần ghé tiệm tới.
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              <Button
                title="Hoàn tất & bật nhắc ODO"
                onPress={finishSetup}
                primary
              />
            </>
          ) : maintenance ? (
            <>
              <Text style={styles.copy}>
                {getVehicleModel(maintenance.modelId)?.name} · ODO:{' '}
                <Text style={styles.strong}>
                  {maintenance.odo.toLocaleString('vi-VN')} km
                </Text>
              </Text>
              <Text style={styles.copy}>
                Cập nhật lần cuối: {odoUpdatedDaysAgo(maintenance)} ngày trước · tốc độ tính:{' '}
                {learnedMonthlyKm(
                  maintenance.odoHistory,
                  maintenance.defaultMonthlyKm,
                ).toLocaleString('vi-VN')} km/tháng{' '}
                {maintenance.odoHistory.length >= 3 ? '(đã học từ ODO)' : '(mặc định)'}
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                placeholder="Nhập ODO mới"
                value={quickOdoText}
                onChangeText={setQuickOdoText}
              />
              <View style={styles.row}>
                <Button
                  title="Cập nhật ODO"
                  onPress={submitOdo}
                  primary
                />
              </View>

              <Text style={styles.label}>Tình trạng linh kiện</Text>
              {summaries.map((item) => {
                const recentlyServicedTimeOnly = item.part.kind === 'TIME_ONLY'
                  && item.source === 'exact'
                  && item.part.intervalMonths !== undefined
                  && item.remainingMonths !== null
                  && item.remainingMonths >= item.part.intervalMonths - 1;
                const overdueDetails: string[] = [];
                if (item.remainingKm !== null && item.remainingKm < 0) {
                  overdueDetails.push(
                    t.maintenanceOverdueKm.replace(
                      '{value}',
                      Math.abs(item.remainingKm).toLocaleString('vi-VN'),
                    ),
                  );
                }
                if (item.remainingMonths !== null && item.remainingMonths < 0) {
                  overdueDetails.push(
                    t.maintenanceOverdueMonths.replace(
                      '{value}',
                      Math.abs(item.remainingMonths).toLocaleString('vi-VN'),
                    ),
                  );
                }
                const status = item.status === 'overdue'
                  ? t.maintenanceOverdue
                  : item.status === 'warning'
                    ? t.maintenanceWarning
                    : t.maintenanceOk;
                const remainingDetails = item.status === 'overdue'
                  ? overdueDetails
                  : [
                    ...(item.remainingKm !== null
                      ? [t.maintenanceRemainingKm.replace(
                        '{value}',
                        item.remainingKm.toLocaleString('vi-VN'),
                      )]
                      : []),
                    ...(item.remainingMonths !== null
                      ? [t.maintenanceRemainingMonths.replace(
                        '{value}',
                        item.remainingMonths.toLocaleString('vi-VN'),
                      )]
                      : []),
                  ];

                return (
                  <View
                    key={item.part.id}
                    style={[
                      styles.card,
                      item.status === 'overdue' && styles.overdue,
                      item.status === 'warning' && styles.warning,
                    ]}
                  >
                    <View style={styles.partText}>
                      <Text style={styles.strong}>
                        {item.part.name}
                        {item.source !== 'exact' ? (
                          <Text style={styles.estimate}>
                            · {item.source === 'estimated' ? 'ước tính' : 'chưa rõ'}
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={styles.copy}>
                        {status}
                        {remainingDetails.length > 0
                          ? ` · ${remainingDetails.join(' · ')}`
                          : ''}
                      </Text>
                      {recentlyServicedTimeOnly ? (
                        <Text style={styles.note}>{t.maintenanceTimeOnlyRecent}</Text>
                      ) : null}
                      {item.safetyNote ? (
                        <Text style={styles.note}>{item.safetyNote}</Text>
                      ) : null}
                    </View>
                    <Button
                      title={
                        item.part.kind === 'CHECK_KM'
                          ? t.maintenanceCheckDone
                          : item.part.kind === 'TIME_ONLY'
                            ? t.maintenanceTimeOnlyAction
                            : t.maintenanceReplaceDone
                      }
                      onPress={() => confirmService(item.part.id, item.part.name)}
                    />
                  </View>
                );
              })}
              <Button title="Thiết lập lại xe" onPress={openSetup} />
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
  selector: { gap: 6 },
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
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  card: {
    gap: 9,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  partText: { flex: 1, gap: 3 },
  strong: { fontWeight: '800', color: '#1e293b' },
  estimate: { color: '#b45309', fontSize: 12 },
  warning: { borderColor: '#fbbf24', backgroundColor: '#fffbeb' },
  overdue: { borderColor: '#fb7185', backgroundColor: '#fff1f2' },
});
