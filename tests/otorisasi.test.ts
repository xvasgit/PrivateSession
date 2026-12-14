import { describe, expect, it } from "vitest";
import {
  boleh,
  cakupanMeeting,
  DAFTAR_IZIN,
  peranDari,
  type Izin,
  type Pengguna,
} from "../lib/otorisasi";

const MEMBER: Pengguna = {
  id: "uji-member",
  peran: "MEMBER",
  sesiId: "s1",
  wajibGantiSandi: false,
};
const ADMIN: Pengguna = {
  id: "uji-admin",
  peran: "ADMIN",
  sesiId: "s2",
  wajibGantiSandi: false,
};
const SANDI_AWAL: Pengguna = { ...ADMIN, wajibGantiSandi: true };

// Expected matrix (Tugas Pendahuluan, Gambar 1): [guest, MEMBER, ADMIN].
const MATRIKS: [Izin, boolean, boolean, boolean][] = [
  ["cuaca:baca", true, true, true],
  ["template:baca", true, true, true],
  ["template:buat", false, false, true],
  ["template:ubah", false, false, true],
  ["template:hapus", false, false, true],
  ["meeting:daftar", false, true, true],
  ["meeting:buat", false, true, true],
  ["meeting:baca", false, true, true],
  ["meeting:ubah", false, true, true],
  ["meeting:hapus", false, true, true],
  ["segmen:baca", false, true, true],
  ["segmen:kelola", false, true, true],
  ["profil:ubah", false, true, true],
  ["akun:buat-anggota", false, false, true],
  ["akun:ubah-status-anggota", false, false, true],
  ["pengguna:lihat", false, false, true],
];

describe("access matrix (lib/otorisasi.ts)", () => {
  it("covers every permission in the code exactly once", () => {
    expect(MATRIKS.map(([izin]) => izin).sort()).toEqual(
      [...DAFTAR_IZIN].sort(),
    );
  });

  it.each(MATRIKS)("%s: guest %s, MEMBER %s, ADMIN %s", (izin, t, m, a) => {
    expect(boleh(null, izin)).toBe(t);
    expect(boleh(MEMBER, izin)).toBe(m);
    expect(boleh(ADMIN, izin)).toBe(a);
  });

  it("treats an initial-password account like a guest, even an ADMIN", () => {
    for (const izin of DAFTAR_IZIN)
      expect(boleh(SANDI_AWAL, izin)).toBe(boleh(null, izin));
  });

  it("denies unknown permissions by default (deny by default)", () => {
    for (const izin of [
      "meeting:kelola-semua",
      "pengguna:ubah-peran",
      "toString",
    ])
      expect(boleh(ADMIN, izin as Izin)).toBe(false);
  });

  it("maps unknown role values to the least-privileged role", () => {
    expect(peranDari("ADMIN")).toBe("ADMIN");
    for (const role of ["MEMBER", "admin", "", undefined, null, "OWNER"])
      expect(peranDari(role)).toBe("MEMBER");
  });

  it("scopes meetings to the owner for every role, ADMIN included", () => {
    expect(cakupanMeeting(MEMBER)).toEqual({ ownerId: MEMBER.id });
    expect(cakupanMeeting(ADMIN)).toEqual({ ownerId: ADMIN.id });
  });
});
