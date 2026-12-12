import { User } from 'firebase/auth';
import {
  AT_SCHOOL_ITEMS,
  MY_PLACE_DEC03_ITEMS,
  MY_PLACE_DEC08_ITEMS,
  ORIGINAL_CORE_ITEMS,
  UNIT4_WRITING_ITEMS,
  VocabItem,
} from './flyersDecks';
import {
  ClassLevel,
  DICTATION_PACKS,
  UnitScope,
  getPart2DataForClass,
} from './flyersReviewData';
import { LOOK1_IMAGES } from './look1Images';
import {
  AssignmentMode,
  ClassLesson,
  Classroom,
  WorksheetQuestion,
  saveAssignmentToCloud,
  saveClassLessonToCloud,
  saveClassWorksheetToCloud,
  saveClassroomToCloud,
} from '../utils/firestoreSync';
import { buildClassPart2Exercises } from '../utils/part2Generator';

export interface StarterLessonTemplate {
  id: string;
  unitLabel: string;
  title: string;
  summary: string;
  content: string;
  vocabItems: VocabItem[];
}

export interface StarterWorksheetTemplate {
  id: string;
  lessonId: string;
  title: string;
  instructions: string;
  dueDate: string;
  questions: WorksheetQuestion[];
}

export interface StarterAssignmentTemplate {
  id: string;
  lessonId: string;
  title: string;
  subtitle: string;
  recommendedMode: AssignmentMode;
  dueDate: string;
  items: VocabItem[];
}

export const STARTER_LESSONS: StarterLessonTemplate[] = [
  {
    id: 'prep3-u4-my-place-1',
    unitLabel: 'Unit 4 · Buổi 1',
    title: 'My Place: Các loại nhà ở & Nội thất (Types of Houses & Furniture)',
    summary: 'Nhận biết các kiểu nhà ở, đồ nội thất trong gia đình và luyện mẫu câu There is / There are.',
    content: `# Mục tiêu buổi học
- Ghi nhớ 12 từ vựng chủ đề Ngôi nhà & Đồ nội thất (bungalow, cottage house, balcony, fridge, armchair...).
- Phân biệt được cách dùng "There is" (số ít / không đếm được) và "There are" (số nhiều) khi miêu tả căn phòng.
- Giới thiệu được ngôi nhà mơ ước bằng 3–4 câu tiếng Anh hoàn chỉnh.

# Kiến thức trọng tâm
## 1. Phân biệt các loại nhà ở thường gặp trong Cambridge Flyers
- Modern house / apartment: nhà hoặc căn hộ hiện đại, có nhiều cửa kính.
- Cottage house: ngôi nhà nhỏ ấm cúng ở vùng quê.
- Bungalow: nhà một tầng không có cầu thang.
- Wooden house: nhà làm bằng gỗ.

## 2. Cấu trúc miêu tả phòng với "There is / There are"
- Khẳng định số ít: There is a fridge in the kitchen. (Có một cái tủ lạnh trong bếp.)
- Khẳng định số nhiều: There are two armchairs in the living room. (Có hai chiếc ghế bành trong phòng khách.)
- Giới từ chỉ vị trí thường đi kèm: in (trong), on (trên), under (dưới), next to (bên cạnh), near (gần).

# Nhiệm vụ về nhà
- Bấm nút loa để nghe và đọc to toàn bộ 12 từ vựng trọng tâm bên dưới ít nhất 2 lượt.
- Nhấn "Luyện bộ từ bài này" để đạt 100% ở chế độ Gõ từ và Nghe chính tả.
- Hoàn thành Worksheet Unit 4 · Buổi 1 ngay sau khi đọc xong bài.`,
    vocabItems: MY_PLACE_DEC03_ITEMS.slice(0, 12),
  },
  {
    id: 'prep3-u4-my-place-2',
    unitLabel: 'Unit 4 · Buổi 2',
    title: 'My Place: Từ vựng mô tả không gian & Liên từ (Describing Places)',
    summary: 'Sử dụng tính từ miêu tả không gian sống (peaceful, bright, cosy...) và cấu trúc look similar to.',
    content: `# Mục tiêu buổi học
- Mở rộng vốn tính từ miêu tả nhà cửa và không gian sống (peaceful, comfortable, bright, quiet...).
- Sử dụng đúng các liên từ nối câu để đoạn văn tự nhiên hơn (however, also, because, so).

# Ghi chú ngữ pháp & diễn đạt
## 1. Miêu tả cảm giác về căn phòng hoặc ngôi nhà
- Dùng cấu trúc "It looks + tính từ" hoặc "It looks similar to..." (Trông giống với...).
- Khi khen không gian yên tĩnh, thoáng mát, ưu tiên các tính từ Flyers: peaceful (yên bình), bright (sáng sủa), comfortable (thoải mái).

## 2. Nối hai ý trái ngược hoặc bổ sung
- Dùng "and / also" để thêm thông tin tích cực.
- Dùng "but / however" để nêu điểm khác biệt (VD: The bedroom is small, but it is very cosy).

# Nhiệm vụ về nhà
- Nghe phát âm và ôn tập từ vựng bên dưới.
- Viết 3 câu miêu tả phòng ngủ của em có dùng ít nhất 2 tính từ đã học và hoàn thành Worksheet Buổi 2.`,
    vocabItems: MY_PLACE_DEC08_ITEMS.slice(0, 12),
  },
  {
    id: 'prep3-u4-at-school',
    unitLabel: 'Unit 4 · Buổi 3',
    title: 'At School: Môn học & Cách nói giờ (School Subjects & Telling Time)',
    summary: 'Thành thạo tên các môn học ở trường (science, geography, P.E., IT...) và cách nói giờ quarter past / half past.',
    content: `# Mục tiêu buổi học
- Đọc và viết chính xác tên các môn học phổ biến (science, art, geography, history, maths, music, P.E., IT).
- Nói đúng giờ giấc trong thời khóa biểu với "quarter past", "half past", "midday", "midnight".

# Kiến thức trọng tâm
## 1. Các môn học & động từ đi kèm
- We do experiments in science class. (Làm thí nghiệm trong giờ khoa học.)
- We study maps and rivers in geography. (Học bản đồ và sông ngòi trong môn địa lý.)
- Students learn coding in IT. (Học lập trình trong môn tin học.)

## 2. Cách đọc giờ chuẩn Prepare 3
- Giờ rưỡi (...:30) → half past + giờ (VD: 8:30 = half past eight).
- Giờ hơn 15 phút (...:15) → quarter past + giờ (VD: 7:15 = quarter past seven).
- 12:00 trưa → midday; 12:00 đêm → midnight.

# Nhiệm vụ về nhà
- Luyện gõ chính tả tên tất cả môn học để không viết thiếu chữ (đặc biệt là geography và language).
- Hoàn thành Worksheet Unit 4 · Buổi 3.`,
    vocabItems: AT_SCHOOL_ITEMS.slice(0, 12),
  },
  {
    id: 'prep3-u4-writing-skills',
    unitLabel: 'Unit 4 · Buổi 4',
    title: 'Writing Workshop: Viết về Thời khóa biểu & Câu lạc bộ (School Timetable)',
    summary: 'Luyện kỹ năng viết đoạn văn ngắn về thời khóa biểu, giờ giải lao và câu lạc bộ sau giờ học.',
    content: `# Mục tiêu buổi học
- Nắm chắc cụm từ chủ đề trường học: timetable, morning break, lunch break, after-school clubs.
- Phân biệt động từ quy tắc và bất quy tắc thông dụng (start - started, begin - began - begun, say - said).
- Nâng cấp câu văn bằng các tính từ khen ngợi (excellent, fantastic, brilliant, clever).

# Dàn ý viết đoạn văn 5–6 câu về trường học
## Bước 1: Mở đầu về thời gian vào học
- School starts at ... a.m. and finishes at ... p.m.

## Bước 2: Kể về môn học & giờ giải lao
- We have five lessons each day. Morning break is fifteen minutes long.

## Bước 3: Hoạt động sau giờ học
- After school, I join a club (chess / art / music) to improve my skills. It is fantastic!

# Nhiệm vụ về nhà
- Ôn tập 12 từ vựng trọng tâm bên dưới và làm Worksheet tổng hợp Writing Workshop.`,
    vocabItems: [...UNIT4_WRITING_ITEMS.slice(0, 8), ...ORIGINAL_CORE_ITEMS.slice(0, 4)],
  },
];

