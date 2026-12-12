import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Headphones,
  Images,
  Keyboard,
  List,
  Map as MapIcon,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  AssignmentMode,
  ClassLesson,
  ClassWorksheet,
  CloudCompanionState,
  TeacherAssignment,
  UserRole,
  WorksheetSubmission,
} from '../utils/firestoreSync';
import { CompanionGuidance, getCompanionStage } from '../utils/companion';
import { CompanionMascot } from './CompanionMascot';
import lessonCoverImg from '../assets/images/lesson_storybook_cover_1797048596344.jpg';
import worksheetQuestImg from '../assets/images/worksheet_quest_art_1797048598652.jpg';
import vocabExplorerImg from '../assets/images/vocab_explorer_art_1797048597900.jpg';

interface ClassroomQuestMapProps {
  classInfo: {
    id: string;
    name: string;
    subtitle: string;
  };
  lessons: ClassLesson[];
  worksheets: ClassWorksheet[];
  assignments: TeacherAssignment[];
  worksheetSubmissions: Record<string, WorksheetSubmission>;
  masteryMap: Record<string, boolean>;
  bestScores: Record<string, number>;
  companion: CloudCompanionState;
  guidance: CompanionGuidance;
  classContentLoading: boolean;
  role: UserRole;
  seedingClassCurriculum?: boolean;
  onSeedClassCurriculum?: (classId: string) => Promise<void>;
  onOpenLesson: (lesson: ClassLesson) => void;
  onOpenWorksheet: (worksheet: ClassWorksheet) => void;
  onOpenAssignment: (assignment: TeacherAssignment) => void;
  onOpenReview?: (tab?: 'full' | 'part1' | 'part2' | 'boards', classLevel?: 'A' | 'B') => void;
}

type MapViewMode = 'map' | 'list';
type QuestKind = 'lesson' | 'worksheet' | 'assignment' | 'review-p1' | 'review-p2';

interface QuestNode {
  key: string;
  kind: QuestKind;
  title: string;
  subtitle: string;
  meta: string;
  completed: boolean;
  progressPercent: number;
  xpReward: number;
  isDraft: boolean;
  lesson?: ClassLesson;
  worksheet?: ClassWorksheet;
  submission?: WorksheetSubmission;
  assignment?: TeacherAssignment;
  masteredCount?: number;
  totalCount?: number;
  bestScore?: number;
}

const MODE_LABELS: Record<AssignmentMode, string> = {
  typing: 'Gõ từ',
  dictation: 'Nghe chính tả',
  choice: 'Trắc nghiệm',
  flashcards: 'Thẻ ghi nhớ',
};

const KIND_STYLE: Record<
  QuestKind,
  {
    label: string;
    accentHex: string;
    bgClass: string;
    softBgClass: string;
    textClass: string;
    borderClass: string;
    artwork: string;
  }
> = {
  lesson: {
    label: 'Bài học',
    accentHex: '#1769AA',
    bgClass: 'bg-[#1769AA]',
    softBgClass: 'bg-[#E8F3FC]',
    textClass: 'text-[#1769AA]',
    borderClass: 'border-[#1769AA]/35',
    artwork: lessonCoverImg,
  },
  worksheet: {
    label: 'Worksheet',
    accentHex: '#D97706',
    bgClass: 'bg-[#D97706]',
    softBgClass: 'bg-[#FEF3DE]',
    textClass: 'text-[#B45309]',
    borderClass: 'border-[#D97706]/35',
    artwork: worksheetQuestImg,
  },
  assignment: {
    label: 'Luyện từ',
    accentHex: '#158D64',
    bgClass: 'bg-[#158D64]',
    softBgClass: 'bg-[#E7F7EF]',
    textClass: 'text-[#158D64]',
    borderClass: 'border-[#158D64]/35',
    artwork: vocabExplorerImg,
  },
  'review-p1': {
    label: 'Part 1 · Chính tả',
    accentHex: '#6D28D9',
    bgClass: 'bg-[#6D28D9]',
    softBgClass: 'bg-[#F3EEFF]',
    textClass: 'text-[#6D28D9]',
    borderClass: 'border-[#6D28D9]/35',
    artwork: vocabExplorerImg,
  },
  'review-p2': {
    label: 'Part 2 · Vận dụng',
    accentHex: '#0F766E',
    bgClass: 'bg-[#0F766E]',
    softBgClass: 'bg-[#E6F6F4]',
    textClass: 'text-[#0F766E]',
    borderClass: 'border-[#0F766E]/35',
    artwork: worksheetQuestImg,
  },
};

