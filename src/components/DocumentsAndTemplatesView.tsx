import React, { useMemo, useState } from "react";
import {
  Archive,
  Copy,
  Download,
  FileCheck2,
  FolderOpen,
  History,
  Layers,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { BUILTIN_TEMPLATES } from "../data/officialCurriculumData";
import type {
  ActivityLogItem,
  LearningDocument,
  TeacherProfile,
} from "../types/curriculum";
import { formatIndoDateTime, makeSafeId } from "../lib/firestoreService";

interface DocumentsViewProps {
  documents: LearningDocument[];
  onOpenDocument: (doc: LearningDocument) => void;
  onDuplicateDocument: (doc: LearningDocument) => Promise<void>;
  onArchiveDocument: (doc: LearningDocument) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onRestoreBackup: (docs: LearningDocument[]) => Promise<void>;
}

export const DocumentsLibraryView: React.FC<DocumentsViewProps> = ({
  documents,
  onOpenDocument,
  onDuplicateDocument,
  onArchiveDocument,
  onDeleteDocument,
  onRestoreBackup,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived">("active");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<LearningDocument | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      const matchStatus = statusFilter === "archived" ? d.status === "archived" : d.status !== "archived";
      const matchType = typeFilter === "all" || d.docType === typeFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.kelas.toLowerCase().includes(q) ||
        d.mataPelajaran.toLowerCase().includes(q) ||
        formatIndoDateTime(d.updatedAt).toLowerCase().includes(q);
      return matchStatus && matchType && matchQuery;
    });
  }, [documents, searchQuery, statusFilter, typeFilter]);

  const handleBackupDownload = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "GURU CERDAS AI",
      documents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup_guru_cerdas_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice("File cadangan JSON berhasil diunduh.");
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed.documents) ? parsed.documents : [];
      if (list.length === 0) {
        setNotice("File cadangan tidak berisi dokumen.");
        return;
      }
      await onRestoreBackup(list);
      setNotice(`Berhasil memulihkan ${list.length} dokumen ke Cloud Firestore.`);
    } catch {
      setNotice("Format file cadangan tidak valid.");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dokumen Saya</h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh Modul Ajar, LKPD, dan Materi Anda tersimpan permanen per akun dengan pencarian, duplikasi, arsip, serta cadangan data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackupDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Backup JSON
          </button>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Pulihkan Data
            <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900">{notice}</div>
      )}

      {/* Filter & Pencarian */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari berdasarkan judul, kelas, mata pelajaran, atau tanggal..."
            className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">Semua Jenis</option>
            <option value="modul_ajar">Modul Ajar</option>
            <option value="lkpd">LKPD</option>
            <option value="modul_lkpd">Modul + LKPD</option>
            <option value="materi">Materi Ajar</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setStatusFilter("active")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                statusFilter === "active" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              Aktif
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("archived")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                statusFilter === "archived" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              Arsip
            </button>
          </div>
        </div>
      </div>

      {/* Daftar Dokumen */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <FolderOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Tidak ada dokumen yang cocok</p>
            <p className="text-xs text-slate-500 mt-1">Ubah kata kunci pencarian atau buat dokumen baru.</p>
          </div>
        ) : (
          filtered.map((d) => (
            <div key={d.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(d)}
                  className="text-sm font-bold text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                >
                  {d.title}
                </button>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                  <span>
                    {d.docType === "modul_ajar"
                      ? "Modul Ajar"
                      : d.docType === "lkpd"
                      ? "LKPD"
                      : d.docType === "modul_lkpd"
                      ? "Modul + LKPD"
                      : "Materi Ajar"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {d.jenjang} ({d.kelas})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{d.mataPelajaran}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Diperbarui {formatIndoDateTime(d.updatedAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(d)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateDocument(d)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplikasi
                </button>
                <button
                  type="button"
                  onClick={() => onArchiveDocument(d)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {d.status === "archived" ? "Aktifkan" : "Arsipkan"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDoc(d)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-red-600 hover:bg-red-50 text-xs font-medium rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Konfirmasi Penghapusan Permanen */}
      {confirmDeleteDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Konfirmasi Penghapusan Permanen</h3>
            <p className="text-sm text-slate-600">
              Apakah Anda yakin ingin menghapus permanen dokumen{" "}
              <strong className="text-slate-900">{confirmDeleteDoc.title}</strong>? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDeleteDoc.id;
                  setConfirmDeleteDoc(null);
                  await onDeleteDocument(id);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface TemplatesViewProps {
  profile: TeacherProfile;
  userTemplates: LearningDocument[];
  onUseTemplate: (doc: LearningDocument) => Promise<void>;
}

export const TemplatesBankView: React.FC<TemplatesViewProps> = ({
  profile,
  userTemplates,
  onUseTemplate,
}) => {
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const handleUseBuiltin = async (tpl: (typeof BUILTIN_TEMPLATES)[number]) => {
    setCreatingId(tpl.templateKey);
    try {
      const cloned: LearningDocument = {
        id: makeSafeId("doc"),
        ownerId: profile.uid,
        docType: tpl.docType,
        title: tpl.title.replace("Template ", ""),
        jenjang: tpl.jenjang,
        fase: tpl.fase,
        kelas: tpl.kelas,
        semester: tpl.semester,
        tahunAjaran: tpl.tahunAjaran,
        mataPelajaran: tpl.mataPelajaran,
        topik: tpl.topik,
        status: "draft",
        isTemplate: false,
        isShared: false,
        inputConfig: tpl.inputConfig,
        content: tpl.content,
        printSettings: tpl.printSettings,
        revisionCount: 1,
      };
      await onUseTemplate(cloned);
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Template Pembelajaran Siap Pakai</h1>
        <p className="text-sm text-slate-600 mt-1">
          Gunakan template Modul Ajar lengkap SD, SMP, SMA, SMK serta template yang pernah Anda simpan untuk mempercepat penyusunan perangkat ajar.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {BUILTIN_TEMPLATES.map((tpl) => (
          <div key={tpl.templateKey} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700">
                {tpl.badgeLabel} · Fase {tpl.fase} · {tpl.mataPelajaran}
              </p>
              <h3 className="text-base font-bold text-slate-900 mt-1">{tpl.title}</h3>
              <p className="text-xs text-slate-600 mt-1.5">
                Memuat struktur lengkap Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan), langkah pertemuan, asesmen, dan rubrik penilaian.
              </p>
            </div>
            <button
              type="button"
              disabled={creatingId === tpl.templateKey}
              onClick={() => handleUseBuiltin(tpl)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              {creatingId === tpl.templateKey ? "Menyiapkan..." : "Gunakan & Edit Template Ini"}
            </button>
          </div>
        ))}
      </div>

      {userTemplates.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Template Pribadi Anda ({userTemplates.length})</h2>
          <div className="divide-y divide-slate-100">
            {userTemplates.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                  <p className="text-xs text-slate-500">
                    {t.jenjang} · {t.mataPelajaran}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUseTemplate({
                      ...t,
                      id: makeSafeId("doc"),
                      isTemplate: false,
                      status: "draft",
                      title: `${t.title} (Salinan)`,
                    })
                  }
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Pakai Template
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const ActivityHistoryView: React.FC<{ logs: ActivityLogItem[] }> = ({ logs }) => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Riwayat Aktivitas Guru</h1>
        <p className="text-sm text-slate-600 mt-1">
          Catatan pembuatan, penyuntingan, duplikasi, dan ekspor dokumen di akun Anda.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {logs.length === 0 ? (
          <div className="py-12 text-center">
            <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">Belum ada catatan aktivitas</p>
          </div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">{log.action}</p>
                <p className="text-xs text-slate-600 mt-0.5">{log.detail}</p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums shrink-0">
                {formatIndoDateTime(log.createdAt)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
