import { addDays, format } from 'date-fns';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export const WEB_WORKSPACE_STORAGE_KEY = 'notein-web-workspace-v1';
const MAX_TRASH_PROJECTS = 30;

export type WorkspaceSliceKey = 'tasks' | 'transactions' | 'notes' | 'projects';
export type SliceUpdatedAt = Record<WorkspaceSliceKey, number>;

const ZERO_SLICE_TIMESTAMPS: SliceUpdatedAt = {
  tasks: 0,
  transactions: 0,
  notes: 0,
  projects: 0,
};

const WORKSPACE_SLICES: WorkspaceSliceKey[] = [
  'tasks',
  'transactions',
  'notes',
  'projects',
];

function nextTimestamp(prev: number): number {
  const now = Date.now();
  return now > prev ? now : prev + 1;
}

interface PersistedEnvelope {
  state?: Record<string, unknown>;
  version?: number;
}

/**
 * Merges an incoming Zustand persist payload with whatever is currently stored
 * in localStorage, preserving per-slice data from whichever tab has the newer
 * sliceUpdatedAt timestamp. Prevents an older/stale browser tab editing one
 * slice (e.g. tasks or notes) from clobbering newer projects saved by another tab.
 */
export function mergePersistedWorkspaceRaw(
  existingRaw: string | null,
  incomingRaw: string,
): { mergedRaw: string; adoptedFromStorage: boolean } {
  if (!existingRaw || existingRaw === incomingRaw) {
    return { mergedRaw: incomingRaw, adoptedFromStorage: false };
  }

  try {
    const existing = JSON.parse(existingRaw) as PersistedEnvelope;
    const incoming = JSON.parse(incomingRaw) as PersistedEnvelope;

    if (!existing?.state || !incoming?.state) {
      return { mergedRaw: incomingRaw, adoptedFromStorage: false };
    }

    const existingTs = (existing.state.sliceUpdatedAt ?? ZERO_SLICE_TIMESTAMPS) as Partial<SliceUpdatedAt>;
    const incomingTs = (incoming.state.sliceUpdatedAt ?? ZERO_SLICE_TIMESTAMPS) as Partial<SliceUpdatedAt>;

    const mergedState: Record<string, unknown> = { ...incoming.state };
    const mergedTs: SliceUpdatedAt = {
      tasks: incomingTs.tasks ?? 0,
      transactions: incomingTs.transactions ?? 0,
      notes: incomingTs.notes ?? 0,
      projects: incomingTs.projects ?? 0,
    };

    let adoptedFromStorage = false;

    for (const slice of WORKSPACE_SLICES) {
      const storageScore = existingTs[slice] ?? 0;
      const incomingScore = incomingTs[slice] ?? 0;
      if (storageScore > incomingScore && existing.state[slice] !== undefined) {
        mergedState[slice] = existing.state[slice];
        mergedTs[slice] = storageScore;
        if (slice === 'projects' && existing.state.deletedProjects !== undefined) {
          mergedState.deletedProjects = existing.state.deletedProjects;
        }
        adoptedFromStorage = true;
      }
    }

    if (!adoptedFromStorage) {
      return { mergedRaw: incomingRaw, adoptedFromStorage: false };
    }

    mergedState.sliceUpdatedAt = mergedTs;
    const mergedEnvelope: PersistedEnvelope = {
      ...incoming,
      state: mergedState,
    };
    return {
      mergedRaw: JSON.stringify(mergedEnvelope),
      adoptedFromStorage: true,
    };
  } catch {
    return { mergedRaw: incomingRaw, adoptedFromStorage: false };
  }
}

const memoryFallback = new Map<string, string>();
let lastSyncedStorageRaw: string | null = null;
let scheduleRehydrateFromStorage: (() => void) | null = null;

function readRawStorage(name: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(name);
    }
  } catch {
    // Ignore
  }
  return memoryFallback.get(name) ?? null;
}

function writeRawStorage(name: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(name, value);
      return;
    }
  } catch {
    // Ignore
  }
  memoryFallback.set(name, value);
}

