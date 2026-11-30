import { format } from 'date-fns';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useScheduleStore } from '../../store/scheduleStore';
import {
  type MindmapNode,
  type ProjectItem,
  useWebWorkspaceStore,
} from '../../store/webWorkspaceStore';

interface WebProjectTabProps {
  initialProjectId?: string | null;
}

type UndoAction =
  | {
      kind: 'project';
      projectId: string;
      title: string;
      branchCount: number;
    }
  | {
      kind: 'mindmap-nodes';
      projectId: string;
      title: string;
      nodes: MindmapNode[];
    };

function countSubtreeNodes(nodes: MindmapNode[], rootNodeId: string): number {
  const seen = new Set<string>([rootNodeId]);
  let added = true;
  while (added) {
    added = false;
    for (const node of nodes) {
      if (node.parentId && seen.has(node.parentId) && !seen.has(node.id)) {
        seen.add(node.id);
        added = true;
      }
    }
  }
  return seen.size;
}

export function WebProjectTab({ initialProjectId = null }: WebProjectTabProps) {
  const { language, theme } = useScheduleStore();
  const {
    projects,
    deletedProjects,
    sliceUpdatedAt,
    addProject,
    deleteProject,
    restoreProject,
    permanentlyDeleteProject,
    emptyProjectTrash,
    addMindmapBranch,
    updateMindmapNode,
    deleteMindmapNode,
    restoreMindmapNodes,
  } = useWebWorkspaceStore();

  const isDark = theme === 'dark';
  const isVi = language === 'vi';

  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    initialProjectId,
  );
  const [prevInitialProjectId, setPrevInitialProjectId] = useState<string | null>(
    initialProjectId,
  );
  if (initialProjectId !== prevInitialProjectId) {
    setPrevInitialProjectId(initialProjectId);
    if (initialProjectId) {
      setActiveProjectId(initialProjectId);
    }
  }
  const [newProjectInput, setNewProjectInput] = useState('');
  const [zoomPct, setZoomPct] = useState<number>(100);

  // Node edit modal state
  const [editingNode, setEditingNode] = useState<MindmapNode | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [confirmDeleteNode, setConfirmDeleteNode] = useState(false);

  // Project delete confirmation & trash modal state
  const [pendingDeleteProject, setPendingDeleteProject] =
    useState<ProjectItem | null>(null);
  const [trashModalOpen, setTrashModalOpen] = useState(false);
  const [confirmPermanentId, setConfirmPermanentId] = useState<string | null>(
    null,
  );
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  // Undo toast banner state (auto-dismiss after 8s)
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);

  useEffect(() => {
    if (!undoAction) return;
    const timer = setTimeout(() => {
      setUndoAction(null);
    }, 8000);
    return () => clearTimeout(timer);
  }, [undoAction]);

  const activeProject: ProjectItem | undefined = projects.find(
    (p) => p.id === activeProjectId,
  );

  const savedTimeLabel =
    sliceUpdatedAt.projects > 0
      ? format(new Date(sliceUpdatedAt.projects), 'HH:mm')
      : null;

  const handleCreateProjectFromOrbit = () => {
    const title = newProjectInput.trim();
    if (!title) return;
    addProject(title);
    setNewProjectInput('');
  };

  const handleConfirmDeleteProject = () => {
    if (!pendingDeleteProject) return;
    const target = pendingDeleteProject;
    const entry = deleteProject(target.id);
    setPendingDeleteProject(null);
    if (activeProjectId === target.id) {
      setActiveProjectId(null);
    }
    if (entry) {
      setUndoAction({
        kind: 'project',
        projectId: entry.project.id,
        title: entry.project.title,
        branchCount: Math.max(0, entry.project.nodes.length - 1),
      });
    }
  };

  const handleUndo = () => {
    if (!undoAction) return;
    if (undoAction.kind === 'project') {
      restoreProject(undoAction.projectId);
    } else {
      restoreMindmapNodes(undoAction.projectId, undoAction.nodes);
    }
    setUndoAction(null);
  };

  const openEditNodeModal = (node: MindmapNode) => {
    setEditingNode(node);
    setEditTitle(node.title);
    setEditSubtitle(node.subtitle);
    setConfirmDeleteNode(false);
  };

  const closeEditNodeModal = () => {
    setEditingNode(null);
    setConfirmDeleteNode(false);
  };

  const handleSaveNodeEdit = () => {
    if (!activeProject || !editingNode) return;
    updateMindmapNode(activeProject.id, editingNode.id, {
      title: editTitle.trim() || (isVi ? 'Nhánh chưa đặt tên' : 'Untitled branch'),
      subtitle: editSubtitle.trim(),
    });
    closeEditNodeModal();
  };

  const handleDeleteNode = () => {
    if (!activeProject || !editingNode || editingNode.parentId === null) return;
    if (!confirmDeleteNode) {
      setConfirmDeleteNode(true);
      return;
    }
    const targetTitle = editingNode.title;
    const removedNodes = deleteMindmapNode(activeProject.id, editingNode.id);
    closeEditNodeModal();
    if (removedNodes.length > 0) {
      setUndoAction({
        kind: 'mindmap-nodes',
        projectId: activeProject.id,
        title: targetTitle,
        nodes: removedNodes,
      });
    }
  };

  const renderUndoToast = () => {
    if (!undoAction) return null;
    const message =
      undoAction.kind === 'project'
        ? isVi
          ? `Đã chuyển "${undoAction.title}" vào thùng rác`
          : `Moved "${undoAction.title}" to Trash`
        : isVi
          ? undoAction.nodes.length > 1
            ? `Đã xóa nhánh "${undoAction.title}" (+${undoAction.nodes.length - 1} nhánh con)`
            : `Đã xóa nhánh "${undoAction.title}"`
          : undoAction.nodes.length > 1
            ? `Deleted "${undoAction.title}" (+${undoAction.nodes.length - 1} sub-branches)`
            : `Deleted branch "${undoAction.title}"`;

    return (
      <View style={styles.undoToastWrap}>
        <View style={[styles.undoToastPill, isDark && styles.undoToastPillDark]}>
          <Text style={styles.undoToastText} numberOfLines={1}>
            {message}
          </Text>
          <Pressable onPress={handleUndo} style={styles.undoToastBtn}>
            <Text style={styles.undoToastBtnText}>
              {isVi ? 'Hoàn tác' : 'Undo'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setUndoAction(null)}
            style={styles.undoToastCloseBtn}
          >
            <Text style={styles.undoToastCloseText}>✕</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  // Recursive Mindmap Tree Renderer matching Screenshot 3
  const renderMindmapSubtree = (
    project: ProjectItem,
    node: MindmapNode,
    depth: number,
  ): React.ReactNode => {
    const children = project.nodes.filter((n) => n.parentId === node.id);
    const isRoot = node.parentId === null;

    return (
      <View key={node.id} style={styles.subtreeRow}>
        {/* Node Card */}
        <Pressable
          onPress={() => openEditNodeModal(node)}
          style={[
            styles.mindNodeCard,
            isRoot ? styles.mindNodeRoot : isDark ? styles.mindNodeDark : styles.mindNodeBranch,
          ]}
        >
          <View style={styles.mindNodeHeader}>
            <Text
              style={[
                styles.mindNodeTitle,
                isRoot ? styles.mindNodeTitleRoot : isDark && styles.textDark,
              ]}
              numberOfLines={2}
            >
              {node.title}
            </Text>

            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                addMindmapBranch(
                  project.id,
                  node.id,
                  isVi ? 'Nhánh mới' : 'New branch',
                  isVi ? 'Bấm để ghi chi tiết' : 'Click to edit details',
                );
              }}
              style={[styles.addBranchPlusBtn, isRoot && styles.addBranchPlusBtnRoot]}
            >
              <Text
                style={[
                  styles.addBranchPlusText,
                  isRoot && styles.addBranchPlusTextRoot,
                ]}
              >
                +
              </Text>
            </Pressable>
          </View>

          {node.subtitle ? (
            <Text
              style={[
                styles.mindNodeSub,
                isRoot ? styles.mindNodeSubRoot : isDark && styles.subTextDark,
              ]}
              numberOfLines={3}
            >
              {node.subtitle}
            </Text>
          ) : null}
        </Pressable>

        {/* Connector & Children Column */}
        {children.length > 0 && (
          <View style={styles.childrenBranchArea}>
            {/* Outgoing stem from parent */}
            <View style={styles.stemOut} />

            {/* Vertical spine & child rows */}
            <View style={styles.childrenColumn}>
              {children.map((child, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === children.length - 1;
                const isOnly = children.length === 1;

                return (
                  <View key={child.id} style={styles.childBranchWrapper}>
                    {/* Left vertical connector spine segment + horizontal arm */}
                    <View style={styles.connectorBox}>
                      {!isOnly && (
                        <>
                          <View
                            style={[
                              styles.spineTop,
                              isFirst && styles.spineHidden,
                            ]}
                          />
                          <View
                            style={[
                              styles.spineBottom,
                              isLast && styles.spineHidden,
                            ]}
                          />
                        </>
                      )}
                      <View style={styles.armIn} />
                    </View>

                    {/* Recursive Child Subtree */}
                    {renderMindmapSubtree(project, child, depth + 1)}
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  };

  // ============================================================================
  // VIEW 2: INTERACTIVE MINDMAP VIEW (Screenshot 3)
  // ============================================================================
  if (activeProject) {
    const rootNode =
      activeProject.nodes.find((n) => n.parentId === null) ??
      activeProject.nodes[0];
    const editingSubtreeCount = editingNode
      ? countSubtreeNodes(activeProject.nodes, editingNode.id)
      : 0;

    return (
      <View style={styles.root}>
        {/* Top Mindmap Header Bar */}
        <View style={styles.mindmapHeader}>
          <View style={styles.mindmapTitleGroup}>
            <Pressable
              onPress={() => setActiveProjectId(null)}
              style={[styles.backOrbitBtn, isDark && styles.cardDark]}
            >
              <Text style={[styles.backOrbitText, isDark && styles.textDark]}>
                ← {isVi ? 'Quỹ đạo' : 'Orbit'}
              </Text>
            </Pressable>
            <Text style={[styles.mindmapProjectTitle, isDark && styles.textDark]}>
              {activeProject.title}
            </Text>
          </View>

          <View style={styles.topRightActions}>
            {savedTimeLabel && (
              <View style={[styles.savedBadge, isDark && styles.savedBadgeDark]}>
                <View style={styles.savedDot} />
                <Text style={[styles.savedBadgeText, isDark && styles.subTextDark]}>
                  {isVi
                    ? `Đã lưu cục bộ • ${savedTimeLabel}`
                    : `Saved locally • ${savedTimeLabel}`}
                </Text>
              </View>
            )}

            {/* Zoom Controls Pill (- 100% +) */}
            <View style={[styles.zoomPill, isDark && styles.cardDark]}>
              <Pressable
                onPress={() => setZoomPct((z) => Math.max(60, z - 10))}
                style={styles.zoomBtn}
              >
                <Text style={[styles.zoomBtnText, isDark && styles.textDark]}>−</Text>
              </Pressable>
              <Text style={[styles.zoomPctText, isDark && styles.textDark]}>
                {zoomPct}%
              </Text>
              <Pressable
                onPress={() => setZoomPct((z) => Math.min(140, z + 10))}
                style={styles.zoomBtn}
              >
                <Text style={[styles.zoomBtnText, isDark && styles.textDark]}>+</Text>
              </Pressable>
              <Pressable onPress={() => setZoomPct(100)} style={styles.zoomBtn}>
                <Text style={[styles.zoomBtnText, isDark && styles.textDark]}>⤢</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <Text style={[styles.mindmapHint, isDark && styles.subTextDark]}>
          {isVi
            ? '💡 Bấm dấu (+) trên bất kỳ thẻ nào để thêm nhánh con mới. Bấm vào thẻ để chỉnh sửa nội dung.'
            : '💡 Click (+) on any node to add a child branch. Click any node card to edit its text.'}
        </Text>

        {/* Scrollable 2D Canvas for Mindmap */}
        <ScrollView
          horizontal
          style={styles.mindmapCanvasScroll}
          contentContainerStyle={styles.mindmapHorizontalContent}
          showsHorizontalScrollIndicator
        >
          <ScrollView
            contentContainerStyle={styles.mindmapVerticalContent}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                transform: [{ scale: zoomPct / 100 }],
              }}
            >
              {rootNode ? renderMindmapSubtree(activeProject, rootNode, 0) : null}
            </View>
          </ScrollView>
        </ScrollView>

        {renderUndoToast()}

        {/* Edit Mindmap Node Modal */}
        <Modal
          visible={Boolean(editingNode)}
          transparent
          animationType="fade"
          onRequestClose={closeEditNodeModal}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, isDark && styles.cardDark]}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>
                {isVi ? 'Chỉnh sửa nhánh Mindmap' : 'Edit Mindmap Branch'}
              </Text>

              <Text style={[styles.fieldLabel, isDark && styles.subTextDark]}>
                {isVi ? 'TIÊU ĐỀ NHÁNH' : 'BRANCH TITLE'}
              </Text>
              <TextInput
                value={editTitle}
                onChangeText={setEditTitle}
                placeholder={isVi ? 'Nhập tên nhánh...' : 'Branch title...'}
                placeholderTextColor="#9ca3af"
                style={[styles.modalInput, isDark && styles.inputDark]}
              />

              <Text style={[styles.fieldLabel, isDark && styles.subTextDark]}>
                {isVi ? 'GHI CHÚ / MÔ TẢ CHI TIẾT' : 'SUBTITLE / NOTES'}
              </Text>
              <TextInput
                value={editSubtitle}
                onChangeText={setEditSubtitle}
                placeholder={isVi ? 'Mô tả nội dung của nhánh này...' : 'Branch description...'}
                placeholderTextColor="#9ca3af"
                multiline
                style={[
                  styles.modalInput,
                  { minHeight: 80, textAlignVertical: 'top' },
                  isDark && styles.inputDark,
                ]}
              />

              {confirmDeleteNode && editingNode?.parentId !== null && (
                <View style={styles.confirmWarningBox}>
                  <Text style={styles.confirmWarningText}>
                    {isVi
                      ? editingSubtreeCount > 1
                        ? `Bấm lại để xóa nhánh này cùng ${editingSubtreeCount - 1} nhánh con (có thể Hoàn tác ngay sau đó).`
                        : 'Bấm lại để xác nhận xóa nhánh này (có thể Hoàn tác ngay sau đó).'
                      : editingSubtreeCount > 1
                        ? `Click again to delete this branch and ${editingSubtreeCount - 1} sub-branches (Undo available).`
                        : 'Click again to confirm deleting this branch (Undo available).'}
                  </Text>
                </View>
              )}

              <View style={styles.modalActionsRow}>
                {editingNode?.parentId !== null && (
                  <Pressable
                    onPress={handleDeleteNode}
                    style={[
                      styles.deleteNodeBtn,
                      confirmDeleteNode && styles.deleteNodeBtnConfirm,
                    ]}
                  >
                    <Text
                      style={[
                        styles.deleteNodeText,
                        confirmDeleteNode && styles.deleteNodeTextConfirm,
                      ]}
                    >
                      {confirmDeleteNode
                        ? isVi
                          ? 'Xác nhận xóa?'
                          : 'Confirm delete?'
                        : `🗑 ${isVi ? 'Xóa nhánh' : 'Delete'}`}
                    </Text>
                  </Pressable>
                )}
                <View style={{ flex: 1 }} />
                <Pressable
                  onPress={closeEditNodeModal}
                  style={styles.cancelModalBtn}
                >
                  <Text style={styles.cancelModalText}>
                    {isVi ? 'Hủy' : 'Cancel'}
                  </Text>
                </Pressable>
                <Pressable onPress={handleSaveNodeEdit} style={styles.saveModalBtn}>
                  <Text style={styles.saveModalText}>
                    {isVi ? 'Lưu thay đổi' : 'Save'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // ============================================================================
  // VIEW 1: ORBIT OVERVIEW (Screenshot 2)
  // ============================================================================
  const orbitRadiusX = 240;
  const orbitRadiusY = 185;
  const centerX = 340;
  const centerY = 235;

  return (
    <View style={styles.root}>
      {/* Top Header */}
      <View style={styles.orbitTopBar}>
        <Text style={[styles.pageTitle, isDark && styles.textDark]}>Project</Text>
        <View style={styles.topRightActions}>
          {savedTimeLabel && (
            <View style={[styles.savedBadge, isDark && styles.savedBadgeDark]}>
              <View style={styles.savedDot} />
              <Text style={[styles.savedBadgeText, isDark && styles.subTextDark]}>
                {isVi
                  ? `Đã lưu cục bộ • ${savedTimeLabel}`
                  : `Saved locally • ${savedTimeLabel}`}
              </Text>
            </View>
          )}
          <Pressable
            onPress={() => {
              setConfirmPermanentId(null);
              setConfirmEmptyTrash(false);
              setTrashModalOpen(true);
            }}
            style={[
              styles.trashPillBtn,
              isDark && styles.cardDark,
              deletedProjects.length > 0 && styles.trashPillBtnHasItems,
            ]}
          >
            <Text
              style={[
                styles.trashPillText,
                isDark && styles.textDark,
                deletedProjects.length > 0 && styles.trashPillTextHasItems,
              ]}
            >
              {isVi
                ? `Thùng rác (${deletedProjects.length})`
                : `Trash (${deletedProjects.length})`}
            </Text>
          </Pressable>
          <Text style={[styles.projectCountText, isDark && styles.subTextDark]}>
            {projects.length} PROJECTS
          </Text>
        </View>
      </View>

      {/* Center Solar System Orbit Area */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.orbitScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.orbitStage}>
          {/* Outer Orbit Ring */}
          <View style={[styles.orbitRingOuter, isDark && styles.orbitRingDark]} />
          <View style={[styles.orbitRingInner, isDark && styles.orbitRingDark]} />

          {/* Glowing Center Core (Black sphere with golden core matching Screenshot 2) */}
          <View style={styles.coreHalo}>
            <View style={styles.coreSphere}>
              <View style={styles.coreOrbitLine} />
              <View style={styles.coreGoldSun} />
            </View>
          </View>

          {/* Project Cards positioned around the Orbit */}
          {projects.map((proj, index) => {
            const total = Math.max(projects.length, 1);
            const angle = (index / total) * 2 * Math.PI - Math.PI / 2;
            const left = centerX + Math.cos(angle) * orbitRadiusX - 105;
            const top = centerY + Math.sin(angle) * orbitRadiusY - 58;
            const branchCount = Math.max(0, proj.nodes.length - 1);

            return (
              <Pressable
                key={proj.id}
                onPress={() => setActiveProjectId(proj.id)}
                style={[
                  styles.orbitProjectCard,
                  isDark && styles.cardDark,
                  { left, top },
                ]}
              >
                <View style={styles.orbitCardHeader}>
                  <Text
                    style={[styles.orbitCardTitle, isDark && styles.textDark]}
                    numberOfLines={2}
                  >
                    {proj.title}
                  </Text>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation?.();
                      setPendingDeleteProject(proj);
                    }}
                    style={styles.orbitDeleteBtn}
                  >
                    <Text style={styles.orbitDeleteText}>✕</Text>
                  </Pressable>
                </View>

                <Text
                  style={[styles.orbitCardDesc, isDark && styles.subTextDark]}
                  numberOfLines={2}
                >
                  {proj.description}
                </Text>

                <Text style={styles.orbitBranchCount}>
                  {branchCount} {isVi ? 'nhánh' : 'branches'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {renderUndoToast()}

      {/* Bottom Floating Input Pill ("Một project đang nghĩ tới..." + ↑) */}
      <View style={styles.bottomInputWrap}>
        <View style={[styles.bottomInputPill, isDark && styles.cardDark]}>
          <TextInput
            value={newProjectInput}
            onChangeText={setNewProjectInput}
            onSubmitEditing={handleCreateProjectFromOrbit}
            placeholder={
              isVi
                ? 'Một project đang nghĩ tới...'
                : 'A project you are thinking about...'
            }
            placeholderTextColor="#9ca3af"
            style={[styles.bottomTextInput, isDark && styles.textDark]}
          />
          <Pressable
            onPress={handleCreateProjectFromOrbit}
            style={styles.bottomSendCircle}
          >
            <Text style={styles.bottomSendArrow}>↑</Text>
          </Pressable>
        </View>
      </View>

      {/* Confirm Delete Project Modal */}
      <Modal
        visible={Boolean(pendingDeleteProject)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDeleteProject(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, isDark && styles.cardDark]}>
            <Text style={[styles.modalTitle, isDark && styles.textDark]}>
              {isVi ? 'Chuyển dự án vào thùng rác?' : 'Move project to Trash?'}
            </Text>
            <Text style={[styles.confirmDescText, isDark && styles.subTextDark]}>
              {pendingDeleteProject
                ? isVi
                  ? `Dự án "${pendingDeleteProject.title}" (${Math.max(0, pendingDeleteProject.nodes.length - 1)} nhánh Mindmap) sẽ được chuyển vào Thùng rác. Bạn có thể khôi phục lại bất cứ lúc nào.`
                  : `Project "${pendingDeleteProject.title}" (${Math.max(0, pendingDeleteProject.nodes.length - 1)} mindmap branches) will be moved to Trash. You can restore it anytime.`
                : ''}
            </Text>
            <View style={styles.modalActionsRow}>
              <View style={{ flex: 1 }} />
              <Pressable
                onPress={() => setPendingDeleteProject(null)}
                style={styles.cancelModalBtn}
              >
                <Text style={styles.cancelModalText}>
                  {isVi ? 'Hủy' : 'Cancel'}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmDeleteProject}
                style={styles.dangerConfirmBtn}
              >
                <Text style={styles.dangerConfirmBtnText}>
                  {isVi ? 'Chuyển vào thùng rác' : 'Move to Trash'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Project Trash Modal */}
      <Modal
        visible={trashModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTrashModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.trashModalCard, isDark && styles.cardDark]}>
            <View style={styles.trashModalHeader}>
              <Text style={[styles.modalTitle, isDark && styles.textDark]}>
                {isVi
                  ? `Thùng rác dự án (${deletedProjects.length})`
                  : `Project Trash (${deletedProjects.length})`}
              </Text>
              <Pressable
                onPress={() => setTrashModalOpen(false)}
                style={styles.cancelModalBtn}
              >
                <Text style={styles.cancelModalText}>✕</Text>
              </Pressable>
            </View>

            {deletedProjects.length === 0 ? (
              <View style={styles.trashEmptyBox}>
                <Text style={[styles.trashEmptyText, isDark && styles.subTextDark]}>
                  {isVi
                    ? 'Thùng rác đang trống. Các dự án bạn xóa sẽ được giữ an toàn tại đây để khôi phục khi cần.'
                    : 'Trash is empty. Deleted projects are safely kept here so you can restore them anytime.'}
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.trashList} showsVerticalScrollIndicator={false}>
                {deletedProjects.map((entry) => {
                  const branchCount = Math.max(0, entry.project.nodes.length - 1);
                  const deletedAtLabel = format(
                    new Date(entry.deletedAt),
                    'HH:mm dd/MM/yyyy',
                  );
                  const isConfirming = confirmPermanentId === entry.project.id;

                  return (
                    <View
                      key={entry.project.id}
                      style={[styles.trashRow, isDark && styles.trashRowDark]}
                    >
                      <View style={styles.trashRowInfo}>
                        <Text
                          style={[styles.trashRowTitle, isDark && styles.textDark]}
                          numberOfLines={1}
                        >
                          {entry.project.title}
                        </Text>
                        <Text style={[styles.trashRowMeta, isDark && styles.subTextDark]}>
                          {branchCount} {isVi ? 'nhánh' : 'branches'} •{' '}
                          {isVi ? 'Xóa lúc' : 'Deleted'} {deletedAtLabel}
                        </Text>
                      </View>
                      <View style={styles.trashRowActions}>
                        <Pressable
                          onPress={() => {
                            restoreProject(entry.project.id);
                            setConfirmPermanentId(null);
                          }}
                          style={styles.restoreBtn}
                        >
                          <Text style={styles.restoreBtnText}>
                            {isVi ? 'Khôi phục' : 'Restore'}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            if (!isConfirming) {
                              setConfirmPermanentId(entry.project.id);
                              return;
                            }
                            permanentlyDeleteProject(entry.project.id);
                            setConfirmPermanentId(null);
                          }}
                          style={[
                            styles.permDeleteBtn,
                            isConfirming && styles.deleteNodeBtnConfirm,
                          ]}
                        >
                          <Text
                            style={[
                              styles.permDeleteBtnText,
                              isConfirming && styles.deleteNodeTextConfirm,
                            ]}
                          >
                            {isConfirming
                              ? isVi
                                ? 'Chắc chắn xóa?'
                                : 'Confirm?'
                              : isVi
                                ? 'Xóa hẳn'
                                : 'Delete'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            <View style={styles.modalActionsRow}>
              {deletedProjects.length > 0 && (
                <Pressable
                  onPress={() => {
                    if (!confirmEmptyTrash) {
                      setConfirmEmptyTrash(true);
                      return;
                    }
                    emptyProjectTrash();
                    setConfirmEmptyTrash(false);
                    setConfirmPermanentId(null);
                  }}
                  style={[
                    styles.deleteNodeBtn,
                    confirmEmptyTrash && styles.deleteNodeBtnConfirm,
                  ]}
                >
                  <Text
                    style={[
                      styles.deleteNodeText,
                      confirmEmptyTrash && styles.deleteNodeTextConfirm,
                    ]}
                  >
                    {confirmEmptyTrash
                      ? isVi
                        ? 'Xác nhận dọn sạch?'
                        : 'Confirm empty trash?'
                      : isVi
                        ? 'Dọn sạch thùng rác'
                        : 'Empty Trash'}
                  </Text>
                </Pressable>
              )}
              <View style={{ flex: 1 }} />
              <Pressable
                onPress={() => setTrashModalOpen(false)}
                style={styles.saveModalBtn}
              >
                <Text style={styles.saveModalText}>
                  {isVi ? 'Đóng' : 'Close'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 20,
    paddingBottom: 20,
  },
  orbitTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#111827',
    letterSpacing: -0.7,
  },
  projectCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6b7280',
    letterSpacing: 1,
  },
  orbitScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitStage: {
    width: 680,
    height: 470,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitRingOuter: {
    position: 'absolute',
    width: 470,
    height: 370,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.1)',
  },
  orbitRingInner: {
    position: 'absolute',
    width: 260,
    height: 200,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.05)',
  },
  orbitRingDark: {
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  coreHalo: {
    width: 82,
    height: 82,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  coreSphere: {
    width: 64,
    height: 64,
    borderRadius: 99,
    backgroundColor: '#18181b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coreOrbitLine: {
    position: 'absolute',
    width: 46,
    height: 20,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.45)',
  },
  coreGoldSun: {
    width: 14,
    height: 14,
    borderRadius: 99,
    backgroundColor: '#facc15',
  },
  orbitProjectCard: {
    position: 'absolute',
    width: 210,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 5,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  cardDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  orbitCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 6,
  },
  orbitCardTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#111827',
    lineHeight: 18,
  },
  orbitDeleteBtn: {
    paddingHorizontal: 4,
  },
  orbitDeleteText: {
    fontSize: 11,
    color: '#9ca3af',
    fontWeight: '700',
  },
  orbitCardDesc: {
    fontSize: 11,
    color: '#6b7280',
    lineHeight: 15,
  },
  orbitBranchCount: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9ca3af',
    marginTop: 2,
  },
  bottomInputWrap: {
    alignItems: 'center',
    paddingTop: 8,
  },
  bottomInputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 99,
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  bottomTextInput: {
    flex: 1,
    fontSize: 13,
    color: '#111827',
    paddingVertical: 6,
  },
  bottomSendCircle: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: '#18181b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomSendArrow: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  // Mindmap View Styles
  mindmapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 8,
  },
  mindmapTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  backOrbitBtn: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  backOrbitText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
  },
  mindmapProjectTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#111827',
    letterSpacing: -0.6,
  },
  zoomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 10,
  },
  zoomBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  zoomBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  zoomPctText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4b5563',
  },
  mindmapHint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 14,
  },
  mindmapCanvasScroll: {
    flex: 1,
  },
  mindmapHorizontalContent: {
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  mindmapVerticalContent: {
    justifyContent: 'center',
    paddingBottom: 60,
  },
  subtreeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mindNodeCard: {
    width: 195,
    borderRadius: 15,
    padding: 14,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  mindNodeRoot: {
    backgroundColor: '#27272a',
    borderWidth: 1,
    borderColor: '#3f3f46',
  },
  mindNodeBranch: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  mindNodeDark: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
  },
  mindNodeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  mindNodeTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
    lineHeight: 17,
  },
  mindNodeTitleRoot: {
    color: '#ffffff',
    fontSize: 13,
  },
  mindNodeSub: {
    fontSize: 10,
    color: '#6b7280',
    lineHeight: 14,
  },
  mindNodeSubRoot: {
    color: '#d4d4d8',
  },
  addBranchPlusBtn: {
    width: 22,
    height: 22,
    borderRadius: 99,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBranchPlusBtnRoot: {
    backgroundColor: '#3f3f46',
  },
  addBranchPlusText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#4b5563',
    lineHeight: 16,
  },
  addBranchPlusTextRoot: {
    color: '#ffffff',
  },
  childrenBranchArea: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stemOut: {
    width: 26,
    height: 2,
    backgroundColor: '#cbd5e1',
  },
  childrenColumn: {
    flexDirection: 'column',
  },
  childBranchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  connectorBox: {
    width: 28,
    alignSelf: 'stretch',
    justifyContent: 'center',
    position: 'relative',
  },
  spineTop: {
    position: 'absolute',
    left: 0,
    top: -10,
    bottom: '50%',
    width: 2,
    backgroundColor: '#cbd5e1',
  },
  spineBottom: {
    position: 'absolute',
    left: 0,
    top: '50%',
    bottom: -10,
    width: 2,
    backgroundColor: '#cbd5e1',
  },
  spineHidden: {
    backgroundColor: 'transparent',
  },
  armIn: {
    width: 28,
    height: 2,
    backgroundColor: '#cbd5e1',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 22,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6b7280',
  },
  modalInput: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#111827',
  },
  inputDark: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    color: '#f8fafc',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  savedBadgeDark: {
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  savedDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: '#16a34a',
  },
  savedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803d',
  },
  trashPillBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  trashPillBtnHasItems: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  trashPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4b5563',
  },
  trashPillTextHasItems: {
    color: '#b91c1c',
  },
  undoToastWrap: {
    alignItems: 'center',
    marginBottom: 8,
  },
  undoToastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#18181b',
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 9,
    borderRadius: 99,
    maxWidth: 540,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  undoToastPillDark: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
  },
  undoToastText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  undoToastBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  undoToastBtnText: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '800',
  },
  undoToastCloseBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  undoToastCloseText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '700',
  },
  confirmWarningBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  confirmWarningText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  confirmDescText: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 19,
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  deleteNodeBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  deleteNodeBtnConfirm: {
    backgroundColor: '#dc2626',
  },
  deleteNodeText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
  },
  deleteNodeTextConfirm: {
    color: '#ffffff',
  },
  dangerConfirmBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  dangerConfirmBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  trashModalCard: {
    maxWidth: 540,
    maxHeight: '80%',
  },
  trashModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trashEmptyBox: {
    paddingVertical: 22,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  trashEmptyText: {
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  trashList: {
    maxHeight: 340,
  },
  trashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  trashRowDark: {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
  },
  trashRowInfo: {
    flex: 1,
    gap: 3,
  },
  trashRowTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111827',
  },
  trashRowMeta: {
    fontSize: 11,
    color: '#6b7280',
  },
  trashRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  restoreBtn: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
  },
  restoreBtnText: {
    color: '#15803d',
    fontSize: 12,
    fontWeight: '800',
  },
  permDeleteBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  permDeleteBtnText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelModalBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  cancelModalText: {
    color: '#6b7280',
    fontSize: 13,
    fontWeight: '700',
  },
  saveModalBtn: {
    backgroundColor: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveModalText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  textDark: {
    color: '#f8fafc',
  },
  subTextDark: {
    color: '#94a3b8',
  },
});
