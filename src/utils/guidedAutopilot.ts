import { shouldTriggerFeynman } from './companionTutor';
import type { AssistantNavTarget } from './petBridge';

export interface GuidedAutopilotInput {
  srsDueCount: number;
  errorCount: number;
  completedSessions: number;
  moodCheckedToday: boolean;
  inVocabPractice: boolean;
  currentWord?: { en: string; vi: string } | null;
  leaderboardGap?: {
    rank: number;
    gapToAbove: number | null;
    aboveStudentName: string | null;
  } | null;
  lastGuidedAction?: AssistantNavTarget | null;
}

export interface GuidedNextStep {
  action: AssistantNavTarget;
  headline: string;
  reasonVi: string;
  label: string;
}

export function buildGuidedNextStep(input: GuidedAutopilotInput): GuidedNextStep {
  const {
    srsDueCount,
    errorCount,
    completedSessions,
    moodCheckedToday,
    inVocabPractice,
    currentWord,
    leaderboardGap,
    lastGuidedAction,
  } = input;

  if (inVocabPractice && currentWord) {
    if (lastGuidedAction !== 'pronounce-slow') {
      return {
        action: 'pronounce-slow',
        headline: `Nghe & luyện từ "${currentWord.en}"`,
        reasonVi: `Cậu đang học "${currentWord.en}" (${currentWord.vi}) — nghe chậm 1 lần hoặc gõ tiếp nhé!`,
        label: 'Nghe Bubo đọc chậm →',
      };
    }
    return {
      action: 'mini-quiz-chat',
      headline: `Kiểm tra nhanh "${currentWord.en}"`,
      reasonVi: 'Thử 1 câu hỏi nhanh ngay đây để khóa chặt từ này vào trí nhớ!',
      label: 'Đố nhanh 1 câu →',
    };
  }

  if (
    completedSessions > 0 &&
    shouldTriggerFeynman(completedSessions) &&
    lastGuidedAction !== 'feynman-teach'
  ) {
    return {
      action: 'feynman-teach',
      headline: 'Đến lượt cậu giảng lại cho Bubo!',
      reasonVi: 'Giảng lại 1 từ vừa học bằng lời của cậu để nhớ gấp đôi và nhận +15 XP nhé.',
      label: 'Giảng cho Bubo ngay →',
    };
  }

  if (srsDueCount > 0 && lastGuidedAction !== 'srs-review') {
    return {
      action: 'srs-review',
      headline: `Ôn nhanh ${srsDueCount} từ sắp quên`,
      reasonVi: 'Mình đã xếp sẵn các từ sắp rơi khỏi trí nhớ, cậu chỉ cần vào ôn theo lượt thôi.',
      label: 'Ôn ngay cùng Bubo →',
    };
  }

  if (errorCount > 0 && lastGuidedAction !== 'error-drill') {
    return {
      action: 'error-drill',
      headline: 'Chữa các từ hay nhầm gần đây',
      reasonVi: 'Mình gom lại đúng mấy từ cậu hay trượt để luyện dứt điểm luôn trong 1 phút.',
      label: 'Luyện từ hay sai →',
    };
  }

  if (
    leaderboardGap &&
    leaderboardGap.gapToAbove !== null &&
    leaderboardGap.gapToAbove > 0 &&
    leaderboardGap.gapToAbove <= 40 &&
    lastGuidedAction !== 'next-quest'
  ) {
    return {
      action: 'next-quest',
      headline: `Còn thiếu ${leaderboardGap.gapToAbove} XP để lên hạng!`,
      reasonVi: `Làm thêm 1 bài ngắn theo lộ trình là vượt ${
        leaderboardGap.aboveStudentName || 'bạn xếp trên'
      } ngay.`,
      label: 'Làm bài bứt phá →',
    };
  }

  if (lastGuidedAction === 'next-quest') {
    if (completedSessions % 2 === 1) {
      return {
        action: 'roleplay-mini',
        headline: 'Đổi gió: Hội thoại 3 lượt chuẩn Flyers',
        reasonVi: 'Nói hoặc gõ 3 câu tiếng Anh ngắn cùng Bubo để luyện phản xạ tự nhiên (+20 XP).',
        label: 'Vào hội thoại 3 lượt →',
      };
    }
    return {
      action: 'grammar',
      headline: 'Chuyển sang 1 bài Ngữ pháp ngắn',
      reasonVi: 'Mình chọn sẵn chủ điểm Ngữ pháp kế tiếp, cậu chỉ cần làm theo từng câu thôi.',
      label: 'Học Ngữ pháp tiếp →',
    };
  }

  if (!moodCheckedToday && completedSessions === 0 && lastGuidedAction !== 'mood-check') {
    return {
      action: 'mood-check',
      headline: 'Khởi động nhẹ cùng Bubo',
      reasonVi: 'Chạm nhanh cảm giác hôm nay để mình tự chọn nhịp học vừa sức nhất cho cậu.',
      label: 'Bắt đầu cùng Bubo →',
    };
  }

  return {
    action: 'next-quest',
    headline: 'Bước tiếp theo đã được chuẩn bị sẵn',
    reasonVi: 'Cậu không cần chọn gì cả — bấm 1 nút để vào thẳng bài học phù hợp nhất lúc này.',
    label: 'Học theo hướng dẫn →',
  };
}
