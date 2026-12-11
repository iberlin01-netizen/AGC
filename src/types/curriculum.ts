export type JenjangPendidikan = "PAUD" | "SD" | "SMP" | "SMA" | "SMK";

export type DocType = "modul_ajar" | "lkpd" | "modul_lkpd" | "materi";
export type DocStatus = "draft" | "final" | "archived";
export type AiProvider = "gemini" | "openai";
export type SaveStatus = "idle" | "saving" | "saved" | "offline_cached" | "error";

export type NavMenuId =
  | "dashboard"
  | "buat_modul"
  | "buat_lkpd"
  | "buat_paket"
  | "cari_materi"
  | "video_pembelajaran"
  | "galeri_media"
  | "bank_cp_tp"
  | "dokumen_saya"
  | "template_pembelajaran"
  | "riwayat_aktivitas"
  | "ai_assistant"
  | "profil_guru"
  | "pengaturan_ai";

export interface TeacherProfile {
  uid: string;
  namaGuru: string;
  nip: string;
  namaSekolah: string;
  npsn: string;
  jenjangPendidikan: JenjangPendidikan;
  kabupatenKota: string;
  provinsi: string;
  email: string;
  photoUrl: string;
  aiProviderPreference: AiProvider;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LearningInputConfig {
  jenjang: JenjangPendidikan;
  fase: string;
  kelas: string;
  semester: string;
  tahunAjaran: string;
  mataPelajaran: string;
  topik: string;
  alokasiWaktu: string;
  jumlahPertemuan: number;
  modelPembelajaran: string;
  pendekatanPembelajaran: string;
  karakteristikSiswa: string;
  saranaPrasarana: string;
  jumlahSiswa: number;
  kondisiLingkungan: string;
}

export interface TujuanPembelajaranItem {
  kode: string;
  rumusan: string;
  kataKerjaOperasional: string;
  kompetensi: string;
  lingkupMateri: string;
  pertemuanKe: number;
}

export interface AtpItem {
  urutan: number;
  kodeTp: string;
  fokusPembelajaran: string;
  prasyarat: string;
}

export interface CpBankEntry {
  id: string;
  ownerId?: string;
  jenjang: JenjangPendidikan;
  fase: string;
  mataPelajaran: string;
  elemen: string;
  capaianPembelajaran: string;
  sumberDokumen: string;
  tahun: string;
  statusVerifikasi: "resmi_terverifikasi" | "dokumen_unggahan_guru" | "draf_ai";
  tujuanPembelajaran: string[];
  isBuiltIn?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModulIntiStage {
  tahapPengalaman: "Memahami" | "Mengaplikasi" | "Merefleksi" | string;
  prinsipTerkait: string;
  durasi: string;
  aktivitasPesertaDidik: string;
  aktivitasGuru: string;
  penggunaanMedia: string;
  integrasiDigital: string;
}

export interface ModulPertemuan {
  pertemuanKe: number;
  topikPertemuan: string;
  pendahuluan: {
    durasi: string;
    salamPembukaan: string;
    apersepsi: string;
    motivasi: string;
    penyampaianTujuan: string;
  };
  inti: ModulIntiStage[];
  penutup: {
    durasi: string;
    kesimpulan: string;
    refleksi: string;
    umpanBalik: string;
    tindakLanjut: string;
  };
}

export interface ModulRubrikRow {
  aspek: string;
  skor4: string;
  skor3: string;
  skor2: string;
  skor1: string;
}

export interface ModulAjarContent {
  judulModul: string;
  identitasModul: {
    namaPenyusun: string;
    institusi: string;
    tahunAjaran: string;
    jenjang: string;
    fase: string;
    kelasSemester: string;
    mataPelajaran: string;
    alokasiWaktu: string;
    jumlahPertemuan: string;
  };
  identifikasiKesiapanPesertaDidik: string;
  karakteristikMateri: string;
  dimensiProfilLulusan: Array<{ dimensi: string; implementasi: string }>;
  capaianPembelajaran: string;
  sumberVerifikasiCp: string;
  tujuanPembelajaran: string[];
  alurTujuanPembelajaran: string[];
  pemahamanBermakna: string;
  pertanyaanPemantik: string[];
  materiPembelajaran: {
    ringkasanKonsep: string;
    uraianMateriMendalam: string;
    contohKontekstual: string;
  };
  kerangkaPembelajaranMendalam: {
    prinsipBerkesadaran: string;
    prinsipBermakna: string;
    prinsipMenggembirakan: string;
    praktikPedagogis: string;
    kemitraanPembelajaran: string;
    lingkunganPembelajaran: string;
    pemanfaatanDigital: string;
  };
  modelDanMetode: string;
  saranaPrasarana: string;
  mediaDanSumberBelajar: string[];
  langkahPembelajaran: ModulPertemuan[];
  asesmen: {
    diagnostik: string;
    formatif: string;
    sumatif: string;
    rubrikPenilaian: ModulRubrikRow[];
  };
  pengayaan: string;
  remedial: string;
  refleksiGuru: string[];
  refleksiPesertaDidik: string[];
  glosarium: Array<{ istilah: string; definisi: string }>;
  daftarPustaka: string[];
}

export interface LkpdSoalItem {
  nomor: number;
  jenisSoal: string;
  pertanyaan: string;
  opsiJawaban: string[];
  levelKognitif: string;
  kunciJawaban: string;
}

export interface LkpdContent {
  judulLkpd: string;
  identitasSiswaLabel: string;
  mataPelajaran: string;
  kelasDanFase: string;
  materiPembelajaran: string;
  tujuanPembelajaran: string[];
  petunjukPengerjaan: string[];
  alatDanBahan: string[];
  ringkasanMateri: string;
  panduanVisualPendukung: string;
  aktivitasSiswa: {
    jenisKerja: string;
    deskripsiTugasUtama: string;
    langkahKegiatan: string[];
  };
  tabelKerjaPengamatan: {
    judulTabel: string;
    kolom: string[];
    barisContoh: string[];
    jumlahBarisKosong: number;
  };
  pertanyaanPemahaman: string[];
  soalLatihan: LkpdSoalItem[];
  tugasProyekAtauStudiKasus: string;
  kesimpulanPrompt: string;
  refleksiSiswa: string[];
  penilaian: {
    pedomanPenskoran: string;
    rubrikPenilaian: Array<{
      kriteria: string;
      sangatBaik: string;
      baik: string;
      cukup: string;
      perluBimbingan: string;
    }>;
  };
}

export interface EmbeddedMediaAttachment {
  id: string;
  title: string;
  mediaType: "image" | "video" | "diagram";
  url: string;
  svgCode?: string;
  caption: string;
  sourceName: string;
  widthPercent?: number;
  alignment?: "left" | "center" | "right";
  targetSection?: "modul" | "lkpd";
}

export interface PrintSettings {
  paperSize: "A4" | "F4";
  orientation: "portrait" | "landscape";
  marginMm: number;
  schoolLogoUrl?: string;
  showPageNumbers: boolean;
}

export interface DocumentContentPayload {
  modul?: ModulAjarContent;
  lkpd?: LkpdContent;
  materiRingkas?: Record<string, unknown>;
  attachments?: EmbeddedMediaAttachment[];
  customSections?: Array<{ id: string; title: string; body: string; target: "modul" | "lkpd" }>;
  sectionOrder?: string[];
}

export interface LearningDocument {
  id: string;
  ownerId: string;
  docType: DocType;
  title: string;
  jenjang: JenjangPendidikan;
  fase: string;
  kelas: string;
  semester: string;
  tahunAjaran: string;
  mataPelajaran: string;
  topik: string;
  status: DocStatus;
  isTemplate: boolean;
  isShared: boolean;
  inputConfig: LearningInputConfig;
  content: DocumentContentPayload;
  printSettings: PrintSettings;
  revisionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  localUpdatedAtMs?: number;
}

export interface DocumentRevision {
  id: string;
  docId: string;
  ownerId: string;
  summary: string;
  title: string;
  content: DocumentContentPayload;
  createdAt?: unknown;
}

export interface SavedMediaItem {
  id: string;
  ownerId: string;
  mediaType: "image" | "video" | "diagram";
  title: string;
  topic: string;
  jenjang: string;
  mataPelajaran: string;
  url: string;
  sourceName: string;
  caption: string;
  createdAt?: unknown;
}

export interface ActivityLogItem {
  id: string;
  ownerId: string;
  action: string;
  docId?: string;
  docTitle?: string;
  docType?: string;
  detail: string;
  createdAt?: unknown;
}

export interface VerifiedSource {
  title: string;
  uri: string;
  accessedDate: string;
}

export interface VideoRecommendation {
  title: string;
  channelName: string;
  url: string;
  thumbnailUrl: string;
  description: string;
  verified: boolean;
}

export interface AiStatusInfo {
  geminiAvailable: boolean;
  openaiAvailable: boolean;
  geminiModel: string;
  openaiModel: string;
}