const browserLocalStorage: StateStorage = {
  getItem: (name: string): string | null => {
    const raw = readRawStorage(name);
    if (name === WEB_WORKSPACE_STORAGE_KEY) {
      lastSyncedStorageRaw = raw;
    }
    return raw;
  },
  setItem: (name: string, value: string): void => {
    if (name === WEB_WORKSPACE_STORAGE_KEY) {
      const existingRaw = readRawStorage(name);
      const { mergedRaw, adoptedFromStorage } = mergePersistedWorkspaceRaw(
        existingRaw,
        value,
      );
      writeRawStorage(name, mergedRaw);
      lastSyncedStorageRaw = mergedRaw;
      if (adoptedFromStorage && scheduleRehydrateFromStorage) {
        scheduleRehydrateFromStorage();
      }
      return;
    }
    writeRawStorage(name, value);
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(name);
        if (name === WEB_WORKSPACE_STORAGE_KEY) {
          lastSyncedStorageRaw = null;
        }
        return;
      }
    } catch {
      // Ignore
    }
    memoryFallback.delete(name);
    if (name === WEB_WORKSPACE_STORAGE_KEY) {
      lastSyncedStorageRaw = null;
    }
  },
};

export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type TaskBadgeColor =
  | 'green'
  | 'yellow'
  | 'orange'
  | 'red'
  | 'burgundy'
  | 'blue'
  | 'dark'
  | 'deadline';

export const TASK_IMPORTANCE_COLORS: {
  id: 'green' | 'yellow' | 'orange' | 'red' | 'burgundy';
  hex: string;
  weight: number;
}[] = [
  { id: 'green', hex: '#22c55e', weight: 1 },
  { id: 'yellow', hex: '#eab308', weight: 2 },
  { id: 'orange', hex: '#f97316', weight: 3 },
  { id: 'red', hex: '#ef4444', weight: 4 },
  { id: 'burgundy', hex: '#881337', weight: 5 },
];

export function getTaskColorHex(color: TaskBadgeColor): string {
  switch (color) {
    case 'burgundy':
      return '#881337'; // Đỏ đậm (Cao nhất - 5)
    case 'red':
    case 'deadline':
      return '#ef4444'; // Đỏ tươi (4)
    case 'orange':
    case 'dark':
      return '#f97316'; // Cam (3)
    case 'yellow':
      return '#eab308'; // Vàng (2)
    case 'green':
    case 'blue':
    default:
      return '#22c55e'; // Xanh lá (1)
  }
}

export function getTaskColorWeight(color: TaskBadgeColor): number {
  switch (color) {
    case 'burgundy':
      return 5;
    case 'red':
    case 'deadline':
      return 4;
    case 'orange':
    case 'dark':
      return 3;
    case 'yellow':
      return 2;
    case 'green':
    case 'blue':
    default:
      return 1;
  }
}

export interface WorkTask {
  id: string;
  title: string;
  subtitle: string;
  dueDate: string; // yyyy-MM-dd
  status: TaskStatus;
  badgeColor: TaskBadgeColor;
  isDeadline?: boolean;
}

export type TransactionType = 'expense' | 'income';

export interface FinanceCategory {
  id: string;
  nameVi: string;
  nameEn: string;
  icon: string;
  color: string;
  type: TransactionType;
}

