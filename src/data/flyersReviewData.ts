export type ClassLevel = 'A' | 'B';
export type UnitScope = 1 | 2 | 4;

export interface DictationItem {
  id: string;
  vi: string;
  prefix: string;
  answer: string;
  acceptAnswers?: string[];
  note?: string;
  boardTag: string;
}

export interface DictationPack {
  id: string;
  title: string;
  worksheetHeading: string;
  subtitle: string;
  dateLabel: string;
  description: string;
  includesUnit4?: boolean;
  items: DictationItem[];
}

export interface VerbExerciseItem {
  id: string;
  v1: string;
  v2: string;
  v3?: string;
  vi: string;
  boardSource: string;
  unit: UnitScope;
}

export interface PairExerciseItem {
  id: string;
  left: string;
  relation: '~' | '=' | '><';
  relationLabel: string;
  prefix: string;
  answer: string;
  acceptAnswers?: string[];
  vi: string;
  boardSource: string;
  unit: UnitScope;
}

export interface BlankExerciseItem {
  id: string;
  before: string;
  after: string;
  secondBefore?: string;
  secondAfter?: string;
  answer: string;
  secondAnswer?: string;
  acceptAnswers?: string[];
  viHint: string;
  boardSource: string;
  unit: UnitScope;
}

export interface ChoiceExerciseItem {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
  boardSource: string;
  unit: UnitScope;
}

export interface TranslationExerciseItem {
  id: string;
  vi: string;
  starter?: string;
  answer: string;
  acceptAnswers: string[];
  boardSource: string;
  unit: UnitScope;
}

export interface BoardPhoto {
  id: string;
  src: string;
  date: string;
  unit: string;
  title: string;
  topics: string;
}

export const BOARD_PHOTOS: BoardPhoto[] = [
  {
    id: 'board-dec6-unit4',
    src: '/assets/aistudio/image_6269cb47.png',
    date: 'Sunday, December 6th, 2026',
    unit: 'Unit 4: Writing',
    title: 'Unit 4 – Writing (Timetable, Clubs, Skills & Past)',
    topics:
      'timetable, lessons, break, lunch break, after-school clubs, start-started, begin-began-begun, How long?, minute, hour, a.m./p.m., another, second, program/programme, the past, beetle, frightening-frightened, excellent ~ brilliant, smart ~ clever ~ intelligent, skill, improve, join a club, weekend >< in the week, repeat, again',
  },
  {
    id: 'board-dec6-1',
    src: '/assets/aistudio/109d3d48-8f68-41f8-9ddf-d7781263f17f_45d0ecc7.jpg',
    date: 'Sunday, December 6th, 2026',
    unit: 'Unit 2: Flyers practice',
    title: 'Bảng 1 · Chính tả 4 dòng (Sách ôn tập: 9, 10, 11, 12, 18)',
    topics: 'though, there >< here, post-posted, quite, collect-collected, look lovely, After that, Before that, gym, bus trip, great, peak',
  },
  {
    id: 'board-dec6-2',
    src: '/assets/aistudio/511b0ce6-9f32-422e-b9ed-a3b2ba04a1ca_f2549161.jpg',
    date: 'Sunday, December 6th, 2026',
    unit: 'Unit 2: Flyers practice',
    title: 'Bảng 2 · Words (Nguồn đề mẫu Part 1)',
    topics: 'catch-caught, buy-bought, expensive >< cheap, lovely ~ cute, sell-sold, happy x unhappy, travel, some, a lot of, other, say-said, problem, change, too, also',
  },
  {
    id: 'sample-worksheet',
    src: '/assets/aistudio/e922eab6-8f15-476b-994f-d3e58ca1d2ba_10d36084.jpg',
    date: 'Mẫu tham khảo',
    unit: 'Unit 2: Flyers practice',
    title: 'Hình mẫu · Vocabulary Dictation (Part 1)',
    topics: 'Định dạng chính tả mẫu 01–30: nghĩa tiếng Việt + 2 chữ cái đầu màu đỏ + dòng kẻ viết từ tiếng Anh',
  },
  {
    id: 'board-nov29-1',
    src: '/assets/aistudio/081153d1-c75c-4b9f-8c62-39506c6d3fd3_730292d1.jpg',
    date: 'Sunday, November 29th, 2026',
    unit: 'Unit 2: Listening',
    title: 'Unit 2 Listening · Bảng 1 (Chép phạt 6 dòng)',
    topics: "busy, shopping centre, chemist's, cakeshop ~ bakery, railway station, car park, round the corner, opposite, go straight, turn left/right, drop, borrow, lend-lent, soon x later",
  },
  {
    id: 'board-nov29-2',
    src: '/assets/aistudio/e1d2d49d-c50d-4ce6-9706-2c4a058d0ef2_6377d6ad.jpg',
    date: 'Sunday, November 29th, 2026',
    unit: 'Unit 2: Listening',
    title: 'Unit 2 Listening · Bảng 2 (Chép phạt 6 dòng)',
    topics: 'actually, really, very, parking lot, pick up, fetch, collect, get, repair, walk through, walk along, understand-understood, remember-remembered, go back',
  },
  {
    id: 'board-nov22',
    src: '/assets/aistudio/80aab682-9ebe-40bb-98a4-59e69a1ffc73_80a83803.jpg',
    date: 'Sunday, November 22nd, 2026',
    unit: 'Unit 2: Practice',
    title: 'Shopping List & Phrasal Verbs',
    topics: 'fetch, need-needed, will-would, all here on the list, forget-forgot the shopping list, change-changed, get on >< get off, get in >< get out',
  },
  {
    id: 'board-nov8-town',
    src: '/assets/aistudio/ff4ce51b-6ca1-4477-93be-d38c392e93d4_a4755289.jpg',
    date: 'Sunday, November 8th, 2026',
    unit: 'Unit 2: Going to town',
    title: 'Places in Town, Transport & Health',
    topics: "airport, skyscrapers, ambulance, motorway, police station, hills, castle, bridge, museum, university, stadium, post office, pharmacy, traffic, fire engine, factory, sick/ill, take medicine",
  },
  {
    id: 'board-nov8-u1',
    src: '/assets/aistudio/77e029b9-5b5b-4b61-b73d-a092c6134c23_324e2fde.jpg',
    date: 'Sunday, November 8th, 2026',
    unit: 'Unit 1: Listening',
    title: 'Unit 1 Listening & Everyday Expressions',
    topics: 'put on ~ wear, close-closed, different, kind of / type of, wood vs woods, news, other, magazine, ready, a few things, Anything else?, try-tried, toothbrushes',
  },
  {
    id: 'board-nov7',
    src: '/assets/aistudio/46c4ff31-ebc4-4c41-b282-c55f9cdbaa9b_29def6f5.jpg',
    date: 'Saturday, November 7th, 2026',
    unit: 'Unit 1: Extended Reading',
    title: 'School Routine & Irregular Verbs',
    topics: 'late for school, find-found, look for, again, all the time, comb my hair, cycle to school, arrive-arrived, early x late, friendly x unfriendly, kind-unkind, forget-forgot, borrow-borrowed, bring-brought',
  },
  {
    id: 'board-nov1-1',
    src: '/assets/aistudio/6fc760f4-4514-4f99-b52d-9433bf602bd8_5b7ed36f.jpg',
    date: 'Sunday, November 1st, 2026',
    unit: 'Unit 1: Grammar & Vocabs',
    title: 'Compass Directions & -ed / -ing Adjectives',
    topics: 'younger sister, older brother, North/South/East/West, excited-exciting, interested-interesting, popular ~ famous, bored-boring',
  },
  {
    id: 'board-nov1-2',
    src: '/assets/aistudio/12394b9c-2dda-4500-8766-3211bceca795_5d785465.jpg',
    date: 'Sunday, November 1st, 2026',
    unit: 'Unit 1: Grammar & Vocabs',
    title: 'Appearance, Personality & Phrasal Verbs',
    topics: 'different from, look like, leave-left, naughty, clever ~ smart ~ intelligent, shout at someone, go away',
  },
  {
    id: 'board-nov1-3',
    src: '/assets/aistudio/efbc5978-408b-45f9-b77c-b6345e34349b_d2b9ede8.jpg',
    date: 'Sunday, November 1st, 2026',
    unit: 'Unit 1: Grammar & Vocabs',
    title: 'Feelings, Travel & Cost',
    topics: 'lonely, alone, understand-understood, go on vacation, vacation = holiday, wait for someone, secret, cost, France, French, comfortable',
  },
  {
    id: 'board-oct25',
    src: '/assets/aistudio/737c87c2-4df5-45bd-9531-d374f92ced2c_59fc7ec7.jpg',
    date: 'Sunday, October 25th, 2026',
    unit: 'Unit 1: Grammar',
    title: 'Diary, Tidiness & Indefinite Pronouns',
    topics: 'diary, look for, find, important, programme, put away, of course, clean up, anywhere, somewhere, everything, Be tidy',
  },
  {
    id: 'board-oct24',
    src: '/assets/aistudio/623d9d39-20a2-4d5e-abd6-c6fd63bf05b0_b62e235a.jpg',
    date: 'Sunday, October 24th, 2026',
    unit: 'Unit 1: Listening & Speaking',
    title: 'Morning Routine & Opposites',
    topics: 'time for school, get ready for school, shampoo-conditioner, vase, pillow, empty x full, noisy x quiet, tidy x untidy, break-broke-broken, throw-threw, rucksack = backpack, blanket',
  },
  {
    id: 'board-oct18-home',
    src: '/assets/aistudio/a262bfe1-1d98-4e7c-8806-af3a6fd5dd10_1a7c0f57.jpg',
    date: 'Sunday, October 18th, 2026',
    unit: 'Unit 1: Our home',
    title: 'Household Items & Mail',
    topics: 'fridge, cooker, bin, oven, shelf-shelves, mirror, comb, brush, telephone, stamp, envelope, drums, shampoo, mailman/postman',
  },
  {
    id: 'board-oct18-months',
    src: '/assets/aistudio/47e49dfd-37bb-4699-b54b-e431c11f1333_c2d4f602.jpg',
    date: 'Sunday, October 18th, 2026',
    unit: 'Months & Ordinals',
    title: 'Months of the Year & Ordinal Numbers',
    topics: 'year, month, January–December, first (1st) – twelfth (12th), When is your birthday?',
  },
  {
    id: 'board-oct18-numbers',
    src: '/assets/aistudio/0d1f0848-5418-42da-b551-a415a0eddb6d_18cd0301.jpg',
    date: 'Sunday, October 18th, 2026',
    unit: 'Starter & Numbers',
    title: 'Large Numbers & Everyday Actions',
    topics: 'mean, one=body, no one=nobody, husband-wife, hide and seek, count, this way, Come on ~ hurry up, hundreds & thousands',
  },
  {
    id: 'board-oct17',
    src: '/assets/aistudio/033f70cd-2d93-46bf-adda-01e0fba17281_d4aeb5f1.jpg',
    date: 'Saturday, October 17th, 2026',
    unit: 'Unit: Hello!',
    title: 'Family Tree & Full Names',
    topics: 'family tree, grandparents, parents, siblings, the only child, cousin, relatives, married, grown-up, adult, twin, surname/last name, first/given name, middle name',
  },
];

