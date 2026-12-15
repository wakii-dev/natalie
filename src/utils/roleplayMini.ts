export interface RoleplayScenario {
  id: string;
  titleVi: string;
  settingVi: string;
  turns: Array<{
    assistantEn: string;
    assistantVi: string;
    hintReplyEn: string;
    keywords: string[];
  }>;
}

export interface RoleplaySessionState {
  scenario: RoleplayScenario;
  turnIndex: number; // 0..2 active, 3 completed
  completed: boolean;
  userReplies: string[];
}

export const ROLEPLAY_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'airport',
    titleVi: 'Ở sân bay (Flyers Travel)',
    settingVi: 'Cậu là hành khách, trợ lý là nhân viên quầy vé.',
    turns: [
      {
        assistantEn: 'Good morning! Where are you flying today?',
        assistantVi: 'Chào buổi sáng! Hôm nay cậu bay đi đâu thế?',
        hintReplyEn: 'I am flying to London.',
        keywords: ['fly', 'london', 'to', 'going', 'trip', 'visit', 'paris', 'hanoi'],
      },
      {
        assistantEn: 'Great! How many suitcases do you have?',
        assistantVi: 'Tuyệt! Cậu mang theo mấy chiếc vali vậy?',
        hintReplyEn: 'I have one big suitcase and a rucksack.',
        keywords: ['one', 'two', 'three', 'suitcase', 'bag', 'rucksack', 'have', 'only'],
      },
      {
        assistantEn: 'Here is your boarding pass. Gate 5! Have a safe flight!',
        assistantVi: 'Vé lên máy bay đây nhé. Cửa số 5! Chúc cậu bay vui vẻ!',
        hintReplyEn: 'Thank you very much! Goodbye!',
        keywords: ['thank', 'thanks', 'bye', 'goodbye', 'gate', 'great', 'see'],
      },
    ],
  },
  {
    id: 'museum',
    titleVi: 'Tham quan bảo tàng (Museum)',
    settingVi: 'Cậu hỏi đường và mua vé vào bảo tàng khủng long.',
    turns: [
      {
        assistantEn: 'Hello! Welcome to the Science Museum. Would you like a ticket?',
        assistantVi: 'Xin chào! Chào mừng đến Bảo tàng Khoa học. Cậu muốn mua vé không?',
        hintReplyEn: 'Yes, please! One ticket for a student.',
        keywords: ['yes', 'please', 'ticket', 'like', 'want', 'one'],
      },
      {
        assistantEn: 'Sure! What would you like to see first: dinosaurs or space rockets?',
        assistantVi: 'Chắc chắn rồi! Cậu muốn xem gì trước: khủng long hay tên lửa vũ trụ?',
        hintReplyEn: 'I would like to see the dinosaurs first.',
        keywords: ['dinosaur', 'dinosaurs', 'space', 'rocket', 'rockets', 'see', 'like'],
      },
      {
        assistantEn: 'Turn left at the entrance! Enjoy the museum!',
        assistantVi: 'Rẽ trái ngay lối vào nhé! Tham quan vui vẻ nha!',
        hintReplyEn: 'Thank you! I am very excited.',
        keywords: ['thank', 'thanks', 'excited', 'great', 'left', 'ok', 'bye'],
      },
    ],
  },
  {
    id: 'cafe',
    titleVi: 'Gọi món ở quán ăn (Café)',
    settingVi: 'Luyện gọi đồ ăn & hỏi giá bằng tiếng Anh Flyers.',
    turns: [
      {
        assistantEn: 'Hi there! What would you like to eat or drink today?',
        assistantVi: 'Chào cậu! Hôm nay cậu muốn ăn hay uống gì nào?',
        hintReplyEn: 'I would like a sandwich and orange juice, please.',
        keywords: ['like', 'want', 'sandwich', 'pizza', 'juice', 'milk', 'tea', 'cake', 'please'],
      },
      {
        assistantEn: 'Would you like anything sweet for dessert, like strawberry ice cream?',
        assistantVi: 'Cậu có muốn thêm món tráng miệng ngọt như kem dâu không?',
        hintReplyEn: 'Yes, strawberry ice cream sounds delicious!',
        keywords: ['yes', 'no', 'ice', 'cream', 'chocolate', 'cake', 'thanks', 'please'],
      },
      {
        assistantEn: 'That will be five pounds altogether. Here you are!',
        assistantVi: 'Tổng cộng là 5 bảng nhé. Đồ của cậu đây!',
        hintReplyEn: 'Here is the money. Thank you!',
        keywords: ['thank', 'thanks', 'here', 'money', 'pounds', 'delicious', 'bye'],
      },
    ],
  },
];

export function startRoleplaySession(scenarioId?: string): RoleplaySessionState {
  const picked =
    ROLEPLAY_SCENARIOS.find((s) => s.id === scenarioId) ||
    ROLEPLAY_SCENARIOS[Math.floor(Math.random() * ROLEPLAY_SCENARIOS.length)];
  return {
    scenario: picked,
    turnIndex: 0,
    completed: false,
    userReplies: [],
  };
}

export function advanceRoleplaySession(
  state: RoleplaySessionState,
  userReply: string
): {
  nextState: RoleplaySessionState;
  praiseVi: string;
  nextAssistantEn?: string;
  nextAssistantVi?: string;
  xpEarned: number;
} {
  const clean = userReply.trim();
  const currentTurn = state.scenario.turns[state.turnIndex];
  const lower = clean.toLowerCase();
  const hitKeyword = currentTurn?.keywords.some((kw) => lower.includes(kw)) ?? false;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  const praiseVi = hitKeyword
    ? 'Phản xạ tiếng Anh rất tự nhiên!'
    : wordCount >= 2
    ? 'Cố gắng trả lời bằng cả câu rất tốt!'
    : `Mẹo nhỏ: lần tới cậu có thể nói "${currentTurn?.hintReplyEn || ''}" nhé!`;

  const nextIndex = state.turnIndex + 1;
  const isDone = nextIndex >= state.scenario.turns.length;

  const nextState: RoleplaySessionState = {
    scenario: state.scenario,
    turnIndex: nextIndex,
    completed: isDone,
    userReplies: [...state.userReplies, clean],
  };

  if (isDone) {
    return {
      nextState,
      praiseVi: `${praiseVi} Cậu đã hoàn thành 3 lượt hội thoại "${state.scenario.titleVi}"! +20 XP & +1 Bánh sao!`,
      xpEarned: 20,
    };
  }

  const upcoming = state.scenario.turns[nextIndex];
  return {
    nextState,
    praiseVi,
    nextAssistantEn: upcoming.assistantEn,
    nextAssistantVi: upcoming.assistantVi,
    xpEarned: 0,
  };
}
