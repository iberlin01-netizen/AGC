import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  Eye,
  FileText,
  History,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  EmbeddedMediaAttachment,
  LearningDocument,
  PrintSettings,
  SaveStatus,
  DocumentRevision,
} from "../types/curriculum";
import { exportDocumentToDocx, exportDocumentToPdf } from "../lib/exportUtils";
import {
  formatIndoDateTime,
  listDocumentRevisions,
  makeSafeId,
  saveDocumentRevision,
  uploadTeacherImage,
} from "../lib/firestoreService";

interface DocumentEditorProps {
  document: LearningDocument;
  saveStatus: SaveStatus;
  onChangeDocument: (updated: LearningDocument) => void;
  onForceSave: (doc: LearningDocument) => Promise<void>;
  onSaveAsTemplate: (doc: LearningDocument) => Promise<void>;
  onBack: () => void;
  onOpenMediaPicker: () => void;
}

export const DocumentEditor: React.FC<DocumentEditorProps> = ({
  document: docModel,
  saveStatus,
  onChangeDocument,
  onForceSave,
  onSaveAsTemplate,
  onBack,
  onOpenMediaPicker,
}) => {
  const [activeTab, setActiveTab] = useState<"modul" | "lkpd" | "media" | "cetak">(
    docModel.content.modul ? "modul" : "lkpd"
  );
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [revisions, setRevisions] = useState<DocumentRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const printStyleRef = useRef<HTMLStyleElement | null>(null);

  useEffect(() => {
    const ps = docModel.printSettings || {
      paperSize: "A4",
      orientation: "portrait",
      marginMm: 18,
      showPageNumbers: true,
    };
    const sizeCss = ps.paperSize === "F4" ? "215mm 330mm" : "A4";
    const orientCss = ps.orientation === "landscape" ? "landscape" : "portrait";
    const styleEl = window.document.createElement("style");
    styleEl.textContent = `@media print { @page { size: ${sizeCss} ${orientCss}; margin: ${ps.marginMm}mm; } }`;
    window.document.head.appendChild(styleEl);
    printStyleRef.current = styleEl;
    return () => {
      styleEl.remove();
    };
  }, [docModel.printSettings]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const modul = docModel.content.modul;
  const lkpd = docModel.content.lkpd;
  const attachments = docModel.content.attachments || [];
  const customSections = docModel.content.customSections || [];
  const printSettings: PrintSettings = docModel.printSettings || {
    paperSize: "A4",
    orientation: "portrait",
    marginMm: 18,
    showPageNumbers: true,
  };

  const updateModul = (updater: (m: NonNullable<typeof modul>) => NonNullable<typeof modul>) => {
    if (!modul) return;
    onChangeDocument({
      ...docModel,
      content: {
        ...docModel.content,
        modul: updater(modul),
      },
    });
  };

  const updateLkpd = (updater: (l: NonNullable<typeof lkpd>) => NonNullable<typeof lkpd>) => {
    if (!lkpd) return;
    onChangeDocument({
      ...docModel,
      content: {
        ...docModel.content,
        lkpd: updater(lkpd),
      },
    });
  };

  const updatePrintSettings = (patch: Partial<PrintSettings>) => {
    onChangeDocument({
      ...docModel,
      printSettings: { ...printSettings, ...patch },
    });
  };

  const handleLoadRevisions = async () => {
    setShowHistoryDrawer(true);
    setLoadingRevisions(true);
    try {
      const list = await listDocumentRevisions(docModel.id);
      setRevisions(list);
    } catch {
      setRevisions([]);
    } finally {
      setLoadingRevisions(false);
    }
  };

  const handleSaveSnapshot = async () => {
    try {
      await onForceSave(docModel);
      await saveDocumentRevision(docModel, `Versi manual (${new Date().toLocaleTimeString("id-ID")})`);
      await handleLoadRevisions();
      showToast("Riwayat versi dokumen berhasil disimpan.");
    } catch {
      showToast("Gagal menyimpan versi ke cloud.");
    }
  };

  const handleRestoreRevision = (rev: DocumentRevision) => {
    onChangeDocument({
      ...docModel,
      title: rev.title,
      content: rev.content,
    });
    setShowHistoryDrawer(false);
    showToast("Dokumen dipulihkan ke versi terpilih.");
  };

  const handleUploadSchoolLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      let url: string;
      try {
        url = await uploadTeacherImage(docModel.ownerId, file, "logos");
      } catch {
        // Fallback to resized DataURL if Firebase Storage CORS/bucket isn't enabled yet
        url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Gagal membaca gambar"));
          reader.readAsDataURL(file);
        });
      }
      updatePrintSettings({ schoolLogoUrl: url });
      showToast("Logo sekolah berhasil ditambahkan.");
    } catch {
      showToast("Gagal mengunggah logo sekolah.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleExport = async (type: "pdf" | "docx", scope: "modul" | "lkpd" | "all") => {
    const key = `${type}-${scope}`;
    setExporting(key);
    try {
      if (type === "pdf") {
        exportDocumentToPdf(docModel, scope);
      } else {
        await exportDocumentToDocx(docModel, scope);
      }
      showToast(`Berhasil mengunduh file ${type.toUpperCase()}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal mengekspor dokumen.");
    } finally {
      setExporting(null);
    }
  };

  const updateAttachment = (id: string, patch: Partial<EmbeddedMediaAttachment>) => {
    const next = attachments.map((a) => (a.id === id ? { ...a, ...patch } : a));
    onChangeDocument({
      ...docModel,
      content: { ...docModel.content, attachments: next },
    });
  };

  const removeAttachment = (id: string) => {
    onChangeDocument({
      ...docModel,
      content: { ...docModel.content, attachments: attachments.filter((a) => a.id !== id) },
    });
  };

  const addCustomSection = () => {
    const next = [
      ...customSections,
      {
        id: makeSafeId("sec"),
        title: "Bagian Tambahan Guru",
        body: "Tuliskan catatan, instruksi tambahan, atau lampiran khusus kelas Anda di sini.",
        target: activeTab === "lkpd" ? ("lkpd" as const) : ("modul" as const),
      },
    ];
    onChangeDocument({
      ...docModel,
      content: { ...docModel.content, customSections: next },
    });
  };

  const moveCustomSection = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= customSections.length) return;
    const copy = [...customSections];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    onChangeDocument({
      ...docModel,
      content: { ...docModel.content, customSections: copy },
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar Atas Editor (No-print) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer shrink-0"
              title="Kembali ke Daftar Dokumen"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={docModel.title}
                onChange={(e) => onChangeDocument({ ...docModel, title: e.target.value })}
                className="w-full text-base sm:text-lg font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none py-0.5"
              />
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span>{docModel.jenjang}</span>
                <span aria-hidden="true">·</span>
                <span>{docModel.mataPelajaran}</span>
                <span aria-hidden="true">·</span>
                {/* Indikator Autosave Resmi */}
                {saveStatus === "saving" && (
                  <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Menyimpan...
                  </span>
                )}
                {saveStatus === "saved" && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3 h-3" />
                    Tersimpan
                  </span>
                )}
                {saveStatus === "offline_cached" && (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <CloudOff className="w-3 h-3" />
                    Tersimpan di Cache Lokal (Akan sinkron saat online)
                  </span>
                )}
                {saveStatus === "error" && (
                  <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                    Gagal menyimpan ke cloud (tersimpan di cache lokal)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Tombol Aksi Simpan, Riwayat, Pratinjau, Print */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onForceSave(docModel)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Sekarang
            </button>
            <button
              type="button"
              onClick={handleLoadRevisions}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              Riwayat
            </button>
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              Pratinjau Cetak
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Langsung
            </button>
            <button
              type="button"
              onClick={async () => {
                await onSaveAsTemplate(docModel);
                showToast("Dokumen disimpan sebagai template pribadi.");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Simpan Sebagai Template
            </button>
          </div>
        </div>

        {/* Baris Tombol Ekspor PDF & DOCX */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {modul && (
              <button
                type="button"
                onClick={() => setActiveTab("modul")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  activeTab === "modul" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
                }`}
              >
                Editor Modul Ajar
              </button>
            )}
            {lkpd && (
              <button
                type="button"
                onClick={() => setActiveTab("lkpd")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  activeTab === "lkpd" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
                }`}
              >
                Editor LKPD
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("media")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                activeTab === "media" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Media &amp; Bagian ({attachments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("cetak")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                activeTab === "cetak" ? "bg-white text-blue-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Format Kertas &amp; Logo
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {modul && (
              <>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("pdf", "modul")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Modul Ajar PDF
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("docx", "modul")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Modul Ajar DOCX
                </button>
              </>
            )}
            {lkpd && (
              <>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("pdf", "lkpd")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  LKPD PDF
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("docx", "lkpd")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  LKPD DOCX
                </button>
              </>
            )}
            {modul && lkpd && (
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExport("docx", "all")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Modul + LKPD (DOCX)
              </button>
            )}
          </div>
        </div>
      </div>

      {toastMsg && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium px-4 py-3 rounded-lg">
          {toastMsg}
        </div>
      )}

      {/* KONTEN EDITOR MODUL AJAR */}
      {activeTab === "modul" && modul && (
        <div className="print-only-container bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {/* Kop Sekolah */}
          <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
            {printSettings.schoolLogoUrl && (
              <img
                src={printSettings.schoolLogoUrl}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain shrink-0"
              />
            )}
            <div className="flex-1">
              <input
                type="text"
                value={modul.judulModul}
                onChange={(e) => updateModul((m) => ({ ...m, judulModul: e.target.value }))}
                className="w-full text-xl font-bold text-slate-900 border-b border-transparent focus:border-blue-600 focus:outline-none"
              />
              <p className="text-xs text-slate-500 mt-1">
                {modul.identitasModul.institusi} · {modul.identitasModul.mataPelajaran} · Fase {modul.identitasModul.fase}
              </p>
            </div>
          </div>

          {/* 1. Identitas Modul */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-blue-800">1. Identitas Modul</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-500 block mb-1">Nama Penyusun</label>
                <input
                  type="text"
                  value={modul.identitasModul.namaPenyusun}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      identitasModul: { ...m.identitasModul, namaPenyusun: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">Satuan Pendidikan</label>
                <input
                  type="text"
                  value={modul.identitasModul.institusi}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      identitasModul: { ...m.identitasModul, institusi: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">Alokasi Waktu</label>
                <input
                  type="text"
                  value={modul.identitasModul.alokasiWaktu}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      identitasModul: { ...m.identitasModul, alokasiWaktu: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* 2. Kesiapan & Karakteristik */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-blue-800 mb-1.5">
                2. Identifikasi Kesiapan Peserta Didik
              </label>
              <textarea
                rows={3}
                value={modul.identifikasiKesiapanPesertaDidik}
                onChange={(e) =>
                  updateModul((m) => ({ ...m, identifikasiKesiapanPesertaDidik: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-blue-800 mb-1.5">3. Karakteristik Materi</label>
              <textarea
                rows={3}
                value={modul.karakteristikMateri}
                onChange={(e) => updateModul((m) => ({ ...m, karakteristikMateri: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {/* 4. Dimensi Profil Lulusan */}
          <div>
            <h3 className="text-sm font-bold text-blue-800 mb-2">4. Dimensi Profil Lulusan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {modul.dimensiProfilLulusan?.map((d, idx) => (
                <div key={idx} className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                  <input
                    type="text"
                    value={d.dimensi}
                    onChange={(e) => {
                      const next = [...modul.dimensiProfilLulusan];
                      next[idx] = { ...next[idx], dimensi: e.target.value };
                      updateModul((m) => ({ ...m, dimensiProfilLulusan: next }));
                    }}
                    className="w-full text-xs font-bold text-slate-900 border-b border-slate-100 pb-1 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={d.implementasi}
                    onChange={(e) => {
                      const next = [...modul.dimensiProfilLulusan];
                      next[idx] = { ...next[idx], implementasi: e.target.value };
                      updateModul((m) => ({ ...m, dimensiProfilLulusan: next }));
                    }}
                    className="w-full text-xs text-slate-700 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 5. CP & TP */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-blue-800">5. Capaian Pembelajaran &amp; Tujuan Pembelajaran</h3>
            <textarea
              rows={3}
              value={modul.capaianPembelajaran}
              onChange={(e) => updateModul((m) => ({ ...m, capaianPembelajaran: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
            <p className="text-xs text-slate-500">Sumber CP: {modul.sumberVerifikasiCp}</p>
            <div className="space-y-2">
              {modul.tujuanPembelajaran?.map((tp, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-500 w-10">TP {idx + 1}</span>
                  <input
                    type="text"
                    value={tp}
                    onChange={(e) => {
                      const next = [...modul.tujuanPembelajaran];
                      next[idx] = e.target.value;
                      updateModul((m) => ({ ...m, tujuanPembelajaran: next }));
                    }}
                    className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 6. Pembelajaran Mendalam & Materi */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-blue-800">6. Kerangka Pembelajaran Mendalam &amp; Materi</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Berkesadaran (Mindful)</label>
                <textarea
                  rows={3}
                  value={modul.kerangkaPembelajaranMendalam?.prinsipBerkesadaran || ""}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      kerangkaPembelajaranMendalam: {
                        ...m.kerangkaPembelajaranMendalam,
                        prinsipBerkesadaran: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Bermakna (Meaningful)</label>
                <textarea
                  rows={3}
                  value={modul.kerangkaPembelajaranMendalam?.prinsipBermakna || ""}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      kerangkaPembelajaranMendalam: {
                        ...m.kerangkaPembelajaranMendalam,
                        prinsipBermakna: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Menggembirakan (Joyful)</label>
                <textarea
                  rows={3}
                  value={modul.kerangkaPembelajaranMendalam?.prinsipMenggembirakan || ""}
                  onChange={(e) =>
                    updateModul((m) => ({
                      ...m,
                      kerangkaPembelajaranMendalam: {
                        ...m.kerangkaPembelajaranMendalam,
                        prinsipMenggembirakan: e.target.value,
                      },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Uraian Materi Pembelajaran</label>
              <textarea
                rows={4}
                value={modul.materiPembelajaran?.uraianMateriMendalam || ""}
                onChange={(e) =>
                  updateModul((m) => ({
                    ...m,
                    materiPembelajaran: { ...m.materiPembelajaran, uraianMateriMendalam: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {/* 7. Langkah-Langkah Pembelajaran per Pertemuan */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-blue-800">7. Langkah-Langkah Pembelajaran</h3>
            {modul.langkahPembelajaran?.map((pertemuan, pIdx) => (
              <div key={pIdx} className="border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    Pertemuan {pertemuan.pertemuanKe}: {pertemuan.topikPertemuan}
                  </span>
                </div>

                {/* Pendahuluan */}
                <div className="bg-slate-50 rounded-lg p-3 space-y-2 text-xs">
                  <p className="font-semibold text-slate-800">A. Kegiatan Pendahuluan ({pertemuan.pendahuluan.durasi})</p>
                  <textarea
                    rows={2}
                    value={pertemuan.pendahuluan.apersepsi}
                    onChange={(e) => {
                      const next = [...modul.langkahPembelajaran];
                      next[pIdx] = {
                        ...next[pIdx],
                        pendahuluan: { ...next[pIdx].pendahuluan, apersepsi: e.target.value },
                      };
                      updateModul((m) => ({ ...m, langkahPembelajaran: next }));
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                  />
                </div>

                {/* Kegiatan Inti Tabel */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-blue-50 text-blue-900">
                      <tr>
                        <th className="p-2 text-left border-b border-slate-200 w-36">Tahap &amp; Prinsip</th>
                        <th className="p-2 text-left border-b border-slate-200">Aktivitas Peserta Didik</th>
                        <th className="p-2 text-left border-b border-slate-200">Aktivitas Guru</th>
                        <th className="p-2 text-left border-b border-slate-200">Media &amp; Digital</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {pertemuan.inti.map((stage, sIdx) => (
                        <tr key={sIdx}>
                          <td className="p-2 align-top font-semibold text-slate-900">
                            {stage.tahapPengalaman}
                            <div className="text-[11px] font-normal text-emerald-700 mt-0.5">
                              {stage.prinsipTerkait} · {stage.durasi}
                            </div>
                          </td>
                          <td className="p-2 align-top">
                            <textarea
                              rows={3}
                              value={stage.aktivitasPesertaDidik}
                              onChange={(e) => {
                                const next = [...modul.langkahPembelajaran];
                                const nextInti = [...next[pIdx].inti];
                                nextInti[sIdx] = { ...nextInti[sIdx], aktivitasPesertaDidik: e.target.value };
                                next[pIdx] = { ...next[pIdx], inti: nextInti };
                                updateModul((m) => ({ ...m, langkahPembelajaran: next }));
                              }}
                              className="w-full p-1.5 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2 align-top">
                            <textarea
                              rows={3}
                              value={stage.aktivitasGuru}
                              onChange={(e) => {
                                const next = [...modul.langkahPembelajaran];
                                const nextInti = [...next[pIdx].inti];
                                nextInti[sIdx] = { ...nextInti[sIdx], aktivitasGuru: e.target.value };
                                next[pIdx] = { ...next[pIdx], inti: nextInti };
                                updateModul((m) => ({ ...m, langkahPembelajaran: next }));
                              }}
                              className="w-full p-1.5 border border-slate-200 rounded text-xs"
                            />
                          </td>
                          <td className="p-2 align-top text-slate-700">
                            <div>{stage.penggunaanMedia}</div>
                            <div className="text-[11px] text-blue-700 mt-1">{stage.integrasiDigital}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Penutup */}
                <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-800">C. Kegiatan Penutup ({pertemuan.penutup.durasi})</p>
                  <p className="text-slate-700">
                    <strong>Kesimpulan:</strong> {pertemuan.penutup.kesimpulan}
                  </p>
                  <p className="text-slate-700">
                    <strong>Refleksi &amp; Tindak Lanjut:</strong> {pertemuan.penutup.refleksi} · {pertemuan.penutup.tindakLanjut}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* 8. Asesmen & Rubrik */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-blue-800">8. Asesmen, Rubrik Penilaian, Pengayaan &amp; Remedial</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Asesmen Diagnostik</label>
                <textarea
                  rows={2}
                  value={modul.asesmen?.diagnostik || ""}
                  onChange={(e) =>
                    updateModul((m) => ({ ...m, asesmen: { ...m.asesmen, diagnostik: e.target.value } }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Asesmen Formatif</label>
                <textarea
                  rows={2}
                  value={modul.asesmen?.formatif || ""}
                  onChange={(e) =>
                    updateModul((m) => ({ ...m, asesmen: { ...m.asesmen, formatif: e.target.value } }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Asesmen Sumatif</label>
                <textarea
                  rows={2}
                  value={modul.asesmen?.sumatif || ""}
                  onChange={(e) =>
                    updateModul((m) => ({ ...m, asesmen: { ...m.asesmen, sumatif: e.target.value } }))
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {modul.asesmen?.rubrikPenilaian?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-200">
                  <thead className="bg-slate-100 text-slate-800">
                    <tr>
                      <th className="p-2 text-left border-b border-slate-200">Aspek</th>
                      <th className="p-2 text-left border-b border-slate-200">Skor 4</th>
                      <th className="p-2 text-left border-b border-slate-200">Skor 3</th>
                      <th className="p-2 text-left border-b border-slate-200">Skor 2</th>
                      <th className="p-2 text-left border-b border-slate-200">Skor 1</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {modul.asesmen.rubrikPenilaian.map((r, i) => (
                      <tr key={i}>
                        <td className="p-2 font-semibold">{r.aspek}</td>
                        <td className="p-2">{r.skor4}</td>
                        <td className="p-2">{r.skor3}</td>
                        <td className="p-2">{r.skor2}</td>
                        <td className="p-2">{r.skor1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Media Tersemat untuk Modul */}
          {attachments.filter((a) => a.targetSection !== "lkpd").length > 0 && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <h3 className="text-sm font-bold text-blue-800">Media Pembelajaran Terlampir</h3>
              {attachments
                .filter((a) => a.targetSection !== "lkpd")
                .map((att) => (
                  <div
                    key={att.id}
                    className={`flex flex-col ${
                      att.alignment === "left"
                        ? "items-start"
                        : att.alignment === "right"
                        ? "items-end"
                        : "items-center"
                    }`}
                  >
                    {att.mediaType === "video" ? (
                      <div className="w-full p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs">
                        <p className="font-semibold text-slate-900">{att.title}</p>
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 underline break-all"
                        >
                          {att.url}
                        </a>
                      </div>
                    ) : att.svgCode ? (
                      <div
                        style={{ width: `${att.widthPercent || 80}%` }}
                        className="border border-slate-200 rounded-lg p-2 bg-white"
                        dangerouslySetInnerHTML={{ __html: att.svgCode }}
                      />
                    ) : (
                      <img
                        src={att.url}
                        alt={att.title}
                        referrerPolicy="no-referrer"
                        style={{ width: `${att.widthPercent || 75}%` }}
                        className="rounded-lg border border-slate-200"
                      />
                    )}
                    <p className="text-xs text-slate-500 mt-1.5">
                      {att.caption} ({att.sourceName})
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* KONTEN EDITOR LKPD */}
      {activeTab === "lkpd" && lkpd && (
        <div className="print-only-container bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="border-b-2 border-blue-700 pb-4">
            <input
              type="text"
              value={lkpd.judulLkpd}
              onChange={(e) => updateLkpd((l) => ({ ...l, judulLkpd: e.target.value }))}
              className="w-full text-xl font-bold text-slate-900 focus:outline-none"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-500">Nama / Kelompok:</span> __________________
              </div>
              <div>
                <span className="text-slate-500">Kelas:</span> {lkpd.kelasDanFase}
              </div>
              <div>
                <span className="text-slate-500">Mapel:</span> {lkpd.mataPelajaran}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-bold text-blue-800 mb-2">Tujuan Pembelajaran</h3>
              <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                {lkpd.tujuanPembelajaran?.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-bold text-blue-800 mb-2">Petunjuk Pengerjaan &amp; Alat Bahan</h3>
              <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                {lkpd.petunjukPengerjaan?.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
              {lkpd.alatDanBahan?.length > 0 && (
                <p className="text-xs text-slate-600 mt-2">
                  <strong>Alat &amp; Bahan:</strong> {lkpd.alatDanBahan.join(", ")}
                </p>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-blue-800 mb-1.5">Ringkasan Materi</h3>
            <textarea
              rows={3}
              value={lkpd.ringkasanMateri}
              onChange={(e) => updateLkpd((l) => ({ ...l, ringkasanMateri: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {/* Media Tersemat khusus LKPD */}
          {attachments.filter((a) => a.targetSection === "lkpd").length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-blue-800">Gambar / Media Pendukung LKPD</h3>
              {attachments
                .filter((a) => a.targetSection === "lkpd")
                .map((att) => (
                  <div key={att.id} className="flex flex-col items-center">
                    {att.svgCode ? (
                      <div
                        style={{ width: `${att.widthPercent || 80}%` }}
                        className="border border-slate-200 rounded-lg p-2"
                        dangerouslySetInnerHTML={{ __html: att.svgCode }}
                      />
                    ) : (
                      <img
                        src={att.url}
                        alt={att.title}
                        referrerPolicy="no-referrer"
                        style={{ width: `${att.widthPercent || 75}%` }}
                        className="rounded-lg border border-slate-200"
                      />
                    )}
                    <p className="text-xs text-slate-500 mt-1">{att.caption}</p>
                  </div>
                ))}
            </div>
          )}

          {/* Tabel Pengamatan */}
          {lkpd.tabelKerjaPengamatan?.kolom?.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-blue-800 mb-2">
                {lkpd.tabelKerjaPengamatan.judulTabel || "Lembar Pengamatan / Tabel Kerja"}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-blue-50 text-blue-900">
                    <tr>
                      {lkpd.tabelKerjaPengamatan.kolom.map((col, cIdx) => (
                        <th key={cIdx} className="p-2.5 border border-slate-300 text-left">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lkpd.tabelKerjaPengamatan.barisContoh?.length > 0 && (
                      <tr className="bg-slate-50 text-slate-600">
                        {lkpd.tabelKerjaPengamatan.barisContoh.map((cell, idx) => (
                          <td key={idx} className="p-2.5 border border-slate-300">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    )}
                    {Array.from({ length: Math.max(3, lkpd.tabelKerjaPengamatan.jumlahBarisKosong || 4) }).map(
                      (_, rIdx) => (
                        <tr key={rIdx}>
                          {lkpd.tabelKerjaPengamatan.kolom.map((__, cIdx) => (
                            <td key={cIdx} className="p-4 border border-slate-300" />
                          ))}
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Soal Latihan LKPD */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-blue-800">Soal Latihan &amp; HOTS</h3>
            {lkpd.soalLatihan?.map((soal, idx) => (
              <div key={idx} className="border border-slate-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Soal {soal.nomor} · {soal.jenisSoal} · {soal.levelKognitif}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={soal.pertanyaan}
                  onChange={(e) => {
                    const next = [...lkpd.soalLatihan];
                    next[idx] = { ...next[idx], pertanyaan: e.target.value };
                    updateLkpd((l) => ({ ...l, soalLatihan: next }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
                {soal.opsiJawaban?.length > 0 ? (
                  <div className="pl-3 space-y-1 text-xs text-slate-700">
                    {soal.opsiJawaban.map((o, oIdx) => <div key={oIdx}>{o}</div>)}
                  </div>
                ) : (
                  <div className="h-14 border border-dashed border-slate-300 rounded-lg bg-slate-50 flex items-center px-3 text-xs text-slate-400">
                    Ruang Jawaban Peserta Didik
                  </div>
                )}
                <p className="text-xs text-emerald-700">
                  <strong>Kunci / Panduan Guru:</strong> {soal.kunciJawaban}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB MEDIA & BAGIAN TAMBAHAN */}
      {activeTab === "media" && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Kelola Gambar, Video, dan Bagian Tambahan</h3>
              <p className="text-xs text-slate-500">
                Atur ukuran, posisi, atau tambahkan bagian khusus ke dalam Modul Ajar dan LKPD.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenMediaPicker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                Cari di Galeri Media
              </button>
              <button
                type="button"
                onClick={addCustomSection}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Bagian Teks
              </button>
            </div>
          </div>

          {attachments.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Belum ada gambar atau video yang disematkan. Anda dapat menambahkannya dari menu Galeri Gambar &amp; Media atau Rekomendasi Video.
            </p>
          ) : (
            <div className="space-y-4">
              {attachments.map((att) => (
                <div key={att.id} className="border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row gap-4">
                  <div className="w-full sm:w-40 shrink-0 bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center min-h-[100px]">
                    {att.svgCode ? (
                      <div className="w-full p-1" dangerouslySetInnerHTML={{ __html: att.svgCode }} />
                    ) : att.url ? (
                      <img src={att.url} alt={att.title} referrerPolicy="no-referrer" className="w-full h-24 object-cover" />
                    ) : (
                      <span className="text-xs text-slate-500">Video Link</span>
                    )}
                  </div>
                  <div className="flex-1 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-900 text-sm">{att.title}</p>
                      <button
                        type="button"
                        onClick={() => removeAttachment(att.id)}
                        className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="text-slate-500 block mb-1">Target Dokumen</label>
                        <select
                          value={att.targetSection || "modul"}
                          onChange={(e) =>
                            updateAttachment(att.id, { targetSection: e.target.value as "modul" | "lkpd" })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                        >
                          <option value="modul">Modul Ajar</option>
                          <option value="lkpd">LKPD</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-slate-500 block mb-1">Ukuran Gambar ({att.widthPercent || 75}%)</label>
                        <input
                          type="range"
                          min={35}
                          max={100}
                          value={att.widthPercent || 75}
                          onChange={(e) => updateAttachment(att.id, { widthPercent: Number(e.target.value) })}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-slate-500 block mb-1">Posisi</label>
                        <select
                          value={att.alignment || "center"}
                          onChange={(e) =>
                            updateAttachment(att.id, {
                              alignment: e.target.value as "left" | "center" | "right",
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                        >
                          <option value="left">Rata Kiri</option>
                          <option value="center">Tengah</option>
                          <option value="right">Rata Kanan</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {customSections.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900">Bagian Tambahan (Urutan Halaman)</h4>
              {customSections.map((sec, idx) => (
                <div key={sec.id} className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const next = [...customSections];
                        next[idx] = { ...next[idx], title: e.target.value };
                        onChangeDocument({ ...docModel, content: { ...docModel.content, customSections: next } });
                      }}
                      className="font-semibold text-sm text-slate-900 border-b border-slate-200 flex-1 pb-1"
                    />
                    <button
                      type="button"
                      onClick={() => moveCustomSection(idx, -1)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="Naikkan urutan"
                    >
                      <ArrowUpDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = customSections.filter((s) => s.id !== sec.id);
                        onChangeDocument({ ...docModel, content: { ...docModel.content, customSections: next } });
                      }}
                      className="p-1.5 text-red-500 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={sec.body}
                    onChange={(e) => {
                      const next = [...customSections];
                      next[idx] = { ...next[idx], body: e.target.value };
                      onChangeDocument({ ...docModel, content: { ...docModel.content, customSections: next } });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB PENGATURAN KERTAS & LOGO */}
      {activeTab === "cetak" && (
        <div className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl">
          <h3 className="text-base font-bold text-slate-900">Pengaturan Kertas, Margin &amp; Logo Sekolah</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ukuran Kertas</label>
              <select
                value={printSettings.paperSize}
                onChange={(e) => updatePrintSettings({ paperSize: e.target.value as "A4" | "F4" })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="A4">A4 (210 x 297 mm)</option>
                <option value="F4">F4 / Folio (215 x 330 mm)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Orientasi</label>
              <select
                value={printSettings.orientation}
                onChange={(e) =>
                  updatePrintSettings({ orientation: e.target.value as "portrait" | "landscape" })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="portrait">Portrait (Tegak)</option>
                <option value="landscape">Landscape (Mendatar)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Margin (mm)</label>
              <input
                type="number"
                min={10}
                max={35}
                value={printSettings.marginMm}
                onChange={(e) => updatePrintSettings({ marginMm: Number(e.target.value) || 18 })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="showPageNums"
              type="checkbox"
              checked={printSettings.showPageNumbers}
              onChange={(e) => updatePrintSettings({ showPageNumbers: e.target.checked })}
            />
            <label htmlFor="showPageNums" className="text-xs text-slate-700">
              Tampilkan nomor halaman saat ekspor PDF dan DOCX
            </label>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Logo Sekolah pada Kop Dokumen</p>
              <p className="text-xs text-slate-500">Unggah logo resmi sekolah (PNG/JPG).</p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploadingLogo ? "Mengunggah..." : "Unggah Logo"}
              <input type="file" accept="image/*" onChange={handleUploadSchoolLogo} className="hidden" />
            </label>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Cetak */}
      {showPreviewModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pratinjau Cetak ({printSettings.paperSize} · {printSettings.orientation})
                </h3>
                <p className="text-xs text-slate-500">Margin {printSettings.marginMm} mm</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cetak Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="px-3 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto bg-slate-100">
              <div
                style={{ padding: `${printSettings.marginMm}px` }}
                className="bg-white shadow-sm mx-auto max-w-3xl text-slate-900 space-y-4 text-sm"
              >
                <h1 className="text-xl font-bold">{docModel.title}</h1>
                {modul && (
                  <div className="space-y-2">
                    <p>
                      <strong>Penyusun:</strong> {modul.identitasModul.namaPenyusun} ({modul.identitasModul.institusi})
                    </p>
                    <p>
                      <strong>CP:</strong> {modul.capaianPembelajaran}
                    </p>
                    <p>
                      <strong>Pemahaman Bermakna:</strong> {modul.pemahamanBermakna}
                    </p>
                  </div>
                )}
                {lkpd && (
                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <h2 className="text-lg font-bold">{lkpd.judulLkpd}</h2>
                    <p>{lkpd.ringkasanMateri}</p>
                    <p>
                      <strong>Jumlah Soal:</strong> {lkpd.soalLatihan?.length || 0} butir
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Riwayat Perubahan Dokumen */}
      {showHistoryDrawer && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Riwayat Perubahan Dokumen</h3>
              <button
                type="button"
                onClick={() => setShowHistoryDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="p-5 border-b border-slate-100">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Simpan Titik Versi Saat Ini
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loadingRevisions ? (
                <p className="text-xs text-slate-500">Memuat riwayat versi...</p>
              ) : revisions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Belum ada titik versi tersimpan. Klik tombol di atas untuk menyimpan cadangan versi kapan saja.
                </p>
              ) : (
                revisions.map((rev) => (
                  <div key={rev.id} className="border border-slate-200 rounded-lg p-3.5 space-y-2">
                    <p className="text-xs font-semibold text-slate-900">{rev.summary}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatIndoDateTime(rev.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRestoreRevision(rev)}
                        className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Pulihkan
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
