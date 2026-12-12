export type GrammarExerciseType = 'choice' | 'fill' | 'order';

export interface GrammarFormulaCard {
  form: 'affirmative' | 'negative' | 'question';
  label: string;
  pattern: string;
  exampleEn: string;
  exampleVi: string;
}

export interface GrammarTransformCell {
  subjectLabel: string;
  subjectExample: string;
  affirmative: { sentence: string; highlight: string; vi: string };
  negative: { sentence: string; highlight: string; vi: string };
  question: { sentence: string; highlight: string; vi: string };
}

export interface GrammarSignalNote {
  word: string;
  meaning: string;
}

export interface GrammarMistakePair {
  wrong: string;
  right: string;
  reason: string;
}

export interface GrammarExercise {
  id: string;
  type: GrammarExerciseType;
  prompt: string;
  hint?: string;
  options?: string[];
  words?: string[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  explanation: string;
}

export interface GrammarTopic {
  id: string;
  order: number;
  unitTag: string;
  title: string;
  viTitle: string;
  levelLabel: string;
  summary: string;
  xpReward: number;
  formulas: GrammarFormulaCard[];
  transformerTitle: string;
  transformerHint: string;
  transformerRows: GrammarTransformCell[];
  signalWords: GrammarSignalNote[];
  watchOut: GrammarMistakePair[];
  exercises: GrammarExercise[];
}

export const FLYERS_GRAMMAR_TOPICS: GrammarTopic[] = [
  {
    id: 'present-simple',
    order: 1,
    unitTag: 'Unit 1 · Prepare 3 & Flyers',
    title: 'Present Simple & Adverbs of Frequency',
    viTitle: 'Thì Hiện tại đơn & Trạng từ tần suất',
    levelLabel: 'Cốt lõi Flyers',
    summary:
      'Diễn tả thói quen hằng ngày, thời khóa biểu ở trường và sự thật hiển nhiên. Nhớ chia -s/-es với He/She/It!',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Khẳng định (+)',
        pattern: 'I/You/We/They + V  |  He/She/It + V(s/es)',
        exampleEn: 'She studies English at school every Tuesday.',
        exampleVi: 'Bạn ấy học tiếng Anh ở trường vào mỗi thứ Ba.',
      },
      {
        form: 'negative',
        label: 'Phủ định (-)',
        pattern: 'S + do not (don’t) / does not (doesn’t) + V nguyên mẫu',
        exampleEn: "He doesn't go to the library on Sundays.",
        exampleVi: 'Bạn ấy không đi thư viện vào các ngày Chủ nhật.',
      },
      {
        form: 'question',
        label: 'Câu hỏi (?)',
        pattern: 'Do / Does + S + V nguyên mẫu?',
        exampleEn: 'Does your brother play chess after school?',
        exampleVi: 'Anh trai cậu có chơi cờ vua sau giờ học không?',
      },
    ],
    transformerTitle: 'Bảng biến hình động từ theo Chủ ngữ',
    transformerHint: 'Chạm chọn chủ ngữ và dạng câu (+ / - / ?) để xem động từ thay đổi thế nào.',
    transformerRows: [
      {
        subjectLabel: 'I / You / We / They',
        subjectExample: 'They',
        affirmative: {
          sentence: 'They always walk to school.',
          highlight: 'walk',
          vi: 'Họ luôn đi bộ tới trường (giữ nguyên động từ).',
        },
        negative: {
          sentence: "They don't walk to school on Sundays.",
          highlight: "don't walk",
          vi: 'Dùng don’t + động từ nguyên mẫu.',
        },
        question: {
          sentence: 'Do they walk to school every day?',
          highlight: 'Do ... walk',
          vi: 'Đưa Do lên đầu câu, động từ giữ nguyên.',
        },
      },
      {
        subjectLabel: 'He / She / It (Số ít)',
        subjectExample: 'Mia / He',
        affirmative: {
          sentence: 'Mia usually studies at 7 p.m.',
          highlight: 'studies',
          vi: 'Chủ ngữ số ít: study đổi y → ies (studies).',
        },
        negative: {
          sentence: "Mia doesn't study late at night.",
          highlight: "doesn't study",
          vi: 'Đã có doesn’t thì động từ trả về nguyên mẫu study!',
        },
        question: {
          sentence: 'Does Mia study English every day?',
          highlight: 'Does ... study',
          vi: 'Đưa Does lên đầu câu, động từ trả về nguyên mẫu.',
        },
      },
      {
        subjectLabel: 'Động từ To be (am / is / are)',
        subjectExample: 'Our class',
        affirmative: {
          sentence: 'Our class is always ready for the test.',
          highlight: 'is',
          vi: 'Với tính từ/danh từ, dùng am / is / are (không dùng do/does).',
        },
        negative: {
          sentence: "Our class isn't noisy during lessons.",
          highlight: "isn't",
          vi: 'Thêm not ngay sau is → isn’t.',
        },
        question: {
          sentence: 'Is your English class on Friday morning?',
          highlight: 'Is',
          vi: 'Đảo Is lên trước chủ ngữ.',
        },
      },
    ],
    signalWords: [
      { word: 'always / usually / often', meaning: 'luôn luôn / thường xuyên' },
      { word: 'sometimes / never', meaning: 'thỉnh thoảng / không bao giờ' },
      { word: 'every day / on Mondays', meaning: 'mỗi ngày / vào các thứ Hai' },
      { word: 'once / twice a week', meaning: 'một / hai lần một tuần' },
    ],
    watchOut: [
      {
        wrong: "She doesn't likes Maths.",
        right: "She doesn't like Maths.",
        reason: 'Sau don’t / doesn’t, động từ luôn ở dạng nguyên mẫu (bỏ -s/-es).',
      },
      {
        wrong: 'He go always to bed at 9.',
        right: 'He always goes to bed at 9.',
        reason: 'Trạng từ tần suất (always, usually...) đứng TRƯỚC động từ thường và SAU to be.',
      },
    ],
    exercises: [
      {
        id: 'ps-1',
        type: 'choice',
        prompt: 'My sister ______ her homework before dinner every evening.',
        options: ['do', 'does', 'doing', 'did'],
        correctAnswer: 'does',
        explanation: 'Chủ ngữ "My sister" là ngôi thứ 3 số ít và có "every evening" nên chia "does".',
      },
      {
        id: 'ps-2',
        type: 'fill',
        prompt: 'Điền dạng đúng của động từ trong ngoặc: Tom ______ (not / watch) TV on school days.',
        hint: 'Gợi ý: Dùng trợ động từ viết tắt doesn’t + động từ nguyên mẫu',
        correctAnswer: "doesn't watch",
        acceptedAnswers: ["doesn't watch", 'does not watch'],
        explanation: 'Tom là số ít nên câu phủ định dùng "doesn’t watch" (giữ nguyên watch).',
      },
      {
        id: 'ps-3',
        type: 'choice',
        prompt: 'Where ______ your cousins usually play badminton?',
        options: ['do', 'does', 'are', 'is'],
        correctAnswer: 'do',
        explanation: '"Your cousins" là danh từ số nhiều nên câu hỏi với động từ thường "play" dùng trợ động từ "do".',
      },
      {
        id: 'ps-4',
        type: 'order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh:',
        words: ['usually', 'We', 'breakfast', 'at', 'have', '7 a.m.'],
        correctAnswer: 'We usually have breakfast at 7 a.m.',
        explanation: 'Trạng từ tần suất "usually" đứng ngay trước động từ thường "have".',
      },
      {
        id: 'ps-5',
        type: 'fill',
        prompt: 'Chia động từ: A pilot ______ (fly) big planes across the world.',
        hint: 'Động từ kết thúc bằng phụ âm + y đổi thành -ies',
        correctAnswer: 'flies',
        explanation: '"A pilot" là số ít, động từ "fly" bỏ y thêm ies → "flies".',
      },
      {
        id: 'ps-6',
        type: 'choice',
        prompt: 'Chọn câu ĐÚNG ngữ pháp:',
        options: [
          'Ben is never late for class.',
          'Ben never is late for class.',
          'Ben are never late for class.',
          'Ben does never late for class.',
        ],
        correctAnswer: 'Ben is never late for class.',
        explanation: 'Trạng từ tần suất "never" đứng SAU động từ to be ("is").',
      },
    ],
  },
  {
    id: 'present-continuous',
    order: 2,
    unitTag: 'Unit 2 · Prepare 3 & Flyers',
    title: 'Present Continuous vs. Present Simple',
    viTitle: 'Hiện tại tiếp diễn & Phân biệt Hiện tại đơn',
    levelLabel: 'Cốt lõi Flyers',
    summary:
      'Diễn tả hành động đang xảy ra ngay lúc nói hoặc kế hoạch gần, và biết tránh các động từ trạng thái (like, know, want) không chia -ing.',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Khẳng định (+)',
        pattern: 'S + am / is / are + V-ing',
        exampleEn: 'Look! The students are writing a postcard now.',
        exampleVi: 'Nhìn kìa! Các học sinh đang viết bưu thiếp ngay bây giờ.',
      },
      {
        form: 'negative',
        label: 'Phủ định (-)',
        pattern: 'S + am not / isn’t / aren’t + V-ing',
        exampleEn: "I'm not wearing my school uniform today.",
        exampleVi: 'Hôm nay tớ không mặc đồng phục trường.',
      },
      {
        form: 'question',
        label: 'Câu hỏi (?)',
        pattern: 'Am / Is / Are + S + V-ing?',
        exampleEn: 'Are you waiting for the school bus at the moment?',
        exampleVi: 'Lúc này cậu đang đợi xe buýt trường phải không?',
      },
    ],
    transformerTitle: 'So sánh nhanh: Thói quen vs. Đang diễn ra',
    transformerHint: 'Chạm chọn nhóm chủ ngữ để thấy sự khác nhau giữa am/is/are + V-ing.',
    transformerRows: [
      {
        subjectLabel: 'I (Tôi)',
        subjectExample: 'I',
        affirmative: {
          sentence: 'I am drawing a map right now.',
          highlight: 'am drawing',
          vi: 'Chủ ngữ I luôn đi với am + V-ing.',
        },
        negative: {
          sentence: "I'm not playing games at the moment.",
          highlight: "not playing",
          vi: 'Phủ định: I am not (I’m not) + V-ing.',
        },
        question: {
          sentence: 'Am I sitting in the right seat?',
          highlight: 'Am ... sitting',
          vi: 'Đảo Am lên đầu câu; sit gấp đôi t → sitting.',
        },
      },
      {
        subjectLabel: 'He / She / It',
        subjectExample: 'Leo',
        affirmative: {
          sentence: 'Leo is running in the playground now.',
          highlight: 'is running',
          vi: 'run là 1 âm tiết phụ âm-nguyên âm-phụ âm → gấp đôi n: running.',
        },
        negative: {
          sentence: "Leo isn't riding his bicycle today.",
          highlight: "isn't riding",
          vi: 'ride tận cùng bằng e câm → bỏ e thêm ing: riding.',
        },
        question: {
          sentence: 'Is Leo studying for the quiz now?',
          highlight: 'Is ... studying',
          vi: 'Đảo Is lên đầu câu.',
        },
      },
      {
        subjectLabel: 'You / We / They',
        subjectExample: 'The children',
        affirmative: {
          sentence: 'The children are making a rocket model.',
          highlight: 'are making',
          vi: 'Danh từ số nhiều (children) đi với are + V-ing.',
        },
        negative: {
          sentence: "They aren't talking in the library.",
          highlight: "aren't talking",
          vi: 'Phủ định số nhiều dùng aren’t + V-ing.',
        },
        question: {
          sentence: 'What are they reading at the moment?',
          highlight: 'are ... reading',
          vi: 'Từ để hỏi đứng đầu câu rồi tới are + chủ ngữ + V-ing.',
        },
      },
    ],
    signalWords: [
      { word: 'now / right now / at the moment', meaning: 'ngay bây giờ / lúc này' },
      { word: 'Look! / Listen!', meaning: 'Nhìn kìa! / Nghe kìa! (đang xảy ra)' },
      { word: 'today / this week', meaning: 'hôm nay / tuần này (tạm thời)' },
      { word: 'like, love, want, know, understand', meaning: 'động từ chỉ cảm xúc/nhận thức → KHÔNG chia -ing' },
    ],
    watchOut: [
      {
        wrong: 'I am knowing the answer now.',
        right: 'I know the answer now.',
        reason: 'Các động từ trạng thái như know, want, like, love, understand không dùng ở thì tiếp diễn.',
      },
      {
        wrong: 'Look! The cat is swiming.',
        right: 'Look! The cat is swimming.',
        reason: 'Động từ 1 âm tiết kết thúc bằng 1 nguyên âm + 1 phụ âm (swim, run, sit) phải gấp đôi phụ âm cuối.',
      },
    ],
    exercises: [
      {
        id: 'pc-1',
        type: 'choice',
        prompt: 'Listen! Someone ______ the piano in the music room.',
        options: ['plays', 'is playing', 'are playing', 'play'],
        correctAnswer: 'is playing',
        explanation: 'Có câu cảm thán "Listen!" chỉ hành động đang diễn ra ngay lúc nói; "Someone" là số ít → "is playing".',
      },
      {
        id: 'pc-2',
        type: 'fill',
        prompt: 'Chia động từ: My dad usually drives to work, but today he ______ (take) the bus.',
        hint: '"today" diễn tả việc khác thói quen hôm nay',
        correctAnswer: 'is taking',
        explanation: 'Hành động tạm thời hôm nay trái với thói quen dùng Hiện tại tiếp diễn: take bỏ e thêm ing → "is taking".',
      },
      {
        id: 'pc-3',
        type: 'choice',
        prompt: 'Chọn đáp án đúng: We ______ ice cream! Let’s buy some.',
        options: ['are wanting', 'want', 'wants', 'is wanting'],
        correctAnswer: 'want',
        explanation: '"want" là động từ trạng thái nên không chia dạng V-ing, dùng thì Hiện tại đơn "want".',
      },
      {
        id: 'pc-4',
        type: 'fill',
        prompt: 'Viết dạng V-ing của động từ trong ngoặc: The boys are ______ (run) around the park.',
        correctAnswer: 'running',
        explanation: 'run → gấp đôi chữ n thành "running".',
      },
      {
        id: 'pc-5',
        type: 'order',
        prompt: 'Sắp xếp thành câu hỏi đúng:',
        words: ['doing', 'are', 'What', 'at the moment?', 'you'],
        correctAnswer: 'What are you doing at the moment?',
        explanation: 'Cấu trúc câu hỏi Wh- ở Hiện tại tiếp diễn: Wh- + are + you + V-ing?',
      },
      {
        id: 'pc-6',
        type: 'choice',
        prompt: 'Look at Anna! She ______ her raincoat because it’s sunny.',
        options: ["doesn't wear", "isn't wearing", "aren't wearing", 'not wearing'],
        correctAnswer: "isn't wearing",
        explanation: 'Tình huống đang diễn ra trước mắt ("Look at Anna!") → dùng phủ định Hiện tại tiếp diễn "isn’t wearing".',
      },
    ],
  },
  {
    id: 'past-simple',
    order: 3,
    unitTag: 'Unit 3 · Flyers Part 2 (V2)',
    title: 'Past Simple: Regular (-ed) & Irregular (V2)',
    viTitle: 'Thì Quá khứ đơn & Động từ V2 bất quy tắc',
    levelLabel: 'Trọng tâm kiểm tra',
    summary:
      'Kể lại chuyện đã xảy ra và kết thúc trong quá khứ. Điểm ăn trọn bài thi Flyers Part 2 là thuộc các cặp V1 → V2 bất quy tắc!',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Khẳng định (+)',
        pattern: 'S + V-ed / V2  |  S + was / were',
        exampleEn: 'Yesterday, we went to the museum and saw old maps.',
        exampleVi: 'Hôm qua, chúng tớ đã đi bảo tàng và xem các bản đồ cổ.',
      },
      {
        form: 'negative',
        label: 'Phủ định (-)',
        pattern: 'S + did not (didn’t) + V nguyên mẫu  |  wasn’t / weren’t',
        exampleEn: "She didn't buy any souvenirs last weekend.",
        exampleVi: 'Cuối tuần trước bạn ấy đã không mua quà lưu niệm nào.',
      },
      {
        form: 'question',
        label: 'Câu hỏi (?)',
        pattern: 'Did + S + V nguyên mẫu?  |  Was / Were + S ...?',
        exampleEn: 'Did you enjoy the school trip on Friday?',
        exampleVi: 'Cậu có thích chuyến dã ngoại của trường hôm thứ Sáu không?',
      },
    ],
    transformerTitle: 'Bảng biến hình Quá khứ đơn (V-ed / V2 / To be)',
    transformerHint: 'Nhớ quy tắc vàng: Khẳng định chia V2/-ed, nhưng có DID / DIDN’T thì trả về V1!',
    transformerRows: [
      {
        subjectLabel: 'Động từ có quy tắc (-ed)',
        subjectExample: 'visit → visited',
        affirmative: {
          sentence: 'We visited our grandparents last Sunday.',
          highlight: 'visited',
          vi: 'Động từ thường thêm -ed (visit → visited; study → studied).',
        },
        negative: {
          sentence: "We didn't visit the zoo last Sunday.",
          highlight: "didn't visit",
          vi: 'Có didn’t → bỏ -ed, trả về visit!',
        },
        question: {
          sentence: 'Did you visit the science museum?',
          highlight: 'Did ... visit',
          vi: 'Đưa Did lên đầu câu, visit giữ nguyên mẫu.',
        },
      },
      {
        subjectLabel: 'Động từ bất quy tắc (V2)',
        subjectExample: 'go → went',
        affirmative: {
          sentence: 'Emma went to London and bought a diary.',
          highlight: 'went ... bought',
          vi: 'go → went, buy → bought, see → saw, eat → ate, take → took.',
        },
        negative: {
          sentence: "Emma didn't go by train.",
          highlight: "didn't go",
          vi: 'Phủ định dùng didn’t + V1 (KHÔNG viết didn’t went!).',
        },
        question: {
          sentence: 'When did Emma go to London?',
          highlight: 'did ... go',
          vi: 'Câu hỏi dùng did + go (không dùng went).',
        },
      },
      {
        subjectLabel: 'Quá khứ của To be (was / were)',
        subjectExample: 'was / were',
        affirmative: {
          sentence: 'The weather was sunny, and we were very happy.',
          highlight: 'was ... were',
          vi: 'I/He/She/It dùng was; You/We/They dùng were.',
        },
        negative: {
          sentence: "The movie wasn't boring at all.",
          highlight: "wasn't",
          vi: 'To be quá khứ tự thêm not: wasn’t / weren’t (không dùng didn’t).',
        },
        question: {
          sentence: 'Were you at home yesterday afternoon?',
          highlight: 'Were',
          vi: 'Đảo Was/Were lên trước chủ ngữ.',
        },
      },
    ],
    signalWords: [
      { word: 'yesterday / yesterday morning', meaning: 'hôm qua / sáng hôm qua' },
      { word: 'last night / last week / last year', meaning: 'tối qua / tuần trước / năm ngoái' },
      { word: 'two days ago / an hour ago', meaning: 'hai ngày trước / một giờ trước' },
      { word: 'in 2024 / when I was seven', meaning: 'vào năm 2024 / hồi 7 tuổi' },
    ],
    watchOut: [
      {
        wrong: "Did you went to the cinema?",
        right: "Did you go to the cinema?",
        reason: 'Đã mượn trợ động từ "Did" thì động từ chính phải trở về nguyên mẫu "go".',
      },
      {
        wrong: "They didn't at school yesterday.",
        right: "They weren't at school yesterday.",
        reason: 'Không có động từ thường (chỉ có nơi chốn "at school") nên phải dùng "weren’t".',
      },
    ],
    exercises: [
      {
        id: 'past-1',
        type: 'choice',
        prompt: 'Last weekend, my family ______ a wonderful picnic near the lake.',
        options: ['have', 'has', 'had', 'having'],
        correctAnswer: 'had',
        explanation: 'Có "Last weekend" ở quá khứ, dạng V2 của "have" là "had".',
      },
      {
        id: 'past-2',
        type: 'fill',
        prompt: 'Điền V2 của động từ: She ______ (write) a long letter to her penfriend two days ago.',
        hint: 'Bắt đầu bằng chữ w...',
        correctAnswer: 'wrote',
        explanation: '"write" là động từ bất quy tắc, quá khứ V2 là "wrote".',
      },
      {
        id: 'past-3',
        type: 'choice',
        prompt: 'Why ______ you come to basketball practice yesterday?',
        options: ["wasn't", "didn't", "don't", "weren't"],
        correctAnswer: "didn't",
        explanation: 'Câu có động từ thường nguyên mẫu "come" ở quá khứ ("yesterday") → dùng trợ động từ "didn’t".',
      },
      {
        id: 'past-4',
        type: 'fill',
        prompt: 'Điền động từ To be quá khứ: ______ (Be) your friends tired after the football match?',
        correctAnswer: 'Were',
        acceptedAnswers: ['Were', 'were'],
        explanation: '"Your friends" là danh từ số nhiều ở quá khứ → dùng "Were".',
      },
      {
        id: 'past-5',
        type: 'order',
        prompt: 'Sắp xếp thành câu kể đúng thì Quá khứ đơn:',
        words: ['forgot', 'I', 'yesterday.', 'my', 'umbrella'],
        correctAnswer: 'I forgot my umbrella yesterday.',
        explanation: 'forget → forgot (quá khứ của forget). Thứ tự: Chủ ngữ + động từ V2 + tân ngữ + thời gian.',
      },
      {
        id: 'past-6',
        type: 'choice',
        prompt: 'Tìm câu SAI để tránh bẫy kiểm tra — câu nào dưới đây VIẾT ĐÚNG?',
        options: [
          'He did not saw the rainbow.',
          'We was very excited.',
          'They caught a big fish at the river.',
          'Did she bought a new backpack?',
        ],
        correctAnswer: 'They caught a big fish at the river.',
        explanation: 'catch → caught là V2 chuẩn! Các câu kia sai vì "did not saw", "We was", "Did she bought".',
      },
    ],
  },
  {
    id: 'there-prepositions',
    order: 4,
    unitTag: 'Unit 4 · My Place & City',
    title: 'There is / There are, Articles & Prepositions',
    viTitle: 'There is / are, Mạo từ (a/an/the) & Giới từ nơi chốn',
    levelLabel: 'Prepare 3 Unit 4',
    summary:
      'Miêu tả phòng ngủ, ngôi nhà và chỉ đường trong thành phố chuẩn xác như bài viết Cambridge Flyers Part 1 & Part 6.',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'There is / There are',
        pattern: 'There is + a/an + N ít (hoặc N không đếm được)  |  There are + N nhiều',
        exampleEn: 'There is a cozy armchair between the sofa and the lamp.',
        exampleVi: 'Có một chiếc ghế bành êm ái ở giữa ghế sô-pha và chiếc đèn.',
      },
      {
        form: 'negative',
        label: 'Phủ định & Câu hỏi',
        pattern: "There isn't / aren't any...  |  Is / Are there...?",
        exampleEn: 'Are there any supermarkets opposite the train station?',
        exampleVi: 'Có siêu thị nào ở đối diện ga tàu hỏa không?',
      },
      {
        form: 'question',
        label: 'Mạo từ a / an / the',
        pattern: 'a + phụ âm  |  an + nguyên âm (u,e,o,a,i)  |  the (đã xác định / duy nhất)',
        exampleEn: 'There is an old castle on the hill. The castle is huge!',
        exampleVi: 'Có một tòa lâu đài cổ trên đồi. Tòa lâu đài đó rất to!',
      },
    ],
    transformerTitle: 'Phân biệt nhanh a / an / the & There is / are',
    transformerHint: 'Chọn từng tình huống để xem cách dùng danh từ số ít, số nhiều và giới từ.',
    transformerRows: [
      {
        subjectLabel: '1 đồ vật / nơi chốn (Số ít)',
        subjectExample: 'a / an',
        affirmative: {
          sentence: 'There is an aquarium next to the park.',
          highlight: 'There is an',
          vi: 'aquarium bắt đầu bằng âm /ə/ nên dùng an + There is.',
        },
        negative: {
          sentence: "There isn't a bridge over this river.",
          highlight: "isn't a",
          vi: 'Số ít phủ định dùng There isn’t a/an.',
        },
        question: {
          sentence: 'Is there a post office near your house?',
          highlight: 'Is there a',
          vi: 'Hỏi 1 địa điểm: Is there a ...?',
        },
      },
      {
        subjectLabel: 'Nhiều đồ vật (Số nhiều)',
        subjectExample: 'some / any',
        affirmative: {
          sentence: 'There are two posters on the wall above the desk.',
          highlight: 'There are',
          vi: 'posters là số nhiều → dùng There are.',
        },
        negative: {
          sentence: "There aren't any cushions on the bed.",
          highlight: "aren't any",
          vi: 'Câu phủ định số nhiều thường đi với any.',
        },
        question: {
          sentence: 'Are there any pillows in the cupboard?',
          highlight: 'Are there any',
          vi: 'Câu hỏi số nhiều dùng Are there any ...?',
        },
      },
      {
        subjectLabel: 'Nhắc lại lần 2 / Duy nhất',
        subjectExample: 'the',
        affirmative: {
          sentence: 'The moon is shining behind the mountain.',
          highlight: 'The moon',
          vi: 'Mặt trăng (duy nhất) và vật đã nhắc trước đó đều dùng "the".',
        },
        negative: {
          sentence: 'The keys are not in front of the mirror.',
          highlight: 'in front of',
          vi: 'in front of = phía trước (ngược với behind = phía sau).',
        },
        question: {
          sentence: 'Where is the bank? — It’s opposite the cinema.',
          highlight: 'opposite',
          vi: 'opposite = đối diện (bên kia đường).',
        },
      },
    ],
    signalWords: [
      { word: 'between A and B', meaning: 'ở giữa A và B' },
      { word: 'next to / beside', meaning: 'ngay bên cạnh' },
      { word: 'opposite / in front of / behind', meaning: 'đối diện / phía trước / phía sau' },
      { word: 'above / under / inside', meaning: 'ở phía trên (không chạm) / ở dưới / bên trong' },
    ],
    watchOut: [
      {
        wrong: 'There is two books on the shelf.',
        right: 'There are two books on the shelf.',
        reason: '"two books" là số nhiều nên phải dùng "There are".',
      },
      {
        wrong: 'He wants to buy a umbrella and an uniform.',
        right: 'He wants to buy an umbrella and a uniform.',
        reason: 'Xét theo ÂM ĐỌC: "umbrella" (/ʌm-/) dùng "an"; "uniform" (/juː-/) bắt đầu bằng âm /j/ nên dùng "a"!',
      },
    ],
    exercises: [
      {
        id: 'tp-1',
        type: 'choice',
        prompt: '______ a warm rug and two soft cushions in the living room.',
        options: ['There are', 'There is', 'They are', 'Have'],
        correctAnswer: 'There is',
        explanation: 'Khi liệt kê bắt đầu bằng danh từ số ít "a warm rug", động từ hòa hợp theo danh từ đứng gần nhất → "There is".',
      },
      {
        id: 'tp-2',
        type: 'fill',
        prompt: 'Điền mạo từ (a / an / the): We waited for ______ hour at the bus stop.',
        hint: 'Chữ "h" trong "hour" là âm câm!',
        correctAnswer: 'an',
        explanation: '"hour" đọc là /ˈaʊə(r)/ (bắt đầu bằng nguyên âm) nên phải dùng "an hour".',
      },
      {
        id: 'tp-3',
        type: 'choice',
        prompt: 'The bakery is ______ the bookstore and the pharmacy.',
        options: ['opposite', 'between', 'under', 'above'],
        correctAnswer: 'between',
        explanation: 'Cấu trúc "between A and B" nghĩa là ở giữa hai địa điểm.',
      },
      {
        id: 'tp-4',
        type: 'order',
        prompt: 'Sắp xếp thành câu hỏi đúng:',
        words: ['Are', 'on', 'any', 'there', 'plates', 'the table?'],
        correctAnswer: 'Are there any plates on the table?',
        explanation: 'Câu hỏi số nhiều: Are there any + N(s/es) + cụm giới từ?',
      },
      {
        id: 'tp-5',
        type: 'fill',
        prompt: 'Điền giới từ đối nghĩa với "in front of": The cat is hiding ______ the curtain.',
        correctAnswer: 'behind',
        explanation: '"behind" nghĩa là ở phía sau (đối nghĩa với "in front of").',
      },
      {
        id: 'tp-6',
        type: 'choice',
        prompt: 'I see a puppy in the garden. ______ puppy is playing with a red ball.',
        options: ['A', 'An', 'The', 'Some'],
        correctAnswer: 'The',
        explanation: 'Con chó đã được nhắc ở câu đầu ("a puppy"), khi nhắc lại lần thứ 2 dùng mạo từ xác định "The".',
      },
    ],
  },
  {
    id: 'quantifiers-nouns',
    order: 5,
    unitTag: 'Unit 5 · Food & Shopping',
    title: 'Countable / Uncountable & Quantifiers',
    viTitle: 'Danh từ đếm được / không đếm được & Some, Any, Much, Many',
    levelLabel: 'Mẹo làm bài thi',
    summary:
      'Phân biệt danh từ đếm được (apples, eggs) và không đếm được (milk, cheese, money, homework) để chọn đúng some, any, much, many.',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Some & A lot of',
        pattern: 'some / a lot of + N đếm được số nhiều HOẶC N không đếm được',
        exampleEn: 'We need some butter and a lot of strawberries for the cake.',
        exampleVi: 'Chúng ta cần một ít bơ và rất nhiều dâu tây cho chiếc bánh.',
      },
      {
        form: 'negative',
        label: 'Any (Phủ định & Hỏi)',
        pattern: "isn't / aren't / don't have + any + N  |  Do you have any...?",
        exampleEn: "There isn't any orange juice left in the fridge.",
        exampleVi: 'Không còn chút nước cam nào trong tủ lạnh nữa.',
      },
      {
        form: 'question',
        label: 'How many vs. How much',
        pattern: 'How many + N số nhiều?  |  How much + N không đếm được?',
        exampleEn: 'How much sugar do you put in your tea?',
        exampleVi: 'Bạn cho bao nhiêu đường vào trà?',
      },
    ],
    transformerTitle: 'So sánh dùng lượng từ với 2 nhóm danh từ',
    transformerHint: 'Chạm từng nhóm để nắm chắc khi nào dùng many/few vs much/little.',
    transformerRows: [
      {
        subjectLabel: 'Đếm được số nhiều (apples, chairs)',
        subjectExample: 'apples',
        affirmative: {
          sentence: 'There are some fresh apples in the basket.',
          highlight: 'are some ... apples',
          vi: 'Dùng động từ số nhiều (are) + some / many / a lot of / a few.',
        },
        negative: {
          sentence: "There aren't many biscuits left in the tin.",
          highlight: "aren't many",
          vi: 'Số nhiều thường đi với aren’t any hoặc aren’t many.',
        },
        question: {
          sentence: 'How many sandwiches did you make?',
          highlight: 'How many',
          vi: 'Hỏi số lượng đếm được: How many + N(s/es)!',
        },
      },
      {
        subjectLabel: 'Không đếm được (water, rice, homework)',
        subjectExample: 'milk / homework',
        affirmative: {
          sentence: 'There is a lot of honey in this jar.',
          highlight: 'is a lot of honey',
          vi: 'Danh từ không đếm được KHÔNG thêm -s và luôn chia động từ số ít (is).',
        },
        negative: {
          sentence: "I don't have much homework tonight.",
          highlight: "much homework",
          vi: 'Không đếm được dùng much hoặc any (không dùng many).',
        },
        question: {
          sentence: 'How much cheese do we need for the pizza?',
          highlight: 'How much',
          vi: 'Hỏi lượng không đếm được (hoặc hỏi giá tiền): How much!',
        },
      },
      {
        subjectLabel: 'Lời mời lịch sự (Would you like...?)',
        subjectExample: 'Mẹo đặc biệt',
        affirmative: {
          sentence: 'Yes, I would like some lemonade, please.',
          highlight: 'some lemonade',
          vi: 'Câu trả lời đồng ý dùng some.',
        },
        negative: {
          sentence: 'No, thanks. I do not want any water right now.',
          highlight: 'any water',
          vi: 'Câu phủ định dùng any.',
        },
        question: {
          sentence: 'Would you like some pancakes with honey?',
          highlight: 'Would you like some',
          vi: 'Mẹo thi: Câu mời/đề nghị (Would you like... / Can I have...) dùng SOME chứ không dùng any!',
        },
      },
    ],
    signalWords: [
      { word: 'cheese, butter, flour, bread, rice', meaning: 'không đếm được (không thêm -s)' },
      { word: 'information, homework, weather, money', meaning: 'không đếm được (chia động từ is)' },
      { word: 'Would you like some...?', meaning: 'lời mời → dùng some dù là câu hỏi' },
      { word: 'a few (+ N nhiều) vs a little (+ N KĐĐ)', meaning: 'một vài / một chút' },
    ],
    watchOut: [
      {
        wrong: 'How many money is in your pocket?',
        right: 'How much money is in your pocket?',
        reason: '"money" (tiền nói chung) là danh từ không đếm được nên phải hỏi bằng "How much".',
      },
      {
        wrong: 'Do you want any tea? (khi mời khách)',
        right: 'Would you like some tea?',
        reason: 'Khi mời hoặc xin cái gì một cách lịch sự, ta dùng "some" trong câu hỏi.',
      },
    ],
    exercises: [
      {
        id: 'qn-1',
        type: 'choice',
        prompt: 'How ______ bottles of water should we bring for the picnic?',
        options: ['much', 'many', 'any', 'a little'],
        correctAnswer: 'many',
        explanation: '"bottles" là danh từ đếm được số nhiều nên phải đi với "How many".',
      },
      {
        id: 'qn-2',
        type: 'choice',
        prompt: 'Would you like ______ biscuits with your milk?',
        options: ['any', 'much', 'some', 'a'],
        correctAnswer: 'some',
        explanation: '"Would you like...?" là lời mời lịch sự nên ta dùng "some" thay cho "any".',
      },
      {
        id: 'qn-3',
        type: 'fill',
        prompt: 'Điền từ (some / any / much / many): There isn’t ______ butter in the bowl.',
        correctAnswer: 'any',
        acceptedAnswers: ['any', 'much'],
        explanation: 'Câu phủ định với danh từ không đếm được "butter" dùng "any" (hoặc "much").',
      },
      {
        id: 'qn-4',
        type: 'choice',
        prompt: 'The teacher gave us ______ useful information about the Flyers exam.',
        options: ['many', 'a few', 'some', 'an'],
        correctAnswer: 'some',
        explanation: '"information" là danh từ không đếm được nên không dùng a/an/many/a few; chọn "some".',
      },
      {
        id: 'qn-5',
        type: 'order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh:',
        words: ['much', 'How', 'do', 'you', 'flour', 'need?'],
        correctAnswer: 'How much flour do you need?',
        explanation: 'flour (bột mì) không đếm được → hỏi "How much flour do you need?".',
      },
      {
        id: 'qn-6',
        type: 'fill',
        prompt: 'Hoàn thành câu: There ______ (be) a lot of bread on the kitchen table.',
        correctAnswer: 'is',
        explanation: '"bread" là danh từ không đếm được nên động từ to be luôn chia số ít "is".',
      },
    ],
  },
  {
    id: 'comparatives-superlatives',
    order: 6,
    unitTag: 'Unit 6 · World & Nature',
    title: 'Comparatives & Superlatives',
    viTitle: 'So sánh hơn & So sánh nhất',
    levelLabel: 'Cốt lõi Flyers',
    summary:
      'So sánh 2 sự vật (-er / more ... than) và chọn ra vật đứng đầu nhóm (the -est / the most ...), cùng các tính từ bất quy tắc như good → better → best.',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Tính từ ngắn (1 âm tiết)',
        pattern: 'So sánh hơn: adj-er + than  |  So sánh nhất: the + adj-est',
        exampleEn: 'A cheetah is faster than a tiger, and it is the fastest land animal.',
        exampleVi: 'Báo săn nhanh hơn hổ, và là loài thú trên cạn nhanh nhất.',
      },
      {
        form: 'negative',
        label: 'Tính từ dài (2+ âm tiết)',
        pattern: 'more + adj + than  |  the most + adj',
        exampleEn: 'Science is more exciting than history, and space is the most exciting topic.',
        exampleVi: 'Khoa học thú vị hơn lịch sử, và vũ trụ là chủ đề thú vị nhất.',
      },
      {
        form: 'question',
        label: 'Bất quy tắc & Đuôi -y',
        pattern: 'good → better → the best  |  bad → worse → the worst  |  happy → happier',
        exampleEn: 'This comic book is better than the old one.',
        exampleVi: 'Cuốn truyện tranh này hay hơn cuốn cũ.',
      },
    ],
    transformerTitle: 'Thang so sánh trực quan (Gốc → Hơn → Nhất)',
    transformerHint: 'Chạm từng loại tính từ để thấy cách biến đổi chuẩn xác.',
    transformerRows: [
      {
        subjectLabel: 'Tính từ ngắn (tall / big / hot)',
        subjectExample: 'big',
        affirmative: {
          sentence: 'An elephant is big, and a whale is huge.',
          highlight: 'big',
          vi: 'Tính từ gốc miêu tả bình thường.',
        },
        negative: {
          sentence: 'An elephant is bigger than a giraffe.',
          highlight: 'bigger than',
          vi: 'big → gấp đôi g thành bigger + than!',
        },
        question: {
          sentence: 'The blue whale is the biggest animal in the ocean.',
          highlight: 'the biggest',
          vi: 'So sánh nhất luôn có THE phía trước: the biggest.',
        },
      },
      {
        subjectLabel: 'Đuôi -y & Tính từ dài',
        subjectExample: 'easy / interesting',
        affirmative: {
          sentence: 'This puzzle is easy, not difficult.',
          highlight: 'easy',
          vi: 'Tính từ 2 âm tiết tận cùng là -y (easy, happy, heavy) đổi giống tính từ ngắn.',
        },
        negative: {
          sentence: 'Part 1 is easier than Part 2, and music is more relaxing.',
          highlight: 'easier ... more relaxing',
          vi: 'easy → easier than; relaxing → more relaxing than.',
        },
        question: {
          sentence: 'That was the funniest and most interesting story!',
          highlight: 'the funniest ... most interesting',
          vi: 'funny → the funniest; interesting → the most interesting.',
        },
      },
      {
        subjectLabel: 'Tính từ bất quy tắc',
        subjectExample: 'good / bad / far',
        affirmative: {
          sentence: 'Our team had a good score today.',
          highlight: 'good',
          vi: 'good (tốt), bad (tệ), far (xa) biến đổi đặc biệt.',
        },
        negative: {
          sentence: 'My handwriting is better than last month.',
          highlight: 'better than',
          vi: 'good → better (KHÔNG dùng gooder hay more good!).',
        },
        question: {
          sentence: 'This is the best day of my summer holiday!',
          highlight: 'the best',
          vi: 'good → the best; bad → the worst; far → the farthest.',
        },
      },
    ],
    signalWords: [
      { word: 'than (so sánh 2 vật)', meaning: 'dùng -er hoặc more + adj' },
      { word: 'the ... in the world / of all', meaning: 'dùng so sánh nhất (the -est / the most)' },
      { word: 'good → better → the best', meaning: 'tốt → tốt hơn → tốt nhất' },
      { word: 'bad → worse → the worst', meaning: 'tệ → tệ hơn → tệ nhất' },
    ],
    watchOut: [
      {
        wrong: 'Mount Everest is more higher than Fansipan.',
        right: 'Mount Everest is higher than Fansipan.',
        reason: 'Không dùng đồng thời cả "more" và đuôi "-er" cho cùng một tính từ!',
      },
      {
        wrong: 'Today is the hotter day of the summer.',
        right: 'Today is the hottest day of the summer.',
        reason: 'Có "the ... of the summer" (so sánh nhất trong nhiều ngày) phải dùng "-est" (hottest).',
      },
    ],
    exercises: [
      {
        id: 'cs-1',
        type: 'choice',
        prompt: 'A bicycle is ______ than a motorbike, but it is greener.',
        options: ['slow', 'slower', 'slowest', 'more slow'],
        correctAnswer: 'slower',
        explanation: 'Có từ "than" so sánh 2 vật, "slow" là tính từ ngắn nên thêm -er → "slower".',
      },
      {
        id: 'cs-2',
        type: 'fill',
        prompt: 'Điền dạng so sánh nhất: Summer is the ______ (hot) season in my hometown.',
        hint: 'Chú ý gấp đôi phụ âm cuối',
        correctAnswer: 'hottest',
        explanation: 'hot là tính từ ngắn dạng phụ âm-nguyên âm-phụ âm → gấp đôi t thành "hottest".',
      },
      {
        id: 'cs-3',
        type: 'choice',
        prompt: 'Which film is ______, the dinosaur movie or the space adventure?',
        options: ['exciting', 'most exciting', 'more exciting', 'more excitinger'],
        correctAnswer: 'more exciting',
        explanation: 'So sánh giữa 2 bộ phim và "exciting" là tính từ dài → "more exciting".',
      },
      {
        id: 'cs-4',
        type: 'fill',
        prompt: 'Chia tính từ bất quy tắc: Your English pronunciation is much ______ (good) than before!',
        correctAnswer: 'better',
        explanation: 'So sánh hơn của "good" là "better".',
      },
      {
        id: 'cs-5',
        type: 'order',
        prompt: 'Sắp xếp thành câu so sánh nhất đúng:',
        words: ['the', 'is', 'Nile', 'river', 'The', 'longest', 'in Africa.'],
        correctAnswer: 'The Nile is the longest river in Africa.',
        explanation: 'Cấu trúc so sánh nhất: S + is + the + adj-est + danh từ + địa điểm.',
      },
      {
        id: 'cs-6',
        type: 'choice',
        prompt: 'This suitcase is very ______! Can you carry the lighter one?',
        options: ['heavy', 'heavier', 'heaviest', 'more heavy'],
        correctAnswer: 'heavy',
        explanation: 'Có từ "very" (rất) thì luôn đi với tính từ gốc nguyên dạng "heavy", không chia so sánh.',
      },
    ],
  },
  {
    id: 'modals-questions-time',
    order: 7,
    unitTag: 'Unit 7 · Flyers Skills & Time',
    title: 'Modals (Can / Must / Should) & Question Words',
    viTitle: 'Động từ khuyết thiếu, Từ để hỏi & Giờ giấc Flyers',
    levelLabel: 'Kỹ năng giao tiếp',
    summary:
      'Đặt câu hỏi chính xác với What time, How long, Whose, Which và dùng đúng can / could / must / should + động từ nguyên mẫu.',
    xpReward: 30,
    formulas: [
      {
        form: 'affirmative',
        label: 'Động từ khuyết thiếu',
        pattern: 'S + can / could / must / should + V nguyên mẫu (KHÔNG to, KHÔNG -s)',
        exampleEn: 'You must bring your student card, and you should arrive early.',
        exampleVi: 'Cậu phải mang thẻ học sinh và nên đến sớm.',
      },
      {
        form: 'negative',
        label: 'Phủ định đặc biệt',
        pattern: "can't / couldn't  |  mustn't (cấm)  |  shouldn't (không nên)",
        exampleEn: "We mustn't run in the science laboratory.",
        exampleVi: 'Chúng ta không được phép chạy trong phòng thí nghiệm khoa học.',
      },
      {
        form: 'question',
        label: 'Từ để hỏi & Giờ giấc',
        pattern: 'Whose (+ N)? | Which (+ N)? | How long? | What time? (quarter past / half past)',
        exampleEn: 'The library opens at quarter past eight (8:15).',
        exampleVi: 'Thư viện mở cửa lúc 8 giờ 15 phút.',
      },
    ],
    transformerTitle: 'Chọn đúng Từ để hỏi & Động từ khuyết thiếu',
    transformerHint: 'Chạm từng mục để nhớ cách hỏi sở hữu (Whose), chọn lựa (Which) và xin phép (Could).',
    transformerRows: [
      {
        subjectLabel: 'Xin phép & Khả năng (Can / Could)',
        subjectExample: 'can / could',
        affirmative: {
          sentence: 'When I was six, I could swim across the pool.',
          highlight: 'could swim',
          vi: 'could = quá khứ của can (đã có thể làm gì) hoặc câu xin phép lịch sự.',
        },
        negative: {
          sentence: "He couldn't find his dictionary yesterday.",
          highlight: "couldn't find",
          vi: 'Sau couldn’t luôn là V nguyên mẫu.',
        },
        question: {
          sentence: 'Could I borrow your highlighter for a minute?',
          highlight: 'Could I borrow',
          vi: 'Hỏi mượn lịch sự dùng Could I / May I + V nguyên mẫu?',
        },
      },
      {
        subjectLabel: 'Nội quy & Lời khuyên (Must / Should)',
        subjectExample: 'must / should',
        affirmative: {
          sentence: 'Students must listen carefully to the instructions.',
          highlight: 'must listen',
          vi: 'must diễn tả điều bắt buộc theo quy định.',
        },
        negative: {
          sentence: "You mustn't drop litter in the school yard.",
          highlight: "mustn't drop",
          vi: 'mustn’t = cấm tuyệt đối (khác với don’t have to = không cần).',
        },
        question: {
          sentence: 'Should we review our notes before the test?',
          highlight: 'Should ... review',
          vi: 'should = nên làm (lời khuyên nhẹ nhàng).',
        },
      },
      {
        subjectLabel: 'Whose vs. Which vs. How long',
        subjectExample: 'Wh- words',
        affirmative: {
          sentence: 'Whose pencil case is this? — It’s Linh’s.',
          highlight: 'Whose',
          vi: 'Whose + danh từ = Của ai? (khác Who’s = Who is).',
        },
        negative: {
          sentence: 'Which subject do you prefer: Art or Music?',
          highlight: 'Which',
          vi: 'Which dùng khi có các lựa chọn cụ thể.',
        },
        question: {
          sentence: 'How long does the journey take? — Half an hour.',
          highlight: 'How long',
          vi: 'How long hỏi khoảng thời gian (bao lâu) hoặc độ dài.',
        },
      },
    ],
    signalWords: [
      { word: 'Whose + N (Của ai)', meaning: 'khác với Who’s (= Who is / Who has)' },
      { word: 'half past seven (7:30)', meaning: 'bảy giờ rưỡi' },
      { word: 'quarter past nine (9:15)', meaning: 'chín giờ mười lăm' },
      { word: 'quarter to ten (9:45)', meaning: 'mười giờ kém mười lăm' },
    ],
    watchOut: [
      {
        wrong: 'She can speaks three languages.',
        right: 'She can speak three languages.',
        reason: 'Sau các động từ khuyết thiếu (can, could, must, should, will), động từ LUÔN nguyên mẫu (không -s, không to).',
      },
      {
        wrong: "Who's jacket is on the chair?",
        right: 'Whose jacket is on the chair?',
        reason: 'Hỏi chiếc áo thuộc về ai phải dùng "Whose" (sở hữu), không dùng "Who’s".',
      },
    ],
    exercises: [
      {
        id: 'mq-1',
        type: 'choice',
        prompt: '______ umbrella is this? Is it yours or Mai’s?',
        options: ["Who's", 'Whose', 'Who', 'Which'],
        correctAnswer: 'Whose',
        explanation: 'Hỏi quyền sở hữu ("của ai") đi trước danh từ "umbrella" phải dùng "Whose".',
      },
      {
        id: 'mq-2',
        type: 'choice',
        prompt: 'You ______ touch that hot oven! It is very dangerous.',
        options: ["should", "mustn't", "could", "can"],
        correctAnswer: "mustn't",
        explanation: 'Việc nguy hiểm bị cấm tuyệt đối → dùng "mustn’t".',
      },
      {
        id: 'mq-3',
        type: 'fill',
        prompt: 'Sửa động từ trong ngoặc: My little brother could ______ (ride) a bike when he was five.',
        correctAnswer: 'ride',
        explanation: 'Sau động từ khuyết thiếu "could", động từ luôn giữ nguyên mẫu "ride".',
      },
      {
        id: 'mq-4',
        type: 'choice',
        prompt: 'What time does the bus leave? — At "quarter past eight".',
        options: ['8:45', '7:45', '8:15', '8:30'],
        correctAnswer: '8:15',
        explanation: '"quarter past eight" là 15 phút qua 8 giờ = 8:15.',
      },
      {
        id: 'mq-5',
        type: 'order',
        prompt: 'Sắp xếp thành câu hỏi đúng:',
        words: ['How', 'does', 'long', 'take', 'it', 'to walk there?'],
        correctAnswer: 'How long does it take to walk there?',
        explanation: 'Cấu trúc hỏi mất bao lâu: How long does it take to + V?',
      },
      {
        id: 'mq-6',
        type: 'fill',
        prompt: 'Điền từ để hỏi (Which / How long / Whose): ______ club would you like to join, Chess or Art?',
        correctAnswer: 'Which',
        acceptedAnswers: ['Which', 'which'],
        explanation: 'Có sự lựa chọn cụ thể giữa "Chess or Art" → dùng "Which".',
      },
    ],
  },
];