export const FINANCE_CATEGORIES: FinanceCategory[] = [
  { id: 'food', nameVi: 'Ăn uống', nameEn: 'Food & Drink', icon: '🍜', color: '#f97316', type: 'expense' },
  { id: 'transport', nameVi: 'Di chuyển', nameEn: 'Transport', icon: '🛵', color: '#3b82f6', type: 'expense' },
  { id: 'shopping', nameVi: 'Mua sắm', nameEn: 'Shopping', icon: '🛍️', color: '#ec4899', type: 'expense' },
  { id: 'bills', nameVi: 'Hóa đơn & Nhà', nameEn: 'Bills & Rent', icon: '⚡', color: '#8b5cf6', type: 'expense' },
  { id: 'study', nameVi: 'Học tập & Sách', nameEn: 'Education', icon: '📚', color: '#06b6d4', type: 'expense' },
  { id: 'entertainment', nameVi: 'Giải trí & Cafe', nameEn: 'Cafe & Fun', icon: '☕', color: '#eab308', type: 'expense' },
  { id: 'salary', nameVi: 'Lương chính', nameEn: 'Salary', icon: '💰', color: '#10b981', type: 'income' },
  { id: 'freelance', nameVi: 'Dự án / Freelance', nameEn: 'Freelance', icon: '💻', color: '#14b8a6', type: 'income' },
  { id: 'bonus', nameVi: 'Thưởng & Khác', nameEn: 'Bonus & Other', icon: '🎁', color: '#22c55e', type: 'income' },
];

export interface FinanceTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  date: string; // yyyy-MM-dd
  note: string;
}

export interface QuickNoteItem {
  id: string;
  title: string;
  content: string;
  folder: 'all' | 'work' | 'personal' | 'ideas';
  pinned: boolean;
  updatedAt: string; // ISO string
}

export interface MindmapNode {
  id: string;
  parentId: string | null;
  title: string;
  subtitle: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  description: string;
  nodes: MindmapNode[];
}

const now = new Date();
const todayStr = format(now, 'yyyy-MM-dd');
const dOffset = (days: number) => format(addDays(now, days), 'yyyy-MM-dd');

const INITIAL_TASKS: WorkTask[] = [
  {
    id: 'task-1',
    title: 'Hoàn thiện giao diện Web NoteIn',
    subtitle: 'React Native Web · Notion Style',
    dueDate: todayStr,
    status: 'in_progress',
    badgeColor: 'burgundy',
  },
  {
    id: 'task-2',
    title: 'Gửi báo cáo tiến độ Sprint tuần',
    subtitle: 'Team Product',
    dueDate: dOffset(-1),
    status: 'pending',
    badgeColor: 'deadline',
    isDeadline: true,
  },
  {
    id: 'task-3',
    title: 'Thanh toán hóa đơn Server & Cloud',
    subtitle: 'AWS / Vercel',
    dueDate: dOffset(-2),
    status: 'pending',
    badgeColor: 'deadline',
    isDeadline: true,
  },
  {
    id: 'task-4',
    title: 'Review thiết kế Mindmap Project',
    subtitle: 'UI/UX Design',
    dueDate: todayStr,
    status: 'pending',
    badgeColor: 'blue',
  },
  {
    id: 'task-5',
    title: 'Chuẩn bị slide thuyết trình khách hàng',
    subtitle: 'Q4 Roadmap',
    dueDate: dOffset(1),
    status: 'pending',
    badgeColor: 'burgundy',
  },
  {
    id: 'task-6',
    title: 'Kiểm thử Widget Màn hình khóa iOS & Android',
    subtitle: 'QA Mobile',
    dueDate: dOffset(2),
    status: 'in_progress',
    badgeColor: 'dark',
  },
  {
    id: 'task-7',
    title: 'Hạn đăng bài tổng kết dự án tháng',
    subtitle: 'Content & Marketing',
    dueDate: dOffset(3),
    status: 'pending',
    badgeColor: 'deadline',
    isDeadline: true,
  },
  {
    id: 'task-8',
    title: 'Tối ưu hiệu năng lưu trữ LocalStorage',
    subtitle: 'Zustand Persist',
    dueDate: dOffset(-3),
    status: 'done',
    badgeColor: 'blue',
  },
  {
    id: 'task-9',
    title: 'Thiết lập cấu hình EAS Build Android',
    subtitle: 'DevOps',
    dueDate: dOffset(-4),
    status: 'done',
    badgeColor: 'blue',
  },
  {
    id: 'task-10',
    title: 'Họp định hướng tính năng quý tới',
    subtitle: 'Core Team',
    dueDate: dOffset(5),
    status: 'pending',
    badgeColor: 'burgundy',
  },
];

