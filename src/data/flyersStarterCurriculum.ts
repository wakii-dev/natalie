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
  AssignmentMode,
  Classroom,
  WorksheetQuestion,
  saveAssignmentToCloud,
  saveClassLessonToCloud,
  saveClassWorksheetToCloud,
} from '../utils/firestoreSync';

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

