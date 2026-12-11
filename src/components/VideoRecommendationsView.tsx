import React, { useState } from "react";
import { BookmarkPlus, ExternalLink, FilePlus, Loader2, Play, Search } from "lucide-react";
import { JENJANG_OPTIONS } from "../data/officialCurriculumData";
import type {
  EmbeddedMediaAttachment,
  JenjangPendidikan,
  LearningDocument,
  VideoRecommendation,
} from "../types/curriculum";
import { makeSafeId } from "../lib/firestoreService";

interface VideoRecommendationsViewProps {
  defaultJenjang: JenjangPendidikan;
  activeDocument: LearningDocument | null;
  onAttachToDocument: (attachment: EmbeddedMediaAttachment, target: "modul" | "lkpd") => void;
  onSaveToMediaGallery: (video: VideoRecommendation, topic: string, jenjang: string, mapel: string) => Promise<void>;
}

export const VideoRecommendationsView: React.FC<VideoRecommendationsViewProps> = ({
  defaultJenjang,
  activeDocument,
  onAttachToDocument,
  onSaveToMediaGallery,
}) => {
  const [topic, setTopic] = useState(activeDocument?.topik || "");
  const [jenjang, setJenjang] = useState<JenjangPendidikan>(activeDocument?.jenjang || defaultJenjang);
  const [mataPelajaran, setMataPelajaran] = useState(activeDocument?.mataPelajaran || "IPA");
  const [loading, setLoading] = useState(false);
  const [videos, setVideos] = useState<VideoRecommendation[]>([]);
  const [summary, setSummary] = useState("");
  const [fallbackUrl, setFallbackUrl] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSearchVideos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const resp = await fetch("/api/ai/search-videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.trim(), jenjang, mataPelajaran }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || "Gagal mencari video pembelajaran.");
      setVideos(json.videos || []);
      setSummary(json.summary || "");
      setFallbackUrl(json.youtubeSearchFallbackUrl || "");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mencari video.");
    } finally {
      setLoading(false);
    }
  };

  const attachVideo = (v: VideoRecommendation, target: "modul" | "lkpd") => {
    if (!activeDocument) {
      setNotice("Buka atau buat Modul Ajar/LKPD terlebih dahulu untuk menyisipkan video secara langsung.");
      return;
    }
    onAttachToDocument(
      {
        id: makeSafeId("vid"),
        title: v.title,
        mediaType: "video",
        url: v.url,
        caption: v.description,
        sourceName: v.channelName,
        targetSection: target,
      },
      target
    );
    setNotice(`Video "${v.title}" ditambahkan ke ${target === "modul" ? "Modul Ajar" : "LKPD"} aktif.`);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Rekomendasi Video Pembelajaran Terverifikasi</h1>
        <p className="text-sm text-slate-600 mt-1">
          Mencari video edukasi nyata dari YouTube &amp; kanal pendidikan resmi melalui penelusuran web. Tautan yang tampil telah terverifikasi tanpa URL palsu.
        </p>

        <form onSubmit={handleSearchVideos} className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 mb-1">Topik Video</label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Rantai Makanan Ekosistem / Pecahan Senilai"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenjang</label>
            <select
              value={jenjang}
              onChange={(e) => setJenjang(e.target.value as JenjangPendidikan)}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.value}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Mata Pelajaran</label>
            <input
              type="text"
              value={mataPelajaran}
              onChange={(e) => setMataPelajaran(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Cari Video
            </button>
          </div>
        </form>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800">{errorMsg}</div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900">{notice}</div>
      )}

      {summary && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
          <p className="text-xs font-bold text-blue-800 mb-2">Panduan Seleksi Video dari AI:</p>
          {summary}
        </div>
      )}

      {videos.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {videos.map((v, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              {v.thumbnailUrl ? (
                <div className="aspect-video bg-slate-900 relative overflow-hidden">
                  <img
                    src={v.thumbnailUrl}
                    alt={v.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-video bg-slate-100 flex items-center justify-center text-slate-500 text-xs">
                  Portal Video Edukasi Terverifikasi
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs text-emerald-700 font-medium">{v.channelName} · Tautan Terverifikasi</p>
                  <h3 className="text-sm font-bold text-slate-900 mt-1 line-clamp-2">{v.title}</h3>
                  <p className="text-xs text-slate-600 mt-1">{v.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <a
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Putar Video
                  </a>
                  <button
                    type="button"
                    onClick={() => attachVideo(v, "modul")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    + Modul Ajar
                  </button>
                  <button
                    type="button"
                    onClick={() => attachVideo(v, "lkpd")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg cursor-pointer"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    + LKPD
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSaveToMediaGallery(v, topic, jenjang, mataPelajaran);
                      setNotice(`Video "${v.title}" disimpan ke Galeri Media Anda.`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-blue-700 hover:underline text-xs font-medium cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        fallbackUrl && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-700 space-y-3">
            <p className="font-semibold text-slate-900">
              Belum ditemukan tautan video langsung yang terverifikasi untuk kueri tersebut.
            </p>
            <p className="text-xs text-slate-600">
              Agar tidak menampilkan tautan palsu, Anda dapat membuka pencarian YouTube langsung di bawah ini lalu menyalin tautannya:
            </p>
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-xs font-semibold rounded-lg"
            >
              <ExternalLink className="w-4 h-4" />
              Cari Langsung di YouTube
            </a>
          </div>
        )
      )}
    </div>
  );
};