const INITIAL_TRANSACTIONS: FinanceTransaction[] = [
  {
    id: 'tx-1',
    type: 'income',
    amount: 18500000,
    categoryId: 'salary',
    date: dOffset(-5),
    note: 'Lương tháng này',
  },
  {
    id: 'tx-2',
    type: 'income',
    amount: 4200000,
    categoryId: 'freelance',
    date: dOffset(-2),
    note: 'Thanh toán dự án Web App',
  },
  {
    id: 'tx-3',
    type: 'expense',
    amount: 85000,
    categoryId: 'food',
    date: todayStr,
    note: 'Ăn trưa & Cà phê làm việc',
  },
  {
    id: 'tx-4',
    type: 'expense',
    amount: 1250000,
    categoryId: 'bills',
    date: dOffset(-1),
    note: 'Tiền điện, Internet & iCloud',
  },
  {
    id: 'tx-5',
    type: 'expense',
    amount: 450000,
    categoryId: 'study',
    date: dOffset(-3),
    note: 'Mua sách kỹ thuật & khóa học',
  },
  {
    id: 'tx-6',
    type: 'expense',
    amount: 320000,
    categoryId: 'shopping',
    date: todayStr,
    note: 'Phụ kiện bàn làm việc',
  },
];

const INITIAL_NOTES: QuickNoteItem[] = [
  {
    id: 'note-1',
    title: '📌 Kế hoạch phát triển NoteIn Workspace',
    content:
      '• Hoàn thiện giao diện Web theo phong cách Notion & Google Calendar\n• Tích hợp sơ đồ tư duy (Mindmap) cho từng Project\n• Theo dõi thu chi & biểu đồ tài chính cá nhân\n• Toàn bộ dữ liệu lưu an toàn trên trình duyệt cá nhân (LocalStorage)',
    folder: 'work',
    pinned: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'note-2',
    title: 'Ý tưởng nội dung & tính năng mới',
    content:
      '1. Chế độ Focus Pomodoro kết hợp âm thanh mưa rừng\n2. Xuất báo cáo thu chi cuối tháng ra CSV/Markdown\n3. Phím tắt gõ nhanh Quick Note ngay ở thanh bên trái',
    folder: 'ideas',
    pinned: true,
    updatedAt: addDays(new Date(), -1).toISOString(),
  },
  {
    id: 'note-3',
    title: 'Danh sách sách & tài liệu cần đọc tuần này',
    content:
      '- Designing Data-Intensive Applications (Chương 5 & 6)\n- Clean Architecture trong React & TypeScript\n- Ôn tập từ vựng tiếng Anh chuyên ngành mỗi sáng 06:00',
    folder: 'personal',
    pinned: false,
    updatedAt: addDays(new Date(), -2).toISOString(),
  },
];

