import { all, one } from '../db/connection.js';

export interface MovieRow {
  id: string;
  title: string;
  year: number | null;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  source: string;
  source_ref: string;
  runtime_min: number | null;
  popularity: number;
  featured: number;
  credit: string | null;
}

export interface GenreRef {
  id: string;
  name: string;
}

export interface MovieDto {
  id: string;
  title: string;
  year: number | null;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  runtimeMin: number | null;
  genres: GenreRef[];
  credit: string | null;
  sourceUrl: string | null;
}

const COLS =
  'm.id, m.title, m.year, m.overview, m.poster, m.backdrop, m.source, m.source_ref, m.runtime_min, m.popularity, m.featured, m.credit';

function clip(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

export function hydrate(rows: MovieRow[], full = false): MovieDto[] {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const gRows = all<{ movie_id: string; id: string; name: string }>(
    `SELECT mg.movie_id, g.id, g.name FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id
     WHERE mg.movie_id IN (${ids.map(() => '?').join(',')}) ORDER BY g.sort`,
    ids,
  );
  const byMovie = new Map<string, GenreRef[]>();
  for (const g of gRows) {
    const arr = byMovie.get(g.movie_id) ?? [];
    arr.push({ id: g.id, name: g.name });
    byMovie.set(g.movie_id, arr);
  }
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    year: r.year,
    overview: full ? r.overview : clip(r.overview, 260),
    poster: r.poster,
    backdrop: r.backdrop,
    runtimeMin: r.runtime_min,
    genres: byMovie.get(r.id) ?? [],
    credit: full ? r.credit : null,
    sourceUrl: r.source === 'archive' ? `https://archive.org/details/${r.source_ref}` : null,
  }));
}

export function listGenres(): GenreRef[] {
  return all<GenreRef>(
    `SELECT g.id, g.name FROM genres g
     WHERE EXISTS (SELECT 1 FROM movie_genres mg JOIN movies m ON m.id = mg.movie_id WHERE mg.genre_id = g.id AND m.unplayable = 0)
     ORDER BY g.sort`,
  );
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export interface ListOpts {
  q?: string;
  genre?: string;
  sort?: string;
  page: number;
  limit: number;
}

export function listMovies(opts: ListOpts) {
  const joinParams: (string | number)[] = [];
  const whereParams: (string | number)[] = [];
  const where = ['m.unplayable = 0'];
  let join = '';
  if (opts.genre) {
    join = 'JOIN movie_genres mgf ON mgf.movie_id = m.id AND mgf.genre_id = ?';
    joinParams.push(opts.genre);
  }
  const q = (opts.q || '').trim().slice(0, 80);
  let order = 'm.popularity DESC, m.title ASC';
  const orderParams: (string | number)[] = [];
  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.push("(m.title LIKE ? ESCAPE '\\' OR m.overview LIKE ? ESCAPE '\\')");
    whereParams.push(like, like);
    order = "(m.title LIKE ? ESCAPE '\\') DESC, m.popularity DESC";
    orderParams.push(like);
  } else if (opts.sort === 'title') order = 'm.title COLLATE NOCASE ASC';
  else if (opts.sort === 'year') order = 'm.year IS NULL, m.year DESC, m.popularity DESC';

  const base = `FROM movies m ${join} WHERE ${where.join(' AND ')}`;
  const total = one<{ c: number }>(`SELECT COUNT(*) AS c ${base}`, [...joinParams, ...whereParams])?.c ?? 0;
  const limit = Math.max(1, Math.min(60, opts.limit));
  const page = Math.max(1, opts.page);
  const rows = all<MovieRow>(
    `SELECT ${COLS} ${base} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...joinParams, ...whereParams, ...orderParams, limit, (page - 1) * limit],
  );
  return { items: hydrate(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

export function getMovieRow(id: string): MovieRow | undefined {
  return one<MovieRow>(`SELECT ${COLS} FROM movies m WHERE m.id = ? AND m.unplayable = 0`, [id]);
}

export function relatedMovies(id: string, limit = 14): MovieDto[] {
  const rows = all<MovieRow>(
    `SELECT ${COLS} FROM movies m JOIN movie_genres mg ON mg.movie_id = m.id
     WHERE m.unplayable = 0 AND m.id <> ?
       AND mg.genre_id IN (SELECT genre_id FROM movie_genres WHERE movie_id = ?)
     GROUP BY m.id ORDER BY COUNT(*) DESC, m.popularity DESC LIMIT ?`,
    [id, id, limit],
  );
  return hydrate(rows);
}

export interface HomeRow {
  id: string;
  title: string;
  genre?: string;
  movies: MovieDto[];
}

export function homeFeed() {
  const hero = hydrate(
    all<MovieRow>(
      `SELECT ${COLS} FROM movies m WHERE m.unplayable = 0 AND m.poster IS NOT NULL
       ORDER BY m.featured DESC, m.popularity DESC LIMIT 6`,
    ),
  );
  const rows: HomeRow[] = [];
  const trending = hydrate(
    all<MovieRow>(`SELECT ${COLS} FROM movies m WHERE m.unplayable = 0 ORDER BY m.popularity DESC LIMIT 20`),
  );
  if (trending.length) rows.push({ id: 'trending', title: 'Thịnh hành', movies: trending });
  for (const g of listGenres()) {
    const movies = hydrate(
      all<MovieRow>(
        `SELECT ${COLS} FROM movies m JOIN movie_genres mg ON mg.movie_id = m.id
         WHERE m.unplayable = 0 AND mg.genre_id = ? ORDER BY m.popularity DESC LIMIT 20`,
        [g.id],
      ),
    );
    if (movies.length >= 2) rows.push({ id: g.id, title: g.name, genre: g.id, movies });
  }
  return { hero, rows };
}
