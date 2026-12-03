// Room realtime lewat Supabase: tiap teman mengisi lokasinya sendiri, lalu vote daerah dan tempat.
// Hanya memakai publishable key (aman di browser). Keamanan data dijaga aturan RLS di supabase/schema.sql.
// Tiap HP masuk sebagai pengguna anonim, jadi tidak perlu daftar akun.
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.PUBLIC_SUPABASE_URL;
const KEY = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const roomsEnabled = !!(URL && KEY);

let sb = null, me = null;
async function client() {
  if (!roomsEnabled) throw new Error('Fitur room belum diaktifkan.');
  if (!sb) sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'jt-auth' } });
  if (!me) {
    const { data: { session } } = await sb.auth.getSession();
    if (session) me = session.user.id;
    else {
      const { data, error } = await sb.auth.signInAnonymously();
      if (error) {
        if (/anonymous/i.test(error.code || error.message || '')) throw new Error('Login anonim belum dinyalakan di Supabase (Authentication → Sign In / Providers).');
        throw new Error('Gagal masuk ke room. Coba muat ulang halaman.');
      }
      me = data.user.id;
    }
  }
  return sb;
}
export const myId = () => me;

const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

/** Kode room acak 7 huruf/angka (tanpa huruf yang mirip). */
export function newCode() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(7));
  return Array.from(r, (v) => abc[v % abc.length]).join('');
}

export async function createRoom({ date, time, cats }, self) {
  const s = await client();
  const id = newCode();
  check(await s.from('rooms').insert({ id, meet_date: date, meet_time: time, cats }));
  await upsertMe(id, self);
  return id;
}

/** Gabung (atau kembali) ke room. Baris anggota dibuat kalau belum ada. */
export async function joinRoom(id, defaults) {
  const s = await client();
  const mine = check(await s.from('members').select('user_id').eq('room_id', id).eq('user_id', me).maybeSingle());
  if (!mine) {
    // aturan keamanan menolak kalau room tidak ada / kedaluwarsa
    try { await upsertMe(id, defaults); } catch { throw new Error('Room tidak ditemukan atau sudah kedaluwarsa.'); }
  }
  return loadRoom(id);
}

export async function loadRoom(id) {
  const s = await client();
  const [room, members, proposals, votes] = await Promise.all([
    s.from('rooms').select('*').eq('id', id).maybeSingle().then(check),
    s.from('members').select('*').eq('room_id', id).then(check),
    s.from('proposals').select('*').eq('room_id', id).order('id').then(check),
    s.from('votes').select('*').eq('room_id', id).then(check),
  ]);
  if (!room) throw new Error('Room tidak ditemukan atau sudah kedaluwarsa.');
  return { room, members, proposals, votes, me };
}

export async function upsertMe(id, f) {
  const s = await client();
  const row = { room_id: id, user_id: me, updated_at: new Date().toISOString() };
  for (const k of ['name', 'area', 'lat', 'lng', 'mode']) if (f[k] !== undefined) row[k] = f[k];
  // update dulu; kalau belum ada barisnya (baru gabung), baru insert.
  // Sengaja tidak pakai upsert: Postgres ikut memeriksa aturan baca untuk upsert,
  // padahal orang yang baru gabung belum boleh membaca isi room.
  const { room_id, user_id, ...changes } = row;
  const upd = check(await s.from('members').update(changes).eq('room_id', id).eq('user_id', me).select('user_id'));
  if (upd.length) return;
  if (!row.name) row.name = 'Teman';
  check(await s.from('members').insert(row));
}

export async function addProposal(id, { label, lat, lng }) {
  const s = await client();
  return check(await s.from('proposals').insert({ room_id: id, label, lat, lng }).select().single());
}

/** Satu suara per orang per tahap; vote ulang = pindah pilihan. */
export async function castVote(id, kind, target) {
  const s = await client();
  check(await s.from('votes').upsert({ room_id: id, user_id: me, kind, target, created_at: new Date().toISOString() }, { onConflict: 'room_id,user_id,kind' }));
}

/** Khusus host: ubah jadwal, jenis tempat, tahap, daerah, atau tempat final. */
export async function updateRoom(id, fields) {
  const s = await client();
  check(await s.from('rooms').update(fields).eq('id', id));
}

/** Pantau semua perubahan di room; onChange dipanggil (sudah di-debounce) lalu muat ulang data. */
export async function watchRoom(id, onChange) {
  const s = await client();
  let t;
  const fire = () => { clearTimeout(t); t = setTimeout(onChange, 250); };
  const ch = s.channel(`room:${id}`);
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${id}` }, fire);
  for (const table of ['members', 'proposals', 'votes']) ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `room_id=eq.${id}` }, fire);
  ch.subscribe();
  return () => s.removeChannel(ch);
}