const WINDING_X_PCT = [24, 52, 76, 52];
const SVG_WIDTH = 560;
const ROW_HEIGHT = 124;
const TOP_OFFSET = 58;

function getKindIcon(kind: QuestKind, className = 'w-5 h-5') {
  if (kind === 'lesson') return <BookOpen className={className} />;
  if (kind === 'worksheet') return <FileText className={className} />;
  if (kind === 'review-p1') return <Keyboard className={className} />;
  if (kind === 'review-p2') return <Headphones className={className} />;
  return <ClipboardCheck className={className} />;
}

export function ClassroomQuestMap({
  classInfo,
  lessons,
  worksheets,
  assignments,
  worksheetSubmissions,
  masteryMap,
  bestScores,
  companion,
  guidance,
  classContentLoading,
  role,
  seedingClassCurriculum = false,
  onSeedClassCurriculum,
  onOpenLesson,
  onOpenWorksheet,
  onOpenAssignment,
  onOpenReview,
}: ClassroomQuestMapProps) {
  const [viewMode, setViewMode] = useState<MapViewMode>('map');
  const [selectedNodeKey, setSelectedNodeKey] = useState<string>('');

  const inferredClassLevel = useMemo<'A' | 'B'>(() => {
    const text = `${classInfo.name} ${classInfo.subtitle} ${lessons.map((l) => l.title).join(' ')}`.toLowerCase();
    return text.includes('unit 4') || text.includes('lớp b') ? 'B' : 'A';
  }, [classInfo.name, classInfo.subtitle, lessons]);

  const companionStage = useMemo(() => getCompanionStage(companion.xp), [companion.xp]);

  const questNodes = useMemo<QuestNode[]>(() => {
    const nodes: QuestNode[] = [];
    const placedWorksheetIds = new Set<string>();
    const placedAssignmentIds = new Set<string>();

    const makeLessonNode = (lesson: ClassLesson): QuestNode => {
      const completed = companion.readLessonIds.includes(lesson.id);
      return {
        key: `lesson-${lesson.id}`,
        kind: 'lesson',
        title: lesson.title,
        subtitle: lesson.summary || 'Đọc bài giảng và làm quen từ vựng trước khi làm bài.',
        meta: `${lesson.unitLabel || 'Bài học'} · ${lesson.vocabItems.length} từ${
          lesson.status === 'draft' ? ' · Bản nháp' : ''
        }`,
        completed,
        progressPercent: completed ? 100 : 0,
        xpReward: 20,
        isDraft: lesson.status === 'draft',
        lesson,
      };
    };

    const makeWorksheetNode = (ws: ClassWorksheet): QuestNode => {
      const sub = worksheetSubmissions[ws.id];
      const completed = Boolean(sub);
      return {
        key: `worksheet-${ws.id}`,
        kind: 'worksheet',
        title: ws.title,
        subtitle: ws.instructions || 'Hoàn thành các câu hỏi thực hành để nhận điểm từ cô giáo.',
        meta: `${ws.questions.length} câu · ${ws.totalPoints} điểm${
          ws.dueDate ? ` · Hạn ${ws.dueDate}` : ''
        }${ws.status === 'draft' ? ' · Bản nháp' : ''}`,
        completed,
        progressPercent: completed ? 100 : 0,
        xpReward: 35,
        isDraft: ws.status === 'draft',
        worksheet: ws,
        submission: sub,
      };
    };

    const makeAssignmentNode = (asg: TeacherAssignment): QuestNode => {
      const total = asg.items.length;
      const mastered = asg.items.filter((item) => masteryMap[item.id]).length;
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
      const completed = total > 0 && mastered === total;
      return {
        key: `assignment-${asg.id}`,
        kind: 'assignment',
        title: asg.title,
        subtitle: asg.subtitle || 'Luyện tập gõ từ, nghe chính tả và thẻ ghi nhớ.',
        meta: `${MODE_LABELS[asg.recommendedMode]} · ${total} từ${
          asg.dueDate ? ` · Hạn ${asg.dueDate}` : ''
        }${asg.status === 'closed' ? ' · Đã đóng' : ''}`,
        completed,
        progressPercent: pct,
        xpReward: 30,
        isDraft: false,
        assignment: asg,
        masteredCount: mastered,
        totalCount: total,
        bestScore: bestScores[asg.id] || 0,
      };
    };

    for (const lesson of lessons) {
      nodes.push(makeLessonNode(lesson));

      for (const ws of worksheets) {
        if (ws.lessonId === lesson.id && !placedWorksheetIds.has(ws.id)) {
          placedWorksheetIds.add(ws.id);
          nodes.push(makeWorksheetNode(ws));
        }
      }

      for (const asg of assignments) {
        if (asg.lessonId === lesson.id && !placedAssignmentIds.has(asg.id)) {
          placedAssignmentIds.add(asg.id);
          nodes.push(makeAssignmentNode(asg));
        }
      }
    }

    for (const ws of worksheets) {
      if (!placedWorksheetIds.has(ws.id)) {
        placedWorksheetIds.add(ws.id);
        nodes.push(makeWorksheetNode(ws));
      }
    }

    for (const asg of assignments) {
      if (!placedAssignmentIds.has(asg.id)) {
        placedAssignmentIds.add(asg.id);
        nodes.push(makeAssignmentNode(asg));
      }
    }

    if (onOpenReview && lessons.length > 0) {
      const hasDeployedPart1 = assignments.some((a) =>
        a.title.toLowerCase().includes('part 1')
      );
      const hasDeployedPart2 = worksheets.some((w) =>
        w.title.toLowerCase().includes('part 2')
      );
      const donePart1 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p1-'));
      const donePart2 = companion.rewardedTaskIds.some((id) => id.startsWith('review-p2-'));

      if (!hasDeployedPart1) {
        nodes.push({
          key: 'review-part1',
          kind: 'review-p1',
          title: 'Part 1 · Chính tả 2 chữ đầu',
          subtitle:
            'Nghe phát âm và điền từ vựng theo gợi ý 2 chữ cái đầu chuẩn cấu trúc kiểm tra trên lớp.',
          meta: `Phiếu Lớp ${inferredClassLevel} · Gợi ý 2 chữ đầu · Đạt ≥ 50% nhận XP`,
          completed: donePart1,
          progressPercent: donePart1 ? 100 : 0,
          xpReward: 25,
          isDraft: false,
        });
      }

      if (!hasDeployedPart2) {
        nodes.push({
          key: 'review-part2',
          kind: 'review-p2',
          title: 'Part 2 · Vận dụng tổng hợp (A–E)',
          subtitle:
            'Ôn động từ V2 bất quy tắc, cặp từ đồng/trái nghĩa, điền đoạn văn có Word Bank, trắc nghiệm & dịch câu.',
          meta: `Phiếu Lớp ${inferredClassLevel} · 5 dạng bài A–E · Có bản in A4`,
          completed: donePart2,
          progressPercent: donePart2 ? 100 : 0,
          xpReward: 35,
          isDraft: false,
        });
      }
    }

    return nodes;
  }, [
    lessons,
    worksheets,
    assignments,
    companion.readLessonIds,
    companion.rewardedTaskIds,
    worksheetSubmissions,
    masteryMap,
    bestScores,
    onOpenReview,
    inferredClassLevel,
  ]);

  const recommendedNodeKey = useMemo(() => {
    if (guidance.targetLesson) {
      const match = questNodes.find((n) => n.lesson?.id === guidance.targetLesson?.id);
      if (match) return match.key;
    }
    if (guidance.targetWorksheet) {
      const match = questNodes.find((n) => n.worksheet?.id === guidance.targetWorksheet?.id);
      if (match) return match.key;
    }
    if (guidance.targetAssignment) {
      const match = questNodes.find((n) => n.assignment?.id === guidance.targetAssignment?.id);
      if (match) return match.key;
    }
    if (guidance.actionKind === 'review-part1') {
      return 'review-part1';
    }
    if (guidance.actionKind === 'review-part2') {
      return 'review-part2';
    }
    const firstPending = questNodes.find((n) => !n.completed);
    return firstPending?.key || questNodes[0]?.key || '';
  }, [guidance, questNodes]);

  useEffect(() => {
    setSelectedNodeKey((prev) => {
      if (prev && questNodes.some((n) => n.key === prev)) {
        return prev;
      }
      return recommendedNodeKey;
    });
  }, [questNodes, recommendedNodeKey]);

  const activeNode = useMemo(
    () => questNodes.find((n) => n.key === selectedNodeKey) || questNodes[0] || null,
    [questNodes, selectedNodeKey]
  );

  const completedStationsCount = useMemo(
    () => questNodes.filter((n) => n.completed).length,
    [questNodes]
  );

  const overallPercent =
    questNodes.length > 0 ? Math.round((completedStationsCount / questNodes.length) * 100) : 0;

  const launchNode = (node: QuestNode) => {
    if (node.kind === 'lesson' && node.lesson) {
      onOpenLesson(node.lesson);
    } else if (node.kind === 'worksheet' && node.worksheet) {
      onOpenWorksheet(node.worksheet);
    } else if (node.kind === 'assignment' && node.assignment) {
      onOpenAssignment(node.assignment);
    } else if (node.kind === 'review-p1' && onOpenReview) {
      onOpenReview('part1', inferredClassLevel);
    } else if (node.kind === 'review-p2' && onOpenReview) {
      onOpenReview('part2', inferredClassLevel);
    }
  };

  const getCtaLabel = (node: QuestNode) => {
    if (node.kind === 'lesson') {
      return node.completed ? 'Đọc lại bài học' : `Mở bài học (+${node.xpReward} XP)`;
    }
    if (node.kind === 'worksheet') {
      return node.completed ? 'Xem điểm / Làm lại' : `Làm Worksheet (+${node.xpReward} XP)`;
    }
    if (node.kind === 'review-p1') {
      return node.completed ? 'Ôn lại Part 1' : `Làm Part 1 (+${node.xpReward} XP)`;
    }
    if (node.kind === 'review-p2') {
      return node.completed ? 'Ôn lại Part 2' : `Làm Part 2 (+${node.xpReward} XP)`;
    }
    return node.completed ? 'Ôn lại bài tập' : `Luyện từ ngay (+${node.xpReward} XP)`;
  };

  const mapHeight = Math.max(220, questNodes.length * ROW_HEIGHT + 28);
  const trailPoints = questNodes.map((_, idx) => {
    const xPct = WINDING_X_PCT[idx % WINDING_X_PCT.length];
    const xSvg = (xPct / 100) * SVG_WIDTH;
    const yPx = TOP_OFFSET + idx * ROW_HEIGHT;
    return { xPct, xSvg, yPx };
  });

  const activeIndex = activeNode
    ? questNodes.findIndex((n) => n.key === activeNode.key)
    : -1;

  return (
    <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-3xl p-5 sm:p-6 space-y-6 shadow-xs">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#EAE2CF]">
        <div className="flex items-start sm:items-center gap-3.5">
          {/* Small Circular Overall Ring */}
          <div className="relative w-12 h-12 shrink-0">
            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle cx="24" cy="24" r="19" fill="none" stroke="#EFE8D8" strokeWidth="5" />
              <circle
                cx="24"
                cy="24"
                r="19"
                fill="none"
                stroke="#158D64"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 19}
                strokeDashoffset={2 * Math.PI * 19 * (1 - overallPercent / 100)}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-[11px] font-extrabold text-[#182945] tabular-nums">
              {overallPercent}%
            </span>
          </div>

          <div>
            <h3 className="font-display text-xl font-bold text-[#182945]">
              {classInfo.name}
            </h3>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
              {classInfo.subtitle} · Đã chinh phục {completedStationsCount}/{questNodes.length} chặng
            </p>
          </div>
        </div>

        {/* Map / List Switcher & Board Reference */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          {onOpenReview && questNodes.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenReview('boards', inferredClassLevel)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#182945] bg-[#F3EDE0] hover:bg-[#EAE1CE] rounded-xl transition-colors whitespace-nowrap"
            >
              <Images className="w-3.5 h-3.5 text-[#158D64]" />
              <span>Ảnh bảng lớp (19)</span>
            </button>
          )}

          <div
            role="group"
            aria-label="Chế độ xem lộ trình lớp"
            className="inline-flex items-center gap-1 p-1.5 bg-[#F3EDE0] rounded-2xl shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                  : 'text-[#475569] hover:text-[#182945]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Bản đồ hành trình</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-[#FFFDF8] text-[#1769AA] shadow-xs'
                  : 'text-[#475569] hover:text-[#182945]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Danh sách ({questNodes.length})</span>
            </button>
          </div>
        </div>
      </div>

      {classContentLoading ? (
        <p className="text-sm text-[#64748B] py-6">Đang mở bản đồ lộ trình lớp học...</p>
      ) : questNodes.length === 0 ? (
        <div className="py-6 space-y-3">
          <p className="text-xs sm:text-sm text-[#64748B]">
            Chưa có bài học, Worksheet hay bài tập nào được đăng trong lớp này.
          </p>
          {role === 'teacher' && onSeedClassCurriculum && (
            <button
              type="button"
              disabled={seedingClassCurriculum}
              onClick={() => void onSeedClassCurriculum(classInfo.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#12558B] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {seedingClassCurriculum
                  ? 'Đang nạp bộ bài học Prepare 3...'
                  : 'Nạp nhanh 4 bài học, Worksheet & Bài tập Prepare 3'}
              </span>
            </button>
          )}
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Winding SVG Adventure Trail (Desktop) + Vertical Trail (Mobile) */}
          <div className="lg:col-span-7 bg-[#FBF8F1] border border-[#E6DEC8] rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-[#EAE2CF]">
              <p className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Chạm vào từng chặng để xem chi tiết và bắt đầu</span>
              </p>
              <p className="text-[11px] font-medium text-[#64748B]">
                Bài học → Worksheet → Luyện từ → Part 1–2
              </p>
            </div>

            {/* Mobile Vertical Quest Trail (< 640px) */}
            <div className="sm:hidden relative pl-10 space-y-4 py-2">
              <div
                aria-hidden="true"
                className="absolute left-5 top-6 bottom-6 w-1 bg-[#E6DEC8] rounded-full"
              />
              {questNodes.map((node, idx) => {
                const style = KIND_STYLE[node.kind];
                const isSelected = activeNode?.key === node.key;
                const isRecommended = node.key === recommendedNodeKey;
                return (
                  <button
                    key={node.key}
                    type="button"
                    onClick={() => setSelectedNodeKey(node.key)}
                    className={`relative w-full text-left p-3.5 rounded-2xl border transition-colors ${
                      isSelected
                        ? 'bg-[#FFFDF8] border-[#1769AA] shadow-xs'
                        : 'bg-[#FFFDF8]/85 border-[#E6DEC8]'
                    }`}
                  >
                    <span
                      className={`absolute -left-8 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-xs ${
                        node.completed ? 'bg-[#158D64]' : style.bgClass
                      }`}
                    >
                      {node.completed ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        getKindIcon(node.kind, 'w-3.5 h-3.5')
                      )}
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-bold ${style.textClass}`}>
                        Chặng {idx + 1} · {style.label}
                        {isRecommended && !node.completed ? ' · Gợi ý tiếp' : ''}
                      </span>
                      <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                        +{node.xpReward} XP
                      </span>
                    </div>
                    <p className="mt-1 font-display text-sm font-bold text-[#182945] leading-snug">
                      {node.title}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Desktop/Tablet Winding S-Curve Quest Map (>= 640px) */}
            <div
              className="hidden sm:block relative w-full overflow-hidden"
              style={{ height: `${mapHeight}px` }}
            >
              <svg
                viewBox={`0 0 ${SVG_WIDTH} ${mapHeight}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {/* Soft Trail Bed */}
                {trailPoints.map((pt, idx) => {
                  if (idx === trailPoints.length - 1) return null;
                  const next = trailPoints[idx + 1];
                  const midY = (pt.yPx + next.yPx) / 2;
                  const d = `M ${pt.xSvg} ${pt.yPx} C ${pt.xSvg} ${midY}, ${next.xSvg} ${midY}, ${next.xSvg} ${next.yPx}`;
                  const isPathLit = questNodes[idx].completed;
                  return (
                    <g key={`seg-${idx}`}>
                      <path
                        d={d}
                        fill="none"
                        stroke="#EFE8D8"
                        strokeWidth="16"
                        strokeLinecap="round"
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={isPathLit ? '#158D64' : '#CBBFA4'}
                        strokeWidth={isPathLit ? '4.5' : '3.5'}
                        strokeLinecap="round"
                        strokeDasharray={isPathLit ? undefined : '8 8'}
                        className={isPathLit ? undefined : 'atelier-trail-march'}
                      />
                    </g>
                  );
                })}
              </svg>

              {questNodes.map((node, idx) => {
                const pt = trailPoints[idx];
                const style = KIND_STYLE[node.kind];
                const isSelected = activeNode?.key === node.key;
                const isRecommended = node.key === recommendedNodeKey;

                const ringR = 30;
                const ringC = 2 * Math.PI * ringR;
                const ringOffset = ringC * (1 - node.progressPercent / 100);

                return (
                  <div
                    key={node.key}
                    style={{
                      left: `${pt.xPct}%`,
                      top: `${pt.yPx}px`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  >
                    {/* Companion Mascot Marker beside next recommended station */}
                    {isRecommended && (
                      <div
                        className={`hidden md:flex items-center gap-1 absolute top-1/2 -translate-y-1/2 pointer-events-none z-20 ${
                          pt.xPct > 60 ? 'right-full mr-3 flex-row-reverse' : 'left-full ml-3'
                        }`}
                      >
                        <div className="scale-75 origin-center drop-shadow-xs atelier-float">
                          <CompanionMascot
                            type={companion.companionType}
                            level={companionStage.stage.level}
                            mood={guidance.mood}
                            size="sm"
                          />
                        </div>
                      </div>
                    )}

                    {/* Station Medallion Button */}
                    <button
                      type="button"
                      onClick={() => setSelectedNodeKey(node.key)}
                      onDoubleClick={() => launchNode(node)}
                      aria-label={`Chặng ${idx + 1}: ${node.title}`}
                      aria-pressed={isSelected}
                      className={`group relative w-16 h-16 rounded-full flex items-center justify-center transition-transform duration-200 focus-visible:outline-none active:scale-95 ${
                        isSelected
                          ? 'scale-110 ring-4 ring-[#1769AA]/25'
                          : 'hover:scale-110'
                      }`}
                    >
                      {isRecommended && !node.completed && (
                        <span
                          aria-hidden="true"
                          className="atelier-aura-pulse absolute inset-0 rounded-full border-2 border-[#1769AA]/60 pointer-events-none"
                        />
                      )}
                      {/* Outer Progress SVG Ring */}
                      <svg
                        viewBox="0 0 68 68"
                        className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="34"
                          cy="34"
                          r={ringR}
                          fill="#FFFDF8"
                          stroke="#E6DEC8"
                          strokeWidth="4"
                        />
                        {node.progressPercent > 0 && (
                          <circle
                            cx="34"
                            cy="34"
                            r={ringR}
                            fill="none"
                            stroke={node.completed ? '#158D64' : style.accentHex}
                            strokeWidth="4"
                            strokeLinecap="round"
                            strokeDasharray={ringC}
                            strokeDashoffset={ringOffset}
                          />
                        )}
                      </svg>

                      {/* Medallion Core */}
                      <span
                        className={`relative z-10 w-11 h-11 rounded-full flex items-center justify-center text-white shadow-xs transition-colors ${
                          node.completed ? 'bg-[#158D64]' : style.bgClass
                        }`}
                      >
                        {node.completed ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          getKindIcon(node.kind, 'w-5 h-5')
                        )}
                      </span>

                      {/* Star Seal or Station Number */}
                      <span
                        className={`absolute -top-1 -right-1 z-20 w-6 h-6 rounded-full border-2 border-[#FFFDF8] flex items-center justify-center text-[10px] font-extrabold tabular-nums ${
                          node.completed
                            ? 'bg-[#F59E0B] text-white'
                            : 'bg-[#182945] text-white'
                        }`}
                      >
                        {node.completed ? <Star className="w-3 h-3 fill-white" /> : idx + 1}
                      </span>
                    </button>

                    {/* Station Label Plate */}
                    <button
                      type="button"
                      onClick={() => setSelectedNodeKey(node.key)}
                      className={`mt-1.5 px-2.5 py-1 rounded-xl border text-center max-w-[164px] transition-colors ${
                        isSelected
                          ? 'bg-[#FFFDF8] border-[#1769AA] shadow-xs'
                          : 'bg-[#FFFDF8]/92 border-[#E6DEC8] hover:border-[#1769AA]/45'
                      }`}
                    >
                      <p className="text-[11px] font-bold text-[#182945] truncate">
                        {node.title}
                      </p>
                      <p className={`text-[10px] font-semibold truncate ${style.textClass}`}>
                        {style.label} · +{node.xpReward} XP
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Sticky Active Station Preview & Launch Card */}
          {activeNode && (
            <div
              key={activeNode.key}
              className="atelier-card-enter lg:col-span-5 lg:sticky lg:top-6 bg-[#FBF8F1] border border-[#E6DEC8] rounded-3xl overflow-hidden flex flex-col justify-between shadow-xs"
            >
              {/* Illustrated Station Cover */}
              <div className="relative h-40 overflow-hidden bg-[#EFE8D8]">
                <img
                  src={KIND_STYLE[activeNode.kind].artwork}
                  alt={KIND_STYLE[activeNode.kind].label}
                  className="w-full h-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#182945]/75 via-[#182945]/25 to-transparent"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-white/90 tabular-nums">
                      Chặng {activeIndex + 1} / {questNodes.length} ·{' '}
                      {KIND_STYLE[activeNode.kind].label}
                    </p>
                    <h4 className="font-display text-lg font-extrabold leading-snug text-white">
                      {activeNode.title}
                    </h4>
                  </div>
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white ${
                      activeNode.completed
                        ? 'bg-[#158D64]'
                        : KIND_STYLE[activeNode.kind].bgClass
                    }`}
                  >
                    {activeNode.completed ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      getKindIcon(activeNode.kind, 'w-5 h-5')
                    )}
                  </span>
                </div>
              </div>

              {/* Preview Body */}
              <div className="p-5 space-y-4">
                <p className="text-xs font-medium text-[#64748B] tabular-nums">
                  {activeNode.meta}
                </p>

                <p className="text-sm text-[#334155] leading-relaxed">
                  {activeNode.subtitle}
                </p>

                {/* Preview Vocab Words (for Lesson / Assignment) */}
                {activeNode.lesson && activeNode.lesson.vocabItems.length > 0 && (
                  <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-3.5">
                    <p className="text-[11px] font-bold text-[#475569] mb-2">
                      Từ vựng trọng tâm trong bài:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {activeNode.lesson.vocabItems.slice(0, 4).map((word) => (
                        <div
                          key={word.id}
                          className="bg-[#FBF8F1] border border-[#EAE2CF] rounded-xl px-2.5 py-1.5"
                        >
                          <p className="text-xs font-bold text-[#182945] truncate">{word.en}</p>
                          <p className="text-[11px] text-[#64748B] truncate">{word.vi}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeNode.assignment && activeNode.assignment.items.length > 0 && (
                  <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-semibold text-[#475569]">
                        Thuộc {activeNode.masteredCount}/{activeNode.totalCount} từ · Cao nhất{' '}
                        {activeNode.bestScore}
                      </span>
                      <span className="font-bold text-[#158D64]">
                        {activeNode.progressPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#158D64] transition-[width] duration-200"
                        style={{ width: `${activeNode.progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {activeNode.submission && (
                  <div className="bg-[#E7F7EF] border border-[#158D64]/30 rounded-2xl p-3.5 space-y-1">
                    <p className="text-xs font-bold text-[#0F694A] tabular-nums">
                      {activeNode.submission.status === 'reviewed'
                        ? `Cô giáo đã chấm: ${activeNode.submission.score}/${activeNode.submission.maxScore} điểm`
                        : `Đã nộp bài: ${activeNode.submission.score}/${activeNode.submission.maxScore} điểm`}
                    </p>
                    {activeNode.submission.teacherFeedback && (
                      <p className="text-xs text-[#182945] leading-relaxed">
                        Nhận xét của cô: {activeNode.submission.teacherFeedback}
                      </p>
                    )}
                  </div>
                )}

                {(activeNode.kind === 'review-p1' || activeNode.kind === 'review-p2') &&
                  onOpenReview && (
                    <div className="bg-[#FFFDF8] border border-[#E6DEC8] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                      <p className="text-xs text-[#475569]">
                        Cần xem lại ghi chú của cô trước khi làm?
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenReview('boards', inferredClassLevel)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
                      >
                        <Images className="w-3.5 h-3.5" />
                        <span>Mở 19 ảnh bảng</span>
                      </button>
                    </div>
                  )}

                <div className="pt-1 flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-[#D97706] tabular-nums">
                    Thưởng chặng: +{activeNode.xpReward} XP
                  </p>
                  <button
                    type="button"
                    onClick={() => launchNode(activeNode)}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap ${
                      activeNode.completed
                        ? 'bg-[#158D64] hover:bg-[#0F7652]'
                        : `${KIND_STYLE[activeNode.kind].bgClass} hover:opacity-95`
                    }`}
                  >
                    <span>{getCtaLabel(activeNode)}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Detailed List Mode (all stations scannable as visual illustrated cards) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {questNodes.map((node, idx) => {
            const style = KIND_STYLE[node.kind];
            return (
              <article
                key={node.key}
                className="bg-[#FBF8F1] border border-[#E6DEC8] rounded-2xl overflow-hidden flex flex-col justify-between transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-[#1769AA]/45"
              >
                <div className="relative h-24 overflow-hidden bg-[#EFE8D8]">
                  <img
                    src={style.artwork}
                    alt={style.label}
                    className="w-full h-full object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#182945]/70 via-transparent to-transparent"
                  />
                  <div className="absolute inset-x-0 bottom-0 px-4 py-2 flex items-center justify-between text-white">
                    <span className="text-[11px] font-bold tabular-nums">
                      Chặng {idx + 1} · {style.label}
                    </span>
                    <span className="text-[11px] font-bold tabular-nums">
                      +{node.xpReward} XP
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#64748B] tabular-nums">{node.meta}</p>
                    <h4 className="mt-1 font-display text-base font-bold text-[#182945] leading-snug">
                      {node.title}
                    </h4>
                    <p className="mt-1 text-xs text-[#475569] line-clamp-2 leading-relaxed">
                      {node.subtitle}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {node.kind === 'assignment' ? (
                      <div>
                        <div className="flex items-center justify-between text-xs tabular-nums text-[#64748B]">
                          <span>
                            Thuộc {node.masteredCount}/{node.totalCount} từ
                          </span>
                          <span className="font-bold text-[#158D64]">{node.progressPercent}%</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full bg-[#EFE8D8] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#158D64]"
                            style={{ width: `${node.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p
                        className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                          node.completed ? 'text-[#158D64]' : style.textClass
                        }`}
                      >
                        {node.completed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {node.submission
                                ? `Đã nộp · ${node.submission.score}/${node.submission.maxScore} điểm`
                                : 'Đã hoàn thành'}
                            </span>
                          </>
                        ) : (
                          <span>Chưa hoàn thành</span>
                        )}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => launchNode(node)}
                      className={`w-full px-4 py-2.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                        node.completed
                          ? 'bg-[#FFFDF8] text-[#182945] border border-[#D8CEB8] hover:border-[#1769AA]/45'
                          : `${style.bgClass} text-white hover:opacity-95`
                      }`}
                    >
                      {getCtaLabel(node)}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
