import {
  mergePersistedWorkspaceRaw,
  syncWebWorkspaceFromStorage,
  useWebWorkspaceStore,
  WEB_WORKSPACE_STORAGE_KEY,
} from './webWorkspaceStore';

function createMockLocalStorage() {
  const backing = new Map<string, string>();
  return {
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => {
      backing.set(key, value);
    },
    removeItem: (key: string) => {
      backing.delete(key);
    },
    clear: () => {
      backing.clear();
    },
    backing,
  };
}

describe('webWorkspaceStore persistence, cross-tab safety & trash/undo', () => {
  const originalWindow = (globalThis as unknown as { window?: unknown }).window;

  beforeEach(() => {
    const mockStorage = createMockLocalStorage();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: mockStorage,
    };
    useWebWorkspaceStore.getState().resetWebWorkspaceDemo();
  });

  afterAll(() => {
    (globalThis as unknown as { window?: unknown }).window = originalWindow;
  });

  describe('mergePersistedWorkspaceRaw (multi-tab stale-overwrite protection)', () => {
    it('preserves newer projects from Tab B when stale Tab A writes a task update', () => {
      const tabBStorageRaw = JSON.stringify({
        state: {
          tasks: [{ id: 'task-1', title: 'Old task' }],
          transactions: [],
          notes: [],
          projects: [
            { id: 'proj-1', title: 'Web / App NoteIn', description: '', nodes: [] },
            {
              id: 'proj-embedded',
              title: 'Công Nghệ Phần Mềm Nhúng',
              description: 'Mindmap môn học',
              nodes: [{ id: 'root-e', parentId: null, title: 'CNPM Nhúng', subtitle: '' }],
            },
          ],
          deletedProjects: [],
          sliceUpdatedAt: {
            tasks: 1000,
            transactions: 1000,
            notes: 1000,
            projects: 5000, // Newer!
          },
        },
        version: 0,
      });

      const staleTabAIncomingRaw = JSON.stringify({
        state: {
          tasks: [
            { id: 'task-1', title: 'Old task' },
            { id: 'task-2', title: 'New task added in Tab A' },
          ],
          transactions: [],
          notes: [],
          projects: [
            { id: 'proj-1', title: 'Web / App NoteIn', description: '', nodes: [] },
          ],
          deletedProjects: [],
          sliceUpdatedAt: {
            tasks: 6000, // Tab A updated tasks later
            transactions: 1000,
            notes: 1000,
            projects: 2000, // Stale projects snapshot in Tab A!
          },
        },
        version: 0,
      });

      const { mergedRaw, adoptedFromStorage } = mergePersistedWorkspaceRaw(
        tabBStorageRaw,
        staleTabAIncomingRaw,
      );

      expect(adoptedFromStorage).toBe(true);
      const parsed = JSON.parse(mergedRaw);
      expect(parsed.state.tasks).toHaveLength(2);
      expect(parsed.state.projects).toHaveLength(2);
      expect(
        parsed.state.projects.some(
          (p: { id: string }) => p.id === 'proj-embedded',
        ),
      ).toBe(true);
      expect(parsed.state.sliceUpdatedAt.tasks).toBe(6000);
      expect(parsed.state.sliceUpdatedAt.projects).toBe(5000);
    });

    it('preserves newer deletedProjects alongside newer projects from storage', () => {
      const existingRaw = JSON.stringify({
        state: {
          tasks: [],
          transactions: [],
          notes: [],
          projects: [{ id: 'proj-1', title: 'Keep', description: '', nodes: [] }],
          deletedProjects: [
            {
              project: { id: 'proj-trash', title: 'Trashed', description: '', nodes: [] },
              deletedAt: '2026-11-30T10:00:00.000Z',
            },
          ],
          sliceUpdatedAt: { tasks: 10, transactions: 10, notes: 10, projects: 9000 },
        },
        version: 0,
      });

      const incomingRaw = JSON.stringify({
        state: {
          tasks: [],
          transactions: [],
          notes: [{ id: 'n-1', title: 'Quick note' }],
          projects: [{ id: 'proj-1', title: 'Keep', description: '', nodes: [] }],
          deletedProjects: [],
          sliceUpdatedAt: { tasks: 10, transactions: 10, notes: 9500, projects: 100 },
        },
        version: 0,
      });

      const { mergedRaw, adoptedFromStorage } = mergePersistedWorkspaceRaw(
        existingRaw,
        incomingRaw,
      );

      expect(adoptedFromStorage).toBe(true);
      const parsed = JSON.parse(mergedRaw);
      expect(parsed.state.notes).toHaveLength(1);
      expect(parsed.state.deletedProjects).toHaveLength(1);
      expect(parsed.state.deletedProjects[0].project.id).toBe('proj-trash');
    });

    it('handles legacy payloads without sliceUpdatedAt safely', () => {
      const legacyRaw = JSON.stringify({
        state: {
          tasks: [],
          transactions: [],
          notes: [],
          projects: [{ id: 'legacy-1', title: 'Legacy', description: '', nodes: [] }],
        },
        version: 0,
      });

      const incomingRaw = JSON.stringify({
        state: {
          tasks: [],
          transactions: [],
          notes: [],
          projects: [
            { id: 'legacy-1', title: 'Legacy', description: '', nodes: [] },
            { id: 'new-1', title: 'New Project', description: '', nodes: [] },
          ],
          deletedProjects: [],
          sliceUpdatedAt: { tasks: 0, transactions: 0, notes: 0, projects: 12345 },
        },
        version: 0,
      });

      const { mergedRaw, adoptedFromStorage } = mergePersistedWorkspaceRaw(
        legacyRaw,
        incomingRaw,
      );

      expect(adoptedFromStorage).toBe(false);
      expect(JSON.parse(mergedRaw).state.projects).toHaveLength(2);
    });
  });

  describe('project soft-delete trash & restore', () => {
    it('moves deleted project into trash and restores it intact with all mindmap branches', () => {
      const store = useWebWorkspaceStore.getState();
      const created = store.addProject('Công Nghệ Phần Mềm Nhúng');
      const rootNode = created.nodes.find((n) => n.parentId === null)!;
      store.addMindmapBranch(created.id, rootNode.id, 'RTOS & FreeRTOS', 'Task scheduling');

      const beforeDelete = useWebWorkspaceStore
        .getState()
        .projects.find((p) => p.id === created.id)!;
      expect(beforeDelete.nodes).toHaveLength(4);

      const deletedEntry = useWebWorkspaceStore.getState().deleteProject(created.id);
      expect(deletedEntry).not.toBeNull();
      expect(
        useWebWorkspaceStore.getState().projects.some((p) => p.id === created.id),
      ).toBe(false);
      expect(useWebWorkspaceStore.getState().deletedProjects).toHaveLength(1);
      expect(useWebWorkspaceStore.getState().deletedProjects[0].project.nodes).toHaveLength(4);

      const restored = useWebWorkspaceStore.getState().restoreProject(created.id);
      expect(restored?.id).toBe(created.id);
      expect(useWebWorkspaceStore.getState().deletedProjects).toHaveLength(0);

      const afterRestore = useWebWorkspaceStore
        .getState()
        .projects.find((p) => p.id === created.id);
      expect(afterRestore?.nodes).toHaveLength(4);
      expect(
        afterRestore?.nodes.some((n) => n.title === 'RTOS & FreeRTOS'),
      ).toBe(true);
    });

    it('permanently deletes a single project or empties trash', () => {
      const p1 = useWebWorkspaceStore.getState().addProject('Temp A');
      const p2 = useWebWorkspaceStore.getState().addProject('Temp B');

      useWebWorkspaceStore.getState().deleteProject(p1.id);
      useWebWorkspaceStore.getState().deleteProject(p2.id);
      expect(useWebWorkspaceStore.getState().deletedProjects).toHaveLength(2);

      useWebWorkspaceStore.getState().permanentlyDeleteProject(p1.id);
      expect(useWebWorkspaceStore.getState().deletedProjects).toHaveLength(1);
      expect(useWebWorkspaceStore.getState().deletedProjects[0].project.id).toBe(p2.id);

      useWebWorkspaceStore.getState().emptyProjectTrash();
      expect(useWebWorkspaceStore.getState().deletedProjects).toHaveLength(0);
    });
  });

  describe('mindmap branch delete & undo restore', () => {
    it('deletes a branch with descendants and restores the full subtree on undo without duplicates', () => {
      const proj = useWebWorkspaceStore.getState().addProject('Embedded Systems');
      const parentBranch = proj.nodes.find((n) => n.parentId !== null)!;
      useWebWorkspaceStore
        .getState()
        .addMindmapBranch(proj.id, parentBranch.id, 'Child A', 'Detail A');

      const childA = useWebWorkspaceStore
        .getState()
        .projects.find((p) => p.id === proj.id)!
        .nodes.find((n) => n.title === 'Child A')!;
      useWebWorkspaceStore
        .getState()
        .addMindmapBranch(proj.id, childA.id, 'Grandchild B', 'Detail B');

      const countBefore = useWebWorkspaceStore
        .getState()
        .projects.find((p) => p.id === proj.id)!.nodes.length;

      const removed = useWebWorkspaceStore
        .getState()
        .deleteMindmapNode(proj.id, parentBranch.id);
      expect(removed).toHaveLength(3); // parentBranch + Child A + Grandchild B
      expect(
        useWebWorkspaceStore
          .getState()
          .projects.find((p) => p.id === proj.id)!.nodes.length,
      ).toBe(countBefore - 3);

      // Restore (Undo)
      useWebWorkspaceStore.getState().restoreMindmapNodes(proj.id, removed);
      // Calling twice must not duplicate nodes
      useWebWorkspaceStore.getState().restoreMindmapNodes(proj.id, removed);

      const restoredNodes = useWebWorkspaceStore
        .getState()
        .projects.find((p) => p.id === proj.id)!.nodes;
      expect(restoredNodes).toHaveLength(countBefore);
      expect(restoredNodes.some((n) => n.title === 'Grandchild B')).toBe(true);
    });

    it('never deletes the root mindmap node', () => {
      const proj = useWebWorkspaceStore.getState().addProject('Root Protected');
      const root = proj.nodes.find((n) => n.parentId === null)!;
      const removed = useWebWorkspaceStore
        .getState()
        .deleteMindmapNode(proj.id, root.id);
      expect(removed).toHaveLength(0);
      expect(
        useWebWorkspaceStore
          .getState()
          .projects.find((p) => p.id === proj.id)!
          .nodes.some((n) => n.id === root.id),
      ).toBe(true);
    });
  });

  describe('cross-tab syncWebWorkspaceFromStorage', () => {
    it('rehydrates store when another tab writes a new project to localStorage', async () => {
      const currentRaw = window.localStorage.getItem(WEB_WORKSPACE_STORAGE_KEY)!;
      const parsed = JSON.parse(currentRaw);
      parsed.state.projects.push({
        id: 'proj-from-tab-2',
        title: 'Công Nghệ Phần Mềm Nhúng',
        description: 'Created in another tab',
        nodes: [
          {
            id: 'root-tab-2',
            parentId: null,
            title: 'Công Nghệ Phần Mềm Nhúng',
            subtitle: 'Created in another tab',
          },
        ],
      });
      parsed.state.sliceUpdatedAt.projects = Date.now() + 10000;
      window.localStorage.setItem(WEB_WORKSPACE_STORAGE_KEY, JSON.stringify(parsed));

      const synced = syncWebWorkspaceFromStorage();
      expect(synced).toBe(true);
      await Promise.resolve();

      expect(
        useWebWorkspaceStore
          .getState()
          .projects.some((p) => p.id === 'proj-from-tab-2'),
      ).toBe(true);
    });
  });
});