export const STARTER_WORKSHEETS: StarterWorksheetTemplate[] = [
  {
    id: 'ws-prep3-u4-my-place-1',
    lessonId: 'prep3-u4-my-place-1',
    title: 'Worksheet Buổi 1: Types of Houses & There is / There are',
    instructions: 'Hoàn thành 5 câu hỏi trắc nghiệm, điền từ và sắp xếp câu bên dưới rồi bấm Nộp bài.',
    dueDate: 'Cuối tuần này',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        prompt: 'Which type of house has no stairs because all rooms are on one floor?',
        options: ['bungalow', 'villa', 'castle', 'tower'],
        correctAnswer: 'bungalow',
        explanation: 'Bungalow là nhà 1 tầng nên không có cầu thang.',
        points: 2,
      },
      {
        id: 'q2',
        type: 'mcq',
        prompt: 'My grandparents live in a cosy ____ house in the countryside.',
        options: ['cottage', 'modern', 'wooden', 'noisy'],
        correctAnswer: 'cottage',
        explanation: 'Cottage house là ngôi nhà nhỏ ấm cúng ở vùng quê.',
        points: 2,
      },
      {
        id: 'q3',
        type: 'fill',
        prompt: 'A ____ house often has large glass windows and new furniture. (hiện đại)',
        correctAnswer: 'modern',
        hint: 'Từ bắt đầu bằng chữ m...',
        explanation: 'Modern nghĩa là hiện đại.',
        points: 2,
      },
      {
        id: 'q4',
        type: 'fill',
        prompt: 'There ____ two comfortable armchairs in the living room.',
        correctAnswer: 'are',
        hint: 'Two armchairs là danh từ số nhiều.',
        explanation: 'Dùng "There are" trước danh từ số nhiều.',
        points: 2,
      },
      {
        id: 'q5',
        type: 'sentence',
        prompt: 'Sắp xếp thành câu đúng: is / a / fridge / There / in / kitchen / the / .',
        correctAnswer: 'There is a fridge in the kitchen.',
        hint: 'Bắt đầu bằng There is...',
        explanation: 'There is + danh từ số ít + cụm giới từ chỉ nơi chốn.',
        points: 2,
      },
    ],
  },
  {
    id: 'ws-prep3-u4-my-place-2',
    lessonId: 'prep3-u4-my-place-2',
    title: 'Worksheet Buổi 2: Describing Places & Adjectives',
    instructions: 'Chọn đáp án đúng hoặc viết câu miêu tả ngôi nhà đúng ngữ pháp.',
    dueDate: 'Cuối tuần này',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        prompt: 'The countryside garden is very quiet and ____.',
        options: ['peaceful', 'crowded', 'heavy', 'ancient'],
        correctAnswer: 'peaceful',
        explanation: 'Peaceful nghĩa là yên bình, phù hợp với quiet.',
        points: 2,
      },
      {
        id: 'q2',
        type: 'fill',
        prompt: 'My sister’s bedroom looks similar ____ mine.',
        correctAnswer: 'to',
        hint: 'Cụm từ: look similar ...',
        explanation: 'Cấu trúc đúng là "look similar to" (trông giống với).',
        points: 2,
      },
      {
        id: 'q3',
        type: 'fill',
        prompt: 'Our living room is small, ____ it is very bright and cosy.',
        correctAnswer: 'but',
        hint: 'Liên từ nối hai ý tương phản.',
        explanation: 'Small (nhỏ) tương phản với bright and cosy (sáng và ấm cúng) nên dùng "but".',
        points: 2,
      },
      {
        id: 'q4',
        type: 'sentence',
        prompt: 'Sắp xếp thành câu đúng: stay / near / We / wooden / a / in / house / forest / the / .',
        correctAnswer: 'We stay in a wooden house near the forest.',
        hint: 'Chủ ngữ We + động từ stay...',
        explanation: 'We stay in a wooden house near the forest.',
        points: 4,
      },
    ],
  },
  {
    id: 'ws-prep3-u4-at-school',
    lessonId: 'prep3-u4-at-school',
    title: 'Worksheet Buổi 3: School Subjects & Time',
    instructions: 'Kiểm tra từ vựng các môn học và cách đọc giờ tiếng Anh.',
    dueDate: 'Tuần sau',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        prompt: 'We study maps, countries and rivers in ____.',
        options: ['geography', 'music', 'art', 'P.E.'],
        correctAnswer: 'geography',
        explanation: 'Geography là môn Địa lý.',
        points: 2,
      },
      {
        id: 'q2',
        type: 'mcq',
        prompt: 'Students do fun experiments in ____ class.',
        options: ['science', 'history', 'language', 'sport'],
        correctAnswer: 'science',
        explanation: 'Experiments (thí nghiệm) thuộc môn Khoa học (science).',
        points: 2,
      },
      {
        id: 'q3',
        type: 'fill',
        prompt: 'We eat lunch together at 12:00 p.m., which is called ____.',
        correctAnswer: 'midday',
        hint: 'Giữa trưa bắt đầu bằng mid...',
        explanation: 'Midday là 12 giờ trưa (khác với midnight là 12 giờ đêm).',
        points: 2,
      },
      {
        id: 'q4',
        type: 'fill',
        prompt: 'Our school bus arrives at 7:15 — ____ past seven.',
        correctAnswer: 'quarter',
        hint: '... giờ 15 phút dùng quarter past.',
        explanation: '7:15 đọc là quarter past seven.',
        points: 2,
      },
      {
        id: 'q5',
        type: 'sentence',
        prompt: 'Viết lại câu hoàn chỉnh: English / international / is / language / an / .',
        correctAnswer: 'English is an international language.',
        hint: 'Chủ ngữ là English...',
        explanation: 'Dùng mạo từ "an" trước nguyên âm "international".',
        points: 2,
      },
    ],
  },
  {
    id: 'ws-prep3-u4-writing-skills',
    lessonId: 'prep3-u4-writing-skills',
    title: 'Worksheet Buổi 4: School Timetable & Writing Practice',
    instructions: 'Ôn tập từ vựng viết bài và cấu trúc hỏi về thời khóa biểu.',
    dueDate: 'Tuần sau',
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        prompt: 'Look at your ____ to check what lessons we have on Monday.',
        options: ['timetable', 'beetle', 'midnight', 'fridge'],
        correctAnswer: 'timetable',
        explanation: 'Timetable nghĩa là thời khóa biểu.',
        points: 2,
      },
      {
        id: 'q2',
        type: 'fill',
        prompt: 'Reading English stories every day helps ____ your vocabulary. (cải thiện)',
        correctAnswer: 'improve',
        hint: 'Động từ bắt đầu bằng im...',
        explanation: 'Improve nghĩa là cải thiện, nâng cao.',
        points: 2,
      },
      {
        id: 'q3',
        type: 'fill',
        prompt: '____ long is morning break? — It is fifteen minutes.',
        correctAnswer: 'How',
        hint: 'Từ để hỏi về khoảng thời gian.',
        explanation: 'Dùng "How long...?" để hỏi kéo dài bao lâu.',
        points: 2,
      },
      {
        id: 'q4',
        type: 'sentence',
        prompt: 'Sắp xếp thành câu đúng: start / School / at / lessons / 8:00 a.m. / .',
        correctAnswer: 'School lessons start at 8:00 a.m.',
        hint: 'School lessons...',
        explanation: 'School lessons là chủ ngữ số nhiều nên động từ start giữ nguyên.',
        points: 4,
      },
    ],
  },
];