export type GrammarTopicStatus = 'published' | 'draft';

export interface ClassGrammarTopic extends GrammarTopic {
  classId: string;
  teacherId: string;
  teacherName: string;
  status: GrammarTopicStatus;
  sourceBuiltInId?: string;
  updatedAtMs?: number;
}

export function mergeClassGrammarTopics(
  builtInTopics: GrammarTopic[],
  classTopics: ClassGrammarTopic[],
  includeDrafts: boolean
): ClassGrammarTopic[] {
  const byBuiltInId = new Map<string, ClassGrammarTopic>();
  const customTopics: ClassGrammarTopic[] = [];

  for (const item of classTopics) {
    const key = item.sourceBuiltInId || item.id;
    const isBuiltIn = builtInTopics.some((b) => b.id === key || b.id === item.id);
    if (isBuiltIn) {
      byBuiltInId.set(key, {
        ...item,
        sourceBuiltInId: key,
      });
    } else {
      customTopics.push(item);
    }
  }

  const mergedBuiltIns: ClassGrammarTopic[] = builtInTopics.map((builtIn) => {
    const override = byBuiltInId.get(builtIn.id);
    if (override) {
      return {
        ...override,
        id: override.id || builtIn.id,
        sourceBuiltInId: builtIn.id,
      };
    }
    return {
      ...builtIn,
      classId: 'default',
      teacherId: 'system',
      teacherName: 'Chương trình chuẩn Flyers',
      status: 'published',
      sourceBuiltInId: builtIn.id,
    };
  });

  const combined = [...mergedBuiltIns, ...customTopics].filter(
    (topic) => includeDrafts || topic.status === 'published'
  );

  combined.sort((a, b) => a.order - b.order || a.viTitle.localeCompare(b.viTitle, 'vi'));
  return combined;
}

