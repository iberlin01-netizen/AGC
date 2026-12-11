import React, { useState } from "react";
import { Eye, FilePlus, Image as ImageIcon, Loader2, Save, Sparkles, Trash2, Upload } from "lucide-react";
import { BUILTIN_MEDIA_GALLERY } from "../data/officialCurriculumData";
import type {
  EmbeddedMediaAttachment,
  LearningDocument,
  SavedMediaItem,
  TeacherProfile,
} from "../types/curriculum";
import { makeSafeId, uploadTeacherImage } from "../lib/firestoreService";

interface MediaGalleryViewProps {
  profile: TeacherProfile;
  savedMedia: SavedMediaItem[];
  activeDocument: LearningDocument | null;
  onSaveMedia: (item: SavedMediaItem) => Promise<void>;
  onDeleteMedia: (id: string) => Promise<void>;
  onAttachToDocument: (attachment: EmbeddedMediaAttachment, target: "modul" | "lkpd") => void;
}

export const MediaGalleryView: React.FC<MediaGalleryViewProps> = ({
  profile,
  savedMedia,
  activeDocument,
  onSaveMedia,
  onDeleteMedia,
  onAttachToDocument,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [diagramTopic, setDiagramTopic] = useState(activeDocument?.topik || "");
  const [diagramKind, setDiagramKind] = useState("peta_konsep");
  const [generating, setGenerating] = useState(false);
  const [generatedDiagram, setGeneratedDiagram] = useState<{
    title: string;
    caption: string;
    svgCode: string;
  } | null>(null);
  const [previewItem, setPreviewItem] = useState<{ title: string; url?: string; svgCode?: string; caption: string; source: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const filteredBuiltin = BUILTIN_MEDIA_GALLERY.filter(
    (m) =>
      !searchTerm.trim() ||
      m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.topic.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.mataPelajaran.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleGenerateDiagram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagramTopic.trim()) return;
    setGenerating(true);
    setNotice(null);
    try {
      const resp = await fetch("/api/ai/generate-diagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: diagramTopic.trim(),
          mediaKind: diagramKind,
          jenjang: profile.jenjangPendidikan,
          mataPelajaran: activeDocument?.mataPelajaran || "Umum",
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Gagal membuat diagram.");
      setGeneratedDiagram(json);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Gagal membuat diagram visual.");
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      let url: string;
      try {
        url = await uploadTeacherImage(profile.uid, file, "media");
      } catch {
        url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Gagal membaca file"));
          reader.readAsDataURL(file);
        });
      }
      if (url.length > 980) {
        // Keep Firestore URL under 1000 chars: attach directly to active document if DataURL
        if (activeDocument) {
          onAttachToDocument(
            {
              id: makeSafeId("img"),
              title: file.name,
              mediaType: "image",
              url,
              caption: `Gambar unggahan guru: ${file.name}`,
              sourceName: "Dokumen Pribadi Guru",
              targetSection: "modul",
            },
            "modul"
          );
          setNotice("Gambar berukuran besar disisipkan langsung ke Modul Ajar aktif.");
        } else {
          setNotice("Unggah gambar berhasil dibaca; aktifkan Firebase Storage atau pilih gambar yang lebih kecil untuk disimpan ke galeri cloud.");
        }
      } else {
        await onSaveMedia({
          id: makeSafeId("media"),
          ownerId: profile.uid,
          mediaType: "image",
          title: file.name,
          topic: activeDocument?.topik || "Media Kelas",
          jenjang: profile.jenjangPendidikan,
          mataPelajaran: activeDocument?.mataPelajaran || "Umum",
          url,
          sourceName: "Unggahan Guru",
          caption: `Media pembelajaran oleh ${profile.namaGuru}`,
        });
        setNotice("Gambar berhasil disimpan ke Galeri Media cloud Anda.");
      }
    } finally {
      setUploading(false);
    }
  };

  const attachToActive = (
    payload: { title: string; url: string; svgCode?: string; caption: string; sourceName: string; mediaType: "image" | "diagram" | "video" },
    target: "modul" | "lkpd"
  ) => {
    if (!activeDocument) {
      setNotice("Buka atau buat dokumen Modul Ajar / LKPD terlebih dahulu untuk menyematkan gambar.");
      return;
    }
    onAttachToDocument(
      {
        id: makeSafeId("att"),
        ...payload,
        widthPercent: 75,
        alignment: "center",
        targetSection: target,
      },
      target
    );
    setNotice(`"${payload.title}" berhasil ditambahkan ke ${target === "modul" ? "Modul Ajar" : "LKPD"} aktif.`);
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Galeri Gambar &amp; Media Pembelajaran</h1>
          <p className="text-sm text-slate-600 mt-1">
            Cari ilustrasi bebas hak cipta edukasi, buat diagram/peta konsep/infografis dengan AI secara gratis, atau unggah gambar milik Anda.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 whitespace-nowrap">
          <Upload className="w-4 h-4" />
          {uploading ? "Mengunggah..." : "Unggah Gambar Sendiri"}
          <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
        </label>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900">{notice}</div>
      )}

      {/* Generator Diagram / Peta Konsep / Infografis SVG AI Gratis */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Generator Diagram, Peta Konsep &amp; Infografis AI (Gratis)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Hasilkan diagram vektor tajam siap cetak dan langsung tempel ke Modul Ajar atau LKPD.
          </p>
        </div>
        <form onSubmit={handleGenerateDiagram} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <input
              type="text"
              required
              value={diagramTopic}
              onChange={(e) => setDiagramTopic(e.target.value)}
              placeholder="Topik diagram (misal: Siklus Air, Fotosintesis, Alur Teks Eksposisi)"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={diagramKind}
              onChange={(e) => setDiagramKind(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="peta_konsep">Peta Konsep</option>
              <option value="diagram_proses">Diagram Proses / Alur</option>
              <option value="infografis">Infografis Ringkas</option>
              <option value="poster_edukasi">Poster Edukasi</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={generating}
              className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Buat Visual AI
            </button>
          </div>
        </form>

        {generatedDiagram && (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{generatedDiagram.title}</h3>
                <p className="text-xs text-slate-600">{generatedDiagram.caption}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    attachToActive(
                      {
                        title: generatedDiagram.title,
                        url: "",
                        svgCode: generatedDiagram.svgCode,
                        caption: generatedDiagram.caption,
                        sourceName: "Diagram AI Guru Cerdas",
                        mediaType: "diagram",
                      },
                      "modul"
                    )
                  }
                  className="px-3 py-1.5 bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  + Modul Ajar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    attachToActive(
                      {
                        title: generatedDiagram.title,
                        url: "",
                        svgCode: generatedDiagram.svgCode,
                        caption: generatedDiagram.caption,
                        sourceName: "Diagram AI Guru Cerdas",
                        mediaType: "diagram",
                      },
                      "lkpd"
                    )
                  }
                  className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  + LKPD
                </button>
              </div>
            </div>
            <div
              className="bg-white border border-slate-200 rounded-lg p-3 overflow-auto"
              dangerouslySetInnerHTML={{ __html: generatedDiagram.svgCode }}
            />
          </div>
        )}
      </div>

      {/* Pustaka Visual Terkurasi */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Pustaka Gambar &amp; Diagram Pendidikan</h2>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari gambar berdasarkan materi..."
            className="w-full sm:w-72 px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBuiltin.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={item.url}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {item.mataPelajaran} · {item.jenjang}
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{item.caption}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewItem({
                        title: item.title,
                        url: item.url,
                        caption: item.caption,
                        source: item.sourceName,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Pratinjau
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      attachToActive(
                        {
                          title: item.title,
                          url: item.url,
                          caption: item.caption,
                          sourceName: item.sourceName,
                          mediaType: item.mediaType,
                        },
                        "modul"
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-800 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <FilePlus className="w-3.5 h-3.5" /> + Modul
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      attachToActive(
                        {
                          title: item.title,
                          url: item.url,
                          caption: item.caption,
                          sourceName: item.sourceName,
                          mediaType: item.mediaType,
                        },
                        "lkpd"
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-800 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <FilePlus className="w-3.5 h-3.5" /> + LKPD
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveMedia({
                        id: makeSafeId("media"),
                        ownerId: profile.uid,
                        mediaType: item.mediaType,
                        title: item.title,
                        topic: item.topic,
                        jenjang: item.jenjang,
                        mataPelajaran: item.mataPelajaran,
                        url: item.url,
                        sourceName: item.sourceName,
                        caption: item.caption,
                      });
                      setNotice(`"${item.title}" disimpan ke koleksi pribadi.`);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-slate-600 hover:text-blue-700 text-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Koleksi Media Tersimpan di Cloud Firestore */}
      {savedMedia.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Koleksi Media Tersimpan Anda ({savedMedia.length})</h2>
          <div className="divide-y divide-slate-100">
            {savedMedia.map((m) => (
              <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ImageIcon className="w-5 h-5 text-blue-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{m.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {m.mediaType} · {m.sourceName} · {m.url}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      attachToActive(
                        {
                          title: m.title,
                          url: m.url,
                          caption: m.caption,
                          sourceName: m.sourceName,
                          mediaType: m.mediaType,
                        },
                        "modul"
                      )
                    }
                    className="px-3 py-1.5 bg-blue-50 text-blue-800 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    + Modul
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMedia(m.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Pratinjau Gambar */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{previewItem.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="px-3 py-1.5 bg-slate-100 text-xs font-medium rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
            {previewItem.url && (
              <img
                src={previewItem.url}
                alt={previewItem.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain rounded-lg bg-slate-50"
              />
            )}
            <p className="text-xs text-slate-600">
              {previewItem.caption} · <strong>Sumber:</strong> {previewItem.source}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
