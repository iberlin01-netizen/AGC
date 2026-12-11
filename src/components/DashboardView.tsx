import React from "react";
import {
  BookOpen,
  ClipboardList,
  Compass,
  Database,
  FileCheck2,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  MessageSquareText,
  PlaySquare,
  Search,
} from "lucide-react";
import type { LearningDocument, NavMenuId, TeacherProfile } from "../types/curriculum";
import { formatIndoDateTime } from "../lib/firestoreService";

interface DashboardViewProps {
  profile: TeacherProfile;
  documents: LearningDocument[];
  onNavigate: (menu: NavMenuId) => void;
  onOpenDocument: (doc: LearningDocument) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  documents,
  onNavigate,
  onOpenDocument,
}) => {
  const activeDocs = documents.filter((d) => d.status !== "archived");
  const modulCount = activeDocs.filter((d) => d.docType === "modul_ajar" || d.docType === "modul_lkpd").length;
  const lkpdCount = activeDocs.filter((d) => d.docType === "lkpd" || d.docType === "modul_lkpd").length;
  const materiCount = activeDocs.filter((d) => d.docType === "materi").length;
  const totalSaved = documents.length;

  const quickMenus: Array<{
    id: NavMenuId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: "blue" | "emerald";
  }> = [
    {
      id: "buat_modul",
      title: "Buat Modul Ajar",
      desc: "Susun Modul Ajar Pembelajaran Mendalam lengkap otomatis.",
      icon: BookOpen,
      accent: "blue",
    },
    {
      id: "buat_lkpd",
      title: "Buat LKPD",
      desc: "Rancang Lembar Kerja Peserta Didik siap cetak dan soal HOTS.",
      icon: ClipboardList,
      accent: "emerald",
    },
    {
      id: "buat_paket",
      title: "Modul Ajar + LKPD",
      desc: "Hasilkan paket terpadu Modul Ajar dan LKPD yang selaras TP.",
      icon: Layers,
      accent: "blue",
    },
    {
      id: "cari_materi",
      title: "Cari Materi dengan AI",
      desc: "Telusuri rangkuman, contoh nyata, dan rujukan resmi Kemendikdasmen.",
      icon: Search,
      accent: "blue",
    },
    {
      id: "video_pembelajaran",
      title: "Video Pembelajaran",
      desc: "Rekomendasi video edukatif terverifikasi sesuai topik dan jenjang.",
      icon: PlaySquare,
      accent: "emerald",
    },
    {
      id: "galeri_media",
      title: "Galeri Gambar & Media",
      desc: "Akses diagram, ilustrasi, peta konsep, dan generator diagram SVG.",
      icon: ImageIcon,
      accent: "blue",
    },
    {
      id: "bank_cp_tp",
      title: "Bank CP dan TP",
      desc: "Kelola CP resmi BSKAP, unggah dokumen CP, dan susun ATP.",
      icon: Database,
      accent: "blue",
    },
    {
      id: "ai_assistant",
      title: "AI Assistant Guru",
      desc: "Diskusi kontekstual dengan Gemini AI atau ChatGPT untuk perbaikan dokumen.",
      icon: MessageSquareText,
      accent: "emerald",
    },
  ];

  const recentDocs = documents.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Banner Selamat Datang Guru */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-blue-700 mb-2">
              {profile.namaSekolah || "Ruang Kerja Digital Guru"} · Jenjang {profile.jenjangPendidikan}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              Selamat Datang, {profile.namaGuru}
            </h1>
            <p className="text-sm text-slate-600 mt-2 max-w-2xl leading-relaxed">
              Rancang perangkat ajar berbasis Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan) yang selaras dengan CP dan TP. Semua perubahan tersimpan otomatis di akun Anda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("buat_paket")}
              className="inline-flex items-center gap-2 px-5 py-3 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-4 h-4" />
              Buat Modul Ajar + LKPD
            </button>
            <button
              type="button"
              onClick={() => onNavigate("cari_materi")}
              className="inline-flex items-center gap-2 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4" />
              Cari Materi dengan AI
            </button>
          </div>
        </div>
        <div className="lg:col-span-4 relative min-h-[180px] bg-slate-100">
          <img
            src="/src/assets/images/hero_classroom_indonesia_1797028196795.jpg"
            alt="Meja kerja guru dengan modul ajar dan tablet pembelajaran"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* 4 Statistik Utama (Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Jumlah Modul Ajar</p>
          <p className="text-3xl font-bold text-slate-900 mt-2 tabular-nums font-mono">{modulCount}</p>
          <p className="text-xs text-slate-500 mt-1">Tersedia di penyimpanan</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Jumlah LKPD</p>
          <p className="text-3xl font-bold text-slate-900 mt-2 tabular-nums font-mono">{lkpdCount}</p>
          <p className="text-xs text-slate-500 mt-1">Siap cetak &amp; edit</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Dokumen Tersimpan</p>
          <p className="text-3xl font-bold text-blue-700 mt-2 tabular-nums font-mono">{totalSaved}</p>
          <p className="text-xs text-slate-500 mt-1">Tersinkron ke cloud</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500 font-medium">Materi Pernah Dibuat</p>
          <p className="text-3xl font-bold text-emerald-700 mt-2 tabular-nums font-mono">{materiCount}</p>
          <p className="text-xs text-slate-500 mt-1">Hasil riset AI materi</p>
        </div>
      </div>

      {/* Kartu Menu Utama */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">Menu Kerja Guru</h2>
          <button
            type="button"
            onClick={() => onNavigate("template_pembelajaran")}
            className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
          >
            Lihat Bank Template →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickMenus.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 cursor-pointer group"
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    item.accent === "emerald"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-blue-50 text-blue-700"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dokumen Terakhir */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900">Dokumen Terakhir Anda</h2>
          <button
            type="button"
            onClick={() => onNavigate("dokumen_saya")}
            className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
          >
            Kelola Semua Dokumen
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="py-10 text-center">
            <FolderOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada dokumen tersimpan</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Mulai buat Modul Ajar atau LKPD pertama Anda, atau gunakan template siap pakai.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("buat_modul")}
              className="px-4 py-2.5 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              Buat Modul Ajar Pertama
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentDocs.map((docItem) => (
              <div
                key={docItem.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(docItem)}
                    className="text-sm font-semibold text-slate-900 hover:text-blue-700 truncate block text-left cursor-pointer"
                  >
                    {docItem.title}
                  </button>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                    <span>
                      {docItem.docType === "modul_ajar"
                        ? "Modul Ajar"
                        : docItem.docType === "lkpd"
                        ? "LKPD"
                        : docItem.docType === "modul_lkpd"
                        ? "Modul + LKPD"
                        : "Materi Ajar"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{docItem.jenjang}</span>
                    <span aria-hidden="true">·</span>
                    <span>{docItem.mataPelajaran}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatIndoDateTime(docItem.updatedAt)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDocument(docItem)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Buka Editor
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
