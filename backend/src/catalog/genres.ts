export interface GenreDef {
  id: string;
  name: string;
  sort: number;
  /** Truy vấn Lucene gửi tới Internet Archive (rỗng = không tự lấy) */
  query: string;
}

export const GENRES: GenreDef[] = [
  { id: 'hanh-dong', name: 'Hành động & Phiêu lưu', sort: 1, query: 'collection:feature_films AND subject:(action OR adventure OR western)' },
  { id: 'kinh-di', name: 'Kinh dị', sort: 2, query: 'collection:feature_films AND subject:(horror)' },
  { id: 'vien-tuong', name: 'Khoa học viễn tưởng', sort: 3, query: 'collection:feature_films AND subject:("science fiction" OR "sci-fi" OR scifi)' },
  { id: 'hai', name: 'Hài', sort: 4, query: 'collection:feature_films AND subject:(comedy)' },
  { id: 'chinh-kich', name: 'Chính kịch', sort: 5, query: 'collection:feature_films AND subject:(drama)' },
  { id: 'lang-man', name: 'Lãng mạn', sort: 6, query: 'collection:feature_films AND subject:(romance)' },
  { id: 'hinh-su', name: 'Hình sự & Bí ẩn', sort: 7, query: '(collection:film_noir OR (collection:feature_films AND subject:(crime OR mystery OR "film noir")))' },
  { id: 'hoat-hinh', name: 'Hoạt hình', sort: 8, query: '(collection:animationandcartoons OR (collection:feature_films AND subject:(animation)))' },
  { id: 'phim-cam', name: 'Phim câm kinh điển', sort: 9, query: 'collection:silent_films' },
];

export const ADULT_WORDS = /\b(adult|xxx|erotic|porn|nudist|sex)\b/i;