// Board 1 of Dec 6 (Hình 8 - Chính tả: 4 dòng)
const DEC6_BOARD1_ITEMS: DictationItem[] = [
  { id: 'd6b1-01', vi: 'Mặc dù vậy / tuy nhiên', prefix: 'th', answer: 'though', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-02', vi: 'Ở đó', prefix: 'th', answer: 'there', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-03', vi: 'Ở đây / đây', prefix: 'he', answer: 'here', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-04', vi: 'Đăng (V1)', prefix: 'po', answer: 'post', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-05', vi: 'Đã đăng (V2 — đọc đuôi /ɪd/)', prefix: 'po', answer: 'posted', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-06', vi: 'Khá là', prefix: 'qu', answer: 'quite', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-07', vi: 'Khá đẹp trai (khen đẹp trai)', prefix: 'qu', answer: 'quite handsome', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-08', vi: 'Thu thập (V1)', prefix: 'co', answer: 'collect', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-09', vi: 'Đã thu thập (V2 — đọc đuôi /ɪd/)', prefix: 'co', answer: 'collected', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-10', vi: 'Trông dễ thương / đáng yêu', prefix: 'lo', answer: 'look lovely', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-11', vi: 'Sau đó', prefix: 'af', answer: 'after that', acceptAnswers: ['After that'], boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-12', vi: 'Trước đó', prefix: 'be', answer: 'before that', acceptAnswers: ['Before that'], boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-13', vi: 'Trước giờ học', prefix: 'be', answer: 'before school', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-14', vi: 'Sau bữa ăn tối', prefix: 'af', answer: 'after dinner', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-15', vi: 'Phòng tập (n)', prefix: 'gy', answer: 'gym', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-16', vi: 'Chuyến đi bằng xe buýt (n)', prefix: 'a bu', answer: 'a bus trip', acceptAnswers: ['bus trip'], boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-17', vi: 'Tuyệt vời / rất tốt (~ amazing ~ fantastic)', prefix: 'gr', answer: 'great', boardTag: 'Dec 6 · Bảng 1' },
  { id: 'd6b1-18', vi: 'Đỉnh / cao điểm (adj)', prefix: 'pe', answer: 'peak', boardTag: 'Dec 6 · Bảng 1' },
];