export const STARTER_ASSIGNMENTS: StarterAssignmentTemplate[] = [
  {
    id: 'asg-prep3-my-place',
    lessonId: 'prep3-u4-my-place-1',
    title: 'Luyện từ vựng Buổi 1: My Place (12 từ)',
    subtitle: 'Thực hành gõ từ và nghe chính tả 12 từ chủ đề Ngôi nhà & Nội thất.',
    recommendedMode: 'typing',
    dueDate: 'Cuối tuần này',
    items: MY_PLACE_DEC03_ITEMS.slice(0, 12),
  },
  {
    id: 'asg-prep3-at-school',
    lessonId: 'prep3-u4-at-school',
    title: 'Luyện từ vựng Buổi 3: At School (12 từ)',
    subtitle: 'Ôn các môn học và cụm từ chỉ thời gian trong trường học.',
    recommendedMode: 'dictation',
    dueDate: 'Tuần sau',
    items: AT_SCHOOL_ITEMS.slice(0, 12),
  },
];

export async function seedStarterCurriculumForClass(
  teacherUser: User,
  classroom: Classroom
): Promise<void> {
  for (const tpl of STARTER_LESSONS) {
    await saveClassLessonToCloud(teacherUser, {
      id: tpl.id,
      classId: classroom.id,
      unitLabel: tpl.unitLabel,
      title: tpl.title,
      summary: tpl.summary,
      content: tpl.content,
      vocabItems: tpl.vocabItems,
      status: 'published',
    });
  }

  for (const ws of STARTER_WORKSHEETS) {
    await saveClassWorksheetToCloud(teacherUser, {
      id: ws.id,
      classId: classroom.id,
      lessonId: ws.lessonId,
      title: ws.title,
      instructions: ws.instructions,
      dueDate: ws.dueDate,
      questions: ws.questions,
      status: 'published',
    });
  }

  for (const asg of STARTER_ASSIGNMENTS) {
    await saveAssignmentToCloud(teacherUser, {
      id: asg.id,
      classId: classroom.id,
      className: classroom.name,
      lessonId: asg.lessonId,
      title: asg.title,
      subtitle: asg.subtitle,
      recommendedMode: asg.recommendedMode,
      dueDate: asg.dueDate,
      status: 'open',
      items: asg.items,
    });
  }
}