const INITIAL_PROJECTS: ProjectItem[] = [
  {
    id: 'proj-1',
    title: 'Web / App NoteIn',
    description: 'Ứng dụng quản lý lịch, công việc, tài chính và ghi chú đa nền tảng',
    nodes: [
      {
        id: 'root-1',
        parentId: null,
        title: 'Web / App NoteIn',
        subtitle: 'Hệ sinh thái quản lý cá nhân trên iOS, Android và Web PC',
      },
      {
        id: 'n-101',
        parentId: 'root-1',
        title: 'Giao diện Web PC',
        subtitle: 'Notion & Google Calendar style',
      },
      {
        id: 'n-102',
        parentId: 'root-1',
        title: 'Mobile Lock Screen',
        subtitle: 'iOS Live Activity & Android RemoteViews',
      },
      {
        id: 'n-103',
        parentId: 'root-1',
        title: 'Quản lý Tài chính',
        subtitle: 'Theo dõi thu chi & biểu đồ thống kê',
      },
      {
        id: 'n-104',
        parentId: 'n-101',
        title: 'Tab Dashboard & Công việc',
        subtitle: 'Theo dõi việc hôm nay, quá hạn & lịch tháng',
      },
      {
        id: 'n-105',
        parentId: 'n-101',
        title: 'Project Mindmap',
        subtitle: 'Quỹ đạo dự án & cây tư duy đa nhánh',
      },
      {
        id: 'n-106',
        parentId: 'n-102',
        title: 'Chế độ Lịch Daily',
        subtitle: 'Thanh tiến độ % theo khung giờ thực',
      },
      {
        id: 'n-107',
        parentId: 'n-102',
        title: 'Chế độ Lịch Bàn',
        subtitle: 'Sự kiện trong ngày hiện tại',
      },
    ],
  },
  {
    id: 'proj-2',
    title: 'Threads - nhomusaigon',
    description: 'Đây là threads chính thức chia sẻ về cuộc sống, công nghệ và góc làm việc',
    nodes: [
      {
        id: 'root-2',
        parentId: null,
        title: 'Threads - nhomusaigon',
        subtitle: 'Đây là threads chính thức chia sẻ về cuộc sống cá nhân, khoảnh khắc & góc làm việc',
      },
      {
        id: 'n-201',
        parentId: 'root-2',
        title: 'Review đồ ăn / địa điểm',
        subtitle: 'Ảnh tiêu biểu / video ngắn',
      },
      {
        id: 'n-202',
        parentId: 'root-2',
        title: 'Chia sẻ kiến thức / mẹo / cách dùng',
        subtitle: 'Dựa trên kinh nghiệm làm việc, thích uống cà phê, decor bàn học',
      },
      {
        id: 'n-203',
        parentId: 'root-2',
        title: 'Khoảnh khắc trong cuộc sống',
        subtitle: 'Ảnh / video thường ngày',
      },
      {
        id: 'n-204',
        parentId: 'n-201',
        title: 'Quán cà phê yên tĩnh làm việc',
        subtitle: 'Quận 1 & Bình Thạnh',
      },
      {
        id: 'n-205',
        parentId: 'n-201',
        title: 'Góc bàn làm việc tối giản',
        subtitle: 'Setup màn hình & ánh sáng',
      },
      {
        id: 'n-206',
        parentId: 'n-202',
        title: 'Mẹo quản lý thời gian với NoteIn',
        subtitle: 'Lịch ngày & Mindmap',
      },
    ],
  },
  {
    id: 'proj-3',
    title: 'Vlog decor phòng và khu vực làm việc',
    description: 'Nâng cấp góc học tập, ánh sáng và thiết bị năng suất',
    nodes: [
      {
        id: 'root-3',
        parentId: null,
        title: 'Vlog decor phòng & góc làm việc',
        subtitle: 'Lên ý tưởng thiết kế, ánh sáng và phụ kiện bàn làm việc',
      },
      {
        id: 'n-301',
        parentId: 'root-3',
        title: 'Ánh sáng & Đèn bàn',
        subtitle: 'Screenbar & đèn hắt tường ấm',
      },
      {
        id: 'n-302',
        parentId: 'root-3',
        title: 'Phụ kiện công thái học',
        subtitle: 'Ghế, giá đỡ laptop & bàn phím cơ',
      },
    ],
  },
  {
    id: 'proj-4',
    title: 'Kế hoạch học tập & Chứng chỉ',
    description: 'Lộ trình nâng cao ngoại ngữ và kỹ năng hệ thống',
    nodes: [
      {
        id: 'root-4',
        parentId: null,
        title: 'Kế hoạch học tập & Chứng chỉ',
        subtitle: 'Mục tiêu hoàn thành trong quý này',
      },
      {
        id: 'n-401',
        parentId: 'root-4',
        title: 'Ngoại ngữ mỗi sáng',
        subtitle: '30 từ vựng + luyện nghe 45 phút',
      },
      {
        id: 'n-402',
        parentId: 'root-4',
        title: 'System Design & Cloud',
        subtitle: 'Thực hành kiến trúc & CI/CD',
      },
    ],
  },
  {
    id: 'proj-5',
    title: 'Dự án tiếp theo',
    description: 'Nơi ươm mầm các ý tưởng mới đang ấp ủ',
    nodes: [
      {
        id: 'root-5',
        parentId: null,
        title: 'Dự án tiếp theo',
        subtitle: 'Bấm dấu + để phát triển thêm các nhánh ý tưởng mới',
      },
    ],
  },
];