const LESSON_GRAMMAR_TAG_REGEX = /^\[\[grammar:([a-zA-Z0-9_\-]+)\]\]\s*/i;

export function extractLessonGrammarTopicId(content: string): string | null {
  const lines = content.split('\n');
  for (const line of lines) {
    const match = line.trim().match(LESSON_GRAMMAR_TAG_REGEX);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

export function stripLessonGrammarTag(content: string): string {
  return content
    .split('\n')
    .filter((line) => !LESSON_GRAMMAR_TAG_REGEX.test(line.trim()))
    .join('\n')
    .replace(/^\n+/, '');
}

export function applyLessonGrammarTag(content: string, topicId: string | null | undefined): string {
  const stripped = stripLessonGrammarTag(content).trim();
  const cleanId = (topicId || '').trim();
  if (!cleanId) return stripped;
  return `[[grammar:${cleanId}]]\n${stripped}`;
}

export function extractLessonGrammarNotes(content: string): string[] {
  const cleanContent = stripLessonGrammarTag(content);
  const rawLines = cleanContent.split('\n');
  const captured: string[] = [];
  let inGrammarBlock = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    const lower = trimmed.toLowerCase();
    if (trimmed.startsWith('#')) {
      if (
        lower.includes('ngữ pháp') ||
        lower.includes('cấu trúc') ||
        lower.includes('grammar') ||
        lower.includes('mẫu câu')
      ) {
        inGrammarBlock = true;
        continue;
      }
      inGrammarBlock = false;
      continue;
    }

    if (inGrammarBlock && trimmed) {
      const clean = trimmed.replace(/^[-*]\s*/, '');
      if (clean) captured.push(clean);
    }
  }
  return captured;
}

export function buildGrammarNotesMarkdown(topic: GrammarTopic): string {
  const lines = [`## Ngữ pháp trọng tâm: ${topic.viTitle}`];
  for (const card of topic.formulas.slice(0, 3)) {
    lines.push(`- ${card.label}: ${card.pattern}`);
    if (card.exampleEn) {
      lines.push(`- Ví dụ: ${card.exampleEn}${card.exampleVi ? ` (${card.exampleVi})` : ''}`);
    }
  }
  if (topic.watchOut[0]) {
    lines.push(
      `- Lưu ý tránh sai: "${topic.watchOut[0].wrong}" -> đúng là "${topic.watchOut[0].right}".`
    );
  }
  return lines.join('\n');
}

export function matchGrammarTopicForLessonText(
  text: string,
  topics: GrammarTopic[] = FLYERS_GRAMMAR_TOPICS
): GrammarTopic {
  const pool = topics.length > 0 ? topics : FLYERS_GRAMMAR_TOPICS;
  const taggedId = extractLessonGrammarTopicId(text);
  if (taggedId) {
    const taggedMatch = pool.find((t) => t.id === taggedId);
    if (taggedMatch) return taggedMatch;
  }

  const findByKey = (keyword: string, fallbackIndex: number): GrammarTopic => {
    const byId = pool.find((t) => t.id.toLowerCase().includes(keyword));
    if (byId) return byId;
    return pool[fallbackIndex] || pool[0];
  };

  const lower = text.toLowerCase();
  if (
    lower.includes('past') ||
    lower.includes('v2') ||
    lower.includes('quá khứ') ||
    lower.includes('yesterday')
  ) {
    return findByKey('past', 2);
  }
  if (
    lower.includes('unit 4') ||
    lower.includes('my place') ||
    lower.includes('house') ||
    lower.includes('preposition') ||
    lower.includes('there is') ||
    lower.includes('town')
  ) {
    return findByKey('there-prepositions', 3);
  }
  if (
    lower.includes('continuous') ||
    lower.includes('tiếp diễn') ||
    lower.includes('unit 2') ||
    lower.includes('clothing')
  ) {
    return findByKey('present-continuous', 1);
  }
  if (
    lower.includes('food') ||
    lower.includes('some') ||
    lower.includes('many') ||
    lower.includes('much')
  ) {
    return findByKey('quantifiers', 4);
  }
  if (
    lower.includes('comparative') ||
    lower.includes('superlative') ||
    lower.includes('so sánh') ||
    lower.includes('nature')
  ) {
    return findByKey('comparatives', 5);
  }
  if (
    lower.includes('time') ||
    lower.includes('should') ||
    lower.includes('must') ||
    lower.includes('whose')
  ) {
    return findByKey('modals', 6);
  }
  return pool[0];
}