function buildClassScopedId(prefix: string, rawPart: string, classId: string): string {
  const cleanPart = rawPart.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-');
  const cleanClass = classId.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-');
  const classTag = cleanClass.slice(-14) || 'cls';
  const maxPartLen = Math.max(8, 60 - prefix.length - classTag.length - 2);
  return `${prefix}-${cleanPart.slice(0, maxPartLen)}-${classTag}`.slice(0, 60);
}

export async function seedPart1ReviewAssignmentForClass(
  teacherUser: User,
  classroom: Classroom,
  packId = 'dec6-both',
  lessonId = ''
): Promise<string> {
  const pack = DICTATION_PACKS.find((p) => p.id === packId) || DICTATION_PACKS[0];
  const safeId = buildClassScopedId('asg-part1', pack.id, classroom.id);

  const items: VocabItem[] = pack.items.map((item) => ({
    id: `${pack.id}-${item.id}`,
    vi: item.vi,
    en: item.answer,
    acceptedEn: item.acceptAnswers,
    pos: item.boardTag,
    exampleVi: item.note || `Gợi ý 2 chữ đầu: ${item.prefix}...`,
  }));

  const title = `Part 1: ${pack.title}`.slice(0, 120);
  await saveAssignmentToCloud(teacherUser, {
    id: safeId,
    classId: classroom.id,
    className: classroom.name,
    lessonId,
    title,
    subtitle: `${pack.subtitle} (${items.length} từ · Nghe chính tả có gợi ý 2 chữ đầu)`.slice(
      0,
      300
    ),
    recommendedMode: 'dictation',
    dueDate: 'Tuần này',
    status: 'open',
    items,
  });

  return title;
}

function joinAcceptedAnswers(values: Array<string | undefined>): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(clean);
  }
  let joined = '';
  for (const v of unique) {
    const next = joined ? `${joined} / ${v}` : v;
    if (next.length > 295) break;
    joined = next;
  }
  return joined || (unique[0] || '').slice(0, 295);
}