export interface DeletedProjectEntry {
  project: ProjectItem;
  deletedAt: string; // ISO timestamp
}

interface WebWorkspaceState {
  tasks: WorkTask[];
  transactions: FinanceTransaction[];
  notes: QuickNoteItem[];
  projects: ProjectItem[];
  deletedProjects: DeletedProjectEntry[];
  sliceUpdatedAt: SliceUpdatedAt;
  addTask: (task: Omit<WorkTask, 'id'>) => void;
  updateTask: (id: string, patch: Partial<WorkTask>) => void;
  toggleTaskStatus: (id: string) => void;
  deleteTask: (id: string) => void;
  addTransaction: (tx: Omit<FinanceTransaction, 'id'>) => void;
  deleteTransaction: (id: string) => void;
  addQuickNote: (note: { title: string; content: string; folder?: QuickNoteItem['folder'] }) => QuickNoteItem;
  updateQuickNote: (id: string, patch: Partial<QuickNoteItem>) => void;
  deleteQuickNote: (id: string) => void;
  addProject: (title: string, description?: string) => ProjectItem;
  deleteProject: (id: string) => DeletedProjectEntry | null;
  restoreProject: (id: string) => ProjectItem | null;
  permanentlyDeleteProject: (id: string) => void;
  emptyProjectTrash: () => void;
  addMindmapBranch: (projectId: string, parentNodeId: string, title?: string, subtitle?: string) => void;
  updateMindmapNode: (projectId: string, nodeId: string, patch: { title?: string; subtitle?: string }) => void;
  deleteMindmapNode: (projectId: string, nodeId: string) => MindmapNode[];
  restoreMindmapNodes: (projectId: string, nodesToRestore: MindmapNode[]) => void;
  resetWebWorkspaceDemo: () => void;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function bumpSlice(
  prev: SliceUpdatedAt,
  slice: WorkspaceSliceKey,
): SliceUpdatedAt {
  return {
    ...prev,
    [slice]: nextTimestamp(prev[slice] ?? 0),
  };
}

export const useWebWorkspaceStore = create<WebWorkspaceState>()(
  persist(
    (set, get) => ({
      tasks: INITIAL_TASKS,
      transactions: INITIAL_TRANSACTIONS,
      notes: INITIAL_NOTES,
      projects: INITIAL_PROJECTS,
      deletedProjects: [],
      sliceUpdatedAt: { ...ZERO_SLICE_TIMESTAMPS },

      addTask: (task) =>
        set((state) => ({
          tasks: [{ ...task, id: makeUid('task') }, ...state.tasks],
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'tasks'),
        })),

      updateTask: (id, patch) =>
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'tasks'),
        })),

      toggleTaskStatus: (id) =>
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t;
            const nextStatus: TaskStatus =
              t.status === 'pending'
                ? 'in_progress'
                : t.status === 'in_progress'
                  ? 'done'
                  : 'pending';
            return { ...t, status: nextStatus };
          }),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'tasks'),
        })),

      deleteTask: (id) =>
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'tasks'),
        })),

      addTransaction: (tx) =>
        set((state) => ({
          transactions: [{ ...tx, id: makeUid('tx') }, ...state.transactions],
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'transactions'),
        })),

      deleteTransaction: (id) =>
        set((state) => ({
          transactions: state.transactions.filter((tx) => tx.id !== id),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'transactions'),
        })),

      addQuickNote: ({ title, content, folder = 'all' }) => {
        const created: QuickNoteItem = {
          id: makeUid('note'),
          title: title.trim() || 'Ghi chú nhanh',
          content,
          folder,
          pinned: false,
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          notes: [created, ...state.notes],
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'notes'),
        }));
        return created;
      },

      updateQuickNote: (id, patch) =>
        set((state) => ({
          notes: state.notes.map((n) =>
            n.id === id
              ? { ...n, ...patch, updatedAt: new Date().toISOString() }
              : n,
          ),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'notes'),
        })),

      deleteQuickNote: (id) =>
        set((state) => ({
          notes: state.notes.filter((n) => n.id !== id),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'notes'),
        })),

      addProject: (title, description = 'Bấm vào dự án để mở sơ đồ Mindmap chi tiết') => {
        const rootId = makeUid('root');
        const created: ProjectItem = {
          id: makeUid('proj'),
          title: title.trim(),
          description,
          nodes: [
            {
              id: rootId,
              parentId: null,
              title: title.trim(),
              subtitle: description,
            },
            {
              id: makeUid('node'),
              parentId: rootId,
              title: 'Nhánh mục tiêu 1',
              subtitle: 'Bấm vào để sửa nội dung hoặc bấm + để thêm nhánh con',
            },
            {
              id: makeUid('node'),
              parentId: rootId,
              title: 'Nhánh mục tiêu 2',
              subtitle: 'Phát triển ý tưởng chi tiết',
            },
          ],
        };
        set((state) => ({
          projects: [...state.projects, created],
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        }));
        return created;
      },

      deleteProject: (id) => {
        const target = get().projects.find((p) => p.id === id);
        if (!target) return null;
        const entry: DeletedProjectEntry = {
          project: target,
          deletedAt: new Date().toISOString(),
        };
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          deletedProjects: [
            entry,
            ...state.deletedProjects.filter((d) => d.project.id !== id),
          ].slice(0, MAX_TRASH_PROJECTS),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        }));
        return entry;
      },

      restoreProject: (id) => {
        const entry = get().deletedProjects.find((d) => d.project.id === id);
        if (!entry) return null;
        set((state) => {
          const exists = state.projects.some((p) => p.id === id);
          return {
            projects: exists ? state.projects : [...state.projects, entry.project],
            deletedProjects: state.deletedProjects.filter((d) => d.project.id !== id),
            sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
          };
        });
        return entry.project;
      },

      permanentlyDeleteProject: (id) =>
        set((state) => ({
          deletedProjects: state.deletedProjects.filter((d) => d.project.id !== id),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        })),

      emptyProjectTrash: () =>
        set((state) => ({
          deletedProjects: [],
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        })),

      addMindmapBranch: (projectId, parentNodeId, title = 'Nhánh mới', subtitle = 'Bấm để chỉnh sửa chi tiết') =>
        set((state) => ({
          projects: state.projects.map((p) => {
            if (p.id !== projectId) return p;
            return {
              ...p,
              nodes: [
                ...p.nodes,
                {
                  id: makeUid('node'),
                  parentId: parentNodeId,
                  title,
                  subtitle,
                },
              ],
            };
          }),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        })),

      updateMindmapNode: (projectId, nodeId, patch) =>
        set((state) => ({
          projects: state.projects.map((p) => {
            if (p.id !== projectId) return p;
            const nextNodes = p.nodes.map((n) =>
              n.id === nodeId ? { ...n, ...patch } : n,
            );
            const rootNode = nextNodes.find((n) => n.parentId === null);
            return {
              ...p,
              title: rootNode && rootNode.id === nodeId && patch.title ? patch.title : p.title,
              description:
                rootNode && rootNode.id === nodeId && patch.subtitle !== undefined
                  ? patch.subtitle
                  : p.description,
              nodes: nextNodes,
            };
          }),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        })),

      deleteMindmapNode: (projectId, nodeId) => {
        const project = get().projects.find((p) => p.id === projectId);
        if (!project) return [];

        const targetNode = project.nodes.find((n) => n.id === nodeId);
        if (!targetNode || targetNode.parentId === null) return [];

        // Recursively collect nodeId and all its descendants
        const toDelete = new Set<string>([nodeId]);
        let added = true;
        while (added) {
          added = false;
          for (const n of project.nodes) {
            if (n.parentId && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
              toDelete.add(n.id);
              added = true;
            }
          }
        }

        const removedNodes = project.nodes.filter(
          (n) => toDelete.has(n.id) && n.parentId !== null,
        );
        if (removedNodes.length === 0) return [];

        set((state) => ({
          projects: state.projects.map((p) => {
            if (p.id !== projectId) return p;
            return {
              ...p,
              nodes: p.nodes.filter((n) => !toDelete.has(n.id) || n.parentId === null),
            };
          }),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        }));

        return removedNodes;
      },

      restoreMindmapNodes: (projectId, nodesToRestore) => {
        if (nodesToRestore.length === 0) return;
        set((state) => ({
          projects: state.projects.map((p) => {
            if (p.id !== projectId) return p;
            const existingIds = new Set(p.nodes.map((n) => n.id));
            const uniqueNewNodes = nodesToRestore.filter((n) => !existingIds.has(n.id));
            if (uniqueNewNodes.length === 0) return p;
            return {
              ...p,
              nodes: [...p.nodes, ...uniqueNewNodes],
            };
          }),
          sliceUpdatedAt: bumpSlice(state.sliceUpdatedAt, 'projects'),
        }));
      },

      resetWebWorkspaceDemo: () =>
        set((state) => ({
          tasks: INITIAL_TASKS,
          transactions: INITIAL_TRANSACTIONS,
          notes: INITIAL_NOTES,
          projects: INITIAL_PROJECTS,
          deletedProjects: [],
          sliceUpdatedAt: {
            tasks: nextTimestamp(state.sliceUpdatedAt.tasks),
            transactions: nextTimestamp(state.sliceUpdatedAt.transactions),
            notes: nextTimestamp(state.sliceUpdatedAt.notes),
            projects: nextTimestamp(state.sliceUpdatedAt.projects),
          },
        })),
    }),
    {
      name: WEB_WORKSPACE_STORAGE_KEY,
      storage: createJSONStorage(() => browserLocalStorage),
      partialize: (state) => ({
        tasks: state.tasks,
        transactions: state.transactions,
        notes: state.notes,
        projects: state.projects,
        deletedProjects: state.deletedProjects,
        sliceUpdatedAt: state.sliceUpdatedAt,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<WebWorkspaceState>;
        return {
          ...currentState,
          ...persisted,
          deletedProjects: Array.isArray(persisted.deletedProjects)
            ? persisted.deletedProjects
            : currentState.deletedProjects,
          sliceUpdatedAt: {
            ...ZERO_SLICE_TIMESTAMPS,
            ...(persisted.sliceUpdatedAt ?? {}),
          },
        };
      },
    },
  ),
);

