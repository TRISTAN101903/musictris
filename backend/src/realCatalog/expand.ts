/**
 * Mở rộng kho nhạc: nạp thêm bài nổi bật của ~100 nghệ sĩ (Việt + quốc tế) và bảng xếp hạng
 * theo thể loại của Deezer. Chạy NỀN sau lần đồng bộ chính, nên trang chủ hiện ra trước.
 * Có thể sửa danh sách nghệ sĩ ngay bên dưới (nano) — tên chỉ cần gần đúng, Deezer tự tìm.
 */
import type { DatabaseAdapter } from '../db/connection.js';
import { DEEZER_GENRES, dzArtistTop, dzChartTracks, dzSearchArtists } from './deezer.js';
import { auTrending } from './audius.js';
import { jmPopular } from './jamendo.js';
import { ensureRealProviders, upsertAudiusTrack, upsertDeezerTrack, upsertJamendoTrack } from './importer.js';
import { mapLimit, normalizeText } from './http.js';

export const VN_ARTISTS = [
  'Sơn Tùng M-TP', 'Đen', 'HIEUTHUHAI', 'MCK', 'Tlinh', 'Wren Evans', 'Obito', 'Binz', 'Hoàng Thuỳ Linh',
  'Mỹ Tâm', 'Hà Anh Tuấn', 'Phan Mạnh Quỳnh', 'Bích Phương', 'Min', 'AMEE', 'Jack', 'K-ICM', 'Đức Phúc',
  'Erik', 'Hoàng Dũng', 'Vũ.', 'Chillies', 'Orange', 'Grey D', 'Dương Domic', 'Low G', 'Karik', 'Suboi',
  'Noo Phước Thịnh', 'Đông Nhi', 'Hương Ly', 'Thùy Chi', 'Tăng Duy Tân', 'Justatee', 'JGKiD', 'Andree Right Hand',
  'Dangrangto', 'Pháp Kiều', 'Nal', 'Trúc Nhân', 'Lê Bảo Bình', 'Trịnh Thăng Bình', 'Văn Mai Hương', 'Ngọt', 'Cá Hồi Hoang',
  'Thịnh Suy', 'Quang Hùng MasterD', 'Bùi Anh Tuấn', 'Soobin', 'Rhymastic',
];

export const WORLD_ARTISTS = [
  'Taylor Swift', 'The Weeknd', 'Dua Lipa', 'Ed Sheeran', 'Bruno Mars', 'Billie Eilish', 'Olivia Rodrigo', 'Post Malone',
  'Coldplay', 'Imagine Dragons', 'Charlie Puth', 'Justin Bieber', 'Ariana Grande', 'Harry Styles', 'Sabrina Carpenter',
  'Doja Cat', 'Adele', 'Sam Smith', 'Lady Gaga', 'Rihanna', 'Drake', 'Kendrick Lamar', 'Travis Scott', 'SZA', 'Lana Del Rey',
  'Maroon 5', 'OneRepublic', 'Shawn Mendes', 'Selena Gomez', 'Katy Perry', 'Eminem', 'Calvin Harris', 'David Guetta',
  'Martin Garrix', 'Alan Walker', 'Marshmello', 'Lewis Capaldi', 'Måneskin', 'Linkin Park', 'Arctic Monkeys', 'Tame Impala',
  'Jungkook', 'Jimin', 'V', 'Lisa', 'Rosé', 'Jennie', 'Joji', 'keshi', 'Laufey', 'Hozier', 'Tate McRae', 'Chappell Roan',
  'Benson Boone', 'Teddy Swims', 'Zach Bryan', 'Gracie Abrams', 'Dean Lewis', 'Lauv', 'Jason Mraz', 'Ben E. King',
];

const GENRE_CHARTS: [string, number][] = [
  ['pop', DEEZER_GENRES.pop],
  ['rap', DEEZER_GENRES.rapHipHop],
  ['rock', DEEZER_GENRES.rock],
  ['dance', DEEZER_GENRES.dance],
  ['alternative', DEEZER_GENRES.alternative],
  ['electro', DEEZER_GENRES.electro],
  ['asian', DEEZER_GENRES.asian],
];

let expanding: Promise<number> | null = null;

export function isExpanding(): boolean {
  return expanding !== null;
}

async function doExpand(db: DatabaseAdapter): Promise<number> {
  await ensureRealProviders(db);
  let added = 0;

  // 1. Bảng xếp hạng theo thể loại (không gán thứ hạng, chỉ làm đầy kho)
  await mapLimit(GENRE_CHARTS, 2, async ([name, genreId]) => {
    try {
      const tracks = await dzChartTracks(genreId, 50);
      for (const t of tracks) {
        if (await upsertDeezerTrack(db, t, { genre: name === 'asian' ? 'Asian' : name[0].toUpperCase() + name.slice(1), chartRegion: 'global' })) added++;
      }
    } catch {
      /* bỏ qua thể loại lỗi */
    }
  });

  // 1b. Nhạc nghe TRỌN BÀI từ Audius (nghệ sĩ độc lập)
  const AUDIUS_GENRES: (string | null)[] = [null, 'Electronic', 'Hip-Hop/Rap', 'Pop', 'Lo-Fi', 'R&B/Soul', 'Alternative', 'Rock'];
  await mapLimit(AUDIUS_GENRES, 2, async (g) => {
    try {
      for (const t of await auTrending(g, 30)) {
        if (await upsertAudiusTrack(db, t)) added++;
      }
    } catch {
      /* Audius lỗi thì bỏ qua */
    }
  });

  // 1c. Nhạc Creative Commons nghe TRỌN BÀI từ Jamendo (cần JAMENDO_CLIENT_ID)
  const JM_TAGS = ['pop', 'rock', 'electronic', 'hiphop', 'lounge', 'jazz', 'indie', 'acoustic', 'chillout', 'ambient', 'folk', 'metal'];
  await mapLimit(JM_TAGS, 2, async (tag) => {
    try {
      for (const t of await jmPopular(tag, 40)) {
        if (await upsertJamendoTrack(db, t, { genre: tag[0].toUpperCase() + tag.slice(1) })) added++;
      }
    } catch {
      /* Jamendo lỗi thì bỏ qua */
    }
  });

  // 2. Bài nổi bật của từng nghệ sĩ
  const jobs = [
    ...VN_ARTISTS.map((name) => ({ name, vn: true })),
    ...WORLD_ARTISTS.map((name) => ({ name, vn: false })),
  ];
  await mapLimit(jobs, 2, async ({ name, vn }) => {
    try {
      const found = await dzSearchArtists(name, 3);
      if (found.length === 0) return;
      const want = normalizeText(name);
      const artist = found.find((a) => normalizeText(a.name) === want) ?? found[0];
      const tracks = await dzArtistTop(artist.id, 25);
      for (const t of tracks) {
        const ok = await upsertDeezerTrack(
          db,
          t,
          vn
            ? { genre: 'V-Pop', language: 'Tiếng Việt', country: 'VN', chartRegion: 'vpop' }
            : { chartRegion: 'global' },
          { artist },
        );
        if (ok) added++;
      }
    } catch {
      /* một nghệ sĩ lỗi thì bỏ qua */
    }
  });
  return added;
}

/** Chạy một lần tại một thời điểm; gọi lại khi đang chạy sẽ nhận lại cùng promise. */
export function expandCatalog(db: DatabaseAdapter): Promise<number> {
  if (expanding) return expanding;
  expanding = doExpand(db).finally(() => {
    expanding = null;
  });
  return expanding;
}