function pickBalancedByUnit<T extends { unit: UnitScope }>(
  items: T[],
  limit: number,
  classLevel: ClassLevel
): T[] {
  const unitOrder: UnitScope[] = classLevel === 'A' ? [1, 2] : [1, 2, 4];
  const buckets = new Map<UnitScope, T[]>();
  unitOrder.forEach((u) => buckets.set(u, []));
  for (const item of items) {
    const bucket = buckets.get(item.unit);
    if (bucket) bucket.push(item);
  }
  const result: T[] = [];
  let round = 0;
  while (result.length < limit) {
    let addedInRound = false;
    for (const u of unitOrder) {
      const bucket = buckets.get(u) || [];
      if (round < bucket.length) {
        result.push(bucket[round]);
        addedInRound = true;
        if (result.length >= limit) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }
  return result;
}

export async function seedPart2ReviewWorksheetForClass(
  teacherUser: User,
  classroom: Classroom,
  classLevel: ClassLevel = 'B',
  lessonId = ''
): Promise<string> {
  const part2 = getPart2DataForClass(classLevel);
  const questions: WorksheetQuestion[] = [];

  // A. Verbs V1 -> V2 (8 balanced items across units)
  pickBalancedByUnit(part2.verbs, 8, classLevel).forEach((v, idx) => {
    questions.push({
      id: `p2-v-${idx + 1}`,
      type: 'fill',
      prompt: `[A · Quá khứ V2] Chia động từ "${v.v1}" sang dạng quá khứ V2 (${v.vi}):`.slice(0, 500),
      correctAnswer: v.v1 === 'travel' ? 'travelled / traveled' : v.v2,
      hint: `Bắt đầu bằng "${v.v2.slice(0, 2)}..."`,
      explanation: `${v.v1} -> ${v.v2} (${v.vi}) · ${v.boardSource}`,
      points: 5,
    });
  });

  // B. Synonyms / Antonyms with 2-letter prefix shown (8 balanced items across units)
  pickBalancedByUnit(part2.pairs, 8, classLevel).forEach((p, idx) => {
    const suffix = p.answer.toLowerCase().startsWith(p.prefix.toLowerCase())
      ? p.answer.slice(p.prefix.length)
      : '';
    questions.push({
      id: `p2-p-${idx + 1}`,
      type: 'fill',
      prompt: `[B · Đồng/Trái nghĩa] ${p.left} ${p.relation} ${p.prefix}____ (${p.relationLabel} · ${p.vi})`.slice(0, 500),
      correctAnswer: joinAcceptedAnswers([p.answer, suffix, ...(p.acceptAnswers ?? [])]),
      hint: `2 chữ cái đầu: "${p.prefix}..." (gõ cả từ hoặc phần còn thiếu)`,
      explanation: `${p.left} ${p.relation} ${p.answer} (${p.vi}) · ${p.boardSource}`,
      points: 5,
    });
  });

  // C. Word Bank Fill-in-the-Blanks (8 balanced items across units, single clean blank each)
  pickBalancedByUnit(part2.blanks, 8, classLevel).forEach((b, idx) => {
    let sentenceWithBlank = '';
    if (b.secondAnswer) {
      // Keep the first half filled so each worksheet item maps 1-to-1 with a single Word Bank choice
      if (b.id === 'b-18') {
        sentenceWithBlank = `${b.before}${b.answer}${b.after}${b.secondBefore || ''}____${b.secondAfter || ''}`;
        questions.push({
          id: `p2-b-${idx + 1}`,
          type: 'fill',
          prompt: `[C · Điền vào câu] ${sentenceWithBlank} (${b.viHint})`.slice(0, 500),
          correctAnswer: joinAcceptedAnswers([b.secondAnswer]),
          hint: `Dùng Word Bank phía trên · Nghĩa: ${b.viHint}`,
          explanation: `Đáp án đúng: ${b.secondAnswer} · ${b.boardSource}`,
          points: 5,
        });
        return;
      }
      sentenceWithBlank = `${b.before}____${b.after}${b.secondBefore || ''}${b.secondAnswer}${b.secondAfter || ''}`;
    } else {
      sentenceWithBlank = `${b.before}____${b.after}`;
    }

    questions.push({
      id: `p2-b-${idx + 1}`,
      type: 'fill',
      prompt: `[C · Điền vào câu] ${sentenceWithBlank} (${b.viHint})`.slice(0, 500),
      correctAnswer: joinAcceptedAnswers([b.answer, ...(b.acceptAnswers ?? [])]),
      hint: `Dùng Word Bank phía trên · Nghĩa: ${b.viHint}`,
      explanation: `Đáp án đúng: ${b.answer} · ${b.boardSource}`,
      points: 5,
    });
  });

  // D. Multiple Choice (10 balanced items across units)
  pickBalancedByUnit(part2.choices, 10, classLevel).forEach((c, idx) => {
    questions.push({
      id: `p2-c-${idx + 1}`,
      type: 'mcq',
      prompt: `[D · Trắc nghiệm] ${c.question}`.slice(0, 500),
      options: c.options,
      correctAnswer: c.answer.slice(0, 300),
      explanation: c.explanation,
      points: 5,
    });
  });

  // E. Vietnamese-to-English Translation with accepted variants (6 balanced items)
  pickBalancedByUnit(part2.translations, 6, classLevel).forEach((t, idx) => {
    questions.push({
      id: `p2-t-${idx + 1}`,
      type: 'sentence',
      prompt: `[E · Dịch sang tiếng Anh] ${t.vi}`.slice(0, 500),
      correctAnswer: joinAcceptedAnswers([t.answer, ...t.acceptAnswers]),
      hint: t.starter ? `Gợi ý mở đầu: ${t.starter}` : undefined,
      explanation: `Câu chuẩn: ${t.answer} · ${t.boardSource}`,
      points: 10,
    });
  });

  const scopeLabel = classLevel === 'A' ? 'Lớp A (Unit 1–2)' : 'Lớp B (Unit 1, 2 & 4)';
  const title = `Kiểm tra Part 2 · ${scopeLabel} (5 dạng A–E)`;
  const worksheetId = buildClassScopedId(
    'ws-part2',
    `class-${classLevel.toLowerCase()}`,
    classroom.id
  );

  await saveClassWorksheetToCloud(teacherUser, {
    id: worksheetId,
    classId: classroom.id,
    lessonId,
    title,
    instructions:
      'Làm đủ 5 phần: A (Quá khứ V2), B (Đồng/Trái nghĩa 2 chữ đầu), C (Điền câu với Word Bank), D (Trắc nghiệm) và E (Dịch câu).',
    dueDate: 'Tuần này',
    questions: questions.slice(0, 50),
    status: 'published',
  });

  return title;
}

export async function seedPart1FromLessonsForClass(
  teacherUser: User,
  classroom: Classroom,
  lessons: ClassLesson[],
  targetLessonId = 'all'
): Promise<string> {
  const sourceLessons =
    targetLessonId === 'all'
      ? lessons
      : lessons.filter((l) => l.id === targetLessonId);

  const seenWords = new Set<string>();
  const combinedItems: VocabItem[] = [];

  for (const les of sourceLessons) {
    for (const item of les.vocabItems) {
      const normalized = item.en.trim().toLowerCase();
      if (!normalized || seenWords.has(normalized)) continue;
      seenWords.add(normalized);
      combinedItems.push({
        id: item.id || `${les.id}-${combinedItems.length + 1}`,
        en: item.en.trim(),
        acceptedEn: item.acceptedEn,
        vi: item.vi.trim(),
        pos: item.pos || (les.unitLabel ? les.unitLabel : undefined),
        ipa: item.ipa,
        example: item.example,
        exampleVi: item.exampleVi,
        image: item.image,
      });
    }
  }

  if (combinedItems.length === 0) {
    throw new Error('Các Lesson đã chọn chưa có từ vựng nào.');
  }

  const singleLesson = targetLessonId !== 'all' ? sourceLessons[0] : undefined;
  const assignmentId = buildClassScopedId(
    'asg-part1',
    singleLesson ? `les-${singleLesson.id}` : 'all',
    classroom.id
  );

  const title = singleLesson
    ? `Part 1 · Chính tả: ${singleLesson.unitLabel || singleLesson.title}`.slice(0, 120)
    : `Part 1 · Tổng kiểm tra chính tả (${combinedItems.length} từ lớp ${classroom.name})`.slice(
        0,
        120
      );

  await saveAssignmentToCloud(teacherUser, {
    id: assignmentId,
    classId: classroom.id,
    className: classroom.name,
    lessonId: singleLesson ? singleLesson.id : '',
    title,
    subtitle: `Nghe phát âm và gõ từ gợi ý 2 chữ cái đầu từ giáo án của lớp (${combinedItems.slice(0, 300).length} từ).`,
    recommendedMode: 'dictation',
    dueDate: 'Tuần này',
    status: 'open',
    items: combinedItems.slice(0, 300),
  });

  return title;
}

export async function seedPart2FromLessonsForClass(
  teacherUser: User,
  classroom: Classroom,
  lessons: ClassLesson[],
  targetLessonId = 'all'
): Promise<string> {
  const sourceLessons =
    targetLessonId === 'all'
      ? lessons
      : lessons.filter((l) => l.id === targetLessonId);

  const seenWords = new Set<string>();
  const combinedItems: Array<VocabItem & { sourceLabel: string }> = [];

  for (const les of sourceLessons) {
    const sourceLabel = les.unitLabel || les.title;
    for (const item of les.vocabItems) {
      const en = item.en.trim();
      const vi = item.vi.trim();
      const normalized = en.toLowerCase();
      if (!en || !vi || seenWords.has(normalized)) continue;
      seenWords.add(normalized);
      combinedItems.push({
        id: item.id || `${les.id}-${combinedItems.length + 1}`,
        en,
        acceptedEn: item.acceptedEn,
        vi,
        pos: item.pos,
        ipa: item.ipa,
        example: item.example?.trim(),
        exampleVi: item.exampleVi?.trim(),
        image: item.image,
        sourceLabel,
      });
    }
  }

  if (combinedItems.length === 0) {
    throw new Error('Các Lesson đã chọn của lớp chưa có từ vựng nào.');
  }

  const generated = buildClassPart2Exercises(combinedItems, sourceLessons);
  const questions: WorksheetQuestion[] = [];
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  let sectionIdx = 0;

  // Past Simple V2 (extracted from lesson grammar notes)
  if (generated.verbs.length > 0) {
    const sec = letters[sectionIdx++];
    generated.verbs.forEach((v, idx) => {
      questions.push({
        id: `p2-v-${idx + 1}`,
        type: 'fill',
        prompt: `[${sec} · Quá khứ V2] Chia động từ "${v.v1}" sang dạng quá khứ V2 (${v.vi}):`.slice(0, 500),
        correctAnswer: v.v1 === 'travel' ? 'travelled / traveled' : v.v2.slice(0, 300),
        hint: `Bắt đầu bằng "${v.v2.slice(0, 2)}..."`,
        explanation: `${v.v1} → ${v.v2} (${v.vi}) · ${v.sourceLabel}`,
        points: 5,
      });
    });
  }

  // Synonyms / Antonyms (extracted from lesson notes)
  if (generated.pairs.length > 0) {
    const sec = letters[sectionIdx++];
    generated.pairs.forEach((p, idx) => {
      const suffix = p.answer.toLowerCase().startsWith(p.prefix.toLowerCase())
        ? p.answer.slice(p.prefix.length)
        : '';
      questions.push({
        id: `p2-p-${idx + 1}`,
        type: 'fill',
        prompt: `[${sec} · Đồng/Trái nghĩa] ${p.left} ${p.relation} ${p.prefix}____ (${p.relationLabel} · ${p.vi})`.slice(0, 500),
        correctAnswer: joinAcceptedAnswers([p.answer, suffix, ...(p.acceptAnswers ?? [])]),
        hint: `2 chữ cái đầu: "${p.prefix}..."`,
        explanation: `${p.left} ${p.relation} ${p.answer} (${p.vi}) · ${p.sourceLabel}`,
        points: 5,
      });
    });
  }

  // Contextual Fill-in-the-Blank with Word Bank
  if (generated.blanks.length > 0) {
    const sec = letters[sectionIdx++];
    generated.blanks.forEach((b, idx) => {
      questions.push({
        id: `p2-b-${idx + 1}`,
        type: 'fill',
        prompt: `[${sec} · Điền vào câu] ${b.before}____${b.after} (${b.viHint})`.slice(0, 500),
        correctAnswer: joinAcceptedAnswers([b.answer, ...(b.acceptAnswers ?? [])]),
        hint: `Chọn từ phù hợp trong Word Bank phía trên`,
        explanation: `Câu đúng: ${b.before}${b.answer}${b.after}`,
        points: 5,
      });
    });
  }

  // Grammar & Contextual Multiple Choice
  if (generated.choices.length > 0) {
    const sec = letters[sectionIdx++];
    generated.choices.forEach((c, idx) => {
      questions.push({
        id: `p2-c-${idx + 1}`,
        type: 'mcq',
        prompt: `[${sec} · Trắc nghiệm] ${c.question}`.slice(0, 500),
        options: c.options,
        correctAnswer: c.answer.slice(0, 300),
        explanation: c.explanation,
        points: 5,
      });
    });
  }

  // Clean Sentence Ordering (without trailing punctuation glued to a word)
  if (generated.sentences.length > 0) {
    const sec = letters[sectionIdx++];
    generated.sentences.forEach((s, idx) => {
      questions.push({
        id: `p2-s-${idx + 1}`,
        type: 'sentence',
        prompt: `[${sec} · Sắp xếp câu] ${s.scrambled}${s.endingMark ? ` (${s.endingMark})` : ''} (${s.viHint})`.slice(0, 500),
        correctAnswer: s.answer.slice(0, 300),
        hint: `Mở đầu bằng: "${s.answer.split(/\s+/).slice(0, 2).join(' ')}..."`,
        explanation: `Câu chuẩn: ${s.answer}`,
        points: 10,
      });
    });
  }

  // Vietnamese-to-English Translation (distinct from sentence ordering items)
  if (generated.translations.length > 0) {
    const sec = letters[sectionIdx++];
    generated.translations.forEach((t, idx) => {
      questions.push({
        id: `p2-t-${idx + 1}`,
        type: 'sentence',
        prompt: `[${sec} · Dịch sang tiếng Anh] ${t.vi}`.slice(0, 500),
        correctAnswer: joinAcceptedAnswers([t.answer, ...(t.acceptAnswers ?? [])]),
        hint: t.starter ? `Gợi ý mở đầu: ${t.starter}` : undefined,
        explanation: `Câu chuẩn: ${t.answer}`,
        points: 10,
      });
    });
  }

  // Fallback guarantee if lessons have vocab without example sentences or grammar notes
  if (questions.length === 0) {
    combinedItems.slice(0, 6).forEach((item, idx) => {
      const prefixLen = item.en.length >= 2 ? 2 : 1;
      questions.push({
        id: `p2-fb-${idx + 1}`,
        type: 'fill',
        prompt: `[A · Viết từ theo nghĩa] Viết từ tiếng Anh có nghĩa "${item.vi}"${item.pos ? ` (${item.pos})` : ''}:`.slice(0, 500),
        correctAnswer: item.en.slice(0, 300),
        hint: `Gợi ý ${prefixLen} chữ đầu: "${item.en.slice(0, prefixLen)}..."`,
        explanation: `${item.en} = ${item.vi}${item.ipa ? ` (${item.ipa})` : ''}`,
        points: 5,
      });
    });
  }

  const singleLesson = targetLessonId !== 'all' ? sourceLessons[0] : undefined;
  const worksheetId = buildClassScopedId(
    'ws-part2',
    singleLesson ? `les-${singleLesson.id}` : 'all',
    classroom.id
  );

  const title = singleLesson
    ? `Part 2 · Bài tập vận dụng: ${singleLesson.unitLabel || singleLesson.title}`.slice(0, 120)
    : `Part 2 · Bài tập vận dụng lớp ${classroom.name}`.slice(0, 120);

  await saveClassWorksheetToCloud(teacherUser, {
    id: worksheetId,
    classId: classroom.id,
    lessonId: singleLesson ? singleLesson.id : '',
    title,
    instructions:
      `Bài tập vận dụng Part 2 (Quá khứ V2, Word Bank, Trắc nghiệm ngữ pháp, Sắp xếp & Dịch câu) tạo từ giáo án lớp ${classroom.name}.`,
    dueDate: 'Tuần này',
    questions: questions.slice(0, 50),
    status: 'published',
  });

  return title;
}

export const DEMO_UNIT_VOCAB: VocabItem[] = [
  {
    id: 'demo-wild-1',
    vi: 'con sư tử',
    en: 'lion',
    pos: 'n',
    ipa: '/ˈlaɪən/',
    example: 'The lion rested under a tall tree in the wildlife park.',
    exampleVi: 'Con sư tử nằm nghỉ dưới một cái cây cao trong công viên hoang dã.',
    image: LOOK1_IMAGES.lion,
  },
  {
    id: 'demo-wild-2',
    vi: 'con nhím',
    en: 'hedgehog',
    pos: 'n',
    ipa: '/ˈhedʒhɒɡ/',
    example: 'A small hedgehog walked quietly across the garden at night.',
    exampleVi: 'Một chú nhím nhỏ đi nhẹ nhàng qua khu vườn vào ban đêm.',
    image: LOOK1_IMAGES.hedgehog,
  },
  {
    id: 'demo-wild-3',
    vi: 'con sứa',
    en: 'jellyfish',
    pos: 'n',
    ipa: '/ˈdʒelifɪʃ/',
    example: 'We saw a glowing jellyfish swimming near the glass wall.',
    exampleVi: 'Chúng tôi thấy một con sứa phát sáng đang bơi gần vách kính.',
    image: LOOK1_IMAGES.jellyfish,
  },
  {
    id: 'demo-wild-4',
    vi: 'con bạch tuộc',
    en: 'octopus',
    pos: 'n',
    ipa: '/ˈɒktəpəs/',
    example: 'An octopus has eight long arms and lives in the ocean.',
    exampleVi: 'Con bạch tuộc có tám xúc tu dài và sống dưới đại dương.',
    image: LOOK1_IMAGES.octopus,
  },
  {
    id: 'demo-wild-5',
    vi: 'côn trùng',
    en: 'insect',
    pos: 'n',
    ipa: '/ˈɪnsekt/',
    example: 'Every insect has six legs and a small body.',
    exampleVi: 'Mỗi loài côn trùng đều có sáu chân và cơ thể nhỏ bé.',
    image: LOOK1_IMAGES.insect,
  },
  {
    id: 'demo-wild-6',
    vi: 'cánh diều',
    en: 'kite',
    pos: 'n',
    ipa: '/kaɪt/',
    example: 'The children flew a colourful kite on the windy hill.',
    exampleVi: 'Các bạn nhỏ thả một cánh diều nhiều màu sắc trên ngọn đồi lộng gió.',
    image: LOOK1_IMAGES.kite,
  },
  {
    id: 'demo-wild-7',
    vi: 'ngủ',
    en: 'sleep',
    pos: 'v',
    ipa: '/sliːp/',
    example: 'Some wild animals sleep during the day and wake up at night.',
    exampleVi: 'Một số loài động vật hoang dã ngủ vào ban ngày và thức dậy vào ban đêm.',
    image: LOOK1_IMAGES.sleep,
  },
  {
    id: 'demo-wild-8',
    vi: 'người bạn',
    en: 'friend',
    pos: 'n',
    ipa: '/frend/',
    example: 'I visited the aquarium with my best friend last Saturday.',
    exampleVi: 'Tôi đã đi thủy cung cùng người bạn thân vào thứ Bảy tuần trước.',
    image: LOOK1_IMAGES.friend,
  },
];

export const DEMO_UNIT_LESSON: StarterLessonTemplate = {
  id: 'demo-unit-wildlife',
  unitLabel: 'Unit Demo · Wildlife & Nature',
  title: 'Wildlife Adventure: Động vật & Thiên nhiên quanh ta (Demo)',
  summary:
    'Bài học mẫu kết hợp trọn vẹn 3 bước: Ôn kiến thức & từ vựng trên lớp (Offline) → Nghe phát âm & Luyện từ (Online) → Làm Worksheet & Kiểm tra chấm điểm tự động.',
  content: `# Mục tiêu Unit Demo
- Nhận diện và viết đúng chính tả 8 từ vựng chủ đề Động vật & Hoạt động ngoài trời (lion, hedgehog, jellyfish, octopus, insect, kite, sleep, friend).
- Ôn tập cách dùng thì Quá khứ đơn (V2) để kể về chuyến đi tham quan sở thú hoặc thủy cung (visited, saw, flew, slept).
- Trải nghiệm trọn luồng học kết hợp: Đọc lại ghi chú bài học trên lớp → Nghe phát âm & luyện gõ từ online → Làm Worksheet chấm điểm tự động.

# Ghi chú ngữ pháp trọng tâm
## 1. Động từ Quá khứ đơn thường gặp khi kể chuyện
- see → saw (nhìn thấy): We saw a jellyfish and an octopus at the aquarium.
- fly → flew (thả diều / bay): The children flew a kite on the hill.
- sleep → slept (ngủ): The lion slept under a tall tree.

## 2. Phân biệt mạo từ "a" và "an" trước tên động vật
- Dùng "a" trước phụ âm: a lion, a hedgehog, a jellyfish, a kite.
- Dùng "an" trước nguyên âm (u, e, o, a, i): an octopus, an insect.

# Gợi ý tự học hiệu quả
- Trên lớp (Offline): Nghe cô giảng, ghi chú mẫu câu vào vở và đọc to từ vựng theo cặp.
- Ở nhà (Online): Bấm nghe phát âm từng từ bên dưới, đánh dấu đã học xong (+20 XP), sau đó luyện gõ từ và hoàn thành Worksheet để kiểm tra mức độ ghi nhớ.`,
  vocabItems: DEMO_UNIT_VOCAB,
};

export const DEMO_UNIT_WORKSHEET: StarterWorksheetTemplate = {
  id: 'ws-demo-unit-wildlife',
  lessonId: 'demo-unit-wildlife',
  title: 'Worksheet Demo: Wildlife Adventure & Past Simple',
  instructions:
    'Hoàn thành 5 câu hỏi bên dưới rồi bấm Nộp bài. Hệ thống sẽ chấm điểm tự động và lưu kết quả trực tiếp vào bảng điểm lớp học.',
  dueDate: 'Tuần này',
  questions: [
    {
      id: 'demo-q1',
      type: 'mcq',
      prompt: 'Which sea animal has eight long arms and lives in the ocean?',
      options: ['octopus', 'hedgehog', 'lion', 'kite'],
      correctAnswer: 'octopus',
      explanation: 'Octopus là con bạch tuộc có 8 xúc tu sống dưới đại dương.',
      points: 2,
    },
    {
      id: 'demo-q2',
      type: 'mcq',
      prompt: 'We use "____" before words starting with a vowel sound like "insect" or "octopus".',
      options: ['an', 'a', 'two', 'many'],
      correctAnswer: 'an',
      explanation: 'Dùng mạo từ "an" trước danh từ số ít bắt đầu bằng nguyên âm (an insect, an octopus).',
      points: 2,
    },
    {
      id: 'demo-q3',
      type: 'fill',
      prompt: 'A small ____ walked quietly across the garden at night. (con nhím)',
      correctAnswer: 'hedgehog',
      hint: 'Từ bắt đầu bằng chữ h...',
      explanation: 'Hedgehog nghĩa là con nhím.',
      points: 2,
    },
    {
      id: 'demo-q4',
      type: 'fill',
      prompt: 'Last Saturday, we ____ a bright jellyfish at the aquarium. (quá khứ của see)',
      correctAnswer: 'saw',
      hint: 'Dạng quá khứ V2 của động từ see.',
      explanation: 'See → saw (đã nhìn thấy).',
      points: 2,
    },
    {
      id: 'demo-q5',
      type: 'sentence',
      prompt: 'Sắp xếp thành câu đúng: flew / a / The / kite / children / hill / the / on / .',
      correctAnswer: 'The children flew a kite on the hill.',
      hint: 'Bắt đầu bằng The children...',
      explanation: 'The children flew a kite on the hill.',
      points: 2,
    },
  ],
};

export const DEMO_UNIT_ASSIGNMENT: StarterAssignmentTemplate = {
  id: 'asg-demo-unit-wildlife',
  lessonId: 'demo-unit-wildlife',
  title: 'Luyện từ vựng Demo: Wildlife & Nature (8 từ có tranh)',
  subtitle: 'Gõ từ, nghe phát âm và lật thẻ 8 từ vựng minh họa thuộc Unit Demo.',
  recommendedMode: 'typing',
  dueDate: 'Tuần này',
  items: DEMO_UNIT_VOCAB,
};

export async function seedDemoUnitForClass(
  teacherUser: User,
  classroom: Classroom
): Promise<void> {
  await saveClassLessonToCloud(teacherUser, {
    id: DEMO_UNIT_LESSON.id,
    classId: classroom.id,
    unitLabel: DEMO_UNIT_LESSON.unitLabel,
    title: DEMO_UNIT_LESSON.title,
    summary: DEMO_UNIT_LESSON.summary,
    content: DEMO_UNIT_LESSON.content,
    vocabItems: DEMO_UNIT_LESSON.vocabItems,
    status: 'published',
  });

  await saveClassWorksheetToCloud(teacherUser, {
    id: DEMO_UNIT_WORKSHEET.id,
    classId: classroom.id,
    lessonId: DEMO_UNIT_WORKSHEET.lessonId,
    title: DEMO_UNIT_WORKSHEET.title,
    instructions: DEMO_UNIT_WORKSHEET.instructions,
    dueDate: DEMO_UNIT_WORKSHEET.dueDate,
    questions: DEMO_UNIT_WORKSHEET.questions,
    status: 'published',
  });

  await saveAssignmentToCloud(teacherUser, {
    id: DEMO_UNIT_ASSIGNMENT.id,
    classId: classroom.id,
    className: classroom.name,
    lessonId: DEMO_UNIT_ASSIGNMENT.lessonId,
    title: DEMO_UNIT_ASSIGNMENT.title,
    subtitle: DEMO_UNIT_ASSIGNMENT.subtitle,
    recommendedMode: DEMO_UNIT_ASSIGNMENT.recommendedMode,
    dueDate: DEMO_UNIT_ASSIGNMENT.dueDate,
    status: 'open',
    items: DEMO_UNIT_ASSIGNMENT.items,
  });
}

export async function createDemoClassWithUnit(teacherUser: User): Promise<Classroom> {
  const demoClass: Classroom = {
    id: 'class-flyers-demo',
    teacherId: teacherUser.uid,
    teacherName: teacherUser.displayName || 'Ms.Như',
    name: 'Flyers Demo (Ms.Như)',
    gradeLevel: 'Cambridge A2 Flyers · Demo',
    description: 'Lớp mẫu dùng để xem và thử nghiệm trọn luồng bài học, luyện từ vựng và Worksheet chấm điểm tự động.',
    joinCode: 'DEMO-101',
    status: 'active',
  };

  await saveClassroomToCloud(teacherUser, demoClass);
  await seedDemoUnitForClass(teacherUser, demoClass);
  return demoClass;
}