/**
 * Rehydrates the store if another browser tab updated localStorage since the
 * last read/write in this tab.
 */
export function syncWebWorkspaceFromStorage(): boolean {
  const currentRaw = readRawStorage(WEB_WORKSPACE_STORAGE_KEY);
  if (currentRaw === null || currentRaw === lastSyncedStorageRaw) {
    return false;
  }
  lastSyncedStorageRaw = currentRaw;
  void useWebWorkspaceStore.persist.rehydrate();
  return true;
}

scheduleRehydrateFromStorage = () => {
  queueMicrotask(() => {
    void useWebWorkspaceStore.persist.rehydrate();
  });
};

// Cross-tab synchronization on Web: keeps every open browser tab in sync and
// guarantees a background/older tab updates before the user interacts with it.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const globalKey = '__noteinWebWorkspaceSyncCleanup__';
  const win = window as unknown as Record<string, (() => void) | undefined>;
  if (typeof win[globalKey] === 'function') {
    win[globalKey]?.();
  }

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key === WEB_WORKSPACE_STORAGE_KEY || event.key === null) {
      syncWebWorkspaceFromStorage();
    }
  };

  const handleWindowFocus = () => {
    syncWebWorkspaceFromStorage();
  };

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      syncWebWorkspaceFromStorage();
    }
  };

  window.addEventListener('storage', handleStorageEvent);
  window.addEventListener('focus', handleWindowFocus);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  win[globalKey] = () => {
    window.removeEventListener('storage', handleStorageEvent);
    window.removeEventListener('focus', handleWindowFocus);
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}