// Board 2 of Dec 6 (Hình 9 - Exact match to Sample Worksheet Image 16)
const DEC6_BOARD2_ITEMS: DictationItem[] = [
  { id: 'd6b2-01', vi: 'Bắt xe buýt', prefix: 'ca', answer: 'catch a bus', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-02', vi: 'Bắt lấy / chụp lấy (V1)', prefix: 'ca', answer: 'catch', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-03', vi: 'Đã bắt lấy (V2/V3)', prefix: 'ca', answer: 'caught', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-04', vi: 'Mua (V1)', prefix: 'bu', answer: 'buy', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-05', vi: 'Đã mua (V2/V3)', prefix: 'bo', answer: 'bought', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-06', vi: 'Mắc / đắt', prefix: 'ex', answer: 'expensive', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-07', vi: 'Rẻ', prefix: 'ch', answer: 'cheap', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-08', vi: 'Đáng yêu / dễ thương', prefix: 'lo', answer: 'lovely', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-09', vi: 'Dễ thương', prefix: 'cu', answer: 'cute', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-10', vi: 'Bán (V1)', prefix: 'se', answer: 'sell', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-11', vi: 'Đã bán (V2/V3)', prefix: 'so', answer: 'sold', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-12', vi: 'Vui vẻ / hạnh phúc', prefix: 'ha', answer: 'happy', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-13', vi: 'Không vui / không hạnh phúc', prefix: 'un', answer: 'unhappy', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-14', vi: 'Đi du lịch (V1)', prefix: 'tr', answer: 'travel', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-15', vi: 'Đã đi du lịch (V2)', prefix: 'tr', answer: 'travelled', acceptAnswers: ['traveled'], boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-16', vi: 'Một vài / một ít', prefix: 'so', answer: 'some', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-17', vi: 'Rất nhiều (a lot of / lots of)', prefix: 'a lo', answer: 'a lot of', acceptAnswers: ['lots of', 'a lot of / lots of'], boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-18', vi: 'Khác / vật khác', prefix: 'ot', answer: 'other', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-19', vi: 'Những thứ khác', prefix: 'so', answer: 'some other things', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-20', vi: 'Nói (V1)', prefix: 'sa', answer: 'say', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-21', vi: 'Đã nói (V2/V3)', prefix: 'sa', answer: 'said', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-22', vi: 'Vậy nên / vì thế', prefix: 's', answer: 'so', boardTag: 'Dec 6 · Bảng 2', note: 'In print mode displays "so"' },
  { id: 'd6b2-23', vi: 'Muốn (V1)', prefix: 'wa', answer: 'want', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-24', vi: 'Đã muốn (V2)', prefix: 'wa', answer: 'wanted', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-25', vi: 'Vấn đề', prefix: 'pr', answer: 'problem', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-26', vi: 'Thay đổi / đổi (động từ)', prefix: 'ch', answer: 'change', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-27', vi: 'Tiền lẻ (danh từ)', prefix: 'ch', answer: 'change', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-28', vi: 'Quá nhỏ', prefix: 'to', answer: 'too small', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-29', vi: 'Cũng (đặt cuối câu)', prefix: 'to', answer: 'too', boardTag: 'Dec 6 · Bảng 2' },
  { id: 'd6b2-30', vi: 'Cũng / cũng vậy', prefix: 'al', answer: 'also', boardTag: 'Dec 6 · Bảng 2' },
];

// Nov 29 Boards (Hình 13 & Hình 15 - Unit 2 Listening)
const NOV29_ITEMS: DictationItem[] = [
  { id: 'n29-01', vi: 'Thật ra là', prefix: 'ac', answer: 'actually', boardTag: 'Nov 29 · Bảng 2' },
  { id: 'n29-02', vi: 'Thật sự, rất', prefix: 're', answer: 'really', boardTag: 'Nov 29 · Bảng 2' },
  { id: 'n29-03', vi: 'Bận rộn (adj)', prefix: 'bu', answer: 'busy', boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-04', vi: 'Trung tâm mua sắm', prefix: 'sh', answer: 'shopping centre', acceptAnswers: ['shopping center'], boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-05', vi: 'Hiệu thuốc (Anh-Anh)', prefix: 'ch', answer: "chemist's", acceptAnswers: ['chemists', 'chemist'], boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-06', vi: 'Cửa hàng bánh (~ bakery)', prefix: 'ca', answer: 'cakeshop', acceptAnswers: ['cake shop'], boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-07', vi: 'Tiệm bánh (~ cakeshop)', prefix: 'ba', answer: 'bakery', boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-08', vi: 'Ga tàu (~ train station)', prefix: 'ra', answer: 'railway station', boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-09', vi: 'Bãi đậu xe / chỗ đậu xe', prefix: 'ca', answer: 'car park', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-10', vi: 'Bãi đậu xe (Anh-Mỹ)', prefix: 'pa', answer: 'parking lot', boardTag: 'Nov 29 · Bảng 2' },
  { id: 'n29-11', vi: 'Ngay góc đường, quanh góc đường', prefix: 'ro', answer: 'round the corner', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-12', vi: 'Cuối đường', prefix: 'th', answer: 'the end of the road', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-13', vi: 'Đầu đường', prefix: 'th', answer: 'the top of the road', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-14', vi: 'Đối diện', prefix: 'op', answer: 'opposite', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-15', vi: 'Đi thẳng', prefix: 'go', answer: 'go straight', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-16', vi: 'Ngay bên ngoài', prefix: 'ju', answer: 'just outside', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-17', vi: 'Rẽ trái', prefix: 'tu', answer: 'turn left', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-18', vi: 'Rẽ phải', prefix: 'tu', answer: 'turn right', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-19', vi: 'Đi ngang qua', prefix: 'go', answer: 'go past', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-20', vi: 'Đi xuyên qua', prefix: 'wa', answer: 'walk through', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-21', vi: 'Đi dọc theo', prefix: 'wa', answer: 'walk along', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-22', vi: 'Làm rơi, rớt (V1)', prefix: 'dr', answer: 'drop', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-23', vi: 'Đã làm rơi (V2)', prefix: 'dr', answer: 'dropped', boardTag: 'Nov 29 · Bảng 1' },
  { id: 'n29-24', vi: 'Mượn (V1)', prefix: 'bo', answer: 'borrow', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-25', vi: 'Đã mượn (V2)', prefix: 'bo', answer: 'borrowed', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-26', vi: 'Còn gì nữa không?', prefix: 'An', answer: 'Anything else?', acceptAnswers: ['anything else', 'anything else?'], boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-27', vi: 'Hiểu (V1)', prefix: 'un', answer: 'understand', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-28', vi: 'Đã hiểu (V2)', prefix: 'un', answer: 'understood', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-29', vi: 'Nhớ (V1)', prefix: 're', answer: 'remember', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-30', vi: 'Đã ghi nhớ (V2)', prefix: 're', answer: 'remembered', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-31', vi: 'Quay lại', prefix: 'go', answer: 'go back', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-32', vi: 'Đón, lấy', prefix: 'pi', answer: 'pick up', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-33', vi: 'Lấy (đi lấy về)', prefix: 'fe', answer: 'fetch', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-34', vi: 'Sửa chữa', prefix: 're', answer: 'repair', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-35', vi: 'Có nghĩa là, ý là (V1)', prefix: 'me', answer: 'mean', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-36', vi: 'Cho mượn (V1)', prefix: 'le', answer: 'lend', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-37', vi: 'Đã cho mượn (V2)', prefix: 'le', answer: 'lent', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-38', vi: 'Sớm thôi', prefix: 'so', answer: 'soon', boardTag: 'Nov 29 · Bảng 1 & 2' },
  { id: 'n29-39', vi: 'Lát sau, sau đó', prefix: 'la', answer: 'later', boardTag: 'Nov 29 · Bảng 1 & 2' },
];

// Unit 2 Going to town & Nov 22 (Hình 17 & Hình 7)
const UNIT2_TOWN_ITEMS: DictationItem[] = [
  { id: 'u2t-01', vi: 'Sân bay', prefix: 'ai', answer: 'airport', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-02', vi: 'Khách sạn', prefix: 'ho', answer: 'hotel', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-03', vi: 'Tòa nhà chọc trời', prefix: 'sk', answer: 'skyscrapers', acceptAnswers: ['skyscraper'], boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-04', vi: 'Xe cứu thương', prefix: 'am', answer: 'ambulance', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-05', vi: 'Đường cao tốc', prefix: 'mo', answer: 'motorway', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-06', vi: 'Đồn cảnh sát', prefix: 'po', answer: 'police station', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-07', vi: 'Đồi / ngọn đồi', prefix: 'hi', answer: 'hills', acceptAnswers: ['hill'], boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-08', vi: 'Lâu đài', prefix: 'ca', answer: 'castle', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-09', vi: 'Cây cầu', prefix: 'br', answer: 'bridge', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-10', vi: 'Bảo tàng', prefix: 'mu', answer: 'museum', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-11', vi: 'Trường đại học', prefix: 'un', answer: 'university', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-12', vi: 'Sân vận động', prefix: 'st', answer: 'stadium', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-13', vi: 'Bưu điện', prefix: 'po', answer: 'post office', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-14', vi: 'Hiệu thuốc (~ chemist’s)', prefix: 'ph', answer: 'pharmacy', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-15', vi: 'Giao thông', prefix: 'tr', answer: 'traffic', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-16', vi: 'Kẹt xe / nhiều xe cộ', prefix: 'a lo', answer: 'a lot of traffic', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-17', vi: 'Nhân viên ngân hàng', prefix: 'ba', answer: 'banker', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-18', vi: 'Trạm cứu hỏa', prefix: 'fi', answer: 'fire station', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-19', vi: 'Xe cứu hỏa (fire truck / ...)', prefix: 'fi', answer: 'fire engine', acceptAnswers: ['fire truck'], boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-20', vi: 'Nhà máy', prefix: 'fa', answer: 'factory', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-21', vi: 'Bị bệnh / ốm (~ ill)', prefix: 'si', answer: 'sick', boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-22', vi: 'Uống thuốc (take ...)', prefix: 'ta', answer: 'take medicine', acceptAnswers: ['take pills'], boardTag: 'Nov 8 · Going to town' },
  { id: 'u2t-23', vi: 'Danh sách mua sắm', prefix: 'sh', answer: 'shopping list', boardTag: 'Nov 22 · Practice' },
  { id: 'u2t-24', vi: 'Lên xe (xe buýt, tàu)', prefix: 'ge', answer: 'get on', boardTag: 'Nov 22 · Practice' },
  { id: 'u2t-25', vi: 'Xuống xe (xe buýt, tàu)', prefix: 'ge', answer: 'get off', boardTag: 'Nov 22 · Practice' },
  { id: 'u2t-26', vi: 'Vào xe (xe hơi, taxi)', prefix: 'ge', answer: 'get in', boardTag: 'Nov 22 · Practice' },
  { id: 'u2t-27', vi: 'Ra khỏi xe (xe hơi, taxi)', prefix: 'ge', answer: 'get out', boardTag: 'Nov 22 · Practice' },
];

// Unit 1 Key Vocabulary across Oct 17 – Nov 8
const UNIT1_ITEMS: DictationItem[] = [
  { id: 'u1-01', vi: 'Cây phả hệ', prefix: 'fa', answer: 'family tree', boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-02', vi: 'Anh chị em ruột', prefix: 'si', answer: 'siblings', boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-03', vi: 'Con một', prefix: 'th', answer: 'the only child', boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-04', vi: 'Họ hàng', prefix: 're', answer: 'relatives', boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-05', vi: 'Người trưởng thành', prefix: 'gr', answer: 'grown-up', acceptAnswers: ['grown up'], boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-06', vi: 'Sinh đôi', prefix: 'tw', answer: 'twin', boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-07', vi: 'Họ (trong họ tên)', prefix: 'su', answer: 'surname', acceptAnswers: ['last name'], boardTag: 'Oct 17 · Hello!' },
  { id: 'u1-08', vi: 'Trốn tìm', prefix: 'hi', answer: 'hide and seek', boardTag: 'Oct 18 · Starter' },
  { id: 'u1-09', vi: 'Nhanh lên (~ Come on)', prefix: 'hu', answer: 'hurry up', boardTag: 'Oct 18 · Starter' },
  { id: 'u1-10', vi: 'Tủ lạnh', prefix: 'fr', answer: 'fridge', boardTag: 'Oct 18 · Our home' },
  { id: 'u1-11', vi: 'Bếp nấu / nồi cơm điện', prefix: 'co', answer: 'cooker', boardTag: 'Oct 18 · Our home' },
  { id: 'u1-12', vi: 'Lò nướng', prefix: 'ov', answer: 'oven', boardTag: 'Oct 18 · Our home' },
  { id: 'u1-13', vi: 'Ba lô (~ backpack)', prefix: 'ru', answer: 'rucksack', boardTag: 'Oct 18 · Our home' },
  { id: 'u1-14', vi: 'Bao thư / phong bì', prefix: 'en', answer: 'envelope', boardTag: 'Oct 18 · Our home' },
  { id: 'u1-15', vi: 'Gối ngủ', prefix: 'pi', answer: 'pillow', boardTag: 'Oct 24 · Listening' },
  { id: 'u1-16', vi: 'Chăn / mền', prefix: 'bl', answer: 'blanket', boardTag: 'Oct 24 · Listening' },
  { id: 'u1-17', vi: 'Ồn ào (>< quiet)', prefix: 'no', answer: 'noisy', boardTag: 'Oct 24 · Listening' },
  { id: 'u1-18', vi: 'Gọn gàng (>< untidy)', prefix: 'ti', answer: 'tidy', boardTag: 'Oct 24 · Listening' },
  { id: 'u1-19', vi: 'Nhật ký (n)', prefix: 'di', answer: 'diary', boardTag: 'Oct 25 · Grammar' },
  { id: 'u1-20', vi: 'Quan trọng (adj)', prefix: 'im', answer: 'important', boardTag: 'Oct 25 · Grammar' },
  { id: 'u1-21', vi: 'Chương trình (n)', prefix: 'pr', answer: 'programme', acceptAnswers: ['program'], boardTag: 'Oct 25 · Grammar' },
  { id: 'u1-22', vi: 'Cất đi', prefix: 'pu', answer: 'put away', boardTag: 'Oct 25 · Grammar' },
  { id: 'u1-23', vi: 'Dọn dẹp', prefix: 'cl', answer: 'clean up', boardTag: 'Oct 25 · Grammar' },
  { id: 'u1-24', vi: 'Hào hứng (cảm xúc của người)', prefix: 'ex', answer: 'excited', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-25', vi: 'Thú vị (tính chất sự vật)', prefix: 'in', answer: 'interesting', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-26', vi: 'Nổi tiếng (~ famous)', prefix: 'po', answer: 'popular', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-27', vi: 'Nghịch ngợm (adj)', prefix: 'na', answer: 'naughty', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-28', vi: 'Thông minh (~ smart)', prefix: 'cl', answer: 'clever', acceptAnswers: ['intelligent'], boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-29', vi: 'Cô đơn, cô độc (adj)', prefix: 'lo', answer: 'lonely', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-30', vi: 'Thoải mái, dễ chịu (adj)', prefix: 'co', answer: 'comfortable', boardTag: 'Nov 1 · Vocabs' },
  { id: 'u1-31', vi: 'Chải tóc', prefix: 'co', answer: 'comb my hair', boardTag: 'Nov 7 · Reading' },
  { id: 'u1-32', vi: 'Đến nơi (V1)', prefix: 'ar', answer: 'arrive', boardTag: 'Nov 7 · Reading' },
  { id: 'u1-33', vi: 'Tạp chí (n)', prefix: 'ma', answer: 'magazine', boardTag: 'Nov 8 · Listening' },
  { id: 'u1-34', vi: 'Sẵn sàng (adj)', prefix: 're', answer: 'ready', boardTag: 'Nov 8 · Listening' },
  { id: 'u1-35', vi: 'Bàn chải đánh răng (số nhiều)', prefix: 'to', answer: 'toothbrushes', boardTag: 'Nov 8 · Listening' },
];

// Unit 4 - Writing (Dec 6 - image_6269cb47.png)
const DEC6_UNIT4_ITEMS: DictationItem[] = [
  { id: 'u4w-01', vi: 'Thời khóa biểu (n)', prefix: 'ti', answer: 'timetable', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-02', vi: 'Bài học / tiết học (số nhiều)', prefix: 'le', answer: 'lessons', acceptAnswers: ['lesson'], boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-03', vi: 'Giờ nghỉ / làm vỡ, gãy (n, v)', prefix: 'br', answer: 'break', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-04', vi: 'Giờ nghỉ trưa', prefix: 'lu', answer: 'lunch break', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-05', vi: 'Câu lạc bộ sau giờ học', prefix: 'af', answer: 'after-school clubs', acceptAnswers: ['after school clubs', 'after-school club'], boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-06', vi: 'Bắt đầu (V1 — start)', prefix: 'st', answer: 'start', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-07', vi: 'Đã bắt đầu (V2 — start)', prefix: 'st', answer: 'started', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-08', vi: 'Bắt đầu (V1 — begin)', prefix: 'be', answer: 'begin', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-09', vi: 'Đã bắt đầu (V2 — begin)', prefix: 'be', answer: 'began', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-10', vi: 'Đã bắt đầu (V3 — begin)', prefix: 'be', answer: 'begun', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-11', vi: 'Mỗi tuần', prefix: 'ea', answer: 'each week', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-12', vi: 'Bao lâu?', prefix: 'Ho', answer: 'How long?', acceptAnswers: ['how long', 'how long?'], boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-13', vi: 'Phút (n)', prefix: 'mi', answer: 'minute', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-14', vi: 'Giờ / tiếng đồng hồ (n)', prefix: 'ho', answer: 'hour', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-15', vi: 'Một cái khác', prefix: 'an', answer: 'another', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-16', vi: 'Thứ hai; hoặc: giây', prefix: 'se', answer: 'second', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-17', vi: 'Quá khứ (the ...)', prefix: 'th', answer: 'the past', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-18', vi: 'Bọ cánh cứng (n)', prefix: 'be', answer: 'beetle', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-19', vi: 'Đáng sợ (gây ra nỗi sợ)', prefix: 'fr', answer: 'frightening', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-20', vi: 'Cảm thấy sợ hãi', prefix: 'fr', answer: 'frightened', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-21', vi: 'Tuyệt vời, xuất sắc (~ brilliant)', prefix: 'ex', answer: 'excellent', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-22', vi: 'Xuất sắc, tài giỏi (~ excellent)', prefix: 'br', answer: 'brilliant', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-23', vi: 'Thông minh (~ clever ~ smart)', prefix: 'in', answer: 'intelligent', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-24', vi: 'Kỹ năng (n)', prefix: 'sk', answer: 'skill', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-25', vi: 'Cải thiện, nâng cao (v)', prefix: 'im', answer: 'improve', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-26', vi: 'Tham gia 1 câu lạc bộ', prefix: 'jo', answer: 'join a club', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-27', vi: 'Cuối tuần (Sat, Sun)', prefix: 'we', answer: 'weekend', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-28', vi: 'Trong tuần (Mon – Fri)', prefix: 'in', answer: 'in the week', boardTag: 'Dec 6 · Unit 4' },
  { id: 'u4w-29', vi: 'Lặp lại, làm lại (v)', prefix: 're', answer: 'repeat', boardTag: 'Dec 6 · Unit 4' },
];

export const DICTATION_PACKS: DictationPack[] = [
  {
    id: 'dec6-both',
    title: 'Unit 2: Flyers Practice — Dec 6 (Cả 2 Bảng)',
    worksheetHeading: 'UNIT 2: FLYERS PRACTICE',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, December 6th, 2026 · 2 Bảng (48 từ)',
    description: 'Tổng hợp đầy đủ cả 2 bảng ngày 6/12/2026: Bảng 1 (Chính tả 4 dòng) và Bảng 2 (30 từ theo hình mẫu).',
    items: [...DEC6_BOARD1_ITEMS, ...DEC6_BOARD2_ITEMS],
  },
  {
    id: 'dec6-unit4',
    title: 'Unit 4: Writing — Dec 6 (Bảng mới · 29 từ)',
    worksheetHeading: 'UNIT 4: WRITING',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, December 6th, 2026 · Unit 4 Writing (29 từ)',
    description: 'Từ vựng bảng Unit 4 – Writing (timetable, break, clubs, begin-began-begun, frightening-frightened, improve, weekend, repeat...).',
    includesUnit4: true,
    items: DEC6_UNIT4_ITEMS,
  },
  {
    id: 'dec6-all3',
    title: 'Tất cả bảng Dec 6 — Unit 2 & Unit 4 (77 từ)',
    worksheetHeading: 'UNIT 2 & UNIT 4: FLYERS PRACTICE',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, December 6th, 2026 · 3 Bảng (77 từ)',
    description: 'Gộp toàn bộ 2 bảng Unit 2 Flyers Practice và bảng Unit 4 Writing ngày 6/12/2026.',
    includesUnit4: true,
    items: [...DEC6_BOARD1_ITEMS, ...DEC6_BOARD2_ITEMS, ...DEC6_UNIT4_ITEMS],
  },
  {
    id: 'dec6-board1',
    title: 'Unit 2: Dec 6 — Bảng 1 (Chính tả 4 dòng)',
    worksheetHeading: 'UNIT 2: FLYERS PRACTICE (BOARD 1)',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, December 6th, 2026 · Chính tả 4 dòng (18 từ)',
    description: 'Phần từ vựng từ bảng 1 ngày 6/12/2026 (Sách ôn tập: 9, 10, 11, 12, 18) theo đúng mẫu chính tả 2 chữ cái đầu.',
    items: DEC6_BOARD1_ITEMS,
  },
  {
    id: 'dec6-board2',
    title: 'Unit 2: Dec 6 — Bảng 2 (Đề mẫu 30 từ)',
    worksheetHeading: 'UNIT 2: FLYERS PRACTICE',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, December 6th, 2026 · Theo hình mẫu (30 từ)',
    description: '30 mục chính tả khớp hoàn toàn với hình mẫu từ bảng Words ngày 6/12/2026.',
    items: DEC6_BOARD2_ITEMS,
  },
  {
    id: 'nov29-both',
    title: 'Unit 2: Listening — Nov 29 (2 Bảng Chép Phạt)',
    worksheetHeading: 'UNIT 2: LISTENING & DIRECTIONS',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Sunday, November 29th, 2026 · 2 Bảng (39 từ)',
    description: 'Tổng hợp cả 2 bảng Unit 2 Listening (chỉ đường, cửa hàng, động từ bất quy tắc).',
    items: NOV29_ITEMS,
  },
  {
    id: 'unit2-town',
    title: 'Unit 2: Going to Town & Shopping (Nov 8 & 22)',
    worksheetHeading: 'UNIT 2: GOING TO TOWN & SHOPPING',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Nov 8th & Nov 22nd, 2026 · 27 từ',
    description: 'Địa điểm trong thành phố, phương tiện, sức khỏe và cụm động từ lên/xuống xe.',
    items: UNIT2_TOWN_ITEMS,
  },
  {
    id: 'unit1-review',
    title: 'Unit 1: Complete Review (Oct 17 – Nov 8)',
    worksheetHeading: 'UNIT 1: COMPREHENSIVE VOCABULARY REVIEW',
    subtitle: 'VOCABULARY DICTATION & PRACTICE',
    dateLabel: 'Oct 17th – Nov 8th, 2026 · 35 từ trọng tâm',
    description: 'Từ vựng trọng tâm Unit 1: Gia đình, đồ dùng trong nhà, tính từ -ed/-ing, sinh hoạt hằng ngày.',
    items: UNIT1_ITEMS,
  },
];

// PART 2 EXERCISES — Tagged by Unit (1, 2, or 4)
export const PART2_VERBS: VerbExerciseItem[] = [
  { id: 'v-01', v1: 'catch', v2: 'caught', v3: 'caught', vi: 'bắt lấy, chụp lấy', boardSource: 'Dec 6 · Unit 2', unit: 2 },
  { id: 'v-02', v1: 'buy', v2: 'bought', v3: 'bought', vi: 'mua', boardSource: 'Dec 6 · Unit 2', unit: 2 },
  { id: 'v-03', v1: 'sell', v2: 'sold', v3: 'sold', vi: 'bán', boardSource: 'Dec 6 & Nov 29', unit: 2 },
  { id: 'v-04', v1: 'say', v2: 'said', v3: 'said', vi: 'nói', boardSource: 'Dec 6 & Nov 7', unit: 2 },
  { id: 'v-05', v1: 'travel', v2: 'travelled', v3: 'travelled', vi: 'đi du lịch (hoặc traveled)', boardSource: 'Dec 6 · Unit 2', unit: 2 },
  { id: 'v-06', v1: 'post', v2: 'posted', v3: 'posted', vi: 'đăng (đuôi /ɪd/)', boardSource: 'Dec 6 · Unit 2', unit: 2 },
  { id: 'v-07', v1: 'collect', v2: 'collected', v3: 'collected', vi: 'thu thập (đuôi /ɪd/)', boardSource: 'Dec 6 · Unit 2', unit: 2 },
  { id: 'v-08', v1: 'understand', v2: 'understood', vi: 'hiểu', boardSource: 'Nov 29 & Nov 1', unit: 2 },
  { id: 'v-09', v1: 'lend', v2: 'lent', vi: 'cho mượn', boardSource: 'Nov 29 · Listening', unit: 2 },
  { id: 'v-10', v1: 'drop', v2: 'dropped', vi: 'làm rơi, rớt', boardSource: 'Nov 29 · Listening', unit: 2 },
  { id: 'v-11', v1: 'find', v2: 'found', vi: 'tìm thấy', boardSource: 'Nov 7 & Nov 1', unit: 1 },
  { id: 'v-12', v1: 'forget', v2: 'forgot', vi: 'quên', boardSource: 'Nov 7 & Nov 22', unit: 1 },
  { id: 'v-13', v1: 'bring', v2: 'brought', vi: 'mang theo', boardSource: 'Nov 7 · Reading', unit: 1 },
  { id: 'v-14', v1: 'break', v2: 'broke', v3: 'broken', vi: 'làm vỡ, hỏng', boardSource: 'Oct 24 · Listening', unit: 1 },
  { id: 'v-15', v1: 'throw', v2: 'threw', vi: 'ném, liệng', boardSource: 'Oct 24 · Listening', unit: 1 },
  { id: 'v-16', v1: 'leave', v2: 'left', vi: 'rời đi, bỏ lại', boardSource: 'Nov 1 · Vocabs', unit: 1 },
  { id: 'v-17', v1: 'give', v2: 'gave', vi: 'cho / sinh ra (give birth to)', boardSource: 'Oct 17 · Hello!', unit: 1 },
  { id: 'v-18', v1: 'go', v2: 'went', vi: 'đi (go on vacation)', boardSource: 'Nov 1 · Vocabs', unit: 1 },
  { id: 'v-19', v1: 'start', v2: 'started', vi: 'bắt đầu', boardSource: 'Dec 6 · Unit 4', unit: 4 },
  { id: 'v-20', v1: 'begin', v2: 'began', v3: 'begun', vi: 'bắt đầu', boardSource: 'Dec 6 · Unit 4', unit: 4 },
];

export const PART2_PAIRS: PairExerciseItem[] = [
  { id: 'p-01', left: 'expensive', relation: '><', relationLabel: 'trái nghĩa', prefix: 'ch', answer: 'cheap', vi: 'mắc >< rẻ', boardSource: 'Dec 6', unit: 2 },
  { id: 'p-02', left: 'lovely', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'cu', answer: 'cute', vi: 'đáng yêu ~ dễ thương', boardSource: 'Dec 6', unit: 2 },
  { id: 'p-03', left: 'happy', relation: '><', relationLabel: 'trái nghĩa', prefix: 'un', answer: 'unhappy', vi: 'vui vẻ >< không vui', boardSource: 'Dec 6', unit: 2 },
  { id: 'p-04', left: 'there', relation: '><', relationLabel: 'trái nghĩa', prefix: 'he', answer: 'here', vi: 'ở đó >< ở đây', boardSource: 'Dec 6', unit: 2 },
  { id: 'p-05', left: 'soon', relation: '><', relationLabel: 'trái nghĩa', prefix: 'la', answer: 'later', vi: 'sớm thôi >< lát sau', boardSource: 'Nov 29', unit: 2 },
  { id: 'p-06', left: 'cakeshop', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'ba', answer: 'bakery', vi: 'cửa hàng bánh', boardSource: 'Nov 29', unit: 2 },
  { id: 'p-07', left: "chemist's", relation: '~', relationLabel: 'đồng nghĩa', prefix: 'ph', answer: 'pharmacy', vi: 'hiệu thuốc', boardSource: 'Nov 8 & Nov 29', unit: 2 },
  { id: 'p-08', left: 'car park', relation: '=', relationLabel: 'đồng nghĩa', prefix: 'pa', answer: 'parking lot', vi: 'bãi đậu xe', boardSource: 'Nov 8 & Nov 29', unit: 2 },
  { id: 'p-09', left: 'railway station', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'tr', answer: 'train station', vi: 'ga tàu', boardSource: 'Nov 8 & Nov 29', unit: 2 },
  { id: 'p-10', left: 'get on', relation: '><', relationLabel: 'trái nghĩa', prefix: 'ge', answer: 'get off', vi: 'lên xe >< xuống xe', boardSource: 'Nov 22', unit: 2 },
  { id: 'p-11', left: 'get in', relation: '><', relationLabel: 'trái nghĩa', prefix: 'ge', answer: 'get out', vi: 'vào xe >< ra khỏi xe', boardSource: 'Nov 22', unit: 2 },
  { id: 'p-12', left: 'popular', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'fa', answer: 'famous', vi: 'nổi tiếng', boardSource: 'Nov 1', unit: 1 },
  { id: 'p-13', left: 'clever', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'sm', answer: 'smart', acceptAnswers: ['intelligent'], vi: 'thông minh', boardSource: 'Nov 1', unit: 1 },
  { id: 'p-14', left: 'vacation', relation: '=', relationLabel: 'đồng nghĩa', prefix: 'ho', answer: 'holiday', vi: 'kỳ nghỉ', boardSource: 'Nov 1', unit: 1 },
  { id: 'p-15', left: 'early', relation: '><', relationLabel: 'trái nghĩa', prefix: 'la', answer: 'late', vi: 'sớm >< trễ', boardSource: 'Oct 24 & Nov 7', unit: 1 },
  { id: 'p-16', left: 'empty', relation: '><', relationLabel: 'trái nghĩa', prefix: 'fu', answer: 'full', vi: 'trống rỗng >< đầy', boardSource: 'Oct 24', unit: 1 },
  { id: 'p-17', left: 'noisy', relation: '><', relationLabel: 'trái nghĩa', prefix: 'qu', answer: 'quiet', vi: 'ồn ào >< yên tĩnh', boardSource: 'Oct 24', unit: 1 },
  { id: 'p-18', left: 'tidy', relation: '><', relationLabel: 'trái nghĩa', prefix: 'un', answer: 'untidy', vi: 'gọn gàng >< bừa bộn', boardSource: 'Oct 24', unit: 1 },
  { id: 'p-19', left: 'friendly', relation: '><', relationLabel: 'trái nghĩa', prefix: 'un', answer: 'unfriendly', vi: 'thân thiện >< không thân thiện', boardSource: 'Nov 7', unit: 1 },
  { id: 'p-20', left: 'rucksack', relation: '=', relationLabel: 'đồng nghĩa', prefix: 'ba', answer: 'backpack', vi: 'ba lô', boardSource: 'Oct 18 & Oct 24', unit: 1 },
  { id: 'p-21', left: 'weekend', relation: '><', relationLabel: 'trái nghĩa', prefix: 'in', answer: 'in the week', vi: 'cuối tuần >< trong tuần', boardSource: 'Dec 6 · Unit 4', unit: 4 },
  { id: 'p-22', left: 'excellent', relation: '~', relationLabel: 'đồng nghĩa', prefix: 'br', answer: 'brilliant', acceptAnswers: ['fantastic', 'very good'], vi: 'tuyệt vời, xuất sắc', boardSource: 'Dec 6 · Unit 4', unit: 4 },
];

export const PART2_BLANKS: BlankExerciseItem[] = [
  {
    id: 'b-01',
    before: 'I am ',
    after: ', but riding a roller coaster is ',
    secondBefore: '',
    secondAfter: '.',
    answer: 'bored',
    secondAnswer: 'interesting',
    acceptAnswers: ['exciting'],
    viHint: 'Tôi cảm thấy chán, nhưng đi tàu lượn siêu tốc thì thú vị.',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'b-02',
    before: 'Can I change some ',
    after: '?',
    answer: 'change',
    viHint: 'Tôi có thể đổi một ít tiền lẻ không?',
    boardSource: 'Dec 6 · Unit 2',
    unit: 2,
  },
  {
    id: 'b-03',
    before: 'He looks like me because we are ',
    after: '.',
    answer: 'twins',
    acceptAnswers: ['twin'],
    viHint: 'Cậu ấy trông giống tôi vì chúng tôi là anh em sinh đôi.',
    boardSource: 'Nov 1 & Oct 17',
    unit: 1,
  },
  {
    id: 'b-04',
    before: "My mom's bracelet is ",
    after: '.',
    answer: 'broken',
    viHint: 'Chiếc vòng tay của mẹ tôi bị hỏng/đứt rồi.',
    boardSource: 'Oct 24 · Listening',
    unit: 1,
  },
  {
    id: 'b-05',
    before: 'There are many ',
    after: ' of food in my fridge.',
    answer: 'kinds',
    acceptAnswers: ['types'],
    viHint: 'Có rất nhiều loại đồ ăn trong tủ lạnh của tôi.',
    boardSource: 'Nov 8 · Unit 1',
    unit: 1,
  },
  {
    id: 'b-06',
    before: 'Is everything ',
    after: ' for the trip?',
    answer: 'ready',
    viHint: 'Mọi thứ đã sẵn sàng cho chuyến đi chưa?',
    boardSource: 'Nov 8 · Unit 1',
    unit: 1,
  },
  {
    id: 'b-07',
    before: "I can't find my ",
    after: ' anywhere!',
    answer: 'diary',
    viHint: 'Tôi không thể tìm thấy cuốn nhật ký của mình ở đâu cả!',
    boardSource: 'Oct 25 · Grammar',
    unit: 1,
  },
  {
    id: 'b-08',
    before: "Let's ",
    after: ' everything away and clean up the room.',
    answer: 'put',
    viHint: 'Hãy cất mọi thứ đi và dọn dẹp phòng nào.',
    boardSource: 'Oct 25 · Grammar',
    unit: 1,
  },
  {
    id: 'b-09',
    before: 'Go straight and turn ',
    after: ' at the end of the road.',
    answer: 'left',
    acceptAnswers: ['right'],
    viHint: 'Đi thẳng và rẽ trái (hoặc phải) ở cuối đường.',
    boardSource: 'Nov 29 · Listening',
    unit: 2,
  },
  {
    id: 'b-10',
    before: 'You can buy medicine at the ',
    after: '.',
    answer: "chemist's",
    acceptAnswers: ['pharmacy', 'chemists'],
    viHint: 'Bạn có thể mua thuốc ở hiệu thuốc.',
    boardSource: 'Nov 8 & Nov 29',
    unit: 2,
  },
  {
    id: 'b-11',
    before: 'My brother is different ',
    after: ' me.',
    answer: 'from',
    viHint: 'Anh trai tôi khác với tôi.',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'b-12',
    before: 'She forgot the shopping ',
    after: ' at home.',
    answer: 'list',
    viHint: 'Cô ấy quên danh sách mua sắm ở nhà.',
    boardSource: 'Nov 22 · Practice',
    unit: 2,
  },
  {
    id: 'b-13',
    before: 'We went on ',
    after: ' to France last summer.',
    answer: 'vacation',
    acceptAnswers: ['holiday'],
    viHint: 'Chúng tôi đã đi nghỉ dưỡng ở Pháp mùa hè năm ngoái.',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'b-14',
    before: 'My birthday is ',
    after: ' October 26th.',
    answer: 'on',
    viHint: 'Sinh nhật của tôi là vào ngày 26 tháng 10.',
    boardSource: 'Oct 18 · Months',
    unit: 1,
  },
  {
    id: 'b-15',
    before: 'The big rucksack is blue and the ',
    after: ' one is red.',
    answer: 'other',
    viHint: 'Chiếc ba lô lớn màu xanh dương và chiếc kia màu đỏ.',
    boardSource: 'Nov 8 · Unit 1',
    unit: 1,
  },
  {
    id: 'b-16',
    before: 'Don’t shout ',
    after: ' your younger sister!',
    answer: 'at',
    viHint: 'Đừng la hét vào em gái của con!',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'b-17',
    before: 'Check your school ',
    after: ' to see which lessons we have tomorrow.',
    answer: 'timetable',
    viHint: 'Hãy xem thời khóa biểu để biết ngày mai có tiết học nào.',
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
  {
    id: 'b-18',
    before: 'Joining after-school ',
    after: ' helps you make friends and ',
    secondBefore: '',
    secondAfter: ' your English skills.',
    answer: 'clubs',
    secondAnswer: 'improve',
    viHint: 'Tham gia các câu lạc bộ sau giờ học giúp bạn kết bạn và cải thiện kỹ năng tiếng Anh.',
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
  {
    id: 'b-19',
    before: 'This biscuit is delicious! Can I have ',
    after: ' one, please?',
    answer: 'another',
    viHint: 'Chiếc bánh quy này ngon quá! Cho mình thêm một cái khác nhé?',
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
];

export const PART2_CHOICES: ChoiceExerciseItem[] = [
  {
    id: 'c-01',
    question: 'I like chicken, ______! = I ______ like chicken.',
    options: ['too / also', 'also / too', 'so / too', 'quite / also'],
    answer: 'too / also',
    explanation: '"too" đặt ở cuối câu; "also" đặt trước động từ thường.',
    boardSource: 'Dec 6 · Bảng 2',
    unit: 2,
  },
  {
    id: 'c-02',
    question: 'Which word has the "-ed" ending pronounced /ɪd/?',
    options: ['posted', 'borrowed', 'remembered', 'travelled'],
    answer: 'posted',
    explanation: 'Động từ tận cùng bằng /t/ hoặc /d/ (post → posted, collect → collected) đọc đuôi là /ɪd/.',
    boardSource: 'Dec 6 · Bảng 1',
    unit: 2,
  },
  {
    id: 'c-03',
    question: 'There are many tall trees in the ______.',
    options: ['woods', 'wood', 'news', 'vase'],
    answer: 'woods',
    explanation: '"wood" (không đếm được) = gỗ; "woods" = khu rừng.',
    boardSource: 'Nov 8 · Unit 1',
    unit: 1,
  },
  {
    id: 'c-04',
    question: 'Even though he lives ______, he never feels ______.',
    options: ['alone / lonely', 'lonely / alone', 'single / untidy', 'empty / full'],
    answer: 'alone / lonely',
    explanation: '"alone" = ở một mình (trạng thái); "lonely" = cảm thấy cô đơn (cảm xúc).',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'c-05',
    question: 'Please ______ the bus at the next stop near the post office.',
    options: ['get off', 'get out', 'get in', 'put away'],
    answer: 'get off',
    explanation: 'Dùng "get on / get off" với xe buýt, tàu hỏa; dùng "get in / get out" với xe hơi, taxi.',
    boardSource: 'Nov 22 · Practice',
    unit: 2,
  },
  {
    id: 'c-06',
    question: 'Walk ______ the bridge and the museum is ______ the bank.',
    options: ['across / opposite', 'through / between', 'past / after', 'along / before'],
    answer: 'across / opposite',
    explanation: 'Động từ chỉ đường kết hợp với giới từ vị trí "opposite" (đối diện).',
    boardSource: 'Nov 29 · Listening',
    unit: 2,
  },
  {
    id: 'c-07',
    question: 'Look! My cousin looks ______.',
    options: ['lovely', 'expensive', 'wooden', 'noisy'],
    answer: 'lovely',
    explanation: '"look lovely" = trông dễ thương / đáng yêu.',
    boardSource: 'Dec 6 · Bảng 1',
    unit: 2,
  },
  {
    id: 'c-08',
    question: 'Could you ______ me your umbrella? I forgot mine at school.',
    options: ['lend', 'borrow', 'collect', 'repair'],
    answer: 'lend',
    explanation: '"lend" = cho mượn (lend someone something); "borrow" = mượn từ ai đó.',
    boardSource: 'Nov 29 · Listening',
    unit: 2,
  },
  {
    id: 'c-09',
    question: 'In "Nguyễn Quốc Michael", what is "Nguyễn"?',
    options: ['surname / last name', 'first name / given name', 'middle name', 'nickname'],
    answer: 'surname / last name',
    explanation: 'Nguyễn = surname / last name (họ); Quốc = middle name (tên đệm); Michael = first / given name.',
    boardSource: 'Oct 17 · Hello!',
    unit: 1,
  },
  {
    id: 'c-10',
    question: 'There is ______ on the motorway this morning, so we are late for school.',
    options: ['a lot of traffic', 'a few things', 'some other things', 'the top of the road'],
    answer: 'a lot of traffic',
    explanation: '"a lot of traffic" = kẹt xe / nhiều xe cộ trên đường cao tốc.',
    boardSource: 'Nov 8 · Going to town',
    unit: 2,
  },
  {
    id: 'c-11',
    question: 'He is a ______ student; he always solves difficult problems quickly.',
    options: ['clever', 'naughty', 'bored', 'sick'],
    answer: 'clever',
    explanation: 'clever ~ smart ~ intelligent = thông minh.',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'c-12',
    question: 'She speaks ______ very well because she comes from ______.',
    options: ['French / France', 'France / French', 'English / France', 'French / French'],
    answer: 'French / France',
    explanation: 'France = Nước Pháp; French = tiếng Pháp / người Pháp.',
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 'c-13',
    question: 'The monster movie was very ______, so the little boy felt ______.',
    options: [
      'frightening / frightened',
      'frightened / frightening',
      'excellent / brilliant',
      'intelligent / clever',
    ],
    answer: 'frightening / frightened',
    explanation: '"frightening" mô tả sự vật đáng sợ; "frightened" mô tả cảm giác sợ hãi của người.',
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
  {
    id: 'c-14',
    question: 'There are 60 ______ in one ______, and 60 ______ in a minute.',
    options: [
      'minutes / hour / seconds',
      'seconds / hour / minutes',
      'hours / minute / seconds',
      'minutes / second / hours',
    ],
    answer: 'minutes / hour / seconds',
    explanation: '1 hour = 60 minutes; 1 minute = 60 seconds ("second" còn có nghĩa là thứ hai).',
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
];

export const PART2_TRANSLATIONS: TranslationExerciseItem[] = [
  {
    id: 't-01',
    vi: 'Bạn nói lại lần nữa được không?',
    starter: 'Can you...',
    answer: 'Can you say that again?',
    acceptAnswers: ['can you say that again', 'could you say that again'],
    boardSource: 'Nov 7 · Extended Reading',
    unit: 1,
  },
  {
    id: 't-02',
    vi: 'Tôi cũng thích ăn gà. (dùng "also")',
    starter: 'I...',
    answer: 'I also like chicken.',
    acceptAnswers: ['i also like chicken', 'i also like eating chicken'],
    boardSource: 'Dec 6 · Bảng 2',
    unit: 2,
  },
  {
    id: 't-03',
    vi: 'Tôi có thể đổi một ít tiền lẻ không?',
    starter: 'Can I...',
    answer: 'Can I change some change?',
    acceptAnswers: ['can i change some change'],
    boardSource: 'Dec 6 · Bảng 2',
    unit: 2,
  },
  {
    id: 't-04',
    vi: 'Mẹ tôi đã kết hôn với bố tôi.',
    starter: 'My mum...',
    answer: 'My mum is married to my dad.',
    acceptAnswers: ['my mom is married to my dad', 'my mother is married to my father'],
    boardSource: 'Oct 17 · Hello!',
    unit: 1,
  },
  {
    id: 't-05',
    vi: 'Mọi thứ đã sẵn sàng cho chuyến đi chưa?',
    starter: 'Is everything...',
    answer: 'Is everything ready for the trip?',
    acceptAnswers: ['is everything ready for the trip'],
    boardSource: 'Nov 8 · Unit 1 Listening',
    unit: 1,
  },
  {
    id: 't-06',
    vi: 'Hãy cất mọi thứ đi.',
    starter: "Let's...",
    answer: "Let's put everything away.",
    acceptAnswers: ['lets put everything away', 'let us put everything away'],
    boardSource: 'Oct 25 · Grammar',
    unit: 1,
  },
  {
    id: 't-07',
    vi: 'Đi thẳng rồi rẽ phải ở cuối đường.',
    starter: 'Go straight...',
    answer: 'Go straight and turn right at the end of the road.',
    acceptAnswers: ['go straight then turn right at the end of the road'],
    boardSource: 'Nov 29 · Unit 2 Listening',
    unit: 2,
  },
  {
    id: 't-08',
    vi: 'Anh trai tôi khác với tôi.',
    starter: 'My brother...',
    answer: 'My brother is different from me.',
    acceptAnswers: ['my older brother is different from me', 'my big brother is different from me'],
    boardSource: 'Nov 1 · Vocabs',
    unit: 1,
  },
  {
    id: 't-09',
    vi: 'Giờ giải lao buổi sáng là bao lâu?',
    starter: 'How long...',
    answer: 'How long is morning break?',
    acceptAnswers: ['how long is the morning break'],
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
  {
    id: 't-10',
    vi: 'Tôi muốn tham gia một câu lạc bộ sau giờ học vào cuối tuần.',
    starter: 'I want to...',
    answer: 'I want to join an after-school club at the weekend.',
    acceptAnswers: [
      'i want to join a club at the weekend',
      'i want to join an after-school club on the weekend',
      'i want to join an after school club at the weekend',
    ],
    boardSource: 'Dec 6 · Unit 4',
    unit: 4,
  },
];

export function getPart2DataForClass(classLevel: ClassLevel) {
  const allowUnit = (unit: UnitScope) => (classLevel === 'A' ? unit !== 4 : true);

  const verbs = PART2_VERBS.filter((item) => allowUnit(item.unit));
  const pairs = PART2_PAIRS.filter((item) => allowUnit(item.unit));
  const blanks = PART2_BLANKS.filter((item) => allowUnit(item.unit));
  const choices = PART2_CHOICES.filter((item) => allowUnit(item.unit));
  const translations = PART2_TRANSLATIONS.filter((item) => allowUnit(item.unit));

  const bankSet = new Set<string>();
  for (const b of blanks) {
    bankSet.add(b.answer);
    if (b.secondAnswer) bankSet.add(b.secondAnswer);
  }
  const wordBank = Array.from(bankSet).sort((a, b) => a.localeCompare(b));

  return { verbs, pairs, blanks, choices, translations, wordBank };
}
